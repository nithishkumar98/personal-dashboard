-- Money added to a bank account or cash in hand (salary, ATM withdrawal, gift ...).
create table if not exists public.account_topups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  method_id uuid not null references public.payment_methods(id) on delete cascade,
  amount numeric not null check (amount > 0),
  added_on date not null default current_date,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists account_topups_user_idx on public.account_topups (user_id);
create index if not exists account_topups_method_idx on public.account_topups (method_id);
alter table public.account_topups enable row level security;
drop policy if exists "own rows" on public.account_topups;
create policy "own rows" on public.account_topups for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
