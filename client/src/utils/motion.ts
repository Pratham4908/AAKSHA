/**
 * Shared Framer Motion choreography tokens across all AAKSHA Studio routes.
 * Consistent easing and restrained timing keep UI cohesive and photography-first.
 */
export const STUDIO_EASE = [0.22, 1, 0.36, 1] as const;

export const STUDIO_TRANSITION = {
  duration: 0.28,
  ease: STUDIO_EASE,
};

export const STUDIO_SPRING = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 30,
};

export function getStaggerContainer(reducedMotion: boolean) {
  return {
    hidden: { opacity: reducedMotion ? 1 : 0 },
    show: {
      opacity: 1,
      transition: reducedMotion
        ? { duration: 0.01 }
        : { staggerChildren: 0.055, delayChildren: 0.03 },
    },
  };
}

export function getStaggerItem(reducedMotion: boolean) {
  return {
    hidden: reducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 },
    show: {
      opacity: 1,
      y: 0,
      transition: reducedMotion ? { duration: 0.01 } : { duration: 0.3, ease: STUDIO_EASE },
    },
  };
}

export function getSectionReveal(reducedMotion: boolean, delay = 0) {
  if (reducedMotion) {
    return {
      initial: { opacity: 1, y: 0 },
      whileInView: { opacity: 1, y: 0 },
      viewport: { once: true },
      transition: { duration: 0.01 },
    };
  }
  return {
    initial: { opacity: 0, y: 14 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, amount: 0.12 },
    transition: { duration: 0.32, delay, ease: STUDIO_EASE },
  };
}
