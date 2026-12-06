-- Accounts vs cards, colours, balances, configurable categories, auto-pays and their monthly confirmations.
alter table public.payment_methods drop constraint if exists payment_methods_kind_check;
alter table public.payment_methods add constraint payment_methods_kind_check
  check (kind in ('credit_card','debit_card','bank_account','upi','net_banking','wallet','cash','other'));
alter table public.payment_methods
  add column if not exists color text,
  add column if not exists balance numeric,
  add column if not exists balance_as_of date,
  add column if not exists credit_limit numeric;

create table if not exists public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  color text,
  position int not null default 0,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create table if not exists public.autopays (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  amount numeric not null check (amount > 0),
  day_of_month int not null check (day_of_month between 1 and 31),
  method_id uuid references public.payment_methods(id) on delete set null,
  category text,
  start_date date not null default current_date,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists autopays_user_idx on public.autopays (user_id);

create table if not exists public.autopay_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  autopay_id uuid not null references public.autopays(id) on delete cascade,
  due_date date not null,
  status text not null check (status in ('confirmed','skipped')),
  expense_id uuid,
  created_at timestamptz not null default now(),
  unique (autopay_id, due_date)
);
create index if not exists autopay_runs_user_idx on public.autopay_runs (user_id);

do $$ declare t text; begin
  foreach t in array array['expense_categories','autopays','autopay_runs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;
