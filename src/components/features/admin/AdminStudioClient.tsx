"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "motion/react";
import { Check, ExternalLink, UploadCloud } from "lucide-react";
import { AdminDashboardView } from "@/components/features/admin/AdminDashboardView";
import {
  AdminSidebar,
  type AdminSectionId,
} from "@/components/features/admin/AdminSidebar";
import { AdminSubscriptionsTab } from "@/components/features/admin/AdminSubscriptionsTab";
import { AdminTherapyWorkspace } from "@/components/features/admin/AdminTherapyWorkspace";
import { AdminUploadPanel } from "@/components/features/admin/AdminUploadPanel";
import { AdminUsersTab } from "@/components/features/admin/AdminUsersTab";
import { AdminVideosHistoryTable } from "@/components/features/admin/AdminVideosHistoryTable";
import { PublishScheduleCalendarModal } from "@/components/features/admin/PublishScheduleCalendarModal";
import { Button } from "@/components/ui/button";
import { ActionTooltip } from "@/components/ui/tooltip";
import {
  SUBSCRIPTION_PLANS,
  type PlanId,
  type SubscriptionPlanMeta,
} from "@/shared/constants/plans";
import type {
  Chapter,
  PlatformUser,
  PracticeSubmission,
  SubscriptionTier,
  TherapyFaq,
  VideoRecord,
} from "@/shared/types/domain";
import { formatDateTimeShort, formatTimestamp } from "@/shared/utils/format";
import { setUserLoggedIn } from "@/client/store/user-store";

interface AdminStudioClientProps {
  initialVideos: VideoRecord[];
  initialUsers?: PlatformUser[];
  initialSubmissions?: PracticeSubmission[];
  initialPlans?: SubscriptionPlanMeta[];
}

