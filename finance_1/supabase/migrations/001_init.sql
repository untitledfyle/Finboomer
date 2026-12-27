-- FinBoom Wealth Tracker — Initial Supabase Schema (Multi-Profile + RLS + Storage)

create extension if not exists "pgcrypto";

-- =============================================================================
-- 1. MEMBERS (unlimited profiles per auth user)
-- =============================================================================
create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  avatar_url text,
  emoji text,
  color text not null default '#1e6f43',
  is_default boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_members_user on public.members (user_id, sort_order);

-- =============================================================================
-- 2. SHARED TABLES (per auth user, shared across all profiles)
-- =============================================================================
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'FinBoom User',
  email text not null default '',
  avatar_initials text not null default 'FB',
  base_currency text not null default 'INR',
  date_format text not null default 'DD/MM/YYYY',
  privacy_default boolean not null default false,
  exchange_rates jsonb not null default '{}'::jsonb,
  last_fx_sync_at timestamptz,
  last_portfolio_price_sync_at timestamptz,
  has_dismissed_onboarding boolean not null default false,
  seeded_demo boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.categories (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  type text not null check (type in ('expense', 'income')),
  icon text not null default 'Tag',
  color text not null default '#64748b',
  is_default boolean not null default false,
  excluded_from_totals boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_categories_user on public.categories (user_id, type);

create table if not exists public.categorisation_rules (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('expense', 'income')),
  keywords text[] not null default '{}'::text[],
  category_id text not null references public.categories(id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists idx_rules_user on public.categorisation_rules (user_id);

-- =============================================================================
-- 3. PROFILE-SCOPED TABLES (user_id + profile_id FK to members.id)
-- =============================================================================
create table if not exists public.financial_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  profile_id uuid not null references public.members(id) on delete cascade,
  age integer not null default 30,
  monthly_income numeric(18,2) not null default 0,
  monthly_expense numeric(18,2) not null default 0,
  monthly_savings numeric(18,2) not null default 0,
  term_insurance_cover numeric(18,2) not null default 0,
  health_insurance_cover numeric(18,2) not null default 0,
  dependents integer not null default 0,
  updated_at timestamptz not null default now(),
  unique (user_id, profile_id)
);

create index if not exists idx_financial_profiles_user_profile on public.financial_profiles (user_id, profile_id);

create table if not exists public.accounts (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  profile_id uuid not null references public.members(id) on delete cascade,
  type text not null,
  name text not null,
  institution text,
  last4 text,
  currency text not null default 'INR',
  opening_balance numeric(18,2) not null default 0,
  credit_limit numeric(18,2),
  uninvested_cash numeric(18,2),
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_accounts_user_profile on public.accounts (user_id, profile_id);

create table if not exists public.assets (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  profile_id uuid not null references public.members(id) on delete cascade,
  category text not null,
  product_type text not null,
  name text not null,
  currency text not null default 'INR',
  ticker text,
  quantity numeric(18,6),
  unit_price numeric(18,4),
  invested_amount numeric(18,2) not null default 0,
  current_value numeric(18,2) not null default 0,
  bought_on date,
  account_id text references public.accounts(id) on delete set null,
  count_in_monthly boolean not null default true,
  interest_rate numeric(8,4),
  compounding text,
  maturity_date date,
  auto_update boolean not null default false,
  metal_type text,
  purity text,
  geography text,
  tags text[] not null default '{}'::text[],
  notes text,
  price_symbol text,
  price_provider text,
  price_currency text,
  last_unit_price numeric(18,4),
  last_price_sync_at timestamptz,
  use_spot_metal_price boolean not null default false,
  import_batch_id text,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_assets_user_profile on public.assets (user_id, profile_id);

create table if not exists public.liabilities (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  profile_id uuid not null references public.members(id) on delete cascade,
  name text not null,
  type text not null,
  currency text not null default 'INR',
  principal_amount numeric(18,2) not null default 0,
  outstanding_amount numeric(18,2) not null default 0,
  interest_rate numeric(8,4) not null default 0,
  monthly_emi numeric(18,2) not null default 0,
  start_date date not null,
  due_date date not null,
  first_emi_date date,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_liabilities_user_profile on public.liabilities (user_id, profile_id);

create table if not exists public.snapshots (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  profile_id uuid not null references public.members(id) on delete cascade,
  date date not null,
  net_worth numeric(18,2) not null default 0,
  total_assets numeric(18,2) not null default 0,
  total_liabilities numeric(18,2) not null default 0,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists idx_snapshots_user_profile on public.snapshots (user_id, profile_id);

create table if not exists public.allocation_targets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  profile_id uuid not null references public.members(id) on delete cascade,
  asset_class text not null,
  target_pct numeric(6,2) not null default 0,
  unique (user_id, profile_id, asset_class)
);

create index if not exists idx_alloc_targets_user_profile on public.allocation_targets (user_id, profile_id);

create table if not exists public.sip_plan_items (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  profile_id uuid not null references public.members(id) on delete cascade,
  instrument text not null,
  asset_class text not null,
  target_pct numeric(6,2) not null default 0,
  monthly_amount numeric(18,2),
  monthly_sip_budget numeric(18,2) not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_sip_plan_user_profile on public.sip_plan_items (user_id, profile_id);

create table if not exists public.transactions (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  profile_id uuid not null references public.members(id) on delete cascade,
  type text not null check (type in ('expense', 'income', 'transfer')),
  amount numeric(18,2) not null default 0,
  currency text not null default 'INR',
  date date not null,
  category_id text references public.categories(id) on delete set null,
  account_id text references public.accounts(id) on delete set null,
  from_account_id text references public.accounts(id) on delete set null,
  to_account_id text references public.accounts(id) on delete set null,
  description text not null default '',
  tags text[] not null default '{}'::text[],
  notes text,
  is_internal_transfer boolean not null default false,
  import_batch_id text,
  created_at timestamptz not null default now()
);

create index if not exists idx_transactions_user_profile on public.transactions (user_id, profile_id);
create index if not exists idx_transactions_user_profile_date on public.transactions (user_id, profile_id, date desc);

create table if not exists public.budgets (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  profile_id uuid not null references public.members(id) on delete cascade,
  month_year text not null,
  category_id text not null references public.categories(id) on delete cascade,
  planned_amount numeric(18,2) not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_budgets_user_profile on public.budgets (user_id, profile_id);

create table if not exists public.recurring_payments (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  profile_id uuid not null references public.members(id) on delete cascade,
  name text not null,
  type text not null check (type in ('expense', 'income', 'transfer')),
  amount numeric(18,2) not null default 0,
  currency text not null default 'INR',
  category_id text references public.categories(id) on delete set null,
  account_id text references public.accounts(id) on delete set null,
  frequency text not null,
  next_due_date date not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_recurring_user_profile on public.recurring_payments (user_id, profile_id);

create table if not exists public.goals (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  profile_id uuid not null references public.members(id) on delete cascade,
  template text not null,
  name text not null,
  target_amount numeric(18,2) not null default 0,
  currency text not null default 'INR',
  inflation_adjusted boolean not null default false,
  inflation_rate numeric(6,2),
  target_date date not null,
  tracked_asset_ids text[] not null default '{}'::text[],
  tracked_account_ids text[] not null default '{}'::text[],
  manual_saved_amount numeric(18,2),
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_goals_user_profile on public.goals (user_id, profile_id);

create table if not exists public.import_batches (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  profile_id uuid not null references public.members(id) on delete cascade,
  source_type text not null,
  source_name text,
  file_name text not null,
  row_count integer not null default 0,
  record_ids text[] not null default '{}'::text[],
  created_at timestamptz not null default now()
);

create index if not exists idx_import_batches_user_profile on public.import_batches (user_id, profile_id);

create table if not exists public.notifications (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  profile_id uuid references public.members(id) on delete cascade,
  title text not null,
  message text not null,
  date date not null default current_date,
  read boolean not null default false,
  href text,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_user_profile on public.notifications (user_id, profile_id);

-- =============================================================================
-- 4. ROW LEVEL SECURITY & GRANTS
-- =============================================================================
do $$
declare
  tbl text;
  tables text[] := array[
    'members',
    'user_settings',
    'categories',
    'categorisation_rules',
    'financial_profiles',
    'accounts',
    'assets',
    'liabilities',
    'snapshots',
    'allocation_targets',
    'sip_plan_items',
    'transactions',
    'budgets',
    'recurring_payments',
    'goals',
    'import_batches',
    'notifications'
  ];
begin
  foreach tbl in array tables loop
    execute format('alter table public.%I enable row level security', tbl);
    execute format('revoke all on public.%I from anon', tbl);
    execute format('grant select, insert, update, delete on public.%I to authenticated', tbl);
    execute format('drop policy if exists %I_owner_policy on public.%I', tbl, tbl);
    execute format(
      'create policy %I_owner_policy on public.%I for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',
      tbl,
      tbl
    );
  end loop;
end $$;

-- =============================================================================
-- 5. FIRST-LOGIN SEED TRIGGER (default "Me" profile + 22 expense / 6 income categories)
-- =============================================================================
create or replace function public.handle_new_user_seed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_initials text;
  v_member_id uuid;
  v_prefix text;
begin
  v_name := coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), nullif(new.raw_user_meta_data ->> 'name', ''), split_part(coalesce(new.email, 'User'), '@', 1));
  v_initials := upper(left(v_name, 2));
  v_prefix := replace(new.id::text, '-', '');

  insert into public.user_settings (user_id, display_name, email, avatar_initials, base_currency)
  values (new.id, v_name, coalesce(new.email, ''), v_initials, 'INR')
  on conflict (user_id) do nothing;

  insert into public.members (user_id, name, color, is_default, sort_order)
  values (new.id, 'Me', '#1e6f43', true, 0)
  returning id into v_member_id;

  insert into public.financial_profiles (user_id, profile_id)
  values (new.id, v_member_id)
  on conflict (user_id, profile_id) do nothing;

  -- 22 Expense categories + 6 Income categories (shared per user)
  insert into public.categories (id, user_id, name, type, icon, color, is_default, excluded_from_totals)
  values
    (v_prefix || '_cat_housing', new.id, 'Housing & Rent', 'expense', 'Home', '#2b6cb0', true, false),
    (v_prefix || '_cat_food', new.id, 'Food & Dining', 'expense', 'Utensils', '#ea580c', true, false),
    (v_prefix || '_cat_groceries', new.id, 'Groceries', 'expense', 'ShoppingBasket', '#16a34a', true, false),
    (v_prefix || '_cat_transport', new.id, 'Transport', 'expense', 'Car', '#0284c7', true, false),
    (v_prefix || '_cat_healthcare', new.id, 'Healthcare', 'expense', 'HeartPulse', '#dc2626', true, false),
    (v_prefix || '_cat_education', new.id, 'Education', 'expense', 'GraduationCap', '#4f46e5', true, false),
    (v_prefix || '_cat_insurance', new.id, 'Insurance', 'expense', 'ShieldCheck', '#0d9488', true, false),
    (v_prefix || '_cat_emi', new.id, 'EMI & Loans', 'expense', 'Landmark', '#b45309', true, false),
    (v_prefix || '_cat_loan_interest', new.id, 'Loan Interest', 'expense', 'Percent', '#c2410c', true, false),
    (v_prefix || '_cat_entertainment', new.id, 'Entertainment', 'expense', 'Film', '#9333ea', true, false),
    (v_prefix || '_cat_utilities', new.id, 'Utilities', 'expense', 'Zap', '#ca8a04', true, false),
    (v_prefix || '_cat_shopping', new.id, 'Shopping', 'expense', 'ShoppingBag', '#db2777', true, false),
    (v_prefix || '_cat_investment', new.id, 'Investment', 'expense', 'TrendingUp', '#1e6f43', true, true),
    (v_prefix || '_cat_travel', new.id, 'Travel & Vacations', 'expense', 'Plane', '#0891b2', true, false),
    (v_prefix || '_cat_subscriptions', new.id, 'Subscriptions', 'expense', 'Repeat', '#7c3aed', true, false),
    (v_prefix || '_cat_personal_care', new.id, 'Personal Care', 'expense', 'Sparkles', '#e11d48', true, false),
    (v_prefix || '_cat_transfers', new.id, 'Transfers & Remittance', 'expense', 'ArrowLeftRight', '#64748b', true, false),
    (v_prefix || '_cat_cc_payment', new.id, 'Credit Card Payment', 'expense', 'CreditCard', '#475569', true, true),
    (v_prefix || '_cat_taxes', new.id, 'Taxes', 'expense', 'Receipt', '#991b1b', true, false),
    (v_prefix || '_cat_cash_withdrawal', new.id, 'Cash Withdrawal', 'expense', 'Banknote', '#57534e', true, false),
    (v_prefix || '_cat_childcare', new.id, 'Childcare', 'expense', 'Baby', '#ec4899', true, false),
    (v_prefix || '_cat_other_expense', new.id, 'Other Expense', 'expense', 'MoreHorizontal', '#71717a', true, false),
    (v_prefix || '_cat_salary', new.id, 'Salary', 'income', 'Briefcase', '#1e6f43', true, false),
    (v_prefix || '_cat_freelance', new.id, 'Freelance & Consulting', 'income', 'Laptop', '#0d9488', true, false),
    (v_prefix || '_cat_dividends', new.id, 'Dividends & Interest', 'income', 'Coins', '#2b6cb0', true, false),
    (v_prefix || '_cat_rental_income', new.id, 'Rental Income', 'income', 'Building2', '#d97706', true, false),
    (v_prefix || '_cat_bonus', new.id, 'Bonus & Refunds', 'income', 'Gift', '#7c3aed', true, false),
    (v_prefix || '_cat_other_income', new.id, 'Other Income', 'income', 'PlusCircle', '#64748b', true, false)
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_seed on auth.users;
create trigger on_auth_user_created_seed
  after insert on auth.users
  for each row execute function public.handle_new_user_seed();

-- =============================================================================
-- 6. PRIVATE STORAGE BUCKET: avatars ({user_id}/{member_id}.png)
-- =============================================================================
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', false)
on conflict (id) do nothing;

drop policy if exists avatars_select_own on storage.objects;
create policy avatars_select_own on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists avatars_insert_own on storage.objects;
create policy avatars_insert_own on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists avatars_update_own on storage.objects;
create policy avatars_update_own on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists avatars_delete_own on storage.objects;
create policy avatars_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
