"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "motion/react";
import {
  Calendar,
  Check,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  Flag,
  Globe,
  HelpCircle,
  History,
  Layers,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  UploadCloud,
  Users,
  X,
} from "lucide-react";
import { AdminDashboardView } from "@/components/admin/AdminDashboardView";
import {
  AdminSidebar,
  type AdminSectionId,
} from "@/components/admin/AdminSidebar";
import { AdminSubscriptionsTab } from "@/components/admin/AdminSubscriptionsTab";
import { AdminUploadPanel } from "@/components/admin/AdminUploadPanel";
import { AdminUsersTab } from "@/components/admin/AdminUsersTab";
import { PublishScheduleCalendarModal } from "@/components/admin/PublishScheduleCalendarModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { ActionTooltip } from "@/components/ui/tooltip";
import {
  SUBSCRIPTION_PLANS,
  type PlanId,
  type SubscriptionPlanMeta,
} from "@/lib/subscriptions-data";
import type {
  Chapter,
  PlatformUser,
  PracticeSubmission,
  SubscriptionTier,
  TherapyFaq,
  VideoRecord,
} from "@/lib/types";
import { setUserLoggedIn } from "@/lib/user-client-store";
import { cn, formatBytes, formatTimestamp } from "@/lib/utils";

interface AdminStudioClientProps {
  initialVideos: VideoRecord[];
  initialUsers?: PlatformUser[];
  initialSubmissions?: PracticeSubmission[];
  initialPlans?: SubscriptionPlanMeta[];
}

const HISTORY_CATEGORIES = [
  "Therapy & Coaching",
  "Speech & Communication",
  "Sensory Regulation",
  "Social Interaction",
  "Daily Routines",
];

