export const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT,
  role TEXT NOT NULL CHECK (role IN ('parent', 'therapist', 'content_manager', 'admin', 'super_admin')),
  email_verified INTEGER NOT NULL DEFAULT 0,
  verification_code TEXT,
  terms_accepted_at TEXT,
  privacy_accepted_at TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS parent_profiles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  state_territory TEXT NOT NULL DEFAULT 'NSW',
  postcode TEXT,
  ndis_participant_number TEXT,
  preferred_contact TEXT NOT NULL DEFAULT 'email',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS child_profiles (
  id TEXT PRIMARY KEY,
  parent_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  first_name TEXT NOT NULL,
  age_years INTEGER NOT NULL,
  relationship TEXT NOT NULL DEFAULT 'Parent / Legal Guardian',
  communication_style TEXT NOT NULL,
  sensory_preferences TEXT NOT NULL,
  support_goals TEXT NOT NULL,
  assent_status TEXT NOT NULL DEFAULT 'parent_assisted_assent' CHECK (assent_status IN (
    'explained_and_assented',
    'parent_assisted_assent',
    'too_young_guardian_only'
  )),
  assent_notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS guardian_consents (
  id TEXT PRIMARY KEY,
  child_id TEXT NOT NULL REFERENCES child_profiles(id) ON DELETE CASCADE,
  parent_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  consent_type TEXT NOT NULL CHECK (consent_type IN (
    'therapy_services',
    'ai_processing',
    'voice_interactions',
    'camera_access',
    'recording_storage',
    'data_sharing'
  )),
  granted INTEGER NOT NULL CHECK (granted IN (0, 1)),
  version TEXT NOT NULL DEFAULT 'v1.2-AU-APP',
  granted_at TEXT,
  withdrawn_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(child_id, consent_type)
);

CREATE TABLE IF NOT EXISTS therapists (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  ahpra_registration TEXT NOT NULL,
  specialty TEXT NOT NULL,
  bio TEXT NOT NULL,
  state_territory TEXT NOT NULL DEFAULT 'VIC',
  availability_summary TEXT NOT NULL DEFAULT 'Mon–Fri 9:00am–5:00pm AEST',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS therapist_assignments (
  id TEXT PRIMARY KEY,
  therapist_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  child_id TEXT NOT NULL REFERENCES child_profiles(id) ON DELETE CASCADE,
  assigned_by TEXT REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  assigned_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(therapist_user_id, child_id)
);

CREATE TABLE IF NOT EXISTS subscription_plans (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  price_aud_cents INTEGER NOT NULL,
  billing_interval TEXT NOT NULL DEFAULT 'month',
  features_json TEXT NOT NULL,
  includes_live_sessions INTEGER NOT NULL DEFAULT 0,
  includes_ai_assistant INTEGER NOT NULL DEFAULT 1,
  includes_practice_review INTEGER NOT NULL DEFAULT 0,
  max_children INTEGER NOT NULL DEFAULT 1,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL REFERENCES subscription_plans(id),
  status TEXT NOT NULL CHECK (status IN ('pending', 'active', 'past_due', 'cancelled')),
  cancel_at_period_end INTEGER NOT NULL DEFAULT 0,
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT,
  current_period_start TEXT,
  current_period_end TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  subscription_id TEXT NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_aud_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'AUD',
  status TEXT NOT NULL CHECK (status IN ('pending', 'succeeded', 'failed', 'refunded')),
  stripe_event_id TEXT,
  invoice_number TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS therapy_categories (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS therapy_videos (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  target_audience TEXT NOT NULL,
  plan_tier_required TEXT NOT NULL DEFAULT 'foundation',
  duration_seconds INTEGER NOT NULL,
  mux_asset_id TEXT NOT NULL,
  playback_key TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  transcript TEXT NOT NULL DEFAULT '',
  chapters_json TEXT NOT NULL DEFAULT '[]',
  faqs_json TEXT NOT NULL DEFAULT '[]',
  clinical_status TEXT NOT NULL DEFAULT 'draft' CHECK (clinical_status IN ('draft', 'prepared', 'pending_review', 'approved', 'rejected')),
  uploaded_by TEXT REFERENCES users(id),
  approved_by TEXT REFERENCES users(id),
  approved_at TEXT,
  clinical_notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS video_knowledge (
  id TEXT PRIMARY KEY,
  video_id TEXT NOT NULL REFERENCES therapy_videos(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL,
  start_sec INTEGER NOT NULL,
  end_sec INTEGER NOT NULL,
  content TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('transcript', 'faq', 'programme_guide')),
  indexed_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS therapy_programmes (
  id TEXT PRIMARY KEY,
  child_id TEXT NOT NULL REFERENCES child_profiles(id) ON DELETE CASCADE,
  therapist_user_id TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  goal_area TEXT NOT NULL,
  description TEXT NOT NULL,
  video_ids_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'paused')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS video_completions (
  id TEXT PRIMARY KEY,
  child_id TEXT NOT NULL REFERENCES child_profiles(id) ON DELETE CASCADE,
  video_id TEXT NOT NULL REFERENCES therapy_videos(id) ON DELETE CASCADE,
  watched_seconds INTEGER NOT NULL DEFAULT 0,
  completed INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(child_id, video_id)
);

CREATE TABLE IF NOT EXISTS practice_recordings (
  id TEXT PRIMARY KEY,
  child_id TEXT NOT NULL REFERENCES child_profiles(id) ON DELETE CASCADE,
  parent_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  video_id TEXT REFERENCES therapy_videos(id),
  mode TEXT NOT NULL CHECK (mode IN ('live_supported', 'record_and_review')),
  activity_name TEXT NOT NULL,
  observable_action TEXT NOT NULL,
  prompt_type TEXT NOT NULL CHECK (prompt_type IN ('verbal', 'visual', 'gesture')),
  success_criteria TEXT NOT NULL,
  storage_key TEXT,
  mime_type TEXT,
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  parent_notes TEXT,
  retention_expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS practice_analysis (
  id TEXT PRIMARY KEY,
  recording_id TEXT NOT NULL UNIQUE REFERENCES practice_recordings(id) ON DELETE CASCADE,
  ai_result TEXT NOT NULL CHECK (ai_result IN ('Observed', 'Not observed', 'Unclear', 'Unable to assess confidently')),
  observation_summary TEXT NOT NULL,
  flagged_for_therapist INTEGER NOT NULL DEFAULT 0,
  confidence_note TEXT NOT NULL,
  processed_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS therapist_reviews (
  id TEXT PRIMARY KEY,
  recording_id TEXT NOT NULL UNIQUE REFERENCES practice_recordings(id) ON DELETE CASCADE,
  therapist_user_id TEXT REFERENCES users(id),
  review_status TEXT NOT NULL DEFAULT 'Pending' CHECK (review_status IN ('Pending', 'Reviewed', 'Feedback Released')),
  clinical_feedback TEXT,
  next_step_recommendation TEXT,
  reviewed_at TEXT,
  released_at TEXT
);

CREATE TABLE IF NOT EXISTS live_sessions (
  id TEXT PRIMARY KEY,
  child_id TEXT NOT NULL REFERENCES child_profiles(id) ON DELETE CASCADE,
  therapist_user_id TEXT NOT NULL REFERENCES users(id),
  parent_user_id TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  scheduled_at TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 45,
  livekit_room_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'in_progress', 'completed', 'cancelled')),
  attendance_status TEXT NOT NULL DEFAULT 'pending' CHECK (attendance_status IN ('pending', 'attended', 'missed')),
  session_notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ai_conversations (
  id TEXT PRIMARY KEY,
  child_id TEXT NOT NULL REFERENCES child_profiles(id) ON DELETE CASCADE,
  parent_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  video_id TEXT REFERENCES therapy_videos(id),
  video_timestamp_sec INTEGER NOT NULL DEFAULT 0,
  input_mode TEXT NOT NULL CHECK (input_mode IN ('text', 'voice')),
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  grounded_chunk_ids_json TEXT NOT NULL DEFAULT '[]',
  escalated INTEGER NOT NULL DEFAULT 0,
  safety_reason TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ai_escalations (
  id TEXT PRIMARY KEY,
  conversation_id TEXT REFERENCES ai_conversations(id) ON DELETE SET NULL,
  child_id TEXT NOT NULL REFERENCES child_profiles(id) ON DELETE CASCADE,
  therapist_user_id TEXT REFERENCES users(id),
  parent_user_id TEXT NOT NULL REFERENCES users(id),
  video_id TEXT REFERENCES therapy_videos(id),
  video_timestamp_sec INTEGER NOT NULL DEFAULT 0,
  question TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  therapist_response TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  resolved_at TEXT
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  link_href TEXT,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS contact_enquiries (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  state_territory TEXT NOT NULL DEFAULT 'VIC',
  topic TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT,
  actor_role TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  ip_address TEXT DEFAULT '127.0.0.1',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS platform_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`;
