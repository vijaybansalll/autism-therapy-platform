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

export interface VideoAnalysis {
  overview: string;
  detectedTopics: string[];
  pacing: string;
  totalBreakpoints: number;
  sceneChangesDetected: number;
  analysisMethod: "multimodal-ai" | "scene-telemetry-engine";
  analyzedAt: string;
}

export interface VideoRecord {
  id: string;
  title: string;
  description: string;
  category: string;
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
  createdAt: string;
  updatedAt: string;
  analysis: VideoAnalysis;
  chapters: Chapter[];
  sceneSamples: SceneSample[];
}

export interface SupportCitation {
  timestamp: number;
  label: string;
  chapterId: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  inputMode: "text" | "voice";
  citations?: SupportCitation[];
  followUps?: string[];
}
