"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { ArrowLeft } from "lucide-react";
import { AdminBreadcrumbs } from "@/components/features/admin/AdminBreadcrumbs";
import { AdminUploadPanel } from "@/components/features/admin/AdminUploadPanel";
import { Button } from "@/components/ui/button";
import type { SubscriptionTier, VideoRecord } from "@/shared/types/domain";

export function AdminAddTherapyClient({
  defaultSubscriptionType = "basic",
}: {
  defaultSubscriptionType?: SubscriptionTier;
}) {
  const router = useRouter();

  const handleUploaded = (video: VideoRecord) => {
    router.push(`/admin/therapies/${video.id}`);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="space-y-6"
    >
      <AdminBreadcrumbs
        items={[
          { label: "Therapies", href: "/admin/therapies" },
          { label: "Add Therapy" },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="font-display text-xl font-semibold tracking-tight text-slate-950 sm:text-2xl">
            Add a Therapy
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Upload a therapy video to automatically generate captions and FAQs
            explaining what the exercise teaches and what lessons the targeted
            child will get.
          </p>
        </div>

        <Link href="/admin/therapies" prefetch>
          <Button type="button" variant="outline" size="sm">
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Therapies
          </Button>
        </Link>
      </div>

      <AdminUploadPanel
        variant="hero"
        defaultSubscriptionType={defaultSubscriptionType}
        onUploaded={handleUploaded}
      />
    </motion.div>
  );
}
