export interface SceneSample {
  timestamp: number;
  deltaScore: number;
  audioEnergy?: number;
  thumbnailDataUrl?: string;
}

export interface Breakpoint {
  id: string;
  timestamp: number;
  label: string;
  note: string;
}

export interface Chapter {
  id: string;
  index: number;
  title: string;
  summary: string;
  startTime: number;
  endTime: number;
  keyPoints: string[];
  breakpoints: Breakpoint[];
  sceneScore: number;
  thumbnailDataUrl?: string;
}

export interface VideoCaptionCue {
  id: string;
  startTime: number;
  endTime: number;
  text: string;
}

export interface VideoAnalysis {
  overview: string;
  detectedTopics: string[];
  pacing: string;
  totalBreakpoints: number;
  sceneChangesDetected: number;
  analysisMethod: "multimodal-ai" | "scene-telemetry-engine";
  analyzedAt: string;
  captions?: VideoCaptionCue[];
}

export type SubscriptionTier = "basic" | "intermediate" | "advance" | "ultra";
export type BillingCycle = "monthly" | "annual";
export type PlanId = SubscriptionTier;

export interface SubscriptionPlanMeta {
  id: PlanId;
  tierLabel: string;
  title: string;
  description: string;
  monthlyPrice: number;
  annualPrice: number;
  popular?: boolean;
  ctaLabel: string;
  benefits: string[];
  maxTherapies: number | null;
}

export interface TherapyFaq {
  id: string;
  question: string;
  answer: string;
}

export interface VideoRecord {
  id: string;
  title: string;
  description: string;
  category: string;
  subscriptionType?: SubscriptionTier;
  targetAge?: string;
  therapyGoal?: string;
  faqs?: TherapyFaq[];
  fileName: string;
  mimeType: string;
  fileSize: number;
  duration: number;
  width: number;
  height: number;
  storedFileName: string;
  posterDataUrl?: string;
  status: "ready" | "analyzing" | "error";
  published: boolean;
  scheduledPublishAt?: string;
  createdAt: string;
  updatedAt: string;
  analysis: VideoAnalysis;
  chapters: Chapter[];
  sceneSamples: SceneSample[];
}

export interface PlatformUser {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  role: string;
  childName: string;
  childAge: string;
  subscriptionPlan: SubscriptionTier;
  status: "active" | "suspended";
  sessionsCompleted: number;
  joinedAt: string;
}

export type RatingTier = "poor" | "average" | "good" | "excellent";

export interface ChapterRating {
  chapterId: string;
  chapterIndex: number;
  chapterTitle: string;
  startTime: number;
  endTime: number;
  rating: RatingTier;
  matchScore: number;
  feedback: string;
}

export interface PracticeSubmission {
  id: string;
  videoId: string;
  videoTitle: string;
  learnerName: string;
  notes: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  duration: number;
  storedFileName: string;
  posterDataUrl?: string;
  overallRating: RatingTier;
  overallScore: number;
  chapterRatings: ChapterRating[];
  reviewedByAdmin: boolean;
  adminNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SupportCitation {
  timestamp: number;
  label: string;
  chapterId: string;
}

export interface PracticeMismatchItem {
  id: string;
  breakpointId?: string;
  breakpointLabel?: string;
  timestamp: number;
  chapterIndex: number;
  chapterTitle: string;
  alignmentScore: number;
  visualMatchScore?: number;
  ragSimilarityScore?: number;
  videoMovement?: number;
  webcamMovement?: number;
  matchedElements?: string[];
  missingElements?: string[];
  issue: string;
  suggestion: string;
  improvementPoints?: string[];
  webcamSnapshot: string;
  videoSnapshot?: string;
}

export interface LivePracticeAnalysis {
  sessionId: string;
  videoId: string;
  videoTitle: string;
  completedAt: string;
  sampleCount: number;
  overallScore: number;
  overallRating: RatingTier;
  summary: string;
  improvementPoints?: string[];
  mismatches: PracticeMismatchItem[];
}

export interface PracticeCheckAlert {
  id: string;
  issueType: "permission" | "lighting" | "angle" | "microphone";
  message: string;
  followUps?: string[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  inputMode: "text" | "voice";
  images?: string[];
  citations?: SupportCitation[];
  followUps?: string[];
  practiceAnalysis?: LivePracticeAnalysis;
}
