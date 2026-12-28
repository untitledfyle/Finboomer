-- FinBoom Wealth Tracker — Explicit DELETE grants, per-operation RLS, and safe FKs (idempotent)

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
    if exists (
      select 1
      from information_schema.tables
      where table_schema = 'public' and table_name = tbl
    ) then
      execute format('alter table public.%I enable row level security', tbl);
      execute format('revoke all on public.%I from anon', tbl);
      execute format('grant select, insert, update, delete on public.%I to authenticated', tbl);

      execute format('drop policy if exists %I_owner_policy on public.%I', tbl, tbl);
      execute format('drop policy if exists %I_select_own on public.%I', tbl, tbl);
      execute format('drop policy if exists %I_insert_own on public.%I', tbl, tbl);
      execute format('drop policy if exists %I_update_own on public.%I', tbl, tbl);
      execute format('drop policy if exists %I_delete_own on public.%I', tbl, tbl);

      execute format(
        'create policy %I_select_own on public.%I for select to authenticated using ((select auth.uid()) = user_id)',
        tbl, tbl
      );
      execute format(
        'create policy %I_insert_own on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)',
        tbl, tbl
      );
      execute format(
        'create policy %I_update_own on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',
        tbl, tbl
      );
      execute format(
        'create policy %I_delete_own on public.%I for delete to authenticated using ((select auth.uid()) = user_id)',
        tbl, tbl
      );
    end if;
  end loop;
end $$;

-- Ensure account deletions never fail with FK 23503
alter table public.assets drop constraint if exists assets_account_id_fkey;
alter table public.assets
  add constraint assets_account_id_fkey
  foreign key (account_id) references public.accounts(id) on delete set null;

alter table public.transactions drop constraint if exists transactions_account_id_fkey;
alter table public.transactions
  add constraint transactions_account_id_fkey
  foreign key (account_id) references public.accounts(id) on delete set null;

alter table public.transactions drop constraint if exists transactions_from_account_id_fkey;
alter table public.transactions
  add constraint transactions_from_account_id_fkey
  foreign key (from_account_id) references public.accounts(id) on delete set null;

alter table public.transactions drop constraint if exists transactions_to_account_id_fkey;
alter table public.transactions
  add constraint transactions_to_account_id_fkey
  foreign key (to_account_id) references public.accounts(id) on delete set null;

alter table public.recurring_payments drop constraint if exists recurring_payments_account_id_fkey;
alter table public.recurring_payments
  add constraint recurring_payments_account_id_fkey
  foreign key (account_id) references public.accounts(id) on delete set null;
