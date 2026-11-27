-- Autism Therapy Platform — Supabase Postgres Schema
-- Run this script once in the Supabase Dashboard -> SQL Editor.
--
-- Security note:
-- If you only set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
-- keep RLS disabled on these tables during local development or add explicit RLS policies.
-- For production with RLS enabled, add SUPABASE_SERVICE_ROLE_KEY to your server env (.env.local).

create table if not exists public.videos (
  id text primary key,
  title text not null,
  description text not null default '',
  category text not null,
  subscription_type text,
  target_age text,
  therapy_goal text,
  faqs jsonb not null default '[]'::jsonb,
  file_name text not null,
  mime_type text not null,
  file_size bigint not null,
  duration double precision not null default 0,
  width integer not null default 0,
  height integer not null default 0,
  stored_file_name text not null,
  poster_data_url text,
  status text not null default 'ready',
  published boolean not null default false,
  scheduled_publish_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  analysis jsonb not null,
  chapters jsonb not null default '[]'::jsonb,
  scene_samples jsonb not null default '[]'::jsonb
);

create index if not exists idx_videos_published_created
  on public.videos (published, created_at desc);

create table if not exists public.platform_users (
  id text primary key,
  name text not null,
  email text unique not null,
  avatar_url text,
  role text not null,
  child_name text not null,
  child_age text not null,
  subscription_plan text not null default 'basic',
  status text not null default 'active',
  sessions_completed integer not null default 0,
  joined_at timestamptz not null default now()
);

create index if not exists idx_platform_users_joined
  on public.platform_users (joined_at desc);

create table if not exists public.practice_submissions (
  id text primary key,
  video_id text not null references public.videos(id) on delete cascade,
  video_title text not null,
  learner_name text not null,
  notes text not null default '',
  file_name text not null,
  mime_type text not null,
  file_size bigint not null,
  duration double precision not null default 0,
  stored_file_name text not null,
  poster_data_url text,
  overall_rating text not null,
  overall_score double precision not null,
  chapter_ratings jsonb not null default '[]'::jsonb,
  reviewed_by_admin boolean not null default false,
  admin_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_practice_submissions_video_created
  on public.practice_submissions (video_id, created_at desc);

create table if not exists public.subscription_plans (
  id text primary key,
  tier_label text not null,
  title text not null,
  description text not null,
  monthly_price numeric(10, 2) not null,
  annual_price numeric(10, 2) not null,
  popular boolean not null default false,
  cta_label text not null,
  benefits jsonb not null default '[]'::jsonb,
  max_therapies integer
);

-- Seed default subscription plans
insert into public.subscription_plans (
  id, tier_label, title, description, monthly_price, annual_price, popular, cta_label, benefits, max_therapies
) values
  (
    'basic',
    'Tier 01 · Starter',
    'Basic',
    'Essential guided therapy videos and step-by-step playback for families getting started at home.',
    19, 15, false, 'Enroll in Basic',
    '["Access to foundational therapy video library","Auto-synced Video Steps & chapter navigation","Standard AI Support text chat assistance","Single learner profile with session history"]'::jsonb,
    4
  ),
  (
    'intermediate',
    'Tier 02 · Popular',
    'Intermediate',
    'Interactive video practice, voice-enabled AI coaching, and step-level progress feedback.',
    39, 31, true, 'Enroll in Intermediate',
    '["Full library of structured therapy modules","AI Support with Voice & image-based Q&A","Practice recording with automated step ratings","Timestamped visual breakpoints & focus cues","Weekly progress summary for caregivers"]'::jsonb,
    null
  ),
  (
    'advance',
    'Tier 03 · Clinical',
    'Advance',
    'Deep skill comparison, unlimited practice uploads, and personalized therapy pacing insights.',
    69, 55, false, 'Enroll in Advance',
    '["Unlimited practice video submissions & scoring","Priority multimodal AI Support for photos & clips","Detailed chapter-by-chapter accuracy breakdowns","Up to 3 learner profiles under one family account","Therapist review notes & milestone tracking"]'::jsonb,
    null
  ),
  (
    'ultra',
    'Tier 04 · All-Access',
    'Ultra',
    'Complete clinical-grade suite with dedicated therapist collaboration and priority support.',
    119, 95, false, 'Enroll in Ultra',
    '["Everything in Advance with unlimited learner profiles","1-on-1 monthly clinician review & custom step plans","Custom therapy playlists tailored to child goals","Downloadable progress reports for schools & specialists","24/7 priority AI & specialist care concierge"]'::jsonb,
    null
  )
on conflict (id) do nothing;

-- Seed initial demo users
insert into public.platform_users (
  id, name, email, role, child_name, child_age, subscription_plan, status, sessions_completed, joined_at
) values
  ('usr-maya-01', 'Maya Patel', 'maya.patel@example.com', 'Parent / Caregiver', 'Aarav', '6 years', 'intermediate', 'active', 14, '2026-10-12T09:30:00.000Z'),
  ('usr-daniel-02', 'Daniel Brooks', 'd.brooks@example.com', 'Father / Caregiver', 'Liam', '5 years', 'basic', 'active', 6, '2026-10-28T14:15:00.000Z'),
  ('usr-priya-03', 'Priya Nair', 'priya.nair@example.com', 'Caregiver & Educator', 'Ananya', '8 years', 'advance', 'active', 27, '2026-09-18T11:00:00.000Z'),
  ('usr-elena-04', 'Elena Gomez', 'elena.gomez@example.com', 'Parent / Caregiver', 'Mateo', '7 years', 'ultra', 'active', 39, '2026-08-22T16:45:00.000Z')
on conflict (id) do nothing;

-- Grant table permissions to anon, authenticated, and service_role
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on table
  public.videos,
  public.platform_users,
  public.practice_submissions,
  public.subscription_plans
to anon, authenticated, service_role;

alter table public.videos disable row level security;
alter table public.platform_users disable row level security;
alter table public.practice_submissions disable row level security;
alter table public.subscription_plans disable row level security;

-- Create public Supabase Storage buckets for therapy videos, practice clips, and posters
insert into storage.buckets (id, name, public)
values
  ('videos', 'videos', true),
  ('practice-uploads', 'practice-uploads', true)
on conflict (id) do update set public = excluded.public;

drop policy if exists "Allow media bucket access" on storage.objects;
create policy "Allow media bucket access"
  on storage.objects
  for all
  to anon, authenticated, service_role
  using (bucket_id in ('videos', 'practice-uploads'))
  with check (bucket_id in ('videos', 'practice-uploads'));
