export type UserRole =
  | 'parent'
  | 'therapist'
  | 'content_manager'
  | 'admin'
  | 'super_admin';

export type ConsentType =
  | 'therapy_services'
  | 'ai_processing'
  | 'voice_interactions'
  | 'camera_access'
  | 'recording_storage'
  | 'data_sharing';

export type ChildAssentStatus =
  | 'explained_and_assented'
  | 'parent_assisted_assent'
  | 'too_young_guardian_only';

export const CONSENT_CATALOG: {
  type: ConsentType;
  label: string;
  description: string;
  requiredForCore: boolean;
  controlsFeature: string;
}[] = [
  {
    type: 'therapy_services',
    label: 'Core Therapy Services',
    description:
      'Allows access to assigned therapy programmes, therapist-approved educational videos, and progress tracking under Australian clinical governance.',
    requiredForCore: true,
    controlsFeature: 'Video Library & Programmes',
  },
  {
    type: 'ai_processing',
    label: 'Grounded AI Assistant (Text)',
    description:
      'Permits context-aware Q&A strictly grounded in clinically approved video transcripts and therapist FAQs. Never used for clinical diagnosis.',
    requiredForCore: false,
    controlsFeature: 'AI Text Assistant',
  },
  {
    type: 'voice_interactions',
    label: 'Voice Interactions',
    description:
      'Enables optional parent-initiated microphone input and spoken AI responses for hands-free home learning.',
    requiredForCore: false,
    controlsFeature: 'AI Voice Mode',
  },
  {
    type: 'camera_access',
    label: 'Camera Access for Home Practice',
    description:
      'Allows explicit, parent-initiated camera activation during live-supported or recorded home-practice activities. Silent activation is strictly prohibited.',
    requiredForCore: false,
    controlsFeature: 'Practice Camera',
  },
  {
    type: 'recording_storage',
    label: 'Private Practice Recording Storage',
    description:
      'Stores uploaded practice recordings in encrypted private Australian storage accessible solely via short-lived signed URLs for therapist review.',
    requiredForCore: false,
    controlsFeature: 'Record & Review Uploads',
  },
  {
    type: 'data_sharing',
    label: 'Therapist Caseload Data Sharing',
    description:
      'Shares child activity logs, programme milestones, and approved practice summaries with your assigned Australian-registered therapist.',
    requiredForCore: false,
    controlsFeature: 'Therapist Collaboration & Escalations',
  },
];

export type ClinicalVideoStatus = 'draft' | 'prepared' | 'pending_review' | 'approved' | 'rejected';

export type RubricAIResult =
  | 'Observed'
  | 'Not observed'
  | 'Unclear'
  | 'Unable to assess confidently';

export type RubricReviewStatus = 'Pending' | 'Reviewed' | 'Feedback Released';

export type PromptType = 'verbal' | 'visual' | 'gesture';

export interface VideoChapter {
  timeSec: number;
  title: string;
  summary: string;
}

export interface VideoFAQ {
  question: string;
  answer: string;
}

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  phone?: string | null;
  verifiedAt?: string | null;
}

export function isAdminRole(role: UserRole): boolean {
  return role === 'admin' || role === 'super_admin';
}

export function isStaffVideoAuthor(role: UserRole): boolean {
  return (
    role === 'therapist' ||
    role === 'content_manager' ||
    role === 'admin' ||
    role === 'super_admin'
  );
}

export function canClinicallyApproveVideo(role: UserRole): boolean {
  return role === 'therapist' || role === 'super_admin';
}
