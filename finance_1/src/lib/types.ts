export type CurrencyCode = "AED" | "USD" | "INR" | "EUR" | "GBP" | "CAD" | "SGD";

export type AccountType =
  | "bank"
  | "credit_card"
  | "cash"
  | "wallet"
  | "broker"
  | "other";

export type AssetClass =
  | "equity"
  | "debt"
  | "real_estate"
  | "commodities"
  | "cash"
  | "crypto"
  | "alternatives"
  | "other";

export type AssetProductType =
  | "direct_stock"
  | "equity_mutual_fund"
  | "etf"
  | "reit"
  | "physical_gold_silver"
  | "gold_etf"
  | "savings_account"
  | "bank_fd"
  | "recurring_deposit"
  | "property"
  | "epf_vpf"
  | "ppf"
  | "nps"
  | "bonds"
  | "liquid_fund"
  | "debt_mutual_fund"
  | "crypto_coin"
  | "p2p_lending"
  | "private_equity"
  | "cash_hand"
  | "other";

export type CompoundingFrequency =
  | "monthly"
  | "quarterly"
  | "half_yearly"
  | "yearly";

export type TransactionType = "expense" | "income" | "transfer";

export type LiabilityType =
  | "home_loan"
  | "auto_loan"
  | "personal_loan"
  | "education_loan"
  | "credit_card"
  | "other";

export type GoalTemplate =
  | "retirement_corpus"
  | "home_purchase"
  | "emergency_fund"
  | "bike_purchase"
  | "custom";

export interface Member {
  id: string;
  userId?: string;
  name: string;
  avatarUrl?: string;
  signedAvatarUrl?: string;
  emoji?: string;
  color: string;
  isDefault: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  avatarInitials: string;
  baseCurrency: CurrencyCode;
  dateFormat: "DD/MM/YYYY" | "MM/DD/YYYY" | "YYYY-MM-DD";
  privacyDefault: boolean;
}

export interface FinancialProfile {
  age: number;
  monthlyIncome: number;
  monthlyExpense: number;
  monthlySavings: number;
  termInsuranceCover: number;
  healthInsuranceCover: number;
  dependents: number;
  inputCurrency?: CurrencyCode;
  updatedAt: string;
}

export interface Account {
  id: string;
  profileId?: string;
  type: AccountType;
  name: string;
  institution?: string;
  last4?: string;
  currency: CurrencyCode;
  openingBalance: number;
  creditLimit?: number;
  uninvestedCash?: number;
  notes?: string;
  createdAt: string;
}

export interface Asset {
  id: string;
  profileId?: string;
  category: AssetClass;
  productType: AssetProductType;
  name: string;
  currency: CurrencyCode;
  ticker?: string;
  quantity?: number;
  unitPrice?: number;
  investedAmount: number;
  currentValue: number;
  boughtOn?: string;
  accountId?: string;
  countInMonthly: boolean;
  // FD / Debt specific
  interestRate?: number;
  compounding?: CompoundingFrequency;
  maturityDate?: string;
  autoUpdate?: boolean;
  // Gold / Silver specific
  metalType?: "gold" | "silver";
  purity?: "24K" | "22K" | "18K" | "999";
  // Optional metadata
  geography?: string;
  tags: string[];
  notes?: string;
  // Daily live price sync
  priceSymbol?: string;
  priceProvider?: "yahoo" | "mfapi" | "frankfurter_metal";
  priceCurrency?: CurrencyCode;
  lastUnitPrice?: number;
  lastPriceSyncAt?: string;
  useSpotMetalPrice?: boolean;
  importBatchId?: string;
  updatedAt: string;
  createdAt: string;
}

export interface Liability {
  id: string;
  profileId?: string;
  name: string;
  type: LiabilityType;
  currency: CurrencyCode;
  principalAmount: number;
  outstandingAmount: number;
  interestRate: number;
  monthlyEmi: number;
  startDate: string;
  dueDate: string;
  firstEmiDate?: string;
  notes?: string;
  createdAt: string;
}

