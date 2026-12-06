-- Configurable payment methods (cards, UPI, bank accounts...). Only the LAST 4 digits are ever stored.
create table if not exists public.payment_methods (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind       text not null default 'credit_card' check (kind in ('credit_card','debit_card','upi','net_banking','wallet','cash','other')),
  alias      text not null,
  bank_name  text,
  card_name  text,
  last4      text check (last4 is null or last4 ~ '^[0-9]{4}$'),
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists payment_methods_user_idx on public.payment_methods (user_id);

alter table public.expenses
  add column if not exists payment_method_id uuid references public.payment_methods(id) on delete set null;
create index if not exists expenses_pm_idx on public.expenses (payment_method_id);

alter table public.payment_methods enable row level security;
drop policy if exists "own rows" on public.payment_methods;
create policy "own rows" on public.payment_methods for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
