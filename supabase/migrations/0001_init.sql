-- Run this once in your Supabase project's SQL Editor (or via `supabase db push`
-- if you use the Supabase CLI). See ../../SUPABASE_SETUP.md for the full walkthrough.
--
-- Supabase's built-in `auth.users` table already stores every account created
-- via email/password or OAuth (Google/Facebook) sign-in/sign-up — nothing to
-- do there. These two tables add: (1) a queryable profile row per user, and
-- (2) a log of extractions run from the dashboard, so signing in produces
-- real rows in your database beyond the opaque `auth.users` table.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Users can read their own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can update their own profile"
  on public.profiles for update
  using (auth.uid() = id);

-- Auto-create a profile row whenever someone signs up (any provider).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create table if not exists public.extractions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  url text not null,
  node_count integer,
  created_at timestamptz not null default now()
);

alter table public.extractions enable row level security;

create policy "Users can read their own extractions"
  on public.extractions for select
  using (auth.uid() = user_id);

create policy "Users can insert their own extractions"
  on public.extractions for insert
  with check (auth.uid() = user_id);

create index if not exists extractions_user_id_created_at_idx
  on public.extractions (user_id, created_at desc);