export function AdminStudioClient({
  initialVideos,
  initialUsers = [],
  initialSubmissions = [],
  initialPlans = SUBSCRIPTION_PLANS,
}: AdminStudioClientProps) {
  const router = useRouter();
  const [activeSection, setActiveSection] =
    React.useState<AdminSectionId>("dashboard");
  const [videos, setVideos] = React.useState<VideoRecord[]>(initialVideos);
  const [users, setUsers] = React.useState<PlatformUser[]>(initialUsers);
  const [plans, setPlans] =
    React.useState<SubscriptionPlanMeta[]>(initialPlans);
  const [submissions] =
    React.useState<PracticeSubmission[]>(initialSubmissions);
  const [openAddUserSignal, setOpenAddUserSignal] = React.useState(0);
  const [uploadTierPreset, setUploadTierPreset] =
    React.useState<SubscriptionTier>("basic");

  // Initially false so Upload section appears large and centered; flips true after upload or row selection
  const [showBreakpointsWorkspace, setShowBreakpointsWorkspace] =
    React.useState(false);

  const [selectedId, setSelectedId] = React.useState<string>(
    initialVideos[0]?.id || ""
  );
  const [draftChapters, setDraftChapters] = React.useState<Chapter[]>(
    initialVideos[0]?.chapters || []
  );
  const [draftFaqs, setDraftFaqs] = React.useState<TherapyFaq[]>(
    initialVideos[0]?.faqs || []
  );
  const [editingFaqId, setEditingFaqId] = React.useState<string | null>(null);
  const [scheduleModalVideoId, setScheduleModalVideoId] = React.useState<
    string | null
  >(null);
  const previewVideoRef = React.useRef<HTMLVideoElement | null>(null);

  // History table CRUD state
  const [historyQuery, setHistoryQuery] = React.useState("");
  const [editingRowId, setEditingRowId] = React.useState<string | null>(null);
  const [editRowTitle, setEditRowTitle] = React.useState("");
  const [editRowCategory, setEditRowCategory] = React.useState("");
  const [editRowPublished, setEditRowPublished] = React.useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(
    null
  );

  const [isAnalyzingNew, setIsAnalyzingNew] = React.useState(false);
  const [savingId, setSavingId] = React.useState<string | null>(null);
  const [reanalyzingId, setReanalyzingId] = React.useState<string | null>(null);
  const [savedNotice, setSavedNotice] = React.useState<string | null>(null);

  const selectedVideo = videos.find((v) => v.id === selectedId) ?? videos[0];

  React.useEffect(() => {
    if (selectedVideo) {
      setDraftChapters(selectedVideo.chapters);
      setDraftFaqs(selectedVideo.faqs || []);
      setEditingFaqId(null);
    } else {
      setDraftChapters([]);
      setDraftFaqs([]);
      setEditingFaqId(null);
    }
  }, [selectedVideo]);

  const handleUploaded = (video: VideoRecord) => {
    setVideos((prev) => [video, ...prev]);
    setSelectedId(video.id);
    setDraftChapters(video.chapters);
    setDraftFaqs(video.faqs || []);
    setShowBreakpointsWorkspace(true);
    setSavedNotice(`${video.title} — review FAQs & click Publish`);
  };

  const seekPreviewVideo = (timestamp: number) => {
    const el = previewVideoRef.current;
    if (!el) return;
    el.currentTime = Math.max(0, timestamp);
    el.play().catch(() => undefined);
  };

  const handleConfirmSchedule = async (
    videoId: string,
    scheduledIso: string
  ) => {
    setSavingId(videoId);
    try {
      const isSelected = selectedVideo?.id === videoId;
      const cleanFaqs = isSelected
        ? draftFaqs.filter(
            (f) => f.question.trim().length > 0 && f.answer.trim().length > 0
          )
        : undefined;

      const res = await fetch(`/api/videos/${videoId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scheduledPublishAt: scheduledIso,
          published: false,
          ...(isSelected
            ? { chapters: draftChapters, faqs: cleanFaqs }
            : {}),
        }),
      });
      const data = (await res.json()) as { video?: VideoRecord };
      if (res.ok && data.video) {
        setVideos((prev) =>
          prev.map((v) => (v.id === videoId ? data.video! : v))
        );
        setScheduleModalVideoId(null);
        setSavedNotice(
          `${data.video.title} scheduled for ${formatUploadDate(scheduledIso)}`
        );
      }
    } finally {
      setSavingId(null);
    }
  };

  const handleClearSchedule = async (videoId: string) => {
    setSavingId(videoId);
    try {
      const res = await fetch(`/api/videos/${videoId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scheduledPublishAt: null }),
      });
      const data = (await res.json()) as { video?: VideoRecord };
      if (res.ok && data.video) {
        setVideos((prev) =>
          prev.map((v) => (v.id === videoId ? data.video! : v))
        );
        setScheduleModalVideoId(null);
        setSavedNotice(`Schedule cleared for ${data.video.title}`);
      }
    } finally {
      setSavingId(null);
    }
  };

  const togglePublish = async (video: VideoRecord) => {
    setSavingId(video.id);
    try {
      const res = await fetch(`/api/videos/${video.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ published: !video.published }),
      });
      const data = (await res.json()) as { video?: VideoRecord };
      if (res.ok && data.video) {
        setVideos((prev) => prev.map((v) => (v.id === video.id ? data.video! : v)));
      }
    } finally {
      setSavingId(null);
    }
  };

  const handleChangeVideoTier = async (
    videoId: string,
    subscriptionType: SubscriptionTier
  ) => {
    setSavingId(videoId);
    try {
      const res = await fetch(`/api/videos/${videoId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscriptionType }),
      });
      const data = (await res.json()) as { video?: VideoRecord };
      if (res.ok && data.video) {
        setVideos((prev) =>
          prev.map((v) => (v.id === videoId ? data.video! : v))
        );
        setSavedNotice(
          `Moved "${data.video.title}" to ${subscriptionType} package`
        );
      }
    } finally {
      setSavingId(null);
    }
  };

  const handleAdminLogout = () => {
    setUserLoggedIn(false);
    router.push("/");
  };

  const handleUpdatePlanPricing = async (
    planId: PlanId,
    pricing: { monthlyPrice: number; annualPrice: number }
  ): Promise<boolean> => {
    try {
      const res = await fetch("/api/admin/plans", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: planId,
          monthlyPrice: pricing.monthlyPrice,
          annualPrice: pricing.annualPrice,
        }),
      });
      const data = (await res.json()) as {
        plan?: SubscriptionPlanMeta;
        plans?: SubscriptionPlanMeta[];
      };
      if (res.ok && data.plans) {
        setPlans(data.plans);
        setSavedNotice(
          `Updated ${data.plan?.title ?? planId} pricing to $${pricing.monthlyPrice}/mo`
        );
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const handleReanalyze = async (video: VideoRecord) => {
    setReanalyzingId(video.id);
    setSavedNotice(null);
    try {
      const res = await fetch(`/api/videos/${video.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reanalyze" }),
      });
      const data = (await res.json()) as { video?: VideoRecord };
      if (res.ok && data.video) {
        setVideos((prev) => prev.map((v) => (v.id === video.id ? data.video! : v)));
        if (selectedId === video.id) {
          setDraftChapters(data.video.chapters);
        }
        setSavedNotice(video.title);
      }
    } finally {
      setReanalyzingId(null);
    }
  };

  const handleDelete = async (video: VideoRecord) => {
    const res = await fetch(`/api/videos/${video.id}`, { method: "DELETE" });
    if (res.ok) {
      setConfirmDeleteId(null);
      setVideos((prev) => {
        const next = prev.filter((v) => v.id !== video.id);
        if (selectedId === video.id) {
          setSelectedId(next[0]?.id || "");
        }
        if (next.length === 0) {
          setShowBreakpointsWorkspace(false);
        }
        return next;
      });
    }
  };

  const startRowEdit = (video: VideoRecord) => {
    setEditingRowId(video.id);
    setEditRowTitle(video.title);
    setEditRowCategory(video.category);
    setEditRowPublished(video.published);
    setConfirmDeleteId(null);
  };

  const saveRowEdit = async (videoId: string) => {
    const trimmed = editRowTitle.trim();
    if (!trimmed) return;
    setSavingId(videoId);
    try {
      const res = await fetch(`/api/videos/${videoId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: trimmed,
          category: editRowCategory,
          published: editRowPublished,
        }),
      });
      const data = (await res.json()) as { video?: VideoRecord };
      if (res.ok && data.video) {
        setVideos((prev) => prev.map((v) => (v.id === videoId ? data.video! : v)));
        setEditingRowId(null);
        setSavedNotice(data.video.title);
      }
    } finally {
      setSavingId(null);
    }
  };

  const updateChapterTitle = (chapterId: string, title: string) => {
    setDraftChapters((prev) =>
      prev.map((ch) => (ch.id === chapterId ? { ...ch, title } : ch))
    );
  };

  const addBreakpoint = (chapter: Chapter) => {
    const mid = Number(((chapter.startTime + chapter.endTime) / 2).toFixed(1));
    setDraftChapters((prev) =>
      prev.map((ch) =>
        ch.id === chapter.id
          ? {
              ...ch,
              breakpoints: [
                ...ch.breakpoints,
                {
                  id: `bp-${Date.now()}`,
                  timestamp: mid,
                  label: "Cue",
                  note: `${formatTimestamp(mid)}`,
                },
              ],
            }
          : ch
      )
    );
  };

  const removeBreakpoint = (chapterId: string, bpId: string) => {
    setDraftChapters((prev) =>
      prev.map((ch) =>
        ch.id === chapterId
          ? { ...ch, breakpoints: ch.breakpoints.filter((b) => b.id !== bpId) }
          : ch
      )
    );
  };

  const updateFaqField = (
    faqId: string,
    field: "question" | "answer",
    value: string
  ) => {
    setDraftFaqs((prev) =>
      prev.map((f) => (f.id === faqId ? { ...f, [field]: value } : f))
    );
  };

  const addFaqItem = () => {
    const newId = `faq-${Date.now()}`;
    setDraftFaqs((prev) => [
      ...prev,
      {
        id: newId,
        question: "New caregiver FAQ question",
        answer: "Provide clear, step-by-step guidance for this therapy.",
      },
    ]);
    setEditingFaqId(newId);
  };

  const removeFaqItem = async (faqId: string) => {
    const nextFaqs = draftFaqs.filter((f) => f.id !== faqId);
    setDraftFaqs(nextFaqs);
    if (editingFaqId === faqId) setEditingFaqId(null);
    if (!selectedVideo) return;
    setSavingId(selectedVideo.id);
    try {
      const res = await fetch(`/api/videos/${selectedVideo.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ faqs: nextFaqs }),
      });
      const data = (await res.json()) as { video?: VideoRecord };
      if (res.ok && data.video) {
        setVideos((prev) =>
          prev.map((v) => (v.id === selectedVideo.id ? data.video! : v))
        );
      }
    } finally {
      setSavingId(null);
    }
  };

  const saveSingleFaq = async () => {
    if (!selectedVideo) return;
    setSavingId(selectedVideo.id);
    setSavedNotice(null);
    const cleanFaqs = draftFaqs.filter(
      (f) => f.question.trim().length > 0 && f.answer.trim().length > 0
    );
    try {
      const res = await fetch(`/api/videos/${selectedVideo.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ faqs: cleanFaqs }),
      });
      const data = (await res.json()) as { video?: VideoRecord };
      if (res.ok && data.video) {
        setVideos((prev) =>
          prev.map((v) => (v.id === selectedVideo.id ? data.video! : v))
        );
        setDraftFaqs(data.video.faqs || []);
        setEditingFaqId(null);
        setSavedNotice("FAQ saved");
      }
    } finally {
      setSavingId(null);
    }
  };

  const saveChapterEdits = async (publishNow?: boolean) => {
    if (!selectedVideo) return;
    setSavingId(selectedVideo.id);
    setSavedNotice(null);
    const cleanFaqs = draftFaqs.filter(
      (f) => f.question.trim().length > 0 && f.answer.trim().length > 0
    );
    try {
      const res = await fetch(`/api/videos/${selectedVideo.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chapters: draftChapters,
          faqs: cleanFaqs,
          ...(publishNow !== undefined ? { published: publishNow } : {}),
        }),
      });
      const data = (await res.json()) as { video?: VideoRecord };
      if (res.ok && data.video) {
        setVideos((prev) =>
          prev.map((v) => (v.id === selectedVideo.id ? data.video! : v))
        );
        setDraftFaqs(data.video.faqs || []);
        setEditingFaqId(null);
        setSavedNotice(
          publishNow
            ? `${data.video.title} published & FAQs synced to AI Support`
            : `${data.video.title} saved`
        );
      }
    } finally {
      setSavingId(null);
    }
  };

  const publishedCount = videos.filter((v) => v.published).length;
  const scheduledCount = videos.filter(
    (v) => !v.published && Boolean(v.scheduledPublishAt)
  ).length;
  const sectionTitles: Record<AdminSectionId, string> = {
    dashboard: "Dashboard",
    therapies: "Therapies Studio",
    subscriptions: "Subscriptions & Packages",
    users: "Platform Users",
  };
  const filteredHistory = videos.filter((v) => {
    const q = historyQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      v.title.toLowerCase().includes(q) ||
      v.category.toLowerCase().includes(q) ||
      v.fileName.toLowerCase().includes(q)
    );
  });

  const formatUploadDate = (iso: string) => {
    try {
      return new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(iso));
    } catch {
      return "";
    }
  };

  return (
    <div className="pb-10">
      <AdminSidebar
        activeSection={activeSection}
        onSelectSection={(section) => {
          setActiveSection(section);
          setSavedNotice(null);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        onOpenUpload={() => {
          setActiveSection("therapies");
          setShowBreakpointsWorkspace(false);
          setSavedNotice(null);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        onOpenScheduleModal={() => {
          const targetId =
            videos.find((v) => !v.published)?.id ?? videos[0]?.id ?? null;
          if (targetId) {
            setSelectedId(targetId);
            setScheduleModalVideoId(targetId);
          } else {
            setSavedNotice("Upload a therapy video first to schedule a release.");
          }
        }}
        onLogout={handleAdminLogout}
        counts={{
          videos: videos.length,
          published: publishedCount,
          scheduled: scheduledCount,
          users: users.length,
          plans: plans.length,
        }}
      />

      <div className="min-w-0 space-y-6">
        {/* Contextual Header Toolbar (shown for Therapies & Users, since Dashboard/Subscriptions have their own clean headers) */}
        {(activeSection === "therapies" || activeSection === "users") && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-slate-950 sm:text-2xl">
                {sectionTitles[activeSection]}
              </h1>
              <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                {activeSection === "therapies"
                  ? `${videos.length} uploaded · ${publishedCount} live`
                  : `${users.length} platform families`}
              </p>
            </div>

            {activeSection === "therapies" && showBreakpointsWorkspace && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowBreakpointsWorkspace(false)}
              >
                <UploadCloud className="h-3.5 w-3.5 text-indigo-600" />
                New Upload
              </Button>
            )}
          </div>
        )}

        <AnimatePresence>
          {savedNotice && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800"
            >
              <span className="flex items-center gap-1.5">
                <Check className="h-4 w-4 text-emerald-600" />
                {savedNotice}
              </span>
              {selectedVideo && (
                <ActionTooltip label="Open on User View">
                  <Link href={`/?video=${selectedVideo.id}`}>
                    <Button size="sm" variant="outline">
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </ActionTooltip>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence mode="wait" initial={false}>
          {activeSection === "dashboard" ? (
            <AdminDashboardView
              plans={plans}
              videos={videos}
              users={users}
              submissions={submissions}
              savingId={savingId}
              onOpenUpload={() => {
                setActiveSection("therapies");
                setShowBreakpointsWorkspace(false);
                setSavedNotice(null);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              onOpenVideoWorkspace={(videoId) => {
                setActiveSection("therapies");
                if (videoId) setSelectedId(videoId);
                setShowBreakpointsWorkspace(true);
                setSavedNotice(null);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              onOpenVideosHistory={() => {
                setActiveSection("therapies");
                setShowBreakpointsWorkspace(false);
                setSavedNotice(null);
                window.setTimeout(() => {
                  document
                    .getElementById("uploaded-therapies-history")
                    ?.scrollIntoView({ behavior: "smooth" });
                }, 120);
              }}
              onOpenSubscriptions={() => {
                setActiveSection("subscriptions");
                setSavedNotice(null);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              onOpenUsers={(opts) => {
                setActiveSection("users");
                setSavedNotice(null);
                if (opts?.openAddForm) {
                  setOpenAddUserSignal((n) => n + 1);
                }
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              onOpenScheduleModal={(videoId) => {
                const targetId = videoId ?? videos[0]?.id ?? null;
                if (targetId) {
                  setSelectedId(targetId);
                  setScheduleModalVideoId(targetId);
                }
              }}
              onTogglePublish={togglePublish}
            />
          ) : activeSection === "therapies" ? (
            showBreakpointsWorkspace && selectedVideo ? (
            /* Post-Upload 4:8 Split: Preview + Auto-Generated Breakpoints */
            <motion.div
              key="admin-videos-workspace"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start"
            >
              <div className="space-y-4 lg:col-span-4">
                <AdminUploadPanel
                  variant="compact"
                  defaultSubscriptionType={uploadTierPreset}
                  onUploaded={handleUploaded}
                  onAnalyzingChange={setIsAnalyzingNew}
                />

                <Card className="border-slate-200 bg-white">
                  <CardHeader className="flex flex-row items-center justify-between pb-3">
                    <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                      <Film className="h-4 w-4 text-indigo-600" />
                      Lessons
                    </CardTitle>
                    <Badge variant="secondary" className="tabular-nums">
                      {videos.length}
                    </Badge>
                  </CardHeader>
                  <CardContent className="p-3 pt-0">
                    <ScrollArea className="max-h-[380px]">
                      <div className="space-y-2 pr-1">
                        {isAnalyzingNew && (
                          <Skeleton className="h-16 w-full rounded-xl" />
                        )}
                        {videos.map((video) => {
                          const isSelected = video.id === selectedVideo.id;
                          return (
                            <button
                              key={video.id}
                              type="button"
                              onClick={() => setSelectedId(video.id)}
                              className={cn(
                                "w-full cursor-pointer rounded-xl border p-3 text-left transition-all",
                                isSelected
                                  ? "border-indigo-400 bg-indigo-50/40 ring-1 ring-indigo-200"
                                  : "border-slate-200 bg-white hover:border-slate-300"
                              )}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate text-xs font-semibold text-slate-950 sm:text-sm">
                                  {video.title}
                                </span>
                                <span
                                  className={cn(
                                    "h-2 w-2 shrink-0 rounded-full",
                                    video.published ? "bg-emerald-500" : "bg-slate-300"
                                  )}
                                />
                              </div>
                              <div className="mt-1 flex items-center gap-2 text-[11px] font-semibold text-slate-500 tabular-nums">
                                <span className="flex items-center gap-1">
                                  <Clock className="h-3 w-3" />
                                  {formatTimestamp(video.duration)}
                                </span>
                                <span>· {video.chapters.length} steps</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </ScrollArea>
                  </CardContent>
                </Card>
              </div>

              <div className="space-y-5 lg:col-span-8">
                {/* Card 1: Therapy Overview & Minimal Editable FAQs */}
                <Card className="border-slate-200 bg-white">
                  <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-slate-200 py-3.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <HelpCircle className="h-4 w-4 shrink-0 text-indigo-600" />
                      <CardTitle className="truncate text-sm font-semibold sm:text-base">
                        {selectedVideo.title}
                      </CardTitle>
                      <Badge variant="secondary" className="shrink-0 text-[10px] capitalize">
                        {selectedVideo.subscriptionType ?? "basic"}
                      </Badge>
                      <Badge
                        variant={selectedVideo.published ? "success" : "outline"}
                        className="shrink-0 text-[10px]"
                      >
                        {selectedVideo.published
                          ? "Live"
                          : selectedVideo.scheduledPublishAt
                            ? `Scheduled · ${formatUploadDate(selectedVideo.scheduledPublishAt)}`
                            : "Draft"}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-1">
                      <ActionTooltip label="Open on User View">
                        <Link href={`/?video=${selectedVideo.id}`}>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label="Open on User View"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Button>
                        </Link>
                      </ActionTooltip>
                    <ActionTooltip label={selectedVideo.published ? "Hide from users" : "Publish to users"}>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={selectedVideo.published ? "Hide" : "Publish"}
                        disabled={savingId === selectedVideo.id}
                        onClick={() => togglePublish(selectedVideo)}
                      >
                        {selectedVideo.published ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    </ActionTooltip>
                    <ActionTooltip label="Re-analyze chapters">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Re-analyze"
                        disabled={reanalyzingId === selectedVideo.id}
                        onClick={() => handleReanalyze(selectedVideo)}
                      >
                        <RefreshCw
                          className={cn(
                            "h-3.5 w-3.5",
                            reanalyzingId === selectedVideo.id && "animate-spin"
                          )}
                        />
                      </Button>
                    </ActionTooltip>
                    <ActionTooltip label="Delete video">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Delete"
                        onClick={() => handleDelete(selectedVideo)}
                        className="text-red-600 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </ActionTooltip>
                    <ActionTooltip label="Save FAQs and chapters as draft">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={savingId === selectedVideo.id}
                        onClick={() => saveChapterEdits()}
                        className="ml-1"
                      >
                        <Save className="h-3.5 w-3.5" />
                        Save
                      </Button>
                    </ActionTooltip>
                    <ActionTooltip label="Open calendar to schedule publish">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={savingId === selectedVideo.id}
                        onClick={() => setScheduleModalVideoId(selectedVideo.id)}
                      >
                        <Calendar className="h-3.5 w-3.5 text-indigo-600" />
                        Schedule
                      </Button>
                    </ActionTooltip>
                    <ActionTooltip label="Publish therapy & feed FAQs to AI Support">
                      <Button
                        type="button"
                        size="sm"
                        disabled={savingId === selectedVideo.id}
                        onClick={() => saveChapterEdits(true)}
                      >
                        <Globe className="h-3.5 w-3.5" />
                        {selectedVideo.published ? "Update Live" : "Publish"}
                      </Button>
                    </ActionTooltip>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4 p-4">
                  {/* Minimal Editable Therapy FAQs (Fed to AI Support on Publish) */}
                  <div className="space-y-2 py-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                          Therapy FAQs ({draftFaqs.length})
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={addFaqItem}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add FAQ
                      </button>
                    </div>

                    {draftFaqs.length === 0 ? (
                      <p className="py-2 text-xs text-slate-400">
                        No FAQs yet. Click Add FAQ or Re-analyze to generate
                        questions.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-200/80">
                        {draftFaqs.map((faq, faqIdx) => {
                          const isEditing = editingFaqId === faq.id;
                          return (
                            <div key={faq.id} className="py-3 first:pt-1 last:pb-1">
                              <div className="flex items-start justify-between gap-4">
                                <div className="min-w-0 flex-1 space-y-1">
                                  {isEditing ? (
                                    <>
                                      <input
                                        type="text"
                                        autoFocus
                                        value={faq.question}
                                        onChange={(e) =>
                                          updateFaqField(
                                            faq.id,
                                            "question",
                                            e.target.value
                                          )
                                        }
                                        placeholder="Question"
                                        aria-label={`FAQ ${faqIdx + 1} question`}
                                        className="w-full border-0 bg-transparent p-0 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-0 sm:text-sm"
                                      />
                                      <textarea
                                        value={faq.answer}
                                        rows={Math.max(
                                          2,
                                          Math.ceil(faq.answer.length / 78)
                                        )}
                                        onChange={(e) =>
                                          updateFaqField(
                                            faq.id,
                                            "answer",
                                            e.target.value
                                          )
                                        }
                                        placeholder="Answer fed to AI Support"
                                        aria-label={`FAQ ${faqIdx + 1} answer`}
                                        className="block w-full resize-none border-0 bg-transparent p-0 text-xs leading-relaxed text-slate-500 placeholder:text-slate-400 focus:outline-none focus:ring-0"
                                      />
                                    </>
                                  ) : (
                                    <>
                                      <p className="text-xs font-semibold text-slate-900 sm:text-sm">
                                        {faq.question}
                                      </p>
                                      <p className="text-xs leading-relaxed text-slate-500">
                                        {faq.answer}
                                      </p>
                                    </>
                                  )}
                                </div>

                                <div className="flex shrink-0 items-center gap-1 pt-0.5">
                                  {isEditing ? (
                                    <>
                                      <ActionTooltip label="Save FAQ">
                                        <button
                                          type="button"
                                          aria-label={`Save FAQ ${faqIdx + 1}`}
                                          disabled={savingId === selectedVideo.id}
                                          onClick={saveSingleFaq}
                                          className="rounded-md p-1.5 text-emerald-600 transition hover:bg-emerald-50 cursor-pointer disabled:opacity-50"
                                        >
                                          <Check className="h-3.5 w-3.5" />
                                        </button>
                                      </ActionTooltip>
                                      <ActionTooltip label="Cancel edit">
                                        <button
                                          type="button"
                                          aria-label={`Cancel editing FAQ ${faqIdx + 1}`}
                                          onClick={() => {
                                            setDraftFaqs(selectedVideo.faqs || []);
                                            setEditingFaqId(null);
                                          }}
                                          className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                                        >
                                          <X className="h-3.5 w-3.5" />
                                        </button>
                                      </ActionTooltip>
                                    </>
                                  ) : (
                                    <>
                                      <ActionTooltip label="Edit FAQ">
                                        <button
                                          type="button"
                                          aria-label={`Edit FAQ ${faqIdx + 1}`}
                                          onClick={() => setEditingFaqId(faq.id)}
                                          className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                                        >
                                          <Pencil className="h-3.5 w-3.5" />
                                        </button>
                                      </ActionTooltip>
                                      <ActionTooltip label="Remove FAQ">
                                        <button
                                          type="button"
                                          aria-label={`Remove FAQ ${faqIdx + 1}`}
                                          onClick={() => removeFaqItem(faq.id)}
                                          className="rounded-md p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      </ActionTooltip>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Card 2: Separate Chapters / Breakpoints + Uploaded Video Preview */}
              <Card className="border-slate-200 bg-white">
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-slate-200 py-3.5">
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-indigo-600" />
                    <CardTitle className="text-sm font-semibold sm:text-base">
                      Video Preview &amp; Chapters / Breakpoints
                    </CardTitle>
                    <Badge variant="secondary" className="tabular-nums">
                      {draftChapters.length}
                    </Badge>
                  </div>

                  <ActionTooltip label="Save chapters and breakpoints">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={savingId === selectedVideo.id}
                      onClick={() => saveChapterEdits()}
                    >
                      <Save className="h-3.5 w-3.5" />
                      Save Chapters
                    </Button>
                  </ActionTooltip>
                </CardHeader>

                <CardContent className="space-y-4 p-4">
                  {/* Uploaded Video Preview inside Chapters/Breakpoints Card */}
                  <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950">
                    <video
                      ref={previewVideoRef}
                      key={selectedVideo.id}
                      src={`/api/videos/${selectedVideo.id}/stream`}
                      poster={selectedVideo.posterDataUrl}
                      controls
                      playsInline
                      preload="metadata"
                      className="aspect-video max-h-[320px] w-full object-contain"
                    />
                  </div>

                  {reanalyzingId === selectedVideo.id ? (
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      {[1, 2, 3, 4].map((i) => (
                        <Skeleton key={i} className="h-28 w-full rounded-xl" />
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      {draftChapters.map((chapter) => (
                        <div
                          key={chapter.id}
                          className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                        >
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => seekPreviewVideo(chapter.startTime)}
                              className="flex items-center gap-2 cursor-pointer"
                            >
                              <Badge variant="default" className="tabular-nums">
                                {String(chapter.index).padStart(2, "0")}
                              </Badge>
                              <span className="text-xs font-semibold text-slate-500 hover:text-indigo-600 tabular-nums">
                                {formatTimestamp(chapter.startTime)} –{" "}
                                {formatTimestamp(chapter.endTime)}
                              </span>
                            </button>
                            <ActionTooltip label="Add breakpoint">
                              <button
                                type="button"
                                onClick={() => addBreakpoint(chapter)}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                <Flag className="h-3 w-3" />
                              </button>
                            </ActionTooltip>
                          </div>

                          <Input
                            value={chapter.title}
                            onChange={(e) =>
                              updateChapterTitle(chapter.id, e.target.value)
                            }
                            aria-label={`Step ${chapter.index} title`}
                            className="h-9 bg-white text-xs font-semibold sm:text-sm"
                          />

                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {chapter.breakpoints.map((bp) => (
                              <div
                                key={bp.id}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-800"
                              >
                                <button
                                  type="button"
                                  onClick={() => seekPreviewVideo(bp.timestamp)}
                                  className="inline-flex items-center gap-1 hover:text-indigo-600 cursor-pointer"
                                >
                                  <Flag className="h-3 w-3 text-indigo-600" />
                                  <span className="tabular-nums text-indigo-600">
                                    {formatTimestamp(bp.timestamp)}
                                  </span>
                                  <span className="max-w-[120px] truncate">{bp.label}</span>
                                </button>
                                {chapter.breakpoints.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => removeBreakpoint(chapter.id, bp.id)}
                                    className="text-slate-400 hover:text-red-600 cursor-pointer"
                                    aria-label="Remove breakpoint"
                                  >
                                    ×
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
              </div>
            </motion.div>
          ) : (
            /* Full-Width Hero Upload Section */
            <motion.div
              key="admin-hero-upload"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              className="w-full"
            >
              <AdminUploadPanel
                variant="hero"
                defaultSubscriptionType={uploadTierPreset}
                onUploaded={handleUploaded}
                onAnalyzingChange={setIsAnalyzingNew}
              />
            </motion.div>
          )
        ) : activeSection === "subscriptions" ? (
          <AdminSubscriptionsTab
            plans={plans}
            videos={videos}
            users={users}
            savingId={savingId}
            onUpdatePlanPricing={handleUpdatePlanPricing}
            onChangeVideoTier={handleChangeVideoTier}
            onTogglePublish={togglePublish}
            onOpenVideoWorkspace={(videoId) => {
              setActiveSection("therapies");
              setSelectedId(videoId);
              setShowBreakpointsWorkspace(true);
              setSavedNotice(null);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onUploadToTier={(tier) => {
              setUploadTierPreset(tier);
              setActiveSection("therapies");
              setShowBreakpointsWorkspace(false);
              setSavedNotice(null);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onOpenScheduleModal={(videoId) => {
              setSelectedId(videoId);
              setScheduleModalVideoId(videoId);
            }}
            onOpenUsers={() => {
              setActiveSection("users");
              setSavedNotice(null);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        ) : (
          <motion.div
            key="admin-users-tab"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
          >
            <AdminUsersTab
              users={users}
              onUsersChange={setUsers}
              onNotice={(msg) => setSavedNotice(msg)}
              openAddFormSignal={openAddUserSignal}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* History CRUD Table Section (Uploaded Therapies) */}
      {activeSection === "therapies" && (
        <section aria-labelledby="uploaded-therapies-history">
        <Card className="overflow-hidden border-slate-200 bg-white">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-slate-200 py-3.5">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-indigo-600" />
              <CardTitle
                id="uploaded-therapies-history"
                className="text-sm font-semibold sm:text-base"
              >
                Uploaded Therapies History
              </CardTitle>
              <Badge variant="secondary" className="tabular-nums">
                {videos.length}
              </Badge>
            </div>

            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <div className="relative flex-1 sm:w-52">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <Input
                  value={historyQuery}
                  onChange={(e) => setHistoryQuery(e.target.value)}
                  placeholder="Filter..."
                  aria-label="Filter uploaded therapies"
                  className="h-8 pl-8 text-xs font-semibold"
                />
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setActiveSection("therapies");
                  setShowBreakpointsWorkspace(false);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Upload
              </Button>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {filteredHistory.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-8 text-slate-400">
                <History className="h-6 w-6" />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="px-4 py-3">Video</th>
                      <th className="px-3 py-3">Category</th>
                      <th className="px-3 py-3">Uploaded</th>
                      <th className="px-3 py-3">Media</th>
                      <th className="px-3 py-3">Steps</th>
                      <th className="px-3 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredHistory.map((video) => {
                      const isEditing = editingRowId === video.id;
                      const isConfirmingDelete = confirmDeleteId === video.id;

                      return (
                        <tr
                          key={`hist-${video.id}`}
                          className={cn(
                            "transition-colors hover:bg-slate-50/70",
                            video.id === selectedVideo?.id &&
                              showBreakpointsWorkspace &&
                              "bg-indigo-50/30"
                          )}
                        >
                          {/* Video Thumbnail & Title */}
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              {video.posterDataUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={video.posterDataUrl}
                                  alt={video.title}
                                  className="h-10 w-16 shrink-0 rounded-lg border border-slate-200 object-cover"
                                />
                              ) : (
                                <div className="flex h-10 w-16 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-400">
                                  <Film className="h-4 w-4" />
                                </div>
                              )}

                              {isEditing ? (
                                <Input
                                  value={editRowTitle}
                                  onChange={(e) => setEditRowTitle(e.target.value)}
                                  aria-label="Edit title"
                                  className="h-8 min-w-[160px] text-xs font-semibold"
                                />
                              ) : (
                                <span className="max-w-[200px] truncate font-semibold text-slate-950">
                                  {video.title}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Category */}
                          <td className="px-3 py-3">
                            {isEditing ? (
                              <select
                                value={editRowCategory}
                                onChange={(e) => setEditRowCategory(e.target.value)}
                                aria-label="Edit category"
                                className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-950"
                              >
                                {HISTORY_CATEGORIES.map((cat) => (
                                  <option key={cat} value={cat}>
                                    {cat}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge variant="secondary" className="text-[10px]">
                                  {video.category}
                                </Badge>
                                <Badge variant="outline" className="text-[10px] capitalize">
                                  {video.subscriptionType ?? "basic"}
                                </Badge>
                              </div>
                            )}
                          </td>

                          {/* Uploaded Timestamp */}
                          <td className="whitespace-nowrap px-3 py-3 font-semibold text-slate-500 tabular-nums">
                            {formatUploadDate(video.createdAt)}
                          </td>

                          {/* Duration & File Size */}
                          <td className="whitespace-nowrap px-3 py-3 font-semibold text-slate-600 tabular-nums">
                            {formatTimestamp(video.duration)} ·{" "}
                            {formatBytes(video.fileSize)}
                          </td>

                          {/* Chapters, Breakpoints & FAQs */}
                          <td className="whitespace-nowrap px-3 py-3 font-semibold text-slate-700 tabular-nums">
                            <span className="inline-flex items-center gap-1 mr-2">
                              <Layers className="h-3 w-3 text-indigo-600" />
                              {video.chapters.length}
                            </span>
                            <span className="inline-flex items-center gap-1 mr-2">
                              <Flag className="h-3 w-3 text-indigo-600" />
                              {video.analysis.totalBreakpoints}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <HelpCircle className="h-3 w-3 text-emerald-600" />
                              {video.faqs?.length ?? 0}
                            </span>
                          </td>

                          {/* Published Status */}
                          <td className="px-3 py-3">
                            {isEditing ? (
                              <button
                                type="button"
                                onClick={() => setEditRowPublished((p) => !p)}
                                className={cn(
                                  "rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase cursor-pointer",
                                  editRowPublished
                                    ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                                    : "border-slate-300 bg-slate-100 text-slate-600"
                                )}
                              >
                                {editRowPublished ? "Live" : "Off"}
                              </button>
                            ) : (
                              <ActionTooltip
                                label={
                                  video.published ? "Click to hide" : "Click to publish"
                                }
                              >
                                <button
                                  type="button"
                                  onClick={() => togglePublish(video)}
                                  disabled={savingId === video.id}
                                  className="cursor-pointer"
                                >
                                  <Badge
                                    variant={video.published ? "success" : "outline"}
                                    className="text-[10px]"
                                  >
                                    {video.published
                                      ? "Live"
                                      : video.scheduledPublishAt
                                        ? "Scheduled"
                                        : "Off"}
                                  </Badge>
                                </button>
                              </ActionTooltip>
                            )}
                          </td>

                          {/* CRUD Actions */}
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center justify-end gap-1">
                              {isEditing ? (
                                <>
                                  <ActionTooltip label="Save changes">
                                    <Button
                                      type="button"
                                      variant="default"
                                      size="icon"
                                      aria-label="Save row"
                                      disabled={savingId === video.id}
                                      onClick={() => saveRowEdit(video.id)}
                                      className="h-7 w-7"
                                    >
                                      <Check className="h-3.5 w-3.5" />
                                    </Button>
                                  </ActionTooltip>
                                  <ActionTooltip label="Cancel edit">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      aria-label="Cancel edit"
                                      onClick={() => setEditingRowId(null)}
                                      className="h-7 w-7"
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </Button>
                                  </ActionTooltip>
                                </>
                              ) : isConfirmingDelete ? (
                                <>
                                  <ActionTooltip label="Confirm delete">
                                    <Button
                                      type="button"
                                      variant="destructive"
                                      size="icon"
                                      aria-label="Confirm delete"
                                      onClick={() => handleDelete(video)}
                                      className="h-7 w-7"
                                    >
                                      <Check className="h-3.5 w-3.5" />
                                    </Button>
                                  </ActionTooltip>
                                  <ActionTooltip label="Cancel delete">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      aria-label="Cancel delete"
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="h-7 w-7"
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </Button>
                                  </ActionTooltip>
                                </>
                              ) : (
                                <>
                                  <ActionTooltip label="Preview & edit breakpoints">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      aria-label="Inspect breakpoints & preview"
                                      onClick={() => {
                                        setActiveSection("therapies");
                                        setSelectedId(video.id);
                                        setShowBreakpointsWorkspace(true);
                                        window.scrollTo({ top: 0, behavior: "smooth" });
                                      }}
                                      className="h-7 w-7"
                                    >
                                      <Play className="h-3.5 w-3.5" />
                                    </Button>
                                  </ActionTooltip>
                                  <ActionTooltip label="Schedule publish on calendar">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      aria-label="Schedule publish"
                                      onClick={() =>
                                        setScheduleModalVideoId(video.id)
                                      }
                                      className="h-7 w-7 text-indigo-600 hover:bg-indigo-50"
                                    >
                                      <Calendar className="h-3.5 w-3.5" />
                                    </Button>
                                  </ActionTooltip>
                                  <ActionTooltip label="Edit row">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      aria-label="Edit row"
                                      onClick={() => startRowEdit(video)}
                                      className="h-7 w-7"
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </Button>
                                  </ActionTooltip>
                                  <ActionTooltip label="Open on User View">
                                    <Link href={`/?video=${video.id}`}>
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        aria-label="Open on User View"
                                        className="h-7 w-7"
                                      >
                                        <ExternalLink className="h-3.5 w-3.5" />
                                      </Button>
                                    </Link>
                                  </ActionTooltip>
                                  <ActionTooltip label="Re-analyze chapters">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      aria-label="Re-analyze"
                                      disabled={reanalyzingId === video.id}
                                      onClick={() => handleReanalyze(video)}
                                      className="h-7 w-7"
                                    >
                                      <RefreshCw
                                        className={cn(
                                          "h-3.5 w-3.5",
                                          reanalyzingId === video.id && "animate-spin"
                                        )}
                                      />
                                    </Button>
                                  </ActionTooltip>
                                  <ActionTooltip label="Delete video">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      aria-label="Delete"
                                      onClick={() => {
                                        setEditingRowId(null);
                                        setConfirmDeleteId(video.id);
                                      }}
                                      className="h-7 w-7 text-red-600 hover:bg-red-50 hover:text-red-700"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  </ActionTooltip>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </section>
      )}

      <PublishScheduleCalendarModal
        open={Boolean(scheduleModalVideoId)}
        video={videos.find((v) => v.id === scheduleModalVideoId) ?? null}
        allVideos={videos}
        saving={Boolean(scheduleModalVideoId && savingId === scheduleModalVideoId)}
        onClose={() => setScheduleModalVideoId(null)}
        onConfirmSchedule={handleConfirmSchedule}
        onClearSchedule={handleClearSchedule}
        onSelectVideo={(vidId) => {
          setScheduleModalVideoId(vidId);
          setSelectedId(vidId);
        }}
      />
      </div>
    </div>
  );
}
