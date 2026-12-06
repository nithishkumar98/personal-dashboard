-- Time of day (HH:mm) an expense was made.
alter table public.expenses add column if not exists spent_time text check (spent_time is null or spent_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
