-- Life Dashboard schema
-- Run this in Supabase SQL Editor (or `supabase db push`).
-- Every table is per-user and protected by Row Level Security.

create extension if not exists "pgcrypto";

-- ───────────────────────── GOALS ─────────────────────────
-- One table drives yearly / monthly / weekly goals for every module.
create table if not exists public.goals (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title         text not null,
  domain        text not null check (domain in ('expense','task','debt','diet','health','custom')),
  period        text not null check (period in ('year','month','week')),
  period_start  date not null,                 -- 1st Jan / 1st of month / Monday
  metric        text not null,                 -- see src/lib/goals.ts for the list
  direction     text not null default 'at_least' check (direction in ('at_least','at_most')),
  target        numeric not null,
  current_manual numeric,                      -- only for metric = 'manual'
  category      text,                          -- optional filter, e.g. expense category
  unit          text,
  notes         text,
  created_at    timestamptz not null default now()
);
create index if not exists goals_user_period_idx on public.goals (user_id, period, period_start);

-- ───────────────────────── EXPENSES ─────────────────────────
create table if not exists public.expenses (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  spent_on       date not null default current_date,
  amount         numeric(12,2) not null check (amount >= 0),
  category       text not null,
  payment_method text,
  note           text,
  created_at     timestamptz not null default now()
);
create index if not exists expenses_user_date_idx on public.expenses (user_id, spent_on desc);

-- ───────────────────────── KANBAN TASKS ─────────────────────────
create table if not exists public.tasks (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title        text not null,
  description  text,
  status       text not null default 'todo' check (status in ('backlog','todo','in_progress','review','done')),
  priority     text not null default 'medium' check (priority in ('low','medium','high','urgent')),
  due_date     date,
  tags         text[] not null default '{}',
  goal_id      uuid references public.goals(id) on delete set null,
  position     double precision not null default 0,
  completed_at timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists tasks_user_status_idx on public.tasks (user_id, status, position);
create index if not exists tasks_goal_idx on public.tasks (goal_id);

-- Stamp completed_at automatically when a task enters / leaves "done"
create or replace function public.tasks_set_completed_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'done' and (tg_op = 'INSERT' or old.status is distinct from 'done') then
    new.completed_at := now();
  elsif new.status <> 'done' then
    new.completed_at := null;
  end if;
  return new;
end $$;
drop trigger if exists trg_tasks_completed on public.tasks;
create trigger trg_tasks_completed before insert or update of status on public.tasks
  for each row execute function public.tasks_set_completed_at();

-- ───────────────────────── DEBT ─────────────────────────
-- direction = 'borrowed' (you owe them) or 'lent' (they owe you)
create table if not exists public.loans (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  direction      text not null default 'borrowed' check (direction in ('borrowed','lent')),
  party          text not null,                  -- person / bank name
  principal      numeric(14,2) not null check (principal >= 0),
  interest_rate  numeric(6,3) not null default 0, -- annual %
  start_date     date not null default current_date,
  due_date       date,
  emi            numeric(12,2),                  -- planned monthly payment (optional)
  status         text not null default 'active' check (status in ('active','closed')),
  notes          text,
  created_at     timestamptz not null default now()
);

create table if not exists public.loan_transactions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  loan_id    uuid not null references public.loans(id) on delete cascade,
  txn_date   date not null default current_date,
  amount     numeric(14,2) not null check (amount > 0),
  kind       text not null default 'payment' check (kind in ('payment','topup')),
  note       text,
  created_at timestamptz not null default now()
);
create index if not exists loan_txn_idx on public.loan_transactions (user_id, loan_id, txn_date desc);
create index if not exists loan_txn_loan_idx on public.loan_transactions (loan_id);

-- ───────────────────────── DIET ─────────────────────────
create table if not exists public.meals (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  eaten_on   date not null default current_date,
  meal_type  text not null default 'lunch' check (meal_type in ('breakfast','lunch','dinner','snack')),
  food       text not null,
  quantity   text,
  calories   numeric(8,1) not null default 0,
  protein    numeric(8,1) not null default 0,
  carbs      numeric(8,1) not null default 0,
  fat        numeric(8,1) not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists meals_user_date_idx on public.meals (user_id, eaten_on desc);

-- ───────────────────────── HEALTH (one row per day) ─────────────────────────
create table if not exists public.health_logs (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  log_date        date not null default current_date,
  weight          numeric(6,2),
  sleep_hours     numeric(4,2),
  steps           integer,
  workout_minutes integer,
  water_liters    numeric(4,2),
  resting_hr      integer,
  bp_sys          integer,
  bp_dia          integer,
  mood            smallint check (mood between 1 and 5),
  notes           text,
  created_at      timestamptz not null default now(),
  unique (user_id, log_date)
);

-- ───────────────────────── ROW LEVEL SECURITY ─────────────────────────
do $$
declare t text;
begin
  foreach t in array array['goals','expenses','tasks','loans','loan_transactions','meals','health_logs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format(
      'create policy "own rows" on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t);
  end loop;
end $$;
