"use client";

// Scroll + entrance motion for the Floatic landing page. Everything respects
// prefers-reduced-motion: the page wraps itself in <MotionConfig reducedMotion="user">
// (which drops transforms from triggered animations), and scroll-linked effects
// below check useReducedMotion() themselves.

import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
  type HTMLMotionProps,
  type Variants,
} from "framer-motion";
import { useRef } from "react";

export const easeOut = [0.22, 1, 0.36, 1] as const;

export type RevealFrom = "up" | "left" | "right" | "fade" | "scale";

const startOffset: Record<RevealFrom, { x?: number; y?: number; scale?: number }> = {
  up: { y: 36 },
  left: { x: -72 },
  right: { x: 72 },
  fade: {},
  scale: { scale: 0.93, y: 24 },
};

export function revealVariants(from: RevealFrom = "up", delay = 0, duration = 0.85): Variants {
  return {
    // Opacity + transform only (GPU-composited). Animated blur on many large elements at once made scrolling choppy.
    hidden: { opacity: 0, ...startOffset[from] },
    show: { opacity: 1, x: 0, y: 0, scale: 1, transition: { duration, delay, ease: easeOut } },
  };
}

const tags = {
  div: motion.div,
  article: motion.article,
  p: motion.p,
  span: motion.span,
} as const;

type RevealProps = Omit<HTMLMotionProps<"div">, "variants" | "initial" | "whileInView" | "viewport" | "animate"> & {
  as?: keyof typeof tags;
  from?: RevealFrom;
  delay?: number;
  /** Fraction of the element that must be visible before it plays. */
  amount?: number;
  /** false: fades back out when it leaves the viewport, and in again on return. */
  once?: boolean;
  /** Take show/hidden from the nearest Reveal parent instead of watching the viewport itself. */
  inherit?: boolean;
};

/** Plays an entrance when the element scrolls into view. */
export function Reveal({ as = "div", from = "up", delay = 0, amount = 0.25, once = true, inherit = false, ...rest }: RevealProps) {
  const Comp = tags[as] as typeof motion.div;
  const trigger = inherit
    ? {}
    : { initial: "hidden", whileInView: "show", viewport: { once, amount, margin: "0px 0px -6% 0px" } };
  return <Comp variants={revealVariants(from, delay)} {...trigger} {...rest} />;
}

/**
 * Scrubbed with the scroll position: fades and lifts in as it enters from the bottom,
 * and fades/lifts out as it leaves past the top. Used for section headings.
 */
export function ScrollFade({ style, ...rest }: Omit<HTMLMotionProps<"div">, "ref">) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const stops = [0, 0.3, 0.72, 1];
  const opacity = useTransform(scrollYProgress, stops, [0, 1, 1, 0]);
  const y = useTransform(scrollYProgress, stops, [56, 0, 0, -56]);
  // No scroll-linked blur: animating filters on every scroll frame made scrolling choppy.
  return <motion.div ref={ref} style={{ ...style, opacity, ...(reduce ? {} : { y }) }} {...rest} />;
}
