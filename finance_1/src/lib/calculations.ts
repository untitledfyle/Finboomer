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
 * Computes the live balance of an account from its opening balance plus all linked
 * transactions (expense, income, transfer), converting each transaction from its
 * native currency into the account's currency using live/fallback FX rates.
 */
export function computeAccountBalance(
  account: Account,
  transactions: Transaction[],
  fxRates?: Record<string, number>
): number {
  let balance =
    account.type === "broker"
      ? account.uninvestedCash ?? account.openingBalance
      : account.openingBalance;

  for (const tx of transactions) {
    const converted = convertCurrency(
      tx.amount,
      tx.currency,
      account.currency,
      fxRates
    );

    if (tx.type === "transfer") {
      if (tx.fromAccountId === account.id) balance -= converted;
      if (tx.toAccountId === account.id) balance += converted;
      continue;
    }

    if (tx.accountId !== account.id) continue;
    if (tx.type === "income") {
      balance += account.type === "credit_card" ? -converted : converted;
    } else if (tx.type === "expense") {
      balance += account.type === "credit_card" ? converted : -converted;
    }
  }

  return Math.round(balance * 100) / 100;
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
  transactions: Transaction[] = [],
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
      const bal = computeAccountBalance(acc, transactions, fxRates);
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
  return (principal * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
}
