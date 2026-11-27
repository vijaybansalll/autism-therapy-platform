import type {
  Chapter,
  ChapterRating,
  PlatformUser,
  PlanId,
  PracticeSubmission,
  RatingTier,
  SceneSample,
  SubscriptionPlanMeta,
  SubscriptionTier,
  TherapyFaq,
  VideoAnalysis,
  VideoRecord,
} from "@/shared/types/domain";
import { buildAvatarDataUrl } from "@/shared/utils/avatar";

export interface VideoRow {
  id: string;
  title: string;
  description: string;
  category: string;
  subscription_type: string | null;
  target_age: string | null;
  therapy_goal: string | null;
  faqs: TherapyFaq[] | null;
  file_name: string;
  mime_type: string;
  file_size: number;
  duration: number;
  width: number;
  height: number;
  stored_file_name: string;
  poster_data_url: string | null;
  status: string;
  published: boolean;
  scheduled_publish_at: string | null;
  created_at: string;
  updated_at: string;
  analysis: VideoAnalysis;
  chapters: Chapter[] | null;
  scene_samples: SceneSample[] | null;
}

export interface PlatformUserRow {
  id: string;
  name: string;
  email: string;
  avatar_url: string | null;
  role: string;
  child_name: string;
  child_age: string;
  subscription_plan: string;
  status: string;
  sessions_completed: number;
  joined_at: string;
}

export interface PracticeSubmissionRow {
  id: string;
  video_id: string;
  video_title: string;
  learner_name: string;
  notes: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  duration: number;
  stored_file_name: string;
  poster_data_url: string | null;
  overall_rating: string;
  overall_score: number;
  chapter_ratings: ChapterRating[] | null;
  reviewed_by_admin: boolean;
  admin_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface SubscriptionPlanRow {
  id: string;
  tier_label: string;
  title: string;
  description: string;
  monthly_price: number | string;
  annual_price: number | string;
  popular: boolean | null;
  cta_label: string;
  benefits: string[] | null;
  max_therapies: number | null;
}

function asSubscriptionTier(
  value: string | null | undefined
): SubscriptionTier | undefined {
  if (
    value === "basic" ||
    value === "intermediate" ||
    value === "advance" ||
    value === "ultra"
  ) {
    return value;
  }
  return undefined;
}

export function toVideoRow(record: VideoRecord): VideoRow {
  return {
    id: record.id,
    title: record.title,
    description: record.description,
    category: record.category,
    subscription_type: record.subscriptionType ?? null,
    target_age: record.targetAge ?? null,
    therapy_goal: record.therapyGoal ?? null,
    faqs: record.faqs ?? [],
    file_name: record.fileName,
    mime_type: record.mimeType,
    file_size: record.fileSize,
    duration: record.duration,
    width: record.width,
    height: record.height,
    stored_file_name: record.storedFileName,
    poster_data_url: record.posterDataUrl ?? null,
    status: record.status,
    published: record.published,
    scheduled_publish_at: record.scheduledPublishAt ?? null,
    created_at: record.createdAt,
    updated_at: record.updatedAt,
    analysis: record.analysis,
    chapters: record.chapters,
    scene_samples: record.sceneSamples,
  };
}

export function fromVideoRow(row: VideoRow): VideoRecord {
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? "",
    category: row.category,
    subscriptionType: asSubscriptionTier(row.subscription_type),
    targetAge: row.target_age ?? undefined,
    therapyGoal: row.therapy_goal ?? undefined,
    faqs: Array.isArray(row.faqs) ? row.faqs : undefined,
    fileName: row.file_name,
    mimeType: row.mime_type,
    fileSize: Number(row.file_size),
    duration: Number(row.duration),
    width: Number(row.width),
    height: Number(row.height),
    storedFileName: row.stored_file_name,
    posterDataUrl: row.poster_data_url ?? undefined,
    status:
      row.status === "analyzing" || row.status === "error"
        ? row.status
        : "ready",
    published: Boolean(row.published),
    scheduledPublishAt: row.scheduled_publish_at ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    analysis: row.analysis,
    chapters: Array.isArray(row.chapters) ? row.chapters : [],
    sceneSamples: Array.isArray(row.scene_samples) ? row.scene_samples : [],
  };
}

