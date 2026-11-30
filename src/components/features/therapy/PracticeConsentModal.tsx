"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { Camera, Loader2, Mic, ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { POP_VARIANTS, TRANSITION_FAST } from "@/shared/constants/motion";

interface PracticeConsentModalProps {
  open: boolean;
  requesting: boolean;
  error: string | null;
  onAccept: () => void;
  onDecline: () => void;
  onClose: () => void;
}

export function PracticeConsentModal({
  open,
  requesting,
  error,
  onAccept,
  onDecline,
  onClose,
}: PracticeConsentModalProps) {
  React.useEffect(() => {
    if (!open || requesting) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, requesting, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={TRANSITION_FAST}
          onClick={() => {
            if (!requesting) onClose();
          }}
          className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
        >
          <motion.div
            variants={POP_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="practice-consent-title"
            aria-describedby="practice-consent-desc"
            className="surface-popover relative w-full max-w-md rounded-2xl p-5 sm:p-6"
          >
            <button
              type="button"
              aria-label="Close consent dialog"
              onClick={onClose}
              disabled={requesting}
              className="absolute right-3.5 top-3.5 cursor-pointer rounded-full p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 disabled:pointer-events-none"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="mb-3 flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
                <Camera className="h-5 w-5" />
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700 ring-1 ring-slate-200/80">
                <Mic className="h-5 w-5" />
              </div>
            </div>

            <h3
              id="practice-consent-title"
              className="font-display text-base font-semibold tracking-tight text-slate-950"
            >
              Audio &amp; Video Practice Consent
            </h3>
            <p
              id="practice-consent-desc"
              className="mt-1.5 text-xs leading-relaxed text-slate-600 sm:text-sm"
            >
              Allow your webcam and microphone during playback so we can compare
              your therapy movements live with the lesson and share feedback in
              AI Support when the session ends.
            </p>

            <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200/70 bg-emerald-50/50 px-3 py-2 text-[11px] font-medium text-emerald-900">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>Webcam automatically stops when the video session ends.</span>
            </div>

            {error && (
              <p
                role="alert"
                className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
              >
                {error}
              </p>
            )}

            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={onDecline}
                disabled={requesting}
                className="rounded-full text-xs sm:text-sm"
              >
                Decline (Watch Only)
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={onAccept}
                disabled={requesting}
                className="rounded-full text-xs sm:text-sm"
              >
                {requesting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Enabling…
                  </>
                ) : (
                  <>
                    <Camera className="h-3.5 w-3.5" />
                    Accept &amp; Start
                  </>
                )}
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
