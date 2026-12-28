import type {
  AllocationTarget,
  AssetClass,
  AssetProductType,
  Category,
  CurrencyCode,
  GoalTemplate,
  LiabilityType,
} from "./types";

export const APP_BRAND_NAME = "FinBoomer";

export const CURRENCIES: Array<{
  code: CurrencyCode;
  symbol: string;
  label: string;
  rateToAED: number;
}> = [
  { code: "AED", symbol: "AED", label: "UAE Dirham (AED)", rateToAED: 1 },
  { code: "USD", symbol: "$", label: "US Dollar (USD)", rateToAED: 3.6725 },
  { code: "INR", symbol: "₹", label: "Indian Rupee (INR)", rateToAED: 0.044 },
  { code: "EUR", symbol: "€", label: "Euro (EUR)", rateToAED: 3.98 },
  { code: "GBP", symbol: "£", label: "British Pound (GBP)", rateToAED: 4.66 },
  { code: "CAD", symbol: "CA$", label: "Canadian Dollar (CAD)", rateToAED: 2.64 },
  { code: "SGD", symbol: "S$", label: "Singapore Dollar (SGD)", rateToAED: 2.75 },
];

export const CURRENCY_MAP: Record<CurrencyCode, (typeof CURRENCIES)[number]> =
  Object.fromEntries(CURRENCIES.map((c) => [c.code, c])) as Record<
    CurrencyCode,
    (typeof CURRENCIES)[number]
  >;

export const DEFAULT_EXPENSE_CATEGORIES: Category[] = [
  { id: "cat_housing", name: "Housing & Rent", type: "expense", icon: "Home", color: "#2b6cb0", isDefault: true, excludedFromTotals: false },
  { id: "cat_food", name: "Food & Dining", type: "expense", icon: "Utensils", color: "#ea580c", isDefault: true, excludedFromTotals: false },
  { id: "cat_groceries", name: "Groceries", type: "expense", icon: "ShoppingBasket", color: "#16a34a", isDefault: true, excludedFromTotals: false },
  { id: "cat_transport", name: "Transport", type: "expense", icon: "Car", color: "#0284c7", isDefault: true, excludedFromTotals: false },
  { id: "cat_healthcare", name: "Healthcare", type: "expense", icon: "HeartPulse", color: "#dc2626", isDefault: true, excludedFromTotals: false },
  { id: "cat_education", name: "Education", type: "expense", icon: "GraduationCap", color: "#4f46e5", isDefault: true, excludedFromTotals: false },
  { id: "cat_insurance", name: "Insurance", type: "expense", icon: "ShieldCheck", color: "#0d9488", isDefault: true, excludedFromTotals: false },
  { id: "cat_emi", name: "EMI & Loans", type: "expense", icon: "Landmark", color: "#b45309", isDefault: true, excludedFromTotals: false },
  { id: "cat_loan_interest", name: "Loan Interest", type: "expense", icon: "Percent", color: "#c2410c", isDefault: true, excludedFromTotals: false },
  { id: "cat_entertainment", name: "Entertainment", type: "expense", icon: "Film", color: "#9333ea", isDefault: true, excludedFromTotals: false },
  { id: "cat_utilities", name: "Utilities", type: "expense", icon: "Zap", color: "#ca8a04", isDefault: true, excludedFromTotals: false },
  { id: "cat_shopping", name: "Shopping", type: "expense", icon: "ShoppingBag", color: "#db2777", isDefault: true, excludedFromTotals: false },
  { id: "cat_investment", name: "Investment", type: "expense", icon: "TrendingUp", color: "#1e6f43", isDefault: true, excludedFromTotals: true },
  { id: "cat_travel", name: "Travel & Vacations", type: "expense", icon: "Plane", color: "#0891b2", isDefault: true, excludedFromTotals: false },
  { id: "cat_subscriptions", name: "Subscriptions", type: "expense", icon: "Repeat", color: "#7c3aed", isDefault: true, excludedFromTotals: false },
  { id: "cat_personal_care", name: "Personal Care", type: "expense", icon: "Sparkles", color: "#e11d48", isDefault: true, excludedFromTotals: false },
  { id: "cat_transfers", name: "Transfers & Remittance", type: "expense", icon: "ArrowLeftRight", color: "#64748b", isDefault: true, excludedFromTotals: false },
  { id: "cat_cc_payment", name: "Credit Card Payment", type: "expense", icon: "CreditCard", color: "#475569", isDefault: true, excludedFromTotals: true },
  { id: "cat_taxes", name: "Taxes", type: "expense", icon: "Receipt", color: "#991b1b", isDefault: true, excludedFromTotals: false },
  { id: "cat_cash_withdrawal", name: "Cash Withdrawal", type: "expense", icon: "Banknote", color: "#57534e", isDefault: true, excludedFromTotals: false },
  { id: "cat_childcare", name: "Childcare", type: "expense", icon: "Baby", color: "#ec4899", isDefault: true, excludedFromTotals: false },
  { id: "cat_other_expense", name: "Other Expense", type: "expense", icon: "MoreHorizontal", color: "#71717a", isDefault: true, excludedFromTotals: false },
];