export interface WealthSnapshot {
  id: string;
  profileId?: string;
  date: string;
  snapshotMonth?: string;
  isAuto?: boolean;
  netWorth: number;
  totalAssets: number;
  totalLiabilities: number;
  note?: string;
}

export interface AllocationTarget {
  assetClass: AssetClass;
  targetPct: number;
}

export interface SipPlanItem {
  id: string;
  instrument: string;
  assetClass: AssetClass;
  targetPct: number;
  monthlyAmount?: number;
}

export interface Category {
  id: string;
  name: string;
  type: "expense" | "income";
  icon: string;
  color: string;
  isDefault: boolean;
  excludedFromTotals: boolean;
}

export interface Transaction {
  id: string;
  profileId?: string;
  type: TransactionType;
  amount: number;
  currency: CurrencyCode;
  date: string;
  categoryId?: string;
  accountId?: string;
  fromAccountId?: string;
  toAccountId?: string;
  description: string;
  tags: string[];
  notes?: string;
  isInternalTransfer?: boolean;
  importBatchId?: string;
  createdAt: string;
}

export interface BudgetItem {
  id: string;
  profileId?: string;
  monthYear: string; // YYYY-MM
  categoryId: string;
  plannedAmount: number;
}

export interface RecurringPayment {
  id: string;
  profileId?: string;
  name: string;
  type: TransactionType;
  amount: number;
  currency: CurrencyCode;
  categoryId?: string;
  accountId?: string;
  frequency: "monthly" | "weekly" | "quarterly" | "yearly";
  nextDueDate: string;
  active: boolean;
}

export interface CategorisationRule {
  id: string;
  type: "expense" | "income";
  keywords: string[];
  categoryId: string;
  createdAt: string;
}

export interface Goal {
  id: string;
  profileId?: string;
  template: GoalTemplate;
  name: string;
  targetAmount: number;
  currency: CurrencyCode;
  inflationAdjusted: boolean;
  inflationRate?: number;
  targetDate: string;
  trackedAssetIds: string[];
  trackedAccountIds?: string[];
  manualSavedAmount?: number;
  notes?: string;
  createdAt: string;
}

export interface ImportBatch {
  id: string;
  profileId?: string;
  sourceType: "asset_broker" | "asset_standard" | "tx_bank" | "tx_standard";
  sourceName?: string;
  fileName: string;
  rowCount: number;
  recordIds: string[];
  createdAt: string;
}

export interface AssetTrade {
  id: string;
  profileId?: string;
  assetId: string;
  side: "BUY" | "SELL";
  date: string;
  quantity: number;
  price: number;
  accountId?: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  date: string;
  read: boolean;
  href?: string;
}

export interface AppState {
  members?: Member[];
  activeProfileId?: string;
  user: UserProfile;
  /** The default member's financial profile. */
  financialProfile: FinancialProfile;
  /** Financial profiles of the other members, keyed by member id. */
  financialProfiles?: Record<string, FinancialProfile>;
  accounts: Account[];
  assets: Asset[];
  liabilities: Liability[];
  snapshots: WealthSnapshot[];
  allocationTargets: AllocationTarget[];
  monthlySipBudget: number;
  sipPlanItems: SipPlanItem[];
  categories: Category[];
  transactions: Transaction[];
  budgets: BudgetItem[];
  recurringPayments: RecurringPayment[];
  categorisationRules: CategorisationRule[];
  goals: Goal[];
  importBatches: ImportBatch[];
  notifications: NotificationItem[];
  trades?: AssetTrade[];
  /** Units of each currency per 1 unit of the base currency (base included as 1). */
  exchangeRates: Record<string, number>;
  lastFxSyncAt?: string;
  lastPortfolioPriceSyncAt?: string;
  hasDismissedOnboarding: boolean;
  seededDemo: boolean;
}
