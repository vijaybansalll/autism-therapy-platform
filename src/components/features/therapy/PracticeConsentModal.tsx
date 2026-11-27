"use client";

import { motion, AnimatePresence } from "motion/react";
import { Camera, Loader2, Mic, ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";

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
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="practice-consent-title"
            className="relative w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6"
          >
            <button
              type="button"
              aria-label="Close consent dialog"
              onClick={onClose}
              className="absolute right-3.5 top-3.5 cursor-pointer rounded-full p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="mb-3 flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <Camera className="h-5 w-5" />
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                <Mic className="h-5 w-5" />
              </div>
            </div>

            <h3
              id="practice-consent-title"
              className="text-base font-semibold tracking-tight text-slate-950"
            >
              Audio &amp; Video Practice Consent
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
              Allow your webcam and microphone during playback so we can compare
              your therapy movements live with the lesson and share feedback in
              AI Support when the session ends.
            </p>

            <div className="mt-3 flex items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-2 text-[11px] font-medium text-slate-600">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>Webcam automatically stops when the video session ends.</span>
            </div>

            {error && (
              <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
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