const SECTION_TITLES: Record<AdminSectionId, string> = {
  dashboard: "Dashboard",
  therapies: "Therapies Studio",
  subscriptions: "Subscriptions & Packages",
  users: "Platform Users",
};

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

  const patchVideo = async (
    videoId: string,
    payload: Record<string, unknown>
  ): Promise<VideoRecord | null> => {
    setSavingId(videoId);
    try {
      const res = await fetch(`/api/videos/${videoId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { video?: VideoRecord };
      if (res.ok && data.video) {
        setVideos((prev) =>
          prev.map((v) => (v.id === videoId ? data.video! : v))
        );
        return data.video;
      }
      return null;
    } finally {
      setSavingId(null);
    }
  };

  const handleUploaded = (video: VideoRecord) => {
    setVideos((prev) => [video, ...prev]);
    setSelectedId(video.id);
    setDraftChapters(video.chapters);
    setDraftFaqs(video.faqs || []);
    setShowBreakpointsWorkspace(true);
    setSavedNotice(`${video.title} — review FAQs & click Publish`);
  };

  const handleConfirmSchedule = async (
    videoId: string,
    scheduledIso: string
  ) => {
    const isSelected = selectedVideo?.id === videoId;
    const cleanFaqs = isSelected
      ? draftFaqs.filter(
          (f) => f.question.trim().length > 0 && f.answer.trim().length > 0
        )
      : undefined;

    const updated = await patchVideo(videoId, {
      scheduledPublishAt: scheduledIso,
      published: false,
      ...(isSelected ? { chapters: draftChapters, faqs: cleanFaqs } : {}),
    });
    if (updated) {
      setScheduleModalVideoId(null);
      setSavedNotice(
        `${updated.title} scheduled for ${formatDateTimeShort(scheduledIso)}`
      );
    }
  };

  const handleClearSchedule = async (videoId: string) => {
    const updated = await patchVideo(videoId, { scheduledPublishAt: null });
    if (updated) {
      setScheduleModalVideoId(null);
      setSavedNotice(`Schedule cleared for ${updated.title}`);
    }
  };

  const togglePublish = async (video: VideoRecord) => {
    await patchVideo(video.id, { published: !video.published });
  };

  const handleChangeVideoTier = async (
    videoId: string,
    subscriptionType: SubscriptionTier
  ) => {
    const updated = await patchVideo(videoId, { subscriptionType });
    if (updated) {
      setSavedNotice(
        `Moved "${updated.title}" to ${subscriptionType} package`
      );
    }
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
        setVideos((prev) =>
          prev.map((v) => (v.id === video.id ? data.video! : v))
        );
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

  const handleSaveHistoryRow = async (
    videoId: string,
    patch: { title: string; category: string; published: boolean }
  ): Promise<boolean> => {
    const updated = await patchVideo(videoId, patch);
    if (updated) {
      setSavedNotice(updated.title);
      return true;
    }
    return false;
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
    await patchVideo(selectedVideo.id, { faqs: nextFaqs });
  };

  const saveSingleFaq = async () => {
    if (!selectedVideo) return;
    setSavedNotice(null);
    const cleanFaqs = draftFaqs.filter(
      (f) => f.question.trim().length > 0 && f.answer.trim().length > 0
    );
    const updated = await patchVideo(selectedVideo.id, { faqs: cleanFaqs });
    if (updated) {
      setDraftFaqs(updated.faqs || []);
      setEditingFaqId(null);
      setSavedNotice("FAQ saved");
    }
  };

  const saveChapterEdits = async (publishNow?: boolean) => {
    if (!selectedVideo) return;
    setSavedNotice(null);
    const cleanFaqs = draftFaqs.filter(
      (f) => f.question.trim().length > 0 && f.answer.trim().length > 0
    );
    const updated = await patchVideo(selectedVideo.id, {
      chapters: draftChapters,
      faqs: cleanFaqs,
      ...(publishNow !== undefined ? { published: publishNow } : {}),
    });
    if (updated) {
      setDraftFaqs(updated.faqs || []);
      setEditingFaqId(null);
      setSavedNotice(
        publishNow
          ? `${updated.title} published & FAQs synced to AI Support`
          : `${updated.title} saved`
      );
    }
  };

  const publishedCount = videos.filter((v) => v.published).length;
  const scheduledCount = videos.filter(
    (v) => !v.published && Boolean(v.scheduledPublishAt)
  ).length;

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
        onLogout={() => {
          setUserLoggedIn(false);
          router.push("/");
        }}
        counts={{
          videos: videos.length,
          published: publishedCount,
          scheduled: scheduledCount,
          users: users.length,
          plans: plans.length,
        }}
      />

      <div className="min-w-0 space-y-6">
        {(activeSection === "therapies" || activeSection === "users") && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-slate-950 sm:text-2xl">
                {SECTION_TITLES[activeSection]}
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
              onTogglePublish={(vid) => void togglePublish(vid)}
            />
          ) : activeSection === "therapies" ? (
            showBreakpointsWorkspace && selectedVideo ? (
              <AdminTherapyWorkspace
                videos={videos}
                selectedVideo={selectedVideo}
                draftChapters={draftChapters}
                draftFaqs={draftFaqs}
                editingFaqId={editingFaqId}
                uploadTierPreset={uploadTierPreset}
                isAnalyzingNew={isAnalyzingNew}
                savingId={savingId}
                reanalyzingId={reanalyzingId}
                onSelectVideo={setSelectedId}
                onUploaded={handleUploaded}
                onAnalyzingChange={setIsAnalyzingNew}
                onTogglePublish={(vid) => void togglePublish(vid)}
                onReanalyze={(vid) => void handleReanalyze(vid)}
                onDelete={(vid) => void handleDelete(vid)}
                onSaveEdits={(pub) => void saveChapterEdits(pub)}
                onOpenSchedule={(id) => setScheduleModalVideoId(id)}
                onUpdateChapterTitle={updateChapterTitle}
                onAddBreakpoint={addBreakpoint}
                onRemoveBreakpoint={removeBreakpoint}
                onUpdateFaqField={updateFaqField}
                onSetEditingFaqId={setEditingFaqId}
                onResetDraftFaqs={() => {
                  setDraftFaqs(selectedVideo.faqs || []);
                  setEditingFaqId(null);
                }}
                onAddFaqItem={addFaqItem}
                onSaveSingleFaq={() => void saveSingleFaq()}
                onRemoveFaqItem={(id) => void removeFaqItem(id)}
              />
            ) : (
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

        {activeSection === "therapies" && (
          <AdminVideosHistoryTable
            videos={videos}
            selectedVideoId={selectedVideo?.id}
            showBreakpointsWorkspace={showBreakpointsWorkspace}
            isAnalyzingNew={isAnalyzingNew}
            savingId={savingId}
            reanalyzingId={reanalyzingId}
            onStartNewUpload={() => {
              setActiveSection("therapies");
              setShowBreakpointsWorkspace(false);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onInspectVideo={(videoId) => {
              setActiveSection("therapies");
              setSelectedId(videoId);
              setShowBreakpointsWorkspace(true);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onScheduleVideo={(videoId) => setScheduleModalVideoId(videoId)}
            onTogglePublish={(vid) => void togglePublish(vid)}
            onReanalyze={(vid) => void handleReanalyze(vid)}
            onSaveRow={handleSaveHistoryRow}
            onDelete={handleDelete}
          />
        )}
      </div>

      <PublishScheduleCalendarModal
        open={Boolean(scheduleModalVideoId)}
        video={videos.find((v) => v.id === scheduleModalVideoId) ?? null}
        allVideos={videos}
        saving={Boolean(scheduleModalVideoId && savingId === scheduleModalVideoId)}
        onClose={() => setScheduleModalVideoId(null)}
        onConfirmSchedule={handleConfirmSchedule}
        onClearSchedule={handleClearSchedule}
        onSelectVideo={(id) => {
          setSelectedId(id);
          setScheduleModalVideoId(id);
        }}
      />
    </div>
  );
}
