-- FinBoom Wealth Tracker — Asset trades ledger & EMI tracking columns (idempotent)

create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  profile_id uuid not null references public.members(id) on delete cascade,
  asset_id text not null references public.assets(id) on delete cascade,
  side text not null check (side in ('BUY', 'SELL')),
  trade_date date not null default current_date,
  quantity numeric(18,6) not null,
  price numeric(18,4) not null,
  account_id text references public.accounts(id) on delete set null,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_trades_user_asset on public.trades (user_id, asset_id);

alter table public.trades enable row level security;
revoke all on public.trades from anon;
grant select, insert, update, delete on public.trades to authenticated;

drop policy if exists trades_select_own on public.trades;
drop policy if exists trades_insert_own on public.trades;
drop policy if exists trades_update_own on public.trades;
drop policy if exists trades_delete_own on public.trades;

create policy trades_select_own on public.trades
  for select to authenticated using ((select auth.uid()) = user_id);
create policy trades_insert_own on public.trades
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy trades_update_own on public.trades
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy trades_delete_own on public.trades
  for delete to authenticated using ((select auth.uid()) = user_id);

alter table public.assets
  add column if not exists paid_from_account_id text references public.accounts(id) on delete set null;

alter table public.liabilities
  add column if not exists track_emi_auto boolean not null default false;
