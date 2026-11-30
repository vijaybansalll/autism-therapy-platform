"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Maximize2 } from "lucide-react";
import {
  FrogMascot,
  FROG_MASCOT_STATES,
  type FrogMascotState,
} from "@/components/ui/frog-mascot";
import { TRANSITION_FAST } from "@/shared/constants/motion";
import { cn } from "@/shared/utils/cn";

export interface FrogMascotStageProps {
  state?: FrogMascotState;
  onStateChange?: (state: FrogMascotState) => void;
  embedded?: boolean;
  size?: number;
  name?: string;
  statusLabels?: Partial<Record<FrogMascotState, string | null>>;
  showStateControls?: boolean;
  showThumbnails?: boolean;
  showFocusButton?: boolean;
  showTag?: boolean;
  className?: string;
}

export function FrogMascotStage({
  state: controlledState,
  onStateChange,
  embedded = false,
  size,
  name = "Frogurt",
  statusLabels,
  showStateControls = !embedded,
  showThumbnails = !embedded,
  showFocusButton = true,
  showTag = true,
  className,
}: FrogMascotStageProps = {}) {
  const [internalState, setInternalState] = useState<FrogMascotState>("idle");
  const [focus, setFocus] = useState(false);

  const activeState = controlledState ?? internalState;
  const resolvedSize = size ?? (embedded ? 176 : 240);

  const handleSelectState = (next: FrogMascotState) => {
    if (controlledState === undefined) {
      setInternalState(next);
    }
    onStateChange?.(next);
  };

  useEffect(() => {
    if (!focus) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFocus(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focus]);

  const focusOverlay = (
    <AnimatePresence>
      {focus && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={TRANSITION_FAST}
          role="dialog"
          aria-modal="true"
          aria-label="Focused mascot view"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-slate-50/95 backdrop-blur-md"
        >
          <FrogMascot
            state={activeState}
            size={300}
            name={name}
            statusLabels={statusLabels}
            followPointer
          />
          <button
            type="button"
            onClick={() => setFocus(false)}
            className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-600 shadow-sm transition-colors hover:border-slate-300 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
          >
            Leave focus
            <kbd className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-500">
              Esc
            </kbd>
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (embedded) {
    return (
      <>
        {focusOverlay}
        <div className={cn("relative flex w-full flex-col items-center", className)}>
          {showFocusButton && (
            <button
              type="button"
              onClick={() => setFocus(true)}
              aria-label="Focus AI mascot"
              title="Focus view"
              className="absolute right-0 top-0 z-10 inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white/90 px-2 py-1 text-[11px] font-semibold text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
            >
              <Maximize2 className="h-3 w-3" />
              Focus
            </button>
          )}

          <FrogMascot
            state={activeState}
            size={resolvedSize}
            name={name}
            showTag={showTag}
            statusLabels={statusLabels}
            followPointer
          />

          {showStateControls && (
            <div
              role="radiogroup"
              aria-label="What the frog is doing"
              className="mt-3 flex flex-wrap justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1"
            >
              {FROG_MASCOT_STATES.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={activeState === option.id}
                  onClick={() => handleSelectState(option.id)}
                  className={cn(
                    "cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40",
                    activeState === option.id
                      ? "bg-slate-950 text-white"
                      : "text-slate-600 hover:text-slate-950"
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </>
    );
  }

  return (
    <>
      {focusOverlay}
      <div
        className={cn(
          "flex min-h-[600px] w-full flex-col items-center justify-center gap-6 bg-slate-50 px-6 py-10 text-slate-900",
          className
        )}
      >
        <FrogMascot
          state={activeState}
          size={resolvedSize}
          name={name}
          statusLabels={statusLabels}
          followPointer
        />

        {(showStateControls || showFocusButton) && (
          <div className="flex flex-wrap items-center justify-center gap-2">
            {showStateControls && (
              <div
                role="radiogroup"
                aria-label="What the frog is doing"
                className="flex flex-wrap justify-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-xs"
              >
                {FROG_MASCOT_STATES.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={activeState === option.id}
                    onClick={() => handleSelectState(option.id)}
                    className={cn(
                      "cursor-pointer rounded-lg px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40",
                      activeState === option.id
                        ? "bg-slate-950 text-white"
                        : "text-slate-600 hover:text-slate-950"
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            )}
            {showFocusButton && (
              <button
                type="button"
                onClick={() => setFocus(true)}
                className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-600 shadow-xs transition-colors hover:border-slate-300 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
              >
                Focus
              </button>
            )}
          </div>
        )}

        {showThumbnails && (
          <div className="mt-2 flex w-full flex-wrap items-start justify-center gap-4">
            {FROG_MASCOT_STATES.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => handleSelectState(option.id)}
                aria-label={`Show ${option.label}`}
                className="cursor-pointer rounded-2xl p-1 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
              >
                <FrogMascot
                  state={option.id}
                  size={160}
                  name={name}
                  statusLabels={statusLabels}
                />
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
