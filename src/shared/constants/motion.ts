import type { Transition, Variants } from "motion/react";

export const SPRING_SNAPPY: Transition = {
  type: "spring",
  stiffness: 460,
  damping: 34,
  mass: 0.85,
};

export const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

export const TRANSITION_FAST: Transition = {
  duration: 0.16,
  ease: EASE_OUT_EXPO,
};

const TRANSITION_BASE: Transition = {
  duration: 0.24,
  ease: EASE_OUT_EXPO,
};

export const FADE_UP_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 10 },
  visible: (index = 0) => ({
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.24,
      delay: Math.min(index * 0.04, 0.28),
      ease: EASE_OUT_EXPO,
    },
  }),
};

export const POP_VARIANTS: Variants = {
  hidden: { opacity: 0, scale: 0.96, y: 6 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: TRANSITION_FAST,
  },
  exit: {
    opacity: 0,
    scale: 0.96,
    y: 4,
    transition: { duration: 0.12, ease: "easeIn" },
  },
};

export const PANEL_SWITCH_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 8, scale: 0.985 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: TRANSITION_BASE,
  },
  exit: {
    opacity: 0,
    y: -6,
    scale: 0.985,
    transition: { duration: 0.14, ease: "easeIn" },
  },
};
