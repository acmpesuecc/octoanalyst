-- Run this in Supabase SQL editor
-- Tables
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique,
  full_name text,
  avatar_url text,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now()
);

create table if not exists public.contents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text,
  company text,
  summary jsonb,
  map jsonb,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now()
);

-- Row Level Security
alter table public.profiles enable row level security;
alter table public.contents enable row level security;

-- Policies
create policy if not exists "Profiles are viewable by owner" on public.profiles
  for select using ( auth.uid() = id );

create policy if not exists "Insert own profile" on public.profiles
  for insert with check ( auth.uid() = id );

create policy if not exists "Update own profile" on public.profiles
  for update using ( auth.uid() = id );

create policy if not exists "Users can CRUD their contents" on public.contents
  for all using ( auth.uid() = user_id ) with check ( auth.uid() = user_id );

-- Trigger to update updated_at
create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists contents_set_updated_at on public.contents;
create trigger contents_set_updated_at before update on public.contents
for each row execute function public.set_updated_at();
