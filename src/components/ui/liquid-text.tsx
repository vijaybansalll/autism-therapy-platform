"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { EASE_OUT_EXPO } from "@/shared/constants/motion";
import { cn } from "@/shared/utils/cn";

interface LiquidFlipTextProps {
  texts: string[];
  intervalMs?: number;
  className?: string;
}

/**
 * Cycles short taglines with a 3D vertical flip and liquid blur morph.
 */
export function LiquidFlipText({
  texts,
  intervalMs = 2600,
  className,
}: LiquidFlipTextProps) {
  const prefersReducedMotion = useReducedMotion();
  const [index, setIndex] = React.useState(0);

  const count = texts.length;

  React.useEffect(() => {
    if (count <= 1) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % count);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [count, intervalMs]);

  if (count === 0) return null;
  const currentText = texts[index % count];

  return (
    <div
      aria-live="off"
      style={{ perspective: 640 }}
      className="relative inline-flex min-h-[24px] items-center justify-center overflow-hidden px-2"
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={`${index}-${currentText}`}
          initial={
            prefersReducedMotion
              ? { opacity: 0 }
              : {
                  opacity: 0,
                  rotateX: -72,
                  y: 7,
                  scale: 0.94,
                  filter: "blur(8px)",
                }
          }
          animate={
            prefersReducedMotion
              ? { opacity: 1 }
              : {
                  opacity: 1,
                  rotateX: 0,
                  y: 0,
                  scale: 1,
                  filter: "blur(0px)",
                }
          }
          exit={
            prefersReducedMotion
              ? { opacity: 0 }
              : {
                  opacity: 0,
                  rotateX: 72,
                  y: -7,
                  scale: 0.94,
                  filter: "blur(8px)",
                }
          }
          transition={{ duration: 0.42, ease: EASE_OUT_EXPO }}
          style={{ transformOrigin: "50% 50%", willChange: "transform, filter, opacity" }}
          className={cn(
            "font-display inline-block select-none text-sm font-semibold tracking-tight text-slate-600",
            className
          )}
        >
          {currentText}
        </motion.span>
      </AnimatePresence>
    </div>
  );
}
