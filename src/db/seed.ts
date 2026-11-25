import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { executeSql, queryOne, withTransaction } from './client';
import { indexApprovedVideoKnowledge } from '@/lib/knowledge-index';
import type { ConsentType } from '@/lib/types';

const globalForSeed = globalThis as unknown as {
  __seedPromise?: Promise<void>;
  __seedDone?: boolean;
};

export async function ensureSeeded(): Promise<void> {
  if (globalForSeed.__seedDone) return;
  const existing = queryOne<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM users`);
  if (existing && existing.cnt > 0) {
    globalForSeed.__seedDone = true;
    return;
  }
  if (!globalForSeed.__seedPromise) {
    globalForSeed.__seedPromise = runSeed().then(() => {
      globalForSeed.__seedDone = true;
    });
  }
  await globalForSeed.__seedPromise;
}

export async function runSeed() {
  const existing = queryOne<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM users`);
  if (existing && existing.cnt > 0) return;

  const passwordHash = await bcrypt.hash('DemoPass123!', 10);

  const superAdminId = 'usr-superadmin-01';
  const adminId = 'usr-admin-01';
  const contentMgrId = 'usr-content-01';
  const therapistId = 'usr-therapist-01';
  const therapist2Id = 'usr-therapist-02';
  const parentId = 'usr-parent-01';
  const childId = 'chd-leo-01';

  const planStarterId = 'plan-foundation';
  const planGuidedId = 'plan-guided';
  const planComprehensiveId = 'plan-comprehensive';

  const vid1Id = 'vid-joint-attention';
  const vid2Id = 'vid-picture-cards';
  const vid3Id = 'vid-sensory-calm';
  const vid4PendingId = 'vid-mealtime-pending';

  withTransaction(() => {
    // Users covering all PDF Page 7 roles
    executeSql(
      `INSERT INTO users (id, email, password_hash, full_name, phone, role, email_verified, terms_accepted_at, privacy_accepted_at)
       VALUES (?, ?, ?, ?, ?, 'super_admin', 1, datetime('now', '-30 days'), datetime('now', '-30 days'))`,
      superAdminId,
      'superadmin@kinderpath.com.au',
      passwordHash,
      'Dr. Elena Vance (Clinical Director)',
      '+61 400 000 111'
    );
    executeSql(
      `INSERT INTO users (id, email, password_hash, full_name, phone, role, email_verified, terms_accepted_at, privacy_accepted_at)
       VALUES (?, ?, ?, ?, ?, 'admin', 1, datetime('now', '-30 days'), datetime('now', '-30 days'))`,
      adminId,
      'admin@kinderpath.com.au',
      passwordHash,
      "Liam O'Connor",
      '+61 400 111 222'
    );
    executeSql(
      `INSERT INTO users (id, email, password_hash, full_name, phone, role, email_verified, terms_accepted_at, privacy_accepted_at)
       VALUES (?, ?, ?, ?, ?, 'content_manager', 1, datetime('now', '-28 days'), datetime('now', '-28 days'))`,
      contentMgrId,
      'content@kinderpath.com.au',
      passwordHash,
      'Hannah Reid (Content Manager)',
      '+61 400 222 333'
    );
    executeSql(
      `INSERT INTO users (id, email, password_hash, full_name, phone, role, email_verified, terms_accepted_at, privacy_accepted_at)
       VALUES (?, ?, ?, ?, ?, 'therapist', 1, datetime('now', '-30 days'), datetime('now', '-30 days'))`,
      therapistId,
      'therapist@kinderpath.com.au',
      passwordHash,
      'Dr. Claire Bennett',
      '+61 400 333 444'
    );
    executeSql(
      `INSERT INTO users (id, email, password_hash, full_name, phone, role, email_verified, terms_accepted_at, privacy_accepted_at)
       VALUES (?, ?, ?, ?, ?, 'therapist', 1, datetime('now', '-25 days'), datetime('now', '-25 days'))`,
      therapist2Id,
      'marcus.chen@kinderpath.com.au',
      passwordHash,
      'Marcus Chen (Speech Pathologist)',
      '+61 400 555 666'
    );
    executeSql(
      `INSERT INTO users (id, email, password_hash, full_name, phone, role, email_verified, terms_accepted_at, privacy_accepted_at)
       VALUES (?, ?, ?, ?, ?, 'parent', 1, datetime('now', '-14 days'), datetime('now', '-14 days'))`,
      parentId,
      'parent@example.com.au',
      passwordHash,
      'Sarah Mitchell',
      '+61 412 889 901'
    );

    // Therapist profiles with availability
    executeSql(
      `INSERT INTO therapists (id, user_id, ahpra_registration, specialty, bio, state_territory, availability_summary)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      'thp-01',
      therapistId,
      'OCC0002481921',
      'Early Intervention Occupational Therapy & ESDM',
      '12 years supporting neurodivergent children and families across Victoria and Australia via telehealth.',
      'VIC',
      'Mon, Wed, Thu 9:00am–5:30pm AEST'
    );
    executeSql(
      `INSERT INTO therapists (id, user_id, ahpra_registration, specialty, bio, state_territory, availability_summary)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      'thp-02',
      therapist2Id,
      'SPA-3109482',
      'Paediatric Speech Pathology & AAC Visual Supports',
      'Specialist in functional communication, visual schedules, and parent-mediated home routines.',
      'NSW',
      'Tue, Thu, Fri 8:30am–4:30pm AEST'
    );

    // Parent profile
    executeSql(
      `INSERT INTO parent_profiles (id, user_id, state_territory, postcode, ndis_participant_number, preferred_contact)
       VALUES (?, ?, 'VIC', '3000', '430918274', 'email')`,
      'par-01',
      parentId
    );

    // Child profile with child assent status (PDF Page 10)
    executeSql(
      `INSERT INTO child_profiles (id, parent_user_id, first_name, age_years, relationship, communication_style, sensory_preferences, support_goals, assent_status, assent_notes)
       VALUES (?, ?, 'Leo', 5, 'Mother / Legal Guardian', 'Emerging single words & picture exchange cards', 'Prefers soft lighting, quiet verbal pacing, and tactile fidgets', 'Joint attention, functional requesting with visual cards, calm transitions', 'parent_assisted_assent', 'Explained with visual First-Then board; Leo enjoys bubble breaks during sessions.')`,
      childId,
      parentId
    );

    // Granular Consents
    const consents: ConsentType[] = [
      'therapy_services',
      'ai_processing',
      'voice_interactions',
      'camera_access',
      'recording_storage',
      'data_sharing',
    ];
    for (const c of consents) {
      executeSql(
        `INSERT INTO guardian_consents (id, child_id, parent_user_id, consent_type, granted, version, granted_at)
         VALUES (?, ?, ?, ?, 1, 'v1.2-AU-APP', datetime('now', '-14 days'))`,
        crypto.randomUUID(),
        childId,
        parentId,
        c
      );
    }

    // Therapist assignment
    executeSql(
      `INSERT INTO therapist_assignments (id, therapist_user_id, child_id, assigned_by, status)
       VALUES (?, ?, ?, ?, 'active')`,
      'asg-01',
      therapistId,
      childId,
      adminId
    );

    // Subscription Plans (AUD)
    executeSql(
      `INSERT INTO subscription_plans (id, code, name, description, price_aud_cents, billing_interval, features_json, includes_live_sessions, includes_ai_assistant, includes_practice_review, max_children)
       VALUES (?, 'foundation', 'Foundation Library', 'Therapist-approved video library, structured home pathways, and grounded text AI support.', 4900, 'month', ?, 0, 1, 0, 1)`,
      planStarterId,
      JSON.stringify([
        'Unlimited approved therapy videos',
        'Structured child progress tracking',
        'Grounded AI Text Assistant',
        'APP-compliant consent controls',
      ])
    );
    executeSql(
      `INSERT INTO subscription_plans (id, code, name, description, price_aud_cents, billing_interval, features_json, includes_live_sessions, includes_ai_assistant, includes_practice_review, max_children)
       VALUES (?, 'guided', 'Guided Care (NDIS-Ready)', 'Full therapy library, voice & text AI assistant, live therapist telehealth sessions, and practice reviews.', 11900, 'month', ?, 1, 1, 1, 2)`,
      planGuidedId,
      JSON.stringify([
        'Everything in Foundation',
        'Voice & Text AI Assistant with therapist escalation',
        '2x Monthly LiveKit telehealth therapy sessions',
        'Home-practice recording & therapist rubric feedback',
        'Itemised AUD invoices for NDIS Self/Plan-Managed',
      ])
    );
    executeSql(
      `INSERT INTO subscription_plans (id, code, name, description, price_aud_cents, billing_interval, features_json, includes_live_sessions, includes_ai_assistant, includes_practice_review, max_children)
       VALUES (?, 'comprehensive', 'Comprehensive Family', 'Weekly telehealth check-ins, priority practice reviews, and up to 4 child profiles.', 22900, 'month', ?, 1, 1, 1, 4)`,
      planComprehensiveId,
      JSON.stringify([
        'Everything in Guided Care',
        'Weekly LiveKit therapy & coaching sessions',
        '24-hour therapist practice review SLA',
        'Up to 4 linked child profiles',
      ])
    );

    // Active subscription & payment
    const subId = 'sub-demo-01';
    executeSql(
      `INSERT INTO subscriptions (id, user_id, plan_id, status, stripe_customer_id, stripe_subscription_id, current_period_start, current_period_end)
       VALUES (?, ?, ?, 'active', 'cus_au_demo01', 'sub_au_demo01', datetime('now', '-10 days'), datetime('now', '+20 days'))`,
      subId,
      parentId,
      planGuidedId
    );
    executeSql(
      `INSERT INTO payments (id, subscription_id, user_id, amount_aud_cents, currency, status, stripe_event_id, invoice_number)
       VALUES (?, ?, ?, 11900, 'AUD', 'succeeded', 'evt_au_seed_001', 'KP-AU-2026-0001')`,
      'pay-demo-01',
      subId,
      parentId
    );

    // Therapy Categories (PDF Page 8)
    executeSql(
      `INSERT INTO therapy_categories (id, slug, name, description) VALUES
       ('cat-social', 'social-communication', 'Social Communication', 'Joint attention, turn-taking, and shared play connection.'),
       ('cat-functional', 'functional-communication', 'Functional Communication', 'PECS/visual cards, choice making, and clear prompt hierarchies.'),
       ('cat-sensory', 'sensory-regulation', 'Sensory Regulation', 'Predictable First-Then visuals and calm environmental pacing.'),
       ('cat-daily', 'daily-living', 'Daily Living Skills', 'Mealtimes, dressing, and everyday household routines.')`
    );

    // Therapy Videos
    const v1Chapters = [
      { timeSec: 0, title: 'Getting at Eye Level', summary: 'Sitting comfortably opposite your child with motivating toys near your face.' },
      { timeSec: 55, title: 'Wait & Offer Visual Choice', summary: 'Hold two preferred items at eye level and pause for 5 seconds before prompting.' },
      { timeSec: 120, title: 'Respond Immediately to Any Gaze or Point', summary: 'Celebrate shared attention right away by naming the item and handing it over.' },
    ];
    const v1Faqs = [
      {
        question: 'How long should I wait after holding up the two toys?',
        answer: 'Count five slow seconds silently before giving a gentle verbal or gestural prompt. Many children need extra processing time.',
      },
      {
        question: 'What counts as success in joint attention practice?',
        answer: 'Any brief look between the toy and your eyes, a reach, or a vocalisation counts—reward it immediately with warm connection.',
      },
    ];
    const v1Transcript = [
      '[0:00] Getting at eye level helps your child see your facial expressions without straining. Choose two motivating toys such as bubbles and a spinning top.',
      '[0:55] Hold both toys slightly to the side of your face so looking at the toy naturally brings your eyes into view. Give one calm cue: "Bubbles or spinner?" and wait five seconds.',
      '[1:20] The moment your child glances toward your eyes or points, respond immediately: "Yes, bubbles!" and blow bubbles right away so communication feels rewarding.',
    ].join('\n');

    executeSql(
      `INSERT INTO therapy_videos (id, title, category, target_audience, plan_tier_required, duration_seconds, mux_asset_id, playback_key, summary, transcript, chapters_json, faqs_json, clinical_status, uploaded_by, approved_by, approved_at, clinical_notes)
       VALUES (?, 'Building Joint Attention Through Play', 'Social Communication', 'Parents of children aged 2–6', 'foundation', 185, 'mux_asset_ja_01', 'demo-joint-attention', ?, ?, ?, ?, 'approved', ?, ?, datetime('now', '-12 days'), 'Clinically reviewed: aligns with ESDM naturalistic play principles.')`,
      vid1Id,
      'Practical parent-led techniques to invite shared eye gaze and pointing during everyday play without pressure.',
      v1Transcript,
      JSON.stringify(v1Chapters),
      JSON.stringify(v1Faqs),
      contentMgrId,
      therapistId
    );

    const v2Chapters = [
      { timeSec: 0, title: 'Preparing Two Clear Picture Cards', summary: 'Use high-contrast real photos or simple symbols on a calm tabletop.' },
      { timeSec: 65, title: 'Verbal Cue + 5-Second Wait', summary: 'Give one short verbal prompt ("Find apple") and keep hands still while waiting.' },
      { timeSec: 130, title: 'Gentle Gestural Fade', summary: 'If needed, lightly point near the target card, then reinforce immediately upon selection.' },
    ];
    const v2Faqs = [
      {
        question: 'How many picture cards should I place on the table at first?',
        answer: 'Start with an array of two contrasting cards (e.g., preferred snack vs neutral item) before expanding to three or four.',
      },
      {
        question: 'What if my child selects the wrong picture card?',
        answer: 'Stay calm and neutral—gently guide their hand or tap the matching card once, say the word clearly, and reset for the next turn.',
      },
    ];
    const v2Transcript = [
      '[0:00] Picture card matching supports receptive vocabulary and choice-making. Place two clear picture cards about 20 centimetres apart on a plain surface.',
      '[0:65] Give one concise verbal cue such as "Touch apple" and wait five seconds without repeating the instruction.',
      '[1:30] If your child pauses past five seconds, use a gentle gestural prompt by tapping near the apple card. Praise immediately when they select or touch the card.',
    ].join('\n');

    executeSql(
      `INSERT INTO therapy_videos (id, title, category, target_audience, plan_tier_required, duration_seconds, mux_asset_id, playback_key, summary, transcript, chapters_json, faqs_json, clinical_status, uploaded_by, approved_by, approved_at, clinical_notes)
       VALUES (?, 'Matching Picture Cards at Home', 'Functional Communication', 'Parents of emerging communicators', 'foundation', 195, 'mux_asset_pc_02', 'demo-picture-cards', ?, ?, ?, ?, 'approved', ?, ?, datetime('now', '-10 days'), 'Approved for home-practice rubric "Matching Picture Cards".')`,
      vid2Id,
      'Step-by-step guide to running low-stress picture card matching with clear prompt hierarchy (verbal to gesture).',
      v2Transcript,
      JSON.stringify(v2Chapters),
      JSON.stringify(v2Faqs),
      contentMgrId,
      therapistId
    );

    const v3Chapters = [
      { timeSec: 0, title: 'Spotting Early Sensory Signals', summary: 'Recognising pacing, ear-covering, or visual fatigue before overwhelm escalates.' },
      { timeSec: 50, title: 'Visual Countdown & First-Then Board', summary: 'Using predictable two-step visual boards to ease transitions between preferred and everyday tasks.' },
    ];
    const v3Faqs = [
      {
        question: 'When should I introduce a First-Then visual board?',
        answer: 'Introduce First-Then cards during calm routines first so your child associates the board with predictable, positive outcomes.',
      },
    ];
    const v3Transcript = [
      '[0:00] Smooth transitions start with noticing early sensory cues like covering ears or turning away from bright light. Lower background noise before giving directions.',
      '[0:50] Show a simple First-Then board: "First shoes, Then park." Keep language brief and give a calm two-minute visual timer before ending preferred play.',
    ].join('\n');

    executeSql(
      `INSERT INTO therapy_videos (id, title, category, target_audience, plan_tier_required, duration_seconds, mux_asset_id, playback_key, summary, transcript, chapters_json, faqs_json, clinical_status, uploaded_by, approved_by, approved_at, clinical_notes)
       VALUES (?, 'Calm Transitions & First-Then Visuals', 'Sensory Regulation', 'All families & carers', 'foundation', 140, 'mux_asset_st_03', 'demo-sensory-calm', ?, ?, ?, ?, 'approved', ?, ?, datetime('now', '-8 days'), 'Approved sensory regulation module.')`,
      vid3Id,
      'Using predictable First-Then visuals and sensory pacing to reduce transition stress at home.',
      v3Transcript,
      JSON.stringify(v3Chapters),
      JSON.stringify(v3Faqs),
      therapistId,
      therapistId
    );

    const v4Chapters = [
      { timeSec: 0, title: 'Predictable Mealtime Seating', summary: 'Footrest stability and sensory-safe plate spacing.' },
      { timeSec: 60, title: 'No-Pressure Food Exploration', summary: 'Looking, touching, and smelling without forcing bites.' },
    ];
    const v4Faqs = [
      {
        question: 'Should I ask my child to take "just one bite"?',
        answer: 'Draft note: Avoid pressuring bites; allow gradual sensory familiarity at the child pace.',
      },
    ];
    executeSql(
      `INSERT INTO therapy_videos (id, title, category, target_audience, plan_tier_required, duration_seconds, mux_asset_id, playback_key, summary, transcript, chapters_json, faqs_json, clinical_status, uploaded_by)
       VALUES (?, 'Positive Mealtime Routines (Draft)', 'Daily Living Skills', 'Parents of selective eaters', 'guided', 160, 'mux_asset_mt_04', 'demo-mealtime', ?, ?, ?, ?, 'pending_review', ?)`,
      vid4PendingId,
      'Auto-prepared draft uploaded by Content Manager covering sensory-friendly mealtime seating and low-pressure food exploration.',
      '[0:00] Ensure feet are supported on a footrest so core posture feels secure.\n[1:00] Keep one familiar safe food alongside any new item in a separate compartment.',
      JSON.stringify(v4Chapters),
      JSON.stringify(v4Faqs),
      contentMgrId
    );

    // Therapy programme
    executeSql(
      `INSERT INTO therapy_programmes (id, child_id, therapist_user_id, title, goal_area, description, video_ids_json, status)
       VALUES (?, ?, ?, 'Early Communication & Calm Transitions (Term 4)', 'Communication & Regulation', 'Weekly 5-minute play and visual-card routines tailored to Leo’s sensory preferences.', ?, 'active')`,
      'prg-leo-01',
      childId,
      therapistId,
      JSON.stringify([vid1Id, vid2Id, vid3Id])
    );

    // Video completions
    executeSql(
      `INSERT INTO video_completions (id, child_id, video_id, watched_seconds, completed, completed_at)
       VALUES (?, ?, ?, 185, 1, datetime('now', '-5 days'))`,
      'vc-01',
      childId,
      vid1Id
    );
    executeSql(
      `INSERT INTO video_completions (id, child_id, video_id, watched_seconds, completed)
       VALUES (?, ?, ?, 92, 0)`,
      'vc-02',
      childId,
      vid2Id
    );

    // Practice Recording #1 & #2
    const pr1Id = 'rec-demo-01';
    executeSql(
      `INSERT INTO practice_recordings (id, child_id, parent_user_id, video_id, mode, activity_name, observable_action, prompt_type, success_criteria, duration_seconds, parent_notes, retention_expires_at, created_at)
       VALUES (?, ?, ?, ?, 'record_and_review', 'Matching Picture Cards', 'Selecting target card after verbal cue', 'verbal', 'Touches or hands over matching card within 5 seconds', 42, 'Leo picked the apple card on the second trial after a brief pause.', datetime('now', '+90 days'), datetime('now', '-4 days'))`,
      pr1Id,
      childId,
      parentId,
      vid2Id
    );
    executeSql(
      `INSERT INTO practice_analysis (id, recording_id, ai_result, observation_summary, flagged_for_therapist, confidence_note)
       VALUES (?, ?, 'Observed', 'Automated rubric check recorded "Observed" for "Selecting target card after verbal cue" after a verbal prompt.', 0, 'Target action detected within rubric window. Pending therapist confirmation.')`,
      'pa-01',
      pr1Id
    );
    executeSql(
      `INSERT INTO therapist_reviews (id, recording_id, therapist_user_id, review_status, clinical_feedback, next_step_recommendation, reviewed_at, released_at)
       VALUES (?, ?, ?, 'Feedback Released', 'Great pacing, Sarah! Leaving the full 5-second pause before repeating the cue gave Leo time to process and succeed independently.', 'Continue with 2-card arrays twice this week, then introduce a 3rd contrasting card.', datetime('now', '-3 days'), datetime('now', '-3 days'))`,
      'tr-01',
      pr1Id,
      therapistId
    );

    const pr2Id = 'rec-demo-02';
    executeSql(
      `INSERT INTO practice_recordings (id, child_id, parent_user_id, video_id, mode, activity_name, observable_action, prompt_type, success_criteria, duration_seconds, parent_notes, retention_expires_at, created_at)
       VALUES (?, ?, ?, ?, 'live_supported', 'Shared Gaze & Toy Choice', 'Shifts gaze between motivating toy and parent', 'gesture', 'Brief eye contact or point before receiving bubbles', 28, 'Camera moved slightly when Leo stood up; unclear angle.', datetime('now', '+90 days'), datetime('now', '-1 days'))`,
      pr2Id,
      childId,
      parentId,
      vid1Id
    );
    executeSql(
      `INSERT INTO practice_analysis (id, recording_id, ai_result, observation_summary, flagged_for_therapist, confidence_note)
       VALUES (?, ?, 'Unclear', 'Automated rubric check recorded "Unclear" due to camera movement during the activity. Flagged for therapist review.', 1, 'Ambiguous framing during target prompt window; therapist verification required.')`,
      'pa-02',
      pr2Id
    );
    executeSql(
      `INSERT INTO therapist_reviews (id, recording_id, review_status)
       VALUES (?, ?, 'Pending')`,
      'tr-02',
      pr2Id
    );

    // Live Sessions
    executeSql(
      `INSERT INTO live_sessions (id, child_id, therapist_user_id, parent_user_id, title, scheduled_at, duration_minutes, livekit_room_name, status, attendance_status, session_notes)
       VALUES (?, ?, ?, ?, 'Initial Coaching & Goal Alignment', datetime('now', '-7 days'), 45, 'kp-room-leo-initial', 'completed', 'attended', 'Aligned on 5-second pause strategy and First-Then board for morning transitions.')`,
      'ls-01',
      childId,
      therapistId,
      parentId
    );
    executeSql(
      `INSERT INTO live_sessions (id, child_id, therapist_user_id, parent_user_id, title, scheduled_at, duration_minutes, livekit_room_name, status, attendance_status)
       VALUES (?, ?, ?, ?, 'Fortnightly Telehealth Check-In', datetime('now', '+3 days'), 45, 'kp-room-leo-checkin', 'scheduled', 'pending')`,
      'ls-02',
      childId,
      therapistId,
      parentId
    );

    // Seed Notifications (PDF Page 8 & 9)
    executeSql(
      `INSERT INTO notifications (id, user_id, category, title, body, link_href)
       VALUES (?, ?, 'therapist_feedback', 'Certified therapist feedback released', 'Dr. Claire Bennett released clinical feedback for Leo’s "Matching Picture Cards" practice.', '/parent/progress')`,
      'not-01',
      parentId
    );
    executeSql(
      `INSERT INTO notifications (id, user_id, category, title, body, link_href)
       VALUES (?, ?, 'practice_review', 'Flagged practice queued for review', 'Shared Gaze & Toy Choice was marked "Unclear" and routed to Dr. Claire Bennett.', '/parent/practise')`,
      'not-02',
      parentId
    );
    executeSql(
      `INSERT INTO notifications (id, user_id, category, title, body, link_href)
       VALUES (?, ?, 'content_approval', 'New video awaiting clinical approval', 'Hannah Reid uploaded "Positive Mealtime Routines (Draft)" for clinical review.', '/therapist')`,
      'not-03',
      therapistId
    );

    // Platform Settings including Data Residency & Phase Feature Flags (PDF Pages 10-12)
    executeSql(
      `INSERT INTO platform_settings (key, value) VALUES
       ('retention_days_recordings', '90'),
       ('retention_days_chat_logs', '365'),
       ('tga_samd_guardrail_mode', 'strict_non_diagnostic'),
       ('privacy_policy_version', 'v1.2-AU-APP'),
       ('data_residency_region', 'ap-southeast-2 (Sydney, Australia)'),
       ('subprocessors_disclosed', 'Supabase AU, Mux Private Video, Stripe AU, LiveKit AU'),
       ('feature_home_practice_camera', 'enabled'),
       ('feature_live_sessions', 'enabled')`
    );

    // Seed Audit Log entries
    executeSql(
      `INSERT INTO audit_logs (id, actor_user_id, actor_role, action, entity_type, entity_id, metadata_json)
       VALUES (?, ?, 'therapist', 'video.clinically_approved', 'therapy_videos', ?, ?)`,
      crypto.randomUUID(),
      therapistId,
      vid1Id,
      JSON.stringify({ title: 'Building Joint Attention Through Play' })
    );
    executeSql(
      `INSERT INTO audit_logs (id, actor_user_id, actor_role, action, entity_type, entity_id, metadata_json)
       VALUES (?, ?, 'content_manager', 'video.uploaded_and_prepared', 'therapy_videos', ?, ?)`,
      crypto.randomUUID(),
      contentMgrId,
      vid4PendingId,
      JSON.stringify({ title: 'Positive Mealtime Routines (Draft)', awaitingClinicalApproval: true })
    );
    executeSql(
      `INSERT INTO audit_logs (id, actor_user_id, actor_role, action, entity_type, entity_id, metadata_json)
       VALUES (?, ?, 'parent', 'consent.granted', 'guardian_consents', ?, ?)`,
      crypto.randomUUID(),
      parentId,
      childId,
      JSON.stringify({ consentsGranted: consents.length, version: 'v1.2-AU-APP' })
    );
  });

  indexApprovedVideoKnowledge(vid1Id);
  indexApprovedVideoKnowledge(vid2Id);
  indexApprovedVideoKnowledge(vid3Id);
}

const isDirectRun =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  process.argv[1].includes('seed');

if (isDirectRun) {
  runSeed()
    .then(() => {
      console.log('Seed completed successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
