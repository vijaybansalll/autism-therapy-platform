"use client";

import { useEffect, useState } from "react";
import { Maximize2 } from "lucide-react";
import {
  FrogMascot,
  FROG_MASCOT_STATES,
  type FrogMascotState,
} from "@/components/ui/ai-bot";
import { cn } from "@/lib/utils";

export interface FrogMascotDemoProps {
  /** Optional externally controlled mascot state (e.g. synced with voice status). */
  state?: FrogMascotState;
  /** Optional callback when a state is selected in interactive controls. */
  onStateChange?: (state: FrogMascotState) => void;
  /** Render a compact embedded view suitable for panels like AI Voice Support. */
  embedded?: boolean;
  /** Mascot canvas size in CSS pixels. */
  size?: number;
  /** Name displayed on the liquid-glass pill. */
  name?: string;
  /** Custom status text per state; null keeps the pill closed in that state. */
  statusLabels?: Partial<Record<FrogMascotState, string | null>>;
  /** Whether to show the state selector radio group. */
  showStateControls?: boolean;
  /** Whether to show the bottom row of state thumbnails. */
  showThumbnails?: boolean;
  /** Whether to show the Focus mode toggle button. */
  showFocusButton?: boolean;
  /** Whether to show the liquid-glass name/status pill beneath the mascot. */
  showTag?: boolean;
  className?: string;
}

export default function FrogMascotDemo({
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
}: FrogMascotDemoProps = {}) {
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

  // Esc leaves the focus view.
  useEffect(() => {
    if (!focus) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFocus(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focus]);

  if (focus) {
    // Just him, centred, and a way back: the button, or Esc.
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-zinc-50/95 backdrop-blur-sm dark:bg-zinc-950/95">
        <FrogMascot
          state={activeState}
          size={300}
          name={name}
          statusLabels={statusLabels}
          followPointer
        />
        {/* Where Focus was: under him. */}
        <button
          type="button"
          onClick={() => setFocus(false)}
          className="flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm font-medium text-zinc-500 transition-colors hover:text-zinc-900 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-400 dark:hover:text-white"
        >
          Leave focus
          <kbd className="rounded-md border border-zinc-200 px-1.5 text-[11px] font-medium dark:border-white/15">
            Esc
          </kbd>
        </button>
      </div>
    );
  }

  if (embedded) {
    return (
      <div className={cn("relative flex w-full flex-col items-center", className)}>
        {showFocusButton && (
          <button
            type="button"
            onClick={() => setFocus(true)}
            aria-label="Focus AI mascot"
            title="Focus view"
            className="absolute top-0 right-0 z-10 inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white/90 px-2 py-1 text-[11px] font-semibold text-slate-500 shadow-xs transition-colors hover:border-slate-300 hover:text-slate-900"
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
                className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  activeState === option.id
                    ? "bg-slate-950 text-white"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex min-h-[600px] w-full flex-col items-center justify-center gap-6 bg-zinc-50 px-6 py-10 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100",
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
              className="flex flex-wrap justify-center gap-1 rounded-xl border border-zinc-200 bg-white p-1 dark:border-white/10 dark:bg-white/[0.03]"
            >
              {FROG_MASCOT_STATES.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={activeState === option.id}
                  onClick={() => handleSelectState(option.id)}
                  className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                    activeState === option.id
                      ? "bg-zinc-900 text-white dark:bg-white dark:text-black"
                      : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
                  }`}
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
              className="rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm font-medium text-zinc-500 transition-colors hover:text-zinc-900 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-400 dark:hover:text-white"
            >
              Focus
            </button>
          )}
        </div>
      )}

      {/* Every state at once. */}
      {showThumbnails && (
        <div className="mt-2 flex w-full flex-wrap items-start justify-center gap-4">
          {FROG_MASCOT_STATES.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => handleSelectState(option.id)}
              aria-label={`Show ${option.label}`}
              className="rounded-2xl p-1 transition-colors hover:bg-zinc-100 dark:hover:bg-white/[0.04]"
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
  );
}
