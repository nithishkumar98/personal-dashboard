-- Payment type per expense (UPI / credit card / net banking ...) and optional bank account a UPI id or debit card draws from.
alter table public.expenses add column if not exists payment_type text;
alter table public.payment_methods add column if not exists linked_id uuid references public.payment_methods(id) on delete set null;
