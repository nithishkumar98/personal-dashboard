-- Self transfers between your own accounts (bank to bank, bank to cash, ...).
create table if not exists public.account_transfers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  from_id uuid not null references public.payment_methods(id) on delete cascade,
  to_id uuid not null references public.payment_methods(id) on delete cascade,
  amount numeric not null check (amount > 0),
  transfer_date date not null default current_date,
  note text,
  created_at timestamptz not null default now(),
  check (from_id <> to_id)
);
create index if not exists account_transfers_user_idx on public.account_transfers (user_id);
alter table public.account_transfers enable row level security;
drop policy if exists "own rows" on public.account_transfers;
create policy "own rows" on public.account_transfers for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
