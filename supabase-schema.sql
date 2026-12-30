-- Run once in Supabase SQL Editor for this project.
create table if not exists public.pool_data (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.pool_data enable row level security;
drop policy if exists "Users can read own Pool data" on public.pool_data;
drop policy if exists "Users can insert own Pool data" on public.pool_data;
drop policy if exists "Users can update own Pool data" on public.pool_data;
create policy "Users can read own Pool data" on public.pool_data for select to authenticated using (auth.uid() = user_id);
create policy "Users can insert own Pool data" on public.pool_data for insert to authenticated with check (auth.uid() = user_id);
create policy "Users can update own Pool data" on public.pool_data for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
