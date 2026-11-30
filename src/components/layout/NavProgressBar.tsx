"use client";

import { AnimatePresence, motion } from "motion/react";

export function NavProgressBar({ active }: { active: boolean }) {
  return (
    <AnimatePresence>
      {active && (
        <motion.div
          initial={{ scaleX: 0, opacity: 1 }}
          animate={{ scaleX: 0.85, opacity: 1 }}
          exit={{ scaleX: 1, opacity: 0 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
          style={{ transformOrigin: "left" }}
          className="absolute left-0 right-0 top-0 h-[2px] bg-gradient-to-r from-indigo-500 via-indigo-600 to-violet-500"
        />
      )}
    </AnimatePresence>
  );
}
