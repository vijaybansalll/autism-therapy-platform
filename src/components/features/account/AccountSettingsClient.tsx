"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  Camera,
  Check,
  Download,
  FileText,
  FolderOpen,
  Trash2,
  UploadCloud,
  User,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { SPRING_SNAPPY, TRANSITION_FAST } from "@/shared/constants/motion";
import { getPlanById } from "@/shared/constants/plans";
import { cn } from "@/shared/utils/cn";
import { formatBytes, formatOrderDate, getInitials } from "@/shared/utils/format";
import { compressImageFile } from "@/client/media/image-compress";
import {
  addUserDocument,
  removeUserDocument,
  saveUserProfile,
  useUserStore,
  type DocumentCategory,
  type UserProfile,
} from "@/client/store/user-store";

type SettingsTabId = "basic" | "documents";

const DOCUMENT_CATEGORIES: readonly DocumentCategory[] = [
  "Medical History",
  "Assessment / Evaluation",
  "Therapy Plan / IEP",
  "Prescription / Report",
  "Other",
] as const;

const MAX_DOCUMENT_BYTES = 2 * 1024 * 1024; // 2 MB per file for local persistence

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Could not read file"));
      }
    };
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

export function AccountSettingsClient() {
  const { profile, enrolledPlan, documents, hydrated } = useUserStore();
  const [activeTab, setActiveTab] = React.useState<SettingsTabId>("basic");

  const [form, setForm] = React.useState<UserProfile>(profile);
  const [saved, setSaved] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const [docCategory, setDocCategory] =
    React.useState<DocumentCategory>("Medical History");
  const [docNotes, setDocNotes] = React.useState("");
  const [docError, setDocError] = React.useState<string | null>(null);
  const [docNotice, setDocNotice] = React.useState<string | null>(null);
  const [isDraggingDoc, setIsDraggingDoc] = React.useState(false);
  const [uploadingDoc, setUploadingDoc] = React.useState(false);
  const docInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    setForm(profile);
  }, [profile]);

  const activePlanMeta = enrolledPlan ? getPlanById(enrolledPlan) : null;

  const handleAvatarUpload = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file || !file.type.startsWith("image/")) return;
    const dataUrl = await compressImageFile(file, {
      mode: "square",
      targetSize: 256,
      quality: 0.85,
    });
    const updated = { ...form, avatarDataUrl: dataUrl };
    setForm(updated);
    saveUserProfile(updated);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2200);
  };

  const handleRemoveAvatar = () => {
    const updated = { ...form, avatarDataUrl: null };
    setForm(updated);
    saveUserProfile(updated);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveUserProfile({
      ...form,
      name: form.name.trim() || "Caregiver",
      email: form.email.trim(),
    });
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2400);
  };

  const handleUploadDocuments = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setDocError(null);
    setDocNotice(null);
    setUploadingDoc(true);

    try {
      let uploadedCount = 0;
      for (const file of Array.from(files)) {
        if (file.size > MAX_DOCUMENT_BYTES) {
          setDocError(
            `"${file.name}" exceeds the 2 MB browser limit. Please compress or upload a smaller file.`
          );
          continue;
        }
        const dataUrl = await readFileAsDataUrl(file);
        const result = addUserDocument({
          name: file.name,
          category: docCategory,
          mimeType: file.type || "application/octet-stream",
          size: file.size,
          dataUrl,
          notes: docNotes.trim() || undefined,
        });
        if (!result.ok) {
          setDocError(result.error);
          break;
        }
        uploadedCount += 1;
      }

      if (uploadedCount > 0) {
        setDocNotes("");
        setDocNotice(
          `Uploaded ${uploadedCount} ${uploadedCount === 1 ? "document" : "documents"} to ${docCategory}.`
        );
      }
    } catch {
      setDocError("Unable to read the selected document. Please try again.");
    } finally {
      setUploadingDoc(false);
    }
  };

  const tabs: Array<{
    id: SettingsTabId;
    label: string;
    description: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    {
      id: "basic",
      label: "Basic Information",
      description: "Profile photo & learner details",
      icon: User,
    },
    {
      id: "documents",
      label: "Document Management",
      description: "Medical history & therapy docs",
      icon: FolderOpen,
      badge: hydrated ? documents.length : undefined,
    },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-8 pb-12">
      <div className="flex flex-col gap-2 border-b border-slate-200/80 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
            Account Settings
          </h1>
          <p className="text-sm text-slate-600">
            Manage your basic profile details and caregiver medical documents.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 self-start rounded-full border border-slate-200/90 bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-2xs sm:self-auto">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          {activePlanMeta ? `${activePlanMeta.title} Plan` : "Free Preview"}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left-Side Vertical Tab Navigation */}
        <aside className="lg:col-span-4 xl:col-span-3">
          <nav
            role="tablist"
            aria-label="Account settings sections"
            aria-orientation="vertical"
            className="surface-card flex flex-row gap-1.5 rounded-2xl p-2 lg:flex-col"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "relative z-10 flex flex-1 cursor-pointer items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 lg:flex-none",
                    active
                      ? "text-indigo-700"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-950"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="account-settings-tab-pill"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 -z-10 rounded-xl bg-indigo-50 ring-1 ring-indigo-200/90"
                    />
                  )}
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0",
                        active ? "text-indigo-600" : "text-slate-400"
                      )}
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-semibold sm:text-sm">
                        {tab.label}
                      </span>
                      <span className="hidden truncate text-[11px] font-normal text-slate-500 lg:block">
                        {tab.description}
                      </span>
                    </span>
                  </span>
                  {tab.badge !== undefined && tab.badge > 0 && (
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums",
                        active
                          ? "bg-indigo-100 text-indigo-700"
                          : "bg-slate-100 text-slate-600"
                      )}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Right-Side Tab Content */}
        <div className="lg:col-span-8 xl:col-span-9">
          {!hydrated ? (
            <div
              aria-label="Loading account settings"
              className="space-y-6 rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-6">
                <div className="flex items-center gap-4">
                  <Skeleton className="h-20 w-20 rounded-full" />
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-28 rounded-md" />
                    <Skeleton className="h-3 w-52 rounded-md" />
                  </div>
                </div>
                <Skeleton className="h-8 w-28 rounded-full" />
              </div>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div key={i} className="space-y-1.5">
                    <Skeleton className="h-3.5 w-24 rounded-md" />
                    <Skeleton className="h-10 w-full rounded-xl" />
                  </div>
                ))}
              </div>
            </div>
          ) : activeTab === "basic" ? (
            <motion.form
              key="tab-basic-info"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={TRANSITION_FAST}
              onSubmit={handleSubmit}
              className="surface-card space-y-6 rounded-2xl p-6 sm:p-8"
            >
              <div className="flex flex-col gap-5 border-b border-slate-100 pb-6 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4">
                  <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-100 text-lg font-semibold text-slate-700">
                    {form.avatarDataUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={form.avatarDataUrl}
                        alt={form.name}
                        className="h-full w-full object-cover"
                      />
                    ) : form.name.trim() ? (
                      <span>{getInitials(form.name)}</span>
                    ) : (
                      <User className="h-7 w-7 text-slate-400" />
                    )}
                  </div>

                  <div className="space-y-1">
                    <h2 className="text-sm font-semibold text-slate-950">
                      Profile Picture
                    </h2>
                    <p className="text-xs text-slate-500">
                      Shown in the navigation bar and on caregiver activity.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      void handleAvatarUpload(e.target.files);
                      e.target.value = "";
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-full px-4 text-xs"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    {form.avatarDataUrl ? "Change Photo" : "Upload Photo"}
                  </Button>
                  {form.avatarDataUrl && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleRemoveAvatar}
                      className="rounded-full text-xs text-slate-500 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </Button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="account-name"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Full Name
                  </label>
                  <Input
                    id="account-name"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Your name"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="account-email"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Email Address
                  </label>
                  <Input
                    id="account-email"
                    type="email"
                    value={form.email}
                    onChange={(e) =>
                      setForm({ ...form, email: e.target.value })
                    }
                    placeholder="you@example.com"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="account-role"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Role on Autism
                  </label>
                  <Input
                    id="account-role"
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                    placeholder="Parent / Caregiver"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="account-focus"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Primary Therapy Focus
                  </label>
                  <Input
                    id="account-focus"
                    value={form.therapyFocus}
                    onChange={(e) =>
                      setForm({ ...form, therapyFocus: e.target.value })
                    }
                    placeholder="e.g. Speech & Joint Attention"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="child-name"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Learner / Child Name
                  </label>
                  <Input
                    id="child-name"
                    value={form.childName}
                    onChange={(e) =>
                      setForm({ ...form, childName: e.target.value })
                    }
                    placeholder="Child's first name"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="child-age"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Learner Age
                  </label>
                  <Input
                    id="child-age"
                    value={form.childAge}
                    onChange={(e) =>
                      setForm({ ...form, childAge: e.target.value })
                    }
                    placeholder="e.g. 6 years"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="account-bio"
                  className="text-xs font-semibold text-slate-700"
                >
                  Caregiver Notes &amp; Goals
                </label>
                <Textarea
                  id="account-bio"
                  value={form.bio}
                  onChange={(e) => setForm({ ...form, bio: e.target.value })}
                  placeholder="Share brief therapy goals or daily routine notes..."
                  className="min-h-[96px]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
                <span className="text-xs text-slate-400">
                  Changes sync immediately across your user workspace.
                </span>

                <div className="flex items-center gap-3">
                  {saved && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                      <Check className="h-3.5 w-3.5" />
                      Saved
                    </span>
                  )}
                  <Button
                    type="submit"
                    className="rounded-full px-6 text-xs sm:text-sm"
                  >
                    Save Changes
                  </Button>
                </div>
              </div>
            </motion.form>
          ) : (
            <motion.div
              key="tab-document-management"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={TRANSITION_FAST}
              className="space-y-6"
            >
              <div className="surface-card space-y-5 rounded-2xl p-6 sm:p-8">
                <div className="space-y-1 border-b border-slate-100 pb-4">
                  <h2 className="font-display text-base font-semibold text-slate-950">
                    Upload Medical &amp; Therapy Documents
                  </h2>
                  <p className="text-xs text-slate-500">
                    Store previous medical history records, evaluations, IEPs,
                    and clinical reports securely in your account.
                  </p>
                </div>

                <AnimatePresence>
                  {docError && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      role="alert"
                      className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800"
                    >
                      <span className="flex items-center gap-1.5">
                        <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                        {docError}
                      </span>
                      <button
                        type="button"
                        aria-label="Dismiss error"
                        onClick={() => setDocError(null)}
                        className="cursor-pointer rounded-full p-1 text-rose-500 hover:bg-rose-100"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </motion.div>
                  )}

                  {docNotice && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      role="status"
                      className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800"
                    >
                      <span className="flex items-center gap-1.5">
                        <Check className="h-4 w-4 text-emerald-600" />
                        {docNotice}
                      </span>
                      <button
                        type="button"
                        aria-label="Dismiss notice"
                        onClick={() => setDocNotice(null)}
                        className="cursor-pointer rounded-full p-1 text-emerald-600 hover:bg-emerald-100"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="doc-category"
                      className="text-xs font-semibold text-slate-700"
                    >
                      Document Type
                    </label>
                    <select
                      id="doc-category"
                      value={docCategory}
                      onChange={(e) =>
                        setDocCategory(e.target.value as DocumentCategory)
                      }
                      className="h-10 w-full rounded-xl border border-slate-200/95 bg-white px-3 text-sm font-medium text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    >
                      {DOCUMENT_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="doc-notes"
                      className="text-xs font-semibold text-slate-700"
                    >
                      Document Notes (optional)
                    </label>
                    <Input
                      id="doc-notes"
                      value={docNotes}
                      onChange={(e) => setDocNotes(e.target.value)}
                      placeholder="e.g. Speech assessment from Dr. Rao"
                    />
                  </div>
                </div>

                <input
                  ref={docInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg,.webp"
                  className="hidden"
                  onChange={(e) => {
                    void handleUploadDocuments(e.target.files);
                    e.target.value = "";
                  }}
                />

                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => docInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      docInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingDoc(true);
                  }}
                  onDragLeave={() => setIsDraggingDoc(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingDoc(false);
                    void handleUploadDocuments(e.dataTransfer.files);
                  }}
                  className={cn(
                    "flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40",
                    isDraggingDoc
                      ? "border-indigo-400 bg-indigo-50/50"
                      : "border-slate-200 bg-slate-50/60 hover:border-indigo-300 hover:bg-indigo-50/20"
                  )}
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-indigo-200/80 bg-white text-indigo-600 shadow-2xs">
                    <UploadCloud className="h-5 w-5" />
                  </div>
                  <p className="mt-3 text-sm font-semibold text-slate-900">
                    {uploadingDoc
                      ? "Uploading document..."
                      : "Click to upload or drag & drop documents"}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Supports PDF, Word, TXT, and images (up to 2 MB per file)
                  </p>
                </div>
              </div>

              <div className="surface-card overflow-hidden rounded-2xl">
                <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-indigo-600" />
                    <h3 className="font-display text-sm font-semibold text-slate-950">
                      Uploaded Documents
                    </h3>
                  </div>
                  <Badge variant="secondary" className="tabular-nums">
                    {documents.length}
                  </Badge>
                </div>

                {documents.length === 0 ? (
                  <EmptyState
                    compact
                    icon={FolderOpen}
                    title="No documents uploaded yet"
                    description="Upload previous medical history, evaluations, or therapy plans above so they stay organized in one place."
                  />
                ) : (
                  <div className="divide-y divide-slate-100">
                    {documents.map((doc) => (
                      <div
                        key={doc.id}
                        className="flex flex-col justify-between gap-3 px-6 py-4 transition hover:bg-slate-50/70 sm:flex-row sm:items-center"
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-indigo-600">
                            <FileText className="h-4 w-4" />
                          </div>
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate text-xs font-semibold text-slate-950 sm:text-sm">
                                {doc.name}
                              </p>
                              <Badge variant="default" className="text-[10px]">
                                {doc.category}
                              </Badge>
                            </div>
                            <p className="text-[11px] text-slate-500 tabular-nums">
                              {formatBytes(doc.size)} · Uploaded{" "}
                              {formatOrderDate(doc.uploadedAt)}
                            </p>
                            {doc.notes && (
                              <p className="text-xs text-slate-600">
                                {doc.notes}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <a
                            href={doc.dataUrl}
                            download={doc.name}
                            aria-label={`Download ${doc.name}`}
                          >
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-8 rounded-full px-3 text-xs"
                            >
                              <Download className="h-3.5 w-3.5" />
                              Download
                            </Button>
                          </a>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Delete ${doc.name}`}
                            onClick={() => removeUserDocument(doc.id)}
                            className="h-8 w-8 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
}