export const DEFAULT_INCOME_CATEGORIES: Category[] = [
  { id: "cat_salary", name: "Salary", type: "income", icon: "Briefcase", color: "#1e6f43", isDefault: true, excludedFromTotals: false },
  { id: "cat_freelance", name: "Freelance & Consulting", type: "income", icon: "Laptop", color: "#0d9488", isDefault: true, excludedFromTotals: false },
  { id: "cat_dividends", name: "Dividends & Interest", type: "income", icon: "Coins", color: "#2b6cb0", isDefault: true, excludedFromTotals: false },
  { id: "cat_rental_income", name: "Rental Income", type: "income", icon: "Building2", color: "#d97706", isDefault: true, excludedFromTotals: false },
  { id: "cat_bonus", name: "Bonus & Refunds", type: "income", icon: "Gift", color: "#7c3aed", isDefault: true, excludedFromTotals: false },
  { id: "cat_other_income", name: "Other Income", type: "income", icon: "PlusCircle", color: "#64748b", isDefault: true, excludedFromTotals: false },
];

export const DEFAULT_CATEGORIES: Category[] = [
  ...DEFAULT_EXPENSE_CATEGORIES,
  ...DEFAULT_INCOME_CATEGORIES,
];

export const ASSET_CLASSES: Array<{
  id: AssetClass;
  label: string;
  color: string;
  cssVar: string;
  description: string;
}> = [
  { id: "equity", label: "Equity", color: "#2b6cb0", cssVar: "var(--alloc-equity)", description: "Stocks, mutual funds, ETFs" },
  { id: "debt", label: "Debt", color: "#0d9488", cssVar: "var(--alloc-debt)", description: "FDs, EPF, PPF, bonds" },
  { id: "real_estate", label: "Real Estate", color: "#ea580c", cssVar: "var(--alloc-realestate)", description: "Property & REITs" },
  { id: "commodities", label: "Commodities", color: "#d97706", cssVar: "var(--alloc-commodities)", description: "Gold, silver, ETFs" },
  { id: "cash", label: "Cash & Savings", color: "#64748b", cssVar: "var(--alloc-cash)", description: "Savings & liquid cash" },
  { id: "crypto", label: "Crypto", color: "#7c3aed", cssVar: "var(--alloc-crypto)", description: "Bitcoin, Ethereum, tokens" },
  { id: "alternatives", label: "Alternatives", color: "#db2777", cssVar: "var(--alloc-alternatives)", description: "P2P, private equity" },
  { id: "other", label: "Other", color: "#71717a", cssVar: "#71717a", description: "Custom holdings" },
];

export const ASSET_CLASS_MAP = Object.fromEntries(
  ASSET_CLASSES.map((c) => [c.id, c])
) as Record<AssetClass, (typeof ASSET_CLASSES)[number]>;

export interface AssetTypeMeta {
  type: AssetProductType;
  label: string;
  assetClass: AssetClass;
  shortDesc: string;
  icon: string;
  common?: boolean;
}

export const ASSET_PRODUCT_TYPES: AssetTypeMeta[] = [
  // Common 8 quick grid
  { type: "direct_stock", label: "Direct Stock", assetClass: "equity", shortDesc: "Individual listed shares", icon: "TrendingUp", common: true },
  { type: "equity_mutual_fund", label: "Equity Mutual Fund", assetClass: "equity", shortDesc: "Index & active funds", icon: "Layers", common: true },
  { type: "physical_gold_silver", label: "Physical Gold / Silver", assetClass: "commodities", shortDesc: "Coins, bars, jewellery", icon: "Gem", common: true },
  { type: "savings_account", label: "Savings Account", assetClass: "cash", shortDesc: "Bank balance & deposits", icon: "Wallet", common: true },
  { type: "bank_fd", label: "Bank FD", assetClass: "debt", shortDesc: "Fixed deposits w/ compounding", icon: "Landmark", common: true },
  { type: "property", label: "Property", assetClass: "real_estate", shortDesc: "Home, flat, land, rental", icon: "Building2", common: true },
  { type: "epf_vpf", label: "EPF / VPF", assetClass: "debt", shortDesc: "Provident fund savings", icon: "ShieldCheck", common: true },
  { type: "ppf", label: "PPF", assetClass: "debt", shortDesc: "Public Provident Fund", icon: "PiggyBank", common: true },
  // Additional types by category
  { type: "etf", label: "ETF", assetClass: "equity", shortDesc: "Exchange-traded funds", icon: "BarChart3" },
  { type: "nps", label: "NPS", assetClass: "debt", shortDesc: "National Pension System", icon: "Shield" },
  { type: "bonds", label: "Bonds / G-Secs", assetClass: "debt", shortDesc: "Government & corporate bonds", icon: "FileText" },
  { type: "recurring_deposit", label: "Recurring Deposit", assetClass: "debt", shortDesc: "Monthly RD savings", icon: "CalendarClock" },
  { type: "debt_mutual_fund", label: "Debt Mutual Fund", assetClass: "debt", shortDesc: "Bond & gilt funds", icon: "Layers" },
  { type: "liquid_fund", label: "Liquid Fund", assetClass: "cash", shortDesc: "Ultra-short emergency fund", icon: "Droplets" },
  { type: "reit", label: "REIT", assetClass: "real_estate", shortDesc: "Real estate trust units", icon: "Building" },
  { type: "gold_etf", label: "Gold ETF / SGB", assetClass: "commodities", shortDesc: "Paper gold & sovereign bonds", icon: "Coins" },
  { type: "cash_hand", label: "Cash in Hand", assetClass: "cash", shortDesc: "Physical currency notes", icon: "Banknote" },
  { type: "crypto_coin", label: "Cryptocurrency", assetClass: "crypto", shortDesc: "BTC, ETH, SOL, etc.", icon: "Cpu" },
  { type: "p2p_lending", label: "P2P Lending", assetClass: "alternatives", shortDesc: "Peer lending notes", icon: "Users" },
  { type: "private_equity", label: "Private Equity / ESOP", assetClass: "alternatives", shortDesc: "Startup & unlisted equity", icon: "Briefcase" },
  { type: "other", label: "Other Asset", assetClass: "other", shortDesc: "Anything else you own", icon: "Package" },
];

