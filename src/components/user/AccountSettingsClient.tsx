"use client";

import * as React from "react";
import { motion } from "motion/react";
import { Camera, Check, Trash2, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { getPlanById } from "@/lib/subscriptions-data";
import {
  saveUserProfile,
  useUserStore,
  type UserProfile,
} from "@/lib/user-client-store";

async function compressAvatarFile(file: File): Promise<string> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read image"));
    reader.readAsDataURL(file);
  });

  if (typeof document === "undefined") return rawUrl;

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const size = 256;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(rawUrl);
        return;
      }
      const minSide = Math.min(img.width, img.height);
      const sx = (img.width - minSide) / 2;
      const sy = (img.height - minSide) / 2;
      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => resolve(rawUrl);
    img.src = rawUrl;
  });
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AccountSettingsClient() {
  const { profile, enrolledPlan } = useUserStore();
  const [form, setForm] = React.useState<UserProfile>(profile);
  const [saved, setSaved] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    setForm(profile);
  }, [profile]);

  const activePlanMeta = enrolledPlan ? getPlanById(enrolledPlan) : null;

  const handleAvatarUpload = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file || !file.type.startsWith("image/")) return;
    const dataUrl = await compressAvatarFile(file);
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

  return (
    <div className="mx-auto max-w-3xl space-y-8 pb-12">
      <div className="flex flex-col gap-2 border-b border-slate-200/80 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
            Account Settings
          </h1>
          <p className="text-sm text-slate-500">
            Manage your profile photo, personal details, and learner preferences.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 self-start rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 sm:self-auto">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          {activePlanMeta ? `${activePlanMeta.title} Plan` : "Free Preview"}
        </div>
      </div>

      <motion.form
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        onSubmit={handleSubmit}
        className="space-y-6 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs sm:p-8"
      >
        {/* Profile Picture Block */}
        <div className="flex flex-col gap-5 border-b border-slate-100 pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-100 text-lg font-semibold text-slate-700">
              {form.avatarDataUrl ? (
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
                handleAvatarUpload(e.target.files);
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

        {/* Basic Account & Therapy Information */}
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
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="you@example.com"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="account-role"
              className="text-xs font-semibold text-slate-700"
            >
              Role on KindStep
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
              onChange={(e) => setForm({ ...form, childName: e.target.value })}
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
              onChange={(e) => setForm({ ...form, childAge: e.target.value })}
              placeholder="e.g. 6 years"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="account-bio"
            className="text-xs font-semibold text-slate-700"
          >
            Caregiver Notes & Goals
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
            <Button type="submit" className="rounded-full px-6 text-xs sm:text-sm">
              Save Changes
            </Button>
          </div>
        </div>
      </motion.form>
    </div>
  );
}
