-- Run once in a dedicated Supabase project. Require email confirmation for public signup.
create table if not exists public.fairway_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null check (revision > 0),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 1000000)
);
alter table public.fairway_profiles enable row level security;
revoke all on public.fairway_profiles from anon, authenticated;
grant select, insert, update on public.fairway_profiles to authenticated;
create policy "read own fairway profile" on public.fairway_profiles for select to authenticated using ((select auth.uid()) = user_id);
create policy "insert own fairway profile" on public.fairway_profiles for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "update own fairway profile" on public.fairway_profiles for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