export const COMMON_ASSET_TYPES = ASSET_PRODUCT_TYPES.filter((a) => a.common);

export const ASSET_PRODUCT_MAP = Object.fromEntries(
  ASSET_PRODUCT_TYPES.map((a) => [a.type, a])
) as Record<AssetProductType, AssetTypeMeta>;

export const DEFAULT_ALLOCATION_TARGETS: AllocationTarget[] = [
  { assetClass: "equity", targetPct: 50 },
  { assetClass: "debt", targetPct: 25 },
  { assetClass: "real_estate", targetPct: 10 },
  { assetClass: "commodities", targetPct: 10 },
  { assetClass: "cash", targetPct: 5 },
];

export const LIABILITY_TYPES: Array<{ id: LiabilityType; label: string }> = [
  { id: "home_loan", label: "Home Loan" },
  { id: "auto_loan", label: "Auto Loan" },
  { id: "personal_loan", label: "Personal Loan" },
  { id: "education_loan", label: "Education Loan" },
  { id: "credit_card", label: "Credit Card" },
  { id: "other", label: "Other Liability" },
];

export const GOAL_TEMPLATES: Array<{
  template: GoalTemplate;
  label: string;
  defaultAmount: number;
  yearsAhead: number;
  description: string;
}> = [
  { template: "retirement_corpus", label: "Retirement Corpus", defaultAmount: 50_000_000, yearsAhead: 25, description: "Long-term financial independence corpus" },
  { template: "home_purchase", label: "Home Purchase", defaultAmount: 10_000_000, yearsAhead: 7, description: "Down payment or full home purchase" },
  { template: "emergency_fund", label: "Emergency Fund", defaultAmount: 500_000, yearsAhead: 2, description: "6–12 months of living expenses" },
  { template: "bike_purchase", label: "Bike Purchase", defaultAmount: 200_000, yearsAhead: 2, description: "Short-term vehicle purchase" },
  { template: "custom", label: "Custom Goal", defaultAmount: 100_000, yearsAhead: 5, description: "Define your own milestone" },
];

export const BROKER_PRESETS = [
  "Zerodha",
  "Groww",
  "INDmoney",
  "Upstox",
  "ICICI Direct",
  "CDSL",
  "Angel One",
  "Interactive Brokers",
  "Kuvera",
  "Wealthsimple",
  "Dhan",
  "Sarwa",
  "Wio Invest",
];

export const BANK_PRESETS_BY_COUNTRY: Record<string, string[]> = {
  UAE: ["Emirates NBD", "ADCB", "FAB", "Wio Bank", "Mashreq", "HSBC UAE"],
  India: ["HDFC", "SBI", "ICICI", "Axis", "IDFC FIRST", "Kotak", "PNB", "BHIM UPI"],
  Canada: ["RBC", "CIBC", "TD Canada Trust", "Scotiabank", "Wealthsimple Cash"],
  Netherlands: ["ABN AMRO", "ING", "Rabobank", "Revolut"],
  Global: ["Revolut", "Wise", "Chase", "Citi", "HSBC"],
};

export const GEOGRAPHY_OPTIONS = [
  "UAE",
  "India",
  "United States",
  "Global",
  "Europe",
  "United Kingdom",
  "Canada",
  "Singapore",
  "Other",
];
