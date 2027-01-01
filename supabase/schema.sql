-- Lumen Point v2 Schema (Supabase Free Tier)
-- Run this in your Supabase SQL Editor when ready to sync to cloud.

create table if not exists public.creator_channels (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  channel_id text not null,
  channel_title text not null,
  created_at timestamptz default now() not null,
  unique(user_id, channel_id)
);

create table if not exists public.study_packs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  channel_id text,
  video_id text not null,
  title text not null,
  author text,
  thumbnail text,
  transcript text,
  pack_json jsonb not null,
  is_published boolean default true not null,
  created_at timestamptz default now() not null
);

alter table public.creator_channels enable row level security;
alter table public.study_packs enable row level security;

-- Creator Channels Policies
create policy "Public can view creator channels"
  on public.creator_channels for select
  using (true);

create policy "Authenticated users can insert their own channels"
  on public.creator_channels for insert
  with check (auth.uid() = user_id);

create policy "Owners can update their own channels"
  on public.creator_channels for update
  using (auth.uid() = user_id);

create policy "Owners can delete their own channels"
  on public.creator_channels for delete
  using (auth.uid() = user_id);

-- Study Packs Policies
create policy "Public can view published study packs"
  on public.study_packs for select
  using (is_published = true or auth.uid() = user_id);

create policy "Authenticated users can insert study packs"
  on public.study_packs for insert
  with check (auth.uid() = user_id);

create policy "Owners can update their study packs"
  on public.study_packs for update
  using (auth.uid() = user_id);

create policy "Owners can delete their study packs"
  on public.study_packs for delete
  using (auth.uid() = user_id);

-- Ensure PostgREST roles can access the tables (RLS still enforces row-level policies)
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on public.creator_channels to anon, authenticated, service_role;
grant select, insert, update, delete on public.study_packs to anon, authenticated, service_role;
