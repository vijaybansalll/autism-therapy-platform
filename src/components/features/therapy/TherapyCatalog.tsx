"use client";

import * as React from "react";
import { motion } from "motion/react";
import { ArrowRight, Clock, Film, Layers, Play } from "lucide-react";
import { FADE_UP_VARIANTS, SPRING_SNAPPY } from "@/shared/constants/motion";
import type { SubscriptionTier, VideoRecord } from "@/shared/types/domain";
import { cn } from "@/shared/utils/cn";
import { formatTimestamp } from "@/shared/utils/format";

interface TherapyCatalogProps {
  videos: VideoRecord[];
  onSelectTherapy: (videoId: string) => void;
}

const TIER_BADGE_CLASSES: Record<SubscriptionTier, string> = {
  basic: "border-slate-200 bg-slate-50 text-slate-700",
  intermediate: "border-indigo-200 bg-indigo-50 text-indigo-700",
  advance: "border-violet-200 bg-violet-50 text-violet-700",
  ultra: "border-amber-200 bg-amber-50 text-amber-800",
};

export function TherapyCatalog({
  videos,
  onSelectTherapy,
}: TherapyCatalogProps) {
  const [selectedCategory, setSelectedCategory] = React.useState<string>("All");

  const categories = React.useMemo(() => {
    const unique = Array.from(
      new Set(videos.map((v) => v.category).filter(Boolean))
    );
    return ["All", ...unique];
  }, [videos]);

  const visibleVideos = React.useMemo(() => {
    if (selectedCategory === "All") return videos;
    return videos.filter((v) => v.category === selectedCategory);
  }, [videos, selectedCategory]);

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-12">
      <div className="flex flex-col gap-4 border-b border-slate-200/80 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
              Therapies
            </h1>
            <span className="rounded-full border border-slate-200/90 bg-white px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-700 shadow-2xs tabular-nums">
              {visibleVideos.length}
            </span>
          </div>
          <p className="text-sm text-slate-600">
            Select a guided therapy session to open the video lesson and AI
            Support assistant.
          </p>
        </div>

        {categories.length > 2 && (
          <div
            role="tablist"
            aria-label="Filter therapies by category"
            className="flex flex-wrap items-center gap-1.5"
          >
            {categories.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedCategory(cat)}
                  className={cn(
                    "relative cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40",
                    active
                      ? "text-white"
                      : "border border-slate-200/90 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-950"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="catalog-category-pill"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 -z-10 rounded-full bg-slate-950 shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{cat}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {visibleVideos.map((vid, idx) => {
          const tier = vid.subscriptionType ?? "basic";
          return (
            <motion.button
              key={vid.id}
              type="button"
              custom={idx}
              variants={FADE_UP_VARIANTS}
              initial="hidden"
              animate="visible"
              onClick={() => onSelectTherapy(vid.id)}
              className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white text-left shadow-[var(--shadow-card)] transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-200/90 hover:shadow-[var(--shadow-card-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/50 focus-visible:ring-offset-2"
            >
              <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
                {vid.posterDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={vid.posterDataUrl}
                    alt={vid.title}
                    className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-105"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-900 to-indigo-950 text-slate-400">
                    <Film className="h-8 w-8" />
                  </div>
                )}

                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/65 via-slate-950/10 to-transparent" />

                <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-slate-950/80 px-2.5 py-0.5 font-mono text-[11px] font-medium text-white backdrop-blur-xs tabular-nums">
                  <Clock className="h-3 w-3 text-slate-300" />
                  {formatTimestamp(vid.duration)}
                </span>

                <span className="absolute inset-0 m-auto flex h-12 w-12 scale-95 items-center justify-center rounded-full bg-white/95 text-slate-950 opacity-0 shadow-lg transition-all duration-200 group-hover:scale-100 group-hover:opacity-100">
                  <Play className="ml-0.5 h-4 w-4 fill-slate-950" />
                </span>
              </div>

              <div className="flex flex-1 flex-col justify-between gap-4 p-4 sm:p-5">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        {vid.category}
                      </span>
                      <span
                        className={cn(
                          "rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize",
                          TIER_BADGE_CLASSES[tier]
                        )}
                      >
                        {tier}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 tabular-nums">
                      <Layers className="h-3 w-3 text-indigo-600" />
                      {vid.chapters.length} steps
                    </span>
                  </div>

                  <h2 className="font-display line-clamp-1 text-base font-semibold tracking-tight text-slate-950 transition-colors group-hover:text-indigo-700">
                    {vid.title}
                  </h2>

                  <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">
                    {vid.description || vid.analysis.overview}
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs font-semibold text-slate-900">
                  <span className="transition-colors group-hover:text-indigo-700">
                    Open Therapy
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-400 transition-all group-hover:translate-x-1 group-hover:text-indigo-600" />
                </div>
              </div>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
