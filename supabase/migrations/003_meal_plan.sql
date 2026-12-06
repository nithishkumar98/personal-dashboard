-- Weekly meal plan, daily tick boxes and weekly review. All per-user, protected by RLS.
create table if not exists public.meal_plan_items (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day        smallint not null check (day between 0 and 6),            -- 0 = Monday
  slot       text not null check (slot in ('breakfast','mid_morning','lunch','evening','dinner')),
  title      text not null,
  kcal       numeric(7,1) not null default 0,
  protein    numeric(6,1) not null default 0,
  image      text,                                                      -- key of a bundled food picture, e.g. 'mon-breakfast'
  created_at timestamptz not null default now(),
  unique (user_id, day, slot)
);

-- One row per ticked box: a meal ('meal:lunch') or a daily habit ('habit:walk') on a date.
create table if not exists public.plan_checks (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  check_date date not null,
  key        text not null,
  created_at timestamptz not null default now(),
  unique (user_id, check_date, key)
);
create index if not exists plan_checks_user_date_idx on public.plan_checks (user_id, check_date);

create table if not exists public.weekly_reviews (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  week_start  date not null,                                            -- Monday
  weight      numeric(6,2),
  waist       numeric(6,2),
  walking_min numeric(7,1),
  status      text check (status in ('on_track','partial','missed')),
  notes       text,
  created_at  timestamptz not null default now(),
  unique (user_id, week_start)
);

create table if not exists public.plan_settings (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null unique default auth.uid() references auth.users(id) on delete cascade,
  goals      text[] not null default '{}',
  created_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['meal_plan_items','plan_checks','weekly_reviews','plan_settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format(
      'create policy "own rows" on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;
