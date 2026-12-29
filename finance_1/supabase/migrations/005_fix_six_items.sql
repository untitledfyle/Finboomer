-- FinBoomer Wealth Tracker — Snapshots auto-month, Essentials input_currency, and RLS (idempotent)

alter table public.snapshots
  add column if not exists snapshot_month text,
  add column if not exists is_auto boolean not null default false;

create unique index if not exists idx_snapshots_unique_month
  on public.snapshots (user_id, profile_id, snapshot_month)
  where snapshot_month is not null;

alter table public.financial_profiles
  add column if not exists input_currency text not null default 'INR';
