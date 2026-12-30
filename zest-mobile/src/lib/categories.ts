import type { Category } from '@/types/finance';

/**
 * Fallback categories mirroring finance_1/supabase/migrations/001_init.sql handle_new_user_seed().
 * Replaced automatically by the user's real Supabase categories on sync.
 */
export const FALLBACK_EXPENSE_CATEGORIES: Category[] = [
  { id: 'cat_food', name: 'Food & Dining', type: 'expense', icon: 'Utensils', color: '#ea580c', isDefault: true, excludedFromTotals: false },
  { id: 'cat_groceries', name: 'Groceries', type: 'expense', icon: 'ShoppingBasket', color: '#16a34a', isDefault: true, excludedFromTotals: false },
  { id: 'cat_transport', name: 'Transport', type: 'expense', icon: 'Car', color: '#0284c7', isDefault: true, excludedFromTotals: false },
  { id: 'cat_housing', name: 'Housing & Rent', type: 'expense', icon: 'Home', color: '#2b6cb0', isDefault: true, excludedFromTotals: false },
  { id: 'cat_shopping', name: 'Shopping', type: 'expense', icon: 'ShoppingBag', color: '#db2777', isDefault: true, excludedFromTotals: false },
  { id: 'cat_utilities', name: 'Utilities', type: 'expense', icon: 'Zap', color: '#ca8a04', isDefault: true, excludedFromTotals: false },
  { id: 'cat_healthcare', name: 'Healthcare', type: 'expense', icon: 'HeartPulse', color: '#dc2626', isDefault: true, excludedFromTotals: false },
  { id: 'cat_entertainment', name: 'Entertainment', type: 'expense', icon: 'Film', color: '#9333ea', isDefault: true, excludedFromTotals: false },
  { id: 'cat_subscriptions', name: 'Subscriptions', type: 'expense', icon: 'Repeat', color: '#7c3aed', isDefault: true, excludedFromTotals: false },
  { id: 'cat_travel', name: 'Travel', type: 'expense', icon: 'Plane', color: '#0891b2', isDefault: true, excludedFromTotals: false },
  { id: 'cat_other_expense', name: 'Other', type: 'expense', icon: 'MoreHorizontal', color: '#71717a', isDefault: true, excludedFromTotals: false },
];

export const FALLBACK_INCOME_CATEGORIES: Category[] = [
  { id: 'cat_salary', name: 'Salary', type: 'income', icon: 'Briefcase', color: '#34d399', isDefault: true, excludedFromTotals: false },
  { id: 'cat_freelance', name: 'Freelance', type: 'income', icon: 'Laptop', color: '#0d9488', isDefault: true, excludedFromTotals: false },
  { id: 'cat_dividends', name: 'Dividends', type: 'income', icon: 'Coins', color: '#2b6cb0', isDefault: true, excludedFromTotals: false },
  { id: 'cat_rental_income', name: 'Rental', type: 'income', icon: 'Building2', color: '#d97706', isDefault: true, excludedFromTotals: false },
  { id: 'cat_bonus', name: 'Bonus', type: 'income', icon: 'Gift', color: '#7c3aed', isDefault: true, excludedFromTotals: false },
  { id: 'cat_other_income', name: 'Other', type: 'income', icon: 'PlusCircle', color: '#64748b', isDefault: true, excludedFromTotals: false },
];

export const FALLBACK_CATEGORIES: Category[] = [
  ...FALLBACK_EXPENSE_CATEGORIES,
  ...FALLBACK_INCOME_CATEGORIES,
];
