-- FinBoom Wealth Tracker — RLS & user_id default hardening (idempotent)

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
    'wealth_snapshots',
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
      -- Default user_id to current auth.uid() for safe inserts
      if exists (
        select 1
        from information_schema.columns
        where table_schema = 'public' and table_name = tbl and column_name = 'user_id'
      ) then
        execute format('alter table public.%I alter column user_id set default auth.uid()', tbl);
      end if;

      execute format('alter table public.%I enable row level security', tbl);
      execute format('revoke all on public.%I from anon', tbl);
      execute format('grant select, insert, update, delete on public.%I to authenticated', tbl);
      execute format('drop policy if exists %I_owner_policy on public.%I', tbl, tbl);
      execute format(
        'create policy %I_owner_policy on public.%I for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',
        tbl,
        tbl
      );
    end if;
  end loop;
end $$;
