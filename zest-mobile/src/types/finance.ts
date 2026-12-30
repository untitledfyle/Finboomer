export type CurrencyCode = 'INR' | 'AED';
export type SupportedCurrency = CurrencyCode | 'USD' | 'EUR' | 'GBP' | 'CAD' | 'SGD';

export type TransactionType = 'expense' | 'income' | 'transfer';

export type AccountType = 'bank' | 'credit_card' | 'cash' | 'wallet' | 'broker' | 'other';

export interface Member {
  id: string;
  userId?: string;
  name: string;
  color: string;
  isDefault: boolean;
  sortOrder: number;
}

export interface Category {
  id: string;
  name: string;
  type: 'expense' | 'income';
  icon: string;
  color: string;
  isDefault: boolean;
  excludedFromTotals: boolean;
}

export interface Account {
  id: string;
  profileId?: string;
  type: AccountType;
  name: string;
  institution?: string;
  last4?: string;
  currency: SupportedCurrency;
  openingBalance: number;
  creditLimit?: number;
  uninvestedCash?: number;
  notes?: string;
  pendingSync?: boolean;
}

export interface Asset {
  id: string;
  profileId?: string;
  category: string; // equity | debt | real_estate | commodities | cash | crypto | other
  productType: string;
  name: string;
  currency: SupportedCurrency;
  investedAmount: number;
  currentValue: number;
  accountId?: string;
  notes?: string;
  updatedAt: string;
  createdAt: string;
  pendingSync?: boolean;
}

export interface Goal {
  id: string;
  profileId?: string;
  template: string;
  name: string;
  targetAmount: number;
  currency: SupportedCurrency;
  targetDate: string;
  manualSavedAmount: number;
  notes?: string;
  createdAt: string;
  pendingSync?: boolean;
}

export interface Transaction {
  id: string;
  profileId?: string;
  type: TransactionType;
  amount: number;
  currency: SupportedCurrency;
  date: string; // YYYY-MM-DD
  categoryId?: string;
  accountId?: string;
  fromAccountId?: string;
  toAccountId?: string;
  description: string;
  tags: string[];
  notes?: string;
  isInternalTransfer?: boolean;
  createdAt: string;
  pendingSync?: boolean;
}

export interface BudgetItem {
  id: string;
  profileId?: string;
  monthYear: string; // YYYY-MM
  categoryId: string;
  plannedAmount: number;
  pendingSync?: boolean;
}

export type SyncState = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export type OutboxEntity =
  | 'transaction'
  | 'account'
  | 'asset'
  | 'budget'
  | 'goal'
  | 'category';

export interface OutboxEntry {
  id: string;
  entity: OutboxEntity;
  operation: 'upsert' | 'delete';
  payload: string;
  createdAt: string;
  attempts: number;
  lastError?: string | null;
}
