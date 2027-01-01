import { convertCurrency } from "./formatters";
import type {
  Account,
  Asset,
  CompoundingFrequency,
  CurrencyCode,
  FinancialProfile,
  Liability,
  Transaction,
} from "./types";

const COMPOUNDING_PER_YEAR: Record<CompoundingFrequency, number> = {
  monthly: 12,
  quarterly: 4,
  half_yearly: 2,
  yearly: 1,
};

/**
 * Computes accrued Bank FD value using compound interest from boughtOn up to `asOf` (capped at maturityDate).
 */
export function calculateFDAccruedValue(
  principal: number,
  annualRatePct: number,
  compounding: CompoundingFrequency,
  investmentDate: string,
  maturityDate?: string,
  asOf: Date = new Date()
): number {
  if (!principal || !annualRatePct || !investmentDate) return principal || 0;
  const start = new Date(`${investmentDate.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(start.getTime())) return principal;

  let end = asOf;
  if (maturityDate) {
    const mat = new Date(`${maturityDate.slice(0, 10)}T00:00:00`);
    if (!Number.isNaN(mat.getTime()) && mat < end) {
      end = mat;
    }
  }

  const diffDays = Math.max(
    0,
    (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)
  );
  const years = diffDays / 365;
  const n = COMPOUNDING_PER_YEAR[compounding] ?? 4;
  const r = annualRatePct / 100;
  return Math.round(principal * Math.pow(1 + r / n, n * years) * 100) / 100;
}

/**
 * Returns the effective current value of an asset, applying daily FD auto-accrual when enabled.
 */
export function getEffectiveAssetValue(asset: Asset): number {
  if (
    asset.productType === "bank_fd" &&
    asset.autoUpdate &&
    asset.investedAmount > 0 &&
    asset.interestRate &&
    asset.boughtOn
  ) {
    return calculateFDAccruedValue(
      asset.investedAmount,
      asset.interestRate,
      asset.compounding ?? "quarterly",
      asset.boughtOn,
      asset.maturityDate
    );
  }
  return asset.currentValue;
}

/**
 * Computes live balances for every account in one pass: opening balance plus all linked
 * transactions, converted into each account's own currency. Credit card balances are
 * money owed, so spending raises them and paying the card (income or a transfer in) lowers them.
 */
export function computeAccountBalances(
  accounts: Account[],
  transactions: Transaction[],
  fxRates?: Record<string, number>
): Record<string, number> {
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const balances: Record<string, number> = {};
  for (const a of accounts) {
    balances[a.id] =
      a.type === "broker" ? a.uninvestedCash ?? a.openingBalance : a.openingBalance;
  }

  const move = (accountId: string | undefined, tx: Transaction, direction: 1 | -1) => {
    const account = accountId ? byId.get(accountId) : undefined;
    if (!account) return;
    const converted = convertCurrency(tx.amount, tx.currency, account.currency, fxRates);
    const sign = account.type === "credit_card" ? -direction : direction;
    balances[account.id] = (balances[account.id] ?? 0) + sign * converted;
  };

  for (const tx of transactions) {
    if (tx.type === "transfer") {
      move(tx.fromAccountId, tx, -1);
      move(tx.toAccountId, tx, 1);
    } else {
      move(tx.accountId, tx, tx.type === "income" ? 1 : -1);
    }
  }

  for (const id of Object.keys(balances)) {
    balances[id] = Math.round(balances[id]! * 100) / 100;
  }
  return balances;
}

export interface WealthTotals {
  assets: number;
  liabilities: number;
  netWorth: number;
  /** Money sitting in bank, cash, wallet and broker accounts. */
  accountCash: number;
  /** Includes account balances under "cash". */
  byClass: Record<string, number>;
}

/** Totals in base currency. Overdrawn accounts and card debt count as liabilities. */
export function computeWealthTotals(input: {
  accounts: Account[];
  assets: Asset[];
  liabilities: Liability[];
  balances: Record<string, number>;
  baseCurrency: CurrencyCode;
  fxRates?: Record<string, number>;
}): WealthTotals {
  const { accounts, assets, liabilities, balances, baseCurrency, fxRates } = input;
  const byClass: Record<string, number> = {};
  let accountCash = 0;
  let owed = 0;

  for (const a of accounts) {
    const value = convertCurrency(balances[a.id] ?? 0, a.currency, baseCurrency, fxRates);
    if (a.type === "credit_card") owed += Math.max(0, value);
    else if (value >= 0) accountCash += value;
    else owed -= value;
  }

  let holdings = 0;
  for (const a of assets) {
    const value = convertCurrency(getEffectiveAssetValue(a), a.currency, baseCurrency, fxRates);
    holdings += value;
    byClass[a.category] = (byClass[a.category] ?? 0) + value;
  }
  if (accountCash > 0) byClass.cash = (byClass.cash ?? 0) + accountCash;

  for (const l of liabilities) {
    owed += convertCurrency(l.outstandingAmount, l.currency, baseCurrency, fxRates);
  }

  const total = holdings + accountCash;
  return { assets: total, liabilities: owed, netWorth: total - owed, accountCash, byClass };
}

export function calculateTotalInvested(quantity?: number, unitPrice?: number): number {
  if (!quantity || !unitPrice) return 0;
  return Math.round(quantity * unitPrice * 100) / 100;
}

export function isLiquidAsset(asset: Asset): boolean {
  return (
    asset.category === "cash" ||
    asset.productType === "savings_account" ||
    asset.productType === "bank_fd" ||
    asset.productType === "recurring_deposit" ||
    asset.productType === "liquid_fund" ||
    asset.productType === "debt_mutual_fund" ||
    asset.productType === "cash_hand"
  );
}

export interface FinancialHealthSummary {
  score: number; // 0 - 10
  label: "Healthy" | "Good" | "Needs Attention" | "At Risk";
  emergencyRunwayMonths: number;
  liquidAssets: number;
  emergencyStatus: "Healthy" | "Moderate" | "Risky";
  savingsRatePct: number;
  savingsStatus: "Healthy" | "Moderate" | "Risky";
  idealTermCover: number;
  termStatus: "Healthy" | "Underinsured" | "Risky";
  healthMinCover: number;
  healthGoodCover: number;
  healthIdealCover: number;
  healthSuperTopUp: number;
  healthStatus: "Healthy" | "Underinsured" | "Risky";
}

export function calculateFinancialHealth(
  profile: FinancialProfile,
  assets: Asset[],
  liabilities: Liability[],
  baseCurrency: CurrencyCode,
  accounts: Account[] = [],
  balances: Record<string, number> = {},
  fxRates?: Record<string, number>
): FinancialHealthSummary {
  const totalLiabilities = liabilities.reduce(
    (sum, l) =>
      sum + convertCurrency(l.outstandingAmount, l.currency, baseCurrency, fxRates),
    0
  );

  const liquidFromAssets = assets
    .filter(isLiquidAsset)
    .reduce(
      (sum, a) =>
        sum +
        convertCurrency(getEffectiveAssetValue(a), a.currency, baseCurrency, fxRates),
      0
    );

  const liquidFromAccounts = accounts
    .filter((acc) => acc.type !== "credit_card")
    .reduce((sum, acc) => {
      const bal = balances[acc.id] ?? 0;
      return sum + convertCurrency(Math.max(0, bal), acc.currency, baseCurrency, fxRates);
    }, 0);

  const liquidAssets = liquidFromAssets + liquidFromAccounts;

  const monthlyExpense = Math.max(0, profile.monthlyExpense);
  const monthlyIncome = Math.max(0, profile.monthlyIncome);
  const monthlySavings = Math.max(
    0,
    profile.monthlySavings || Math.max(0, monthlyIncome - monthlyExpense)
  );

  const emergencyRunwayMonths =
    monthlyExpense > 0 ? liquidAssets / monthlyExpense : 0;

  const emergencyStatus: FinancialHealthSummary["emergencyStatus"] =
    emergencyRunwayMonths >= 6
      ? "Healthy"
      : emergencyRunwayMonths >= 3
      ? "Moderate"
      : "Risky";

  const savingsRatePct =
    monthlyIncome > 0 ? (monthlySavings / monthlyIncome) * 100 : 0;

  const savingsStatus: FinancialHealthSummary["savingsStatus"] =
    savingsRatePct >= 20
      ? "Healthy"
      : savingsRatePct >= 10
      ? "Moderate"
      : "Risky";

  const annualIncome = monthlyIncome * 12;
  const ageFactor = profile.age < 35 ? 12 : profile.age < 45 ? 10 : 8;
  const idealTermCover = Math.max(
    annualIncome * ageFactor + totalLiabilities,
    monthlyExpense * 120
  );

  const termStatus: FinancialHealthSummary["termStatus"] =
    idealTermCover > 0 && profile.termInsuranceCover >= idealTermCover
      ? "Healthy"
      : profile.termInsuranceCover >= idealTermCover * 0.5 && idealTermCover > 0
      ? "Underinsured"
      : "Risky";

  const healthFloor = convertCurrency(500_000, "INR", baseCurrency, fxRates);
  const baseHealth = Math.max(annualIncome * 0.5, healthFloor);
  const depMultiplier = 1 + Math.max(0, profile.dependents) * 0.35;
  const healthMinCover = Math.round((baseHealth * depMultiplier) / 1000) * 1000;
  const healthGoodCover = Math.round((healthMinCover * 2) / 1000) * 1000;
  const healthIdealCover = Math.round((healthMinCover * 3.5) / 1000) * 1000;
  const healthSuperTopUp = Math.round((healthIdealCover * 0.75) / 1000) * 1000;

  const healthStatus: FinancialHealthSummary["healthStatus"] =
    profile.healthInsuranceCover >= healthGoodCover
      ? "Healthy"
      : profile.healthInsuranceCover >= healthMinCover
      ? "Underinsured"
      : "Risky";

  // Weighted 0 - 10 score
  const emergencyPoints = Math.min(3, (emergencyRunwayMonths / 6) * 3);
  const savingsPoints = Math.min(2.5, (savingsRatePct / 25) * 2.5);
  const termPoints =
    idealTermCover > 0
      ? Math.min(2.5, (profile.termInsuranceCover / idealTermCover) * 2.5)
      : 0;
  const healthPoints =
    healthGoodCover > 0
      ? Math.min(2, (profile.healthInsuranceCover / healthGoodCover) * 2)
      : 0;

  const rawScore = emergencyPoints + savingsPoints + termPoints + healthPoints;
  const score = Math.round(Math.min(10, Math.max(0, rawScore)) * 10) / 10;

  const label: FinancialHealthSummary["label"] =
    score >= 8
      ? "Healthy"
      : score >= 6
      ? "Good"
      : score >= 3.5
      ? "Needs Attention"
      : "At Risk";

  return {
    score,
    label,
    emergencyRunwayMonths,
    liquidAssets,
    emergencyStatus,
    savingsRatePct,
    savingsStatus,
    idealTermCover,
    termStatus,
    healthMinCover,
    healthGoodCover,
    healthIdealCover,
    healthSuperTopUp,
    healthStatus,
  };
}

export function calculateSIPFutureValue(
  monthlyAmount: number,
  annualRatePct: number,
  years: number
): number {
  const r = annualRatePct / 100 / 12;
  const n = years * 12;
  if (r === 0) return monthlyAmount * n;
  return monthlyAmount * ((Math.pow(1 + r, n) - 1) / r) * (1 + r);
}

export function calculateEMI(
  principal: number,
  annualRatePct: number,
  years: number
): number {
  const r = annualRatePct / 100 / 12;
  const n = years * 12;
  if (n <= 0) return 0;
  if (r === 0) return principal / n;
  // Written with a negative exponent so very long terms can't overflow to NaN
  return (principal * r) / (1 - Math.pow(1 + r, -n));
}