export function toPlatformUserRow(user: PlatformUser): PlatformUserRow {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    avatar_url: user.avatarUrl ?? null,
    role: user.role,
    child_name: user.childName,
    child_age: user.childAge,
    subscription_plan: user.subscriptionPlan,
    status: user.status,
    sessions_completed: user.sessionsCompleted,
    joined_at: user.joinedAt,
  };
}

export function fromPlatformUserRow(
  row: PlatformUserRow,
  index = 0
): PlatformUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    avatarUrl: row.avatar_url || buildAvatarDataUrl(row.name, index),
    role: row.role,
    childName: row.child_name,
    childAge: row.child_age,
    subscriptionPlan: asSubscriptionTier(row.subscription_plan) ?? "basic",
    status: row.status === "suspended" ? "suspended" : "active",
    sessionsCompleted: Number(row.sessions_completed ?? 0),
    joinedAt: row.joined_at,
  };
}

export function toPracticeRow(
  submission: PracticeSubmission
): PracticeSubmissionRow {
  return {
    id: submission.id,
    video_id: submission.videoId,
    video_title: submission.videoTitle,
    learner_name: submission.learnerName,
    notes: submission.notes,
    file_name: submission.fileName,
    mime_type: submission.mimeType,
    file_size: submission.fileSize,
    duration: submission.duration,
    stored_file_name: submission.storedFileName,
    poster_data_url: submission.posterDataUrl ?? null,
    overall_rating: submission.overallRating,
    overall_score: submission.overallScore,
    chapter_ratings: submission.chapterRatings,
    reviewed_by_admin: submission.reviewedByAdmin,
    admin_note: submission.adminNote ?? null,
    created_at: submission.createdAt,
    updated_at: submission.updatedAt,
  };
}

export function fromPracticeRow(
  row: PracticeSubmissionRow
): PracticeSubmission {
  const rating: RatingTier =
    row.overall_rating === "poor" ||
    row.overall_rating === "average" ||
    row.overall_rating === "good" ||
    row.overall_rating === "excellent"
      ? row.overall_rating
      : "average";

  return {
    id: row.id,
    videoId: row.video_id,
    videoTitle: row.video_title,
    learnerName: row.learner_name,
    notes: row.notes ?? "",
    fileName: row.file_name,
    mimeType: row.mime_type,
    fileSize: Number(row.file_size),
    duration: Number(row.duration),
    storedFileName: row.stored_file_name,
    posterDataUrl: row.poster_data_url ?? undefined,
    overallRating: rating,
    overallScore: Number(row.overall_score),
    chapterRatings: Array.isArray(row.chapter_ratings)
      ? row.chapter_ratings
      : [],
    reviewedByAdmin: Boolean(row.reviewed_by_admin),
    adminNote: row.admin_note ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toPlanRow(plan: SubscriptionPlanMeta): SubscriptionPlanRow {
  return {
    id: plan.id,
    tier_label: plan.tierLabel,
    title: plan.title,
    description: plan.description,
    monthly_price: plan.monthlyPrice,
    annual_price: plan.annualPrice,
    popular: Boolean(plan.popular),
    cta_label: plan.ctaLabel,
    benefits: plan.benefits,
    max_therapies: plan.maxTherapies,
  };
}

export function fromPlanRow(row: SubscriptionPlanRow): SubscriptionPlanMeta {
  return {
    id: (asSubscriptionTier(row.id) ?? "basic") as PlanId,
    tierLabel: row.tier_label,
    title: row.title,
    description: row.description,
    monthlyPrice: Number(row.monthly_price),
    annualPrice: Number(row.annual_price),
    popular: Boolean(row.popular),
    ctaLabel: row.cta_label,
    benefits: Array.isArray(row.benefits) ? row.benefits : [],
    maxTherapies:
      row.max_therapies === null || row.max_therapies === undefined
        ? null
        : Number(row.max_therapies),
  };
}
