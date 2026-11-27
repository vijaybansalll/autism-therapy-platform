"use client";

import { motion } from "motion/react";
import { ArrowRight, Clock, Film, Layers, Play } from "lucide-react";
import type { VideoRecord } from "@/shared/types/domain";
import { formatTimestamp } from "@/shared/utils/format";

interface TherapyCatalogProps {
  videos: VideoRecord[];
  onSelectTherapy: (videoId: string) => void;
}

export function TherapyCatalog({
  videos,
  onSelectTherapy,
}: TherapyCatalogProps) {
  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-12">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200/80 pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
              Therapies
            </h1>
            <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-600 tabular-nums">
              {videos.length}
            </span>
          </div>
          <p className="text-sm text-slate-500">
            Select a guided therapy session to open the video lesson and AI
            Support assistant.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {videos.map((vid, idx) => (
          <motion.button
            key={vid.id}
            type="button"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, delay: idx * 0.04 }}
            onClick={() => onSelectTherapy(vid.id)}
            className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white text-left shadow-xs transition-all hover:border-slate-300 hover:shadow-md"
          >
            <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
              {vid.posterDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={vid.posterDataUrl}
                  alt={vid.title}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-slate-500">
                  <Film className="h-8 w-8" />
                </div>
              )}

              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />

              <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-slate-950/80 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-xs tabular-nums">
                <Clock className="h-3 w-3" />
                {formatTimestamp(vid.duration)}
              </span>

              <span className="absolute inset-0 m-auto flex h-11 w-11 items-center justify-center rounded-full bg-white/95 text-slate-950 opacity-0 shadow-lg transition-all duration-200 group-hover:scale-105 group-hover:opacity-100">
                <Play className="ml-0.5 h-4 w-4 fill-slate-950" />
              </span>
            </div>

            <div className="flex flex-1 flex-col justify-between gap-4 p-4 sm:p-5">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                      {vid.category}
                    </span>
                    <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold capitalize text-indigo-700">
                      {vid.subscriptionType ?? "basic"}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 tabular-nums">
                    <Layers className="h-3 w-3 text-indigo-600" />
                    {vid.chapters.length} steps
                  </span>
                </div>

                <h2 className="line-clamp-1 text-base font-semibold tracking-tight text-slate-950">
                  {vid.title}
                </h2>

                <p className="line-clamp-2 text-xs leading-relaxed text-slate-500">
                  {vid.description || vid.analysis.overview}
                </p>
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs font-semibold text-slate-900">
                <span>Open Therapy</span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-slate-950" />
              </div>
            </div>
          </motion.button>
        ))}
      </div>
    </div>
  );
}
