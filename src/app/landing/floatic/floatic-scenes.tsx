"use client";

// Larger scroll-scrubbed scenes for the Floatic landing page, plus Lenis smooth scroll.
// Each scene reads plain window scroll, so it works with or without Lenis, and falls
// back to its finished state when the visitor prefers reduced motion.

import {
  easeInOut,
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { ReactLenis, useLenis } from "lenis/react";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

/** Scales wheel/trackpad input; set by scenes that want a slower "damping zone" (1 = normal). */
let scrollInputScale = 1;

/** Lenis on the document. Off for reduced motion, where native scrolling is kinder. */
export function SmoothScroll() {
  const reduce = useReducedMotion();
  if (reduce) return null;
  return (
    <ReactLenis
      root
      options={{
        // Overall scrub rate: each wheel/trackpad step moves 80% as far, with a slightly heavier glide.
        lerp: 0.075,
        wheelMultiplier: 0.8,
        anchors: { offset: -72 },
        // Runs before Lenis applies each wheel/touch delta (Lenis copies wheelMultiplier at start-up,
        // so this is the supported way to change input strength on the fly).
        virtualScroll: (data) => { if (scrollInputScale !== 1) { data.deltaY *= scrollInputScale; data.deltaX *= scrollInputScale; } return true; },
      }}
    />
  );
}

function FillWord({ progress, range, children }: { progress: MotionValue<number>; range: [number, number]; children: string }) {
  const opacity = useTransform(progress, range, [0.13, 1]); // opacity only: per-word blur filters were costly
  return <motion.span style={{ opacity }}>{children} </motion.span>;
}

/** A statement whose words light up one by one as it scrolls through the viewport. */
export function WordFill({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.85", "end 0.4"] });
  const words = text.split(" ");
  if (reduce) return <p ref={ref} className={className}>{text}</p>;
  return (
    <p ref={ref} className={className} aria-label={text}>
      <span aria-hidden="true">{words.map((w, i) => <FillWord key={i} progress={scrollYProgress} range={[i / words.length, (i + 1) / words.length]}>{w}</FillWord>)}</span>
    </p>
  );
}

/** Vertical line that draws down beside a list as it scrolls past. */
export function ProgressRail({ className }: { className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.7", "end 0.55"] });
  return <span ref={ref} className={className} aria-hidden="true"><motion.i style={{ scaleY: scrollYProgress }} /></span>;
}

// ---- Drop scene: ball (vh / vw units). Ball timings are in "ball progress" (bp), the
// first BALL_SPAN of the scene; the wall break uses the rest. ----
const BALL_SPAN = 0.6;
const FLOOR = 68;          // floor line, vh from the top of the stage
export const BALL_START_VH = 3;
export const BALL_SIZE = 64;
export const DROP_SCENE_START = 0.7; // scene progress 0 = scene top at 70% of the screen
const START = BALL_START_VH; // ball starts just inside the stage's top edge, dropping out from under the section above
const IMPACT1 = 0.24;      // first touchdown
const BOUNCE_END = 0.4;    // second touchdown, where it shatters
const BOUNCE_H = 16;       // rebound height, vh
const SHATTER = 0.42;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const squash = (p: number, at: number, len = 0.025) => (p >= at && p <= at + len ? Math.sin(Math.PI * (p - at) / len) : 0);

function ballY(p: number) {
  if (p < IMPACT1) { const t = p / IMPACT1; return START + (FLOOR - START) * t * t; } // gravity
  if (p < BOUNCE_END && p > IMPACT1 + 0.02) { const t = (p - IMPACT1 - 0.02) / (BOUNCE_END - IMPACT1 - 0.02); return FLOOR - BOUNCE_H * 4 * t * (1 - t); }
  return FLOOR;
}
/** Downward speed, 0..1, for stretch and motion blur. */
function ballSpeed(p: number) {
  if (p < IMPACT1) return (p / IMPACT1) ** 2;
  if (p > IMPACT1 + 0.02 && p < BOUNCE_END) { const t = (p - IMPACT1 - 0.02) / (BOUNCE_END - IMPACT1 - 0.02); return Math.abs(1 - 2 * t) * 0.5; }
  return 0;
}

// The small balls it breaks into: horizontal travel (vw), arc height (vh), size (px), flight time (bp).
const SHARDS = [
  { dx: -36, h: 26, s: 26, d: 0.15 }, { dx: -22, h: 42, s: 18, d: 0.13 }, { dx: -9, h: 20, s: 14, d: 0.1 },
  { dx: 7, h: 48, s: 22, d: 0.14 }, { dx: 16, h: 24, s: 12, d: 0.11 }, { dx: 28, h: 36, s: 20, d: 0.15 },
  { dx: 41, h: 18, s: 16, d: 0.12 }, { dx: -45, h: 12, s: 12, d: 0.11 }, { dx: -1, h: 56, s: 16, d: 0.16 },
];
const COVER_PX = 3400; // a bloom this wide covers any viewport

function Shard({ p, dx, h, s, d, i }: { p: MotionValue<number>; dx: number; h: number; s: number; d: number; i: number }) {
  const land = SHATTER + d;
  const bloomStart = land + (i % 3) * 0.012;
  const x = useTransform(p, (v) => `${dx * clamp01((v - SHATTER) / d)}vw`);
  const y = useTransform(p, (v) => { const t = clamp01((v - SHATTER) / d); return `${FLOOR - h * 4 * t * (1 - t)}vh`; });
  const show = useTransform(p, (v) => (v < SHATTER ? 0 : 1));
  const sphere = useTransform(p, [bloomStart, bloomStart + 0.03], [1, 0]);
  // Blooms are drawn at full size and scaled down, so they stay crisp as they grow.
  const bloom = useTransform(p, (v) => (s + (COVER_PX - s) * clamp01((v - bloomStart) / 0.22) ** 2.6) / COVER_PX);
  const shadow = useTransform(p, (v) => { const t = clamp01((v - SHATTER) / d); return 0.25 + 0.75 * (1 - 4 * t * (1 - t)); });
  const shadowOpacity = useTransform(p, (v) => { const t = clamp01((v - SHATTER) / d); return v < SHATTER ? 0 : 0.6 * (1 - 4 * t * (1 - t)) * (1 - clamp01((v - bloomStart) / 0.03)); });
  return (
    <motion.span className="drop-shard" style={{ x, y, opacity: show, width: s, height: s, marginLeft: -s / 2, marginTop: -s }}>
      <motion.span className="drop-shard-shadow" style={{ scaleX: shadow, opacity: shadowOpacity }} />
      <motion.span className="drop-bloom" style={{ scale: bloom }} />
      <motion.span className="drop-sphere" style={{ opacity: sphere }} />
    </motion.span>
  );
}

// ---- Wall → space dust. The light surface dissolves along a diagonal front from the top-left;
// each speck is released as the front passes it and drifts up and away. Everything is a pure
// function of scroll progress, so scrolling back reassembles the surface. ----
const LIFT = [0.46, 0.55];       // heading rises to the top
const CARDS_IN = 0.535;          // testimonial cards fade in on the wall once the heading has lifted (staggered)
const DISSOLVE = [0.63, 0.91];   // front travels top-left → bottom-right (starts after a reading pause)
const DUST_LIFE = 0.22;          // in front units: how long a speck stays visible after release
const frontAt = (v: number) => -0.06 + 1.18 * clamp01((v - DISSOLVE[0]) / (DISSOLVE[1] - DISSOLVE[0]));

type Dust = { n: number; x: Float32Array; y: Float32Array; rel: Float32Array; vx: Float32Array; vy: Float32Array; size: Float32Array; phase: Float32Array; tone: Float32Array };

function makeDust(n: number): Dust {
  let seed = 7_2026;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const d: Dust = { n, x: new Float32Array(n), y: new Float32Array(n), rel: new Float32Array(n), vx: new Float32Array(n), vy: new Float32Array(n), size: new Float32Array(n), phase: new Float32Array(n), tone: new Float32Array(n) };
  for (let i = 0; i < n; i++) {
    const x = rand(), y = rand();
    d.x[i] = x; d.y[i] = y;
    d.rel[i] = 0;             // set per viewport aspect in WallDust
    const speed = 0.25 + rand() * 0.9;
    const angle = -Math.PI / 2 - 0.55 + (rand() - 0.5) * 0.9; // up and a little left
    d.vx[i] = Math.cos(angle) * speed; d.vy[i] = Math.sin(angle) * speed;
    d.size[i] = 0.5 + rand() ** 2.2 * 1.8;
    d.phase[i] = rand() * Math.PI * 2;
    d.tone[i] = 0.75 + rand() * 0.25;
  }
  return d;
}

function WallDust({ p }: { p: MotionValue<number> }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let W = 0, H = 0, dust: Dust | null = null, raf = 0;
    const jitter = new Float32Array(1);
    const size = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.max(4000, Math.min(18000, Math.round((W * H) / 80)));
      dust = makeDust(n);
      // Release time matches the CSS mask: a 135deg gradient puts point (x, y) at (x·W + y·H) / (W + H).
      let s2 = 99;
      for (let i = 0; i < n; i++) {
        s2 = (s2 * 16807) % 2147483647; jitter[0] = (s2 / 2147483647) * -0.035;
        dust.rel[i] = (dust.x[i] * W + dust.y[i] * H) / (W + H) + jitter[0];
      }
      draw();
    };
    const draw = () => {
      raf = 0;
      if (!dust) return;
      ctx.clearRect(0, 0, W, H);
      const v = p.get();
      if (v < DISSOLVE[0] || v > DISSOLVE[1] + 0.12) return;
      // (below) dust first would be hidden under the surface, so the surface is drawn first
      const front = frontAt(v) + (v > DISSOLVE[1] ? (v - DISSOLVE[1]) * 1.5 : 0); // keep drifting a little after
      const reach = Math.max(W, H) * 0.55;

      // The remaining surface. Work in coordinates rotated 45°: s runs along the sweep (x + y),
      // u along the front. Ahead of the front + BAND it is solid; inside the band it is a grain
      // of fixed screen-space cells that thin out towards the front, so it erodes speck by speck.
      if (front < 1.1) {
        const k = Math.SQRT1_2, BAND = 70, CELL = 3;
        const sF = front * (W + H) * k;
        const wave = (u: number) => 7 * Math.sin(u * 0.018 + front * 6) + 4 * Math.sin(u * 0.047 - front * 11) + 2 * Math.sin(u * 0.11 + 1.7);
        ctx.fillStyle = "#f2f2ef";
        // solid part
        const uMin = -H * k - 40, uMax = W * k + 40;
        // Close the shape as a true half-plane: out along the normal from both ends of the edge.
        // (Closing at one far corner left the screen's top-right and bottom-left corners uncovered.)
        const far = 3 * (W + H);
        ctx.beginPath();
        for (let u = uMin; u <= uMax; u += 8) {
          const sv = sF + wave(u) + BAND;
          const x = k * (sv + u), y = k * (sv - u);
          if (u === uMin) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        const sEnd = sF + wave(uMax) + BAND + far, sStart = sF + wave(uMin) + BAND + far;
        ctx.lineTo(k * (sEnd + uMax), k * (sEnd - uMax));
        ctx.lineTo(k * (sStart + uMin), k * (sStart - uMin));
        ctx.closePath();
        ctx.fill();
        // grain band
        for (let ui = Math.floor(uMin / CELL); ui <= Math.ceil(uMax / CELL); ui++) {
          const u = ui * CELL, base = sF + wave(u);
          for (let si = Math.floor(base / CELL); si <= Math.ceil((base + BAND) / CELL); si++) {
            const t = (si * CELL - base) / BAND;
            if (t <= 0) continue;
            let h = (ui * 374761393 + si * 668265263) | 0;             // stable per-cell hash
            h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
            const r = (h >>> 0) / 4294967296;
            if (r > t ** 1.35) continue;
            const sv = si * CELL, x = k * (sv + u), y = k * (sv - u);
            if (x < -4 || y < -4 || x > W + 4 || y > H + 4) continue;
            const sz = t > 0.55 ? 4.6 : 1.2 + r * 2.2; // rotated lattice spacing is ~4.2px; overlap on the dense side
            ctx.fillRect(x, y, sz, sz);
          }
        }
      }
      for (let i = 0; i < dust.n; i++) {
        const a = (front - dust.rel[i]) / DUST_LIFE;
        if (a <= 0 || a >= 1) continue;
        const e = a * a * (1.4 - 0.4 * a);                       // starts slow, accelerates
        const swirl = Math.sin(a * 7 + dust.phase[i]) * 14 * a;
        const x = dust.x[i] * W + dust.vx[i] * reach * e + swirl;
        const y = dust.y[i] * H + dust.vy[i] * reach * e + Math.cos(a * 5 + dust.phase[i]) * 8 * a;
        const alpha = (1 - a) ** 1.6 * dust.tone[i];
        const sz = dust.size[i] * (1 - a * 0.5);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = "#f2f2ef";
        ctx.fillRect(x, y, sz, sz);
      }
      ctx.globalAlpha = 1;
    };
    // Draw synchronously: motion values change inside framer's frame loop, so the canvas updates in
    // the same frame as the CSS layers. (Deferring to the next rAF left one blank frame at handover.)
    size();
    const unsub = p.on("change", draw);
    window.addEventListener("resize", size);
    return () => { unsub(); window.removeEventListener("resize", size); cancelAnimationFrame(raf); };
  }, [p]);
  return <canvas ref={canvasRef} className="wall-dust-canvas" />;
}

function useWideScreen() {
  return useSyncExternalStore(
    (cb) => { const m = window.matchMedia("(min-width: 961px)"); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); },
    () => window.matchMedia("(min-width: 961px)").matches,
    () => true,
  );
}

/**
 * Pinned scene. A lit ball falls, squashes, bounces and shatters into smaller balls that
 * bloom into light. The heading fades in during the bloom (mix-blend-mode: difference keeps
 * it readable on dark and light). On wide screens the heading then lifts and the light surface
 * dissolves into space dust from the top-left, revealing the pricing plans as floating panels.
 */
export function DropScene({ children, anchorId, posters, posterNote, wallCards }: { children: ReactNode; anchorId?: string; posters?: ReactNode[]; posterNote?: ReactNode; wallCards?: ReactNode[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const wide = useWideScreen();
  const wall = wide && !reduce && !!posters?.length;
  // Starts while the scene is still rising into view (top at 70% of the screen), so the ball arrives
  // right after the previous section instead of after a screen of empty space.
  const { scrollYProgress: p } = useScroll({ target: ref, offset: [`start ${DROP_SCENE_START}`, "end end"] });
  const bp = useTransform(p, (v) => clamp01(v / BALL_SPAN));

  // Scroll damping zone: while the wall dissolves into dust, the same wheel/trackpad input moves
  // the page less and glides heavier, so the effect plays out slowly. Eased in and out so the
  // speed change is never felt as a jolt; outside the zone Lenis keeps its normal settings.
  const lenis = useLenis();
  useEffect(() => {
    if (!lenis || !wall) return;
    const baseLerp = lenis.options.lerp ?? 0.075;
    const apply = (v: number) => {
      const k = Math.min(clamp01((v - (DISSOLVE[0] - 0.05)) / 0.05), clamp01((DISSOLVE[1] + 0.03 - v) / 0.05));
      scrollInputScale = 1 - 0.6 * k;          // input counts 40% in the middle of the zone
      lenis.options.lerp = baseLerp * (1 - 0.45 * k); // and the glide is heavier
    };
    apply(p.get());
    const unsub = p.on("change", apply);
    return () => { unsub(); scrollInputScale = 1; lenis.options.lerp = baseLerp; };
  }, [lenis, wall, p]);

  const y = useTransform(bp, (v) => `${ballY(v)}vh`);
  const scaleY = useTransform(bp, (v) => 1 + 0.16 * ballSpeed(v) - 0.4 * squash(v, IMPACT1) - 0.3 * squash(v, BOUNCE_END));
  const scaleX = useTransform(bp, (v) => 1 - 0.08 * ballSpeed(v) + 0.32 * squash(v, IMPACT1) + 0.24 * squash(v, BOUNCE_END));
  const blur = useTransform(bp, (v) => 2.4 * ballSpeed(v));
  const filter = useMotionTemplate`blur(${blur}px)`;
  const ballOpacity = useTransform(bp, (v) => (v <= 0 || v >= SHATTER ? 0 : 1)); // appears the instant the ribbon tip arrives
  const nearness = useTransform(bp, (v) => clamp01(1 - (FLOOR - ballY(v)) / (FLOOR - START)));
  const shadowScale = useTransform(nearness, (n) => 0.35 + 0.65 * n);
  const shadowOpacity = useTransform(bp, (v) => (v > SHATTER ? 0 : 0.15 + 0.6 * clamp01(1 - (FLOOR - ballY(v)) / (FLOOR - START))));
  const floorOpacity = useTransform(bp, [0, 0.12, 0.5, 0.62], [0, 1, 1, 0]);
  const impactRing = useTransform(bp, [SHATTER, SHATTER + 0.08], [0.4, 5]);
  const impactOpacity = useTransform(bp, [SHATTER, SHATTER + 0.01, SHATTER + 0.08], [0, 0.55, 0]);
  const coreStart = SHATTER + 0.04;
  const coreBloom = useTransform(bp, (v) => (24 + (COVER_PX - 24) * clamp01((v - coreStart) / 0.26) ** 2.8) / COVER_PX);
  const coreOpacity = useTransform(bp, (v) => (v < coreStart ? 0 : 1));
  // Once the blooms cover the stage, a solid wall takes over from them.
  const worldOpacity = useTransform(p, (v) => (wall && v > LIFT[0] + 0.005 ? 0 : 1));

  const contentOpacity = useTransform(bp, [0.5, 0.68], [0, 1]);
  const contentY = useTransform(p, (v) => {
    const enter = 5 * (1 - clamp01((v / BALL_SPAN - 0.5) / 0.24));
    const lift = wall ? -31 * easeInOut(clamp01((v - LIFT[0]) / (LIFT[1] - LIFT[0]))) : 0;
    return `${enter + lift}vh`;
  });
  const contentScale = useTransform(p, (v) => (wall ? 1 - 0.36 * easeInOut(clamp01((v - LIFT[0]) / (LIFT[1] - LIFT[0]))) : 1));

  // Solid surface until the dust front is actually on screen (front > 0). The canvas draws the
  // whole surface from DISSOLVE[0], so both overlap for a few frames: no gap, no black blink.
  const wallOpacity = useTransform(p, (v) => (v >= LIFT[0] && frontAt(v) <= 0 ? 1 : 0));
  const postersT = useTransform(p, (v) => clamp01((v - DISSOLVE[0] - 0.08) / 0.24));
  // Cards sit on the wall, so they're cut away along the same diagonal front as it dissolves.
  // Fade across the same band where the wall turns to grain (~70px along the diagonal), so cards break up with it.
  const cardsMask = useTransform(p, (v) => { const f = frontAt(v) * 100; return `linear-gradient(135deg, transparent ${f}%, rgba(0,0,0,.35) ${f + 2.2}%, #000 ${f + 4.4}%)`; });
  const cardsOpacity = useTransform(p, (v) => (v >= LIFT[0] && v < DISSOLVE[1] ? 1 : 0));
  // Nothing behind the wall may show before it starts to dissolve (the ball scene above it is transparent).
  const posterWallOpacity = useTransform(p, (v) => (v >= DISSOLVE[0] ? 1 : 0));

  return (
    <div className={`drop-scene${wall ? " has-wall" : ""}`} ref={ref}>
      {anchorId && <span id={anchorId} className="drop-anchor" />}
      <div className={`drop-stage${reduce ? " is-static" : ""}`}>
        {wall && (
          <motion.div className="poster-wall" style={{ opacity: posterWallOpacity }}>
            <span className="space-stars" aria-hidden="true" />
            <span className="space-horizon" aria-hidden="true" />
            <div className="poster-row">
              {posters!.map((poster, i) => <Poster key={i} i={i} t={postersT}>{poster}</Poster>)}
            </div>
            {posterNote}
          </motion.div>
        )}
        {!reduce && <motion.div className="drop-world" style={{ opacity: worldOpacity }} aria-hidden="true">
          <motion.span className="drop-floor" style={{ top: `${FLOOR}vh`, opacity: floorOpacity }} />
          <motion.span className="drop-shadow" style={{ top: `${FLOOR}vh`, scaleX: shadowScale, opacity: shadowOpacity }} />
          <motion.span className="drop-core-bloom" style={{ top: `${FLOOR}vh`, scale: coreBloom, opacity: coreOpacity }} />
          {SHARDS.map((sh, i) => <Shard key={i} p={bp} i={i} {...sh} />)}
          <motion.span className="drop-ripple" style={{ top: `${FLOOR}vh`, scale: impactRing, opacity: impactOpacity }} />
          <motion.span className="drop-ball" style={{ y, scaleX, scaleY, opacity: ballOpacity, filter }} />
        </motion.div>}
        {wall && (
          <div className="wall" aria-hidden="true">
            <motion.div className="wall-solid" style={{ opacity: wallOpacity }} />
            <WallDust p={p} />
            {wallCards?.length ? (
              <motion.div className="wall-cards" style={{ opacity: cardsOpacity, maskImage: cardsMask, WebkitMaskImage: cardsMask }}>
                {wallCards.map((card, i) => <WallCard key={i} p={p} i={i}>{card}</WallCard>)}
              </motion.div>
            ) : null}
          </div>
        )}
        <motion.div className="drop-content" style={reduce ? undefined : { opacity: contentOpacity, y: contentY, scale: contentScale }}>{children}</motion.div>
      </div>
    </div>
  );
}

/** A testimonial card on the light wall: fades in and rises slightly, one after another. */
function WallCard({ p, i, children }: { p: MotionValue<number>; i: number; children: ReactNode }) {
  const t = useTransform(p, (v) => clamp01((v - CARDS_IN - i * 0.018) / 0.04));
  const y = useTransform(t, (k) => (1 - easeInOut(k)) * 22);
  return <motion.div className="wall-card-slot" style={{ opacity: t, y }}>{children}</motion.div>;
}

/** A plan panel materialising in space: rises into focus, its corner brackets lock in, a light sweep crosses it. */
function Poster({ t, i, children }: { t: MotionValue<number>; i: number; children: ReactNode }) {
  const local = useTransform(t, (v) => clamp01((v - i * 0.14) / 0.58));
  const eased = useTransform(local, (v) => easeInOut(v));
  const y = useTransform(eased, [0, 1], [70, 0]);
  const opacity = useTransform(local, [0, 0.35], [0, 1]);
  const scale = useTransform(eased, [0, 1], [0.96, 1]);
  const bracketScale = useTransform(eased, [0.3, 1], [1.12, 1]);
  const bracketOpacity = useTransform(local, [0.25, 0.6], [0, 1]);
  // The band is 45% of the panel wide, so -120%..260% of its own width carries it fully across.
  const sweepX = useTransform(local, [0.45, 1], ["-120%", "260%"]);
  const sweepOpacity = useTransform(local, [0.45, 0.55, 0.92, 1], [0, 1, 1, 0]);
  return (
    <motion.div className="poster-slot" style={{ y, opacity, scale }}>
      <div className="poster-float" style={{ animationDelay: `${-i * 2.1}s` }}>
        {children}
        <motion.span className="panel-brackets" style={{ scale: bracketScale, opacity: bracketOpacity }} aria-hidden="true" />
        <span className="panel-sweep-clip" aria-hidden="true"><motion.span className="panel-sweep" style={{ x: sweepX, opacity: sweepOpacity }} /></span>
      </div>
    </motion.div>
  );
}

/** A dark panel that rises over the light section above and widens from a rounded card to full bleed. */
export function ExpandPanel({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "start 0.15"] });
  const inset = useTransform(scrollYProgress, [0, 1], [7, 0]);
  const round = useTransform(scrollYProgress, [0, 1], [48, 0]);
  const clipPath = useMotionTemplate`inset(0% ${inset}% 0% ${inset}% round ${round}px ${round}px 0px 0px)`;
  return <motion.div ref={ref} className={className} style={reduce ? undefined : { clipPath }}>{children}</motion.div>;
}

// ---- Page ribbon: one long curve behind the whole page, drawn as the visitor scrolls ----

/** Anchor points as fractions (x of width, y of the run from below the first screen down to the ball). */
const RIBBON_POINTS: [number, number][] = [
  [0.56, 0], [0.82, 0.05], [0.93, 0.12], [0.62, 0.19], [0.14, 0.25], [0.07, 0.34], [0.38, 0.41],
  [0.9, 0.48], [0.94, 0.57], [0.6, 0.64], [0.18, 0.7], [0.08, 0.78], [0.3, 0.86], [0.44, 0.95], [0.5, 1],
];

/** Catmull-Rom through the points, as cubic Béziers, in pixels; the last point is (endX, endY). */
function ribbonPath(w: number, top: number, endX: number, endY: number, shift = 0) {
  const pts = RIBBON_POINTS.map(([x, y], i) => (i === RIBBON_POINTS.length - 1 ? [endX + shift, endY] : [x * w + shift, top + y * (endY - top)]) as readonly [number, number]);
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

export function PageRibbon() {
  // Performance: a screen-sized, fixed SVG whose viewBox follows the scroll position, so only
  // what's on screen is ever repainted. No SVG filters; the tip's position comes from a lookup
  // table built once per size.
  // Story: the line runs down the page and ends exactly where the pricing ball starts. Its tip
  // reaches that point on the same scroll position the ball scene begins, swells into a ball,
  // and the real ball takes over and falls.
  const boxRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const mainRef = useRef<SVGPathElement>(null);
  const tipRef = useRef<SVGCircleElement>(null);
  const coreRef = useRef<SVGCircleElement>(null);
  const lut = useRef<Float32Array | null>(null);
  const reduce = useReducedMotion();
  const [geo, setGeo] = useState({ w: 0, vh: 900, ballX: 0, ballY: 0, handoff: 1 });
  const { scrollY } = useScroll();
  const drawn = useMotionValue(0);

  useEffect(() => {
    const page = boxRef.current?.parentElement;
    if (!page) return;
    const measure = () => {
      const scene = page.querySelector<HTMLElement>(".drop-scene");
      if (!scene) return;
      const vh = window.innerHeight, w = window.innerWidth;
      const sceneTop = scene.getBoundingClientRect().top + window.scrollY;
      // Ball centre at the start of its fall (see .drop-ball: bottom edge at BALL_START_VH of the stage).
      const ballY = sceneTop + (BALL_START_VH / 100) * vh - BALL_SIZE / 2;
      setGeo({ w, vh, ballX: w / 2, ballY, handoff: Math.max(1, sceneTop - DROP_SCENE_START * vh) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(page);
    window.addEventListener("resize", measure);
    return () => { ro.disconnect(); window.removeEventListener("resize", measure); };
  }, []);

  useEffect(() => {
    const path = mainRef.current;
    if (!path || !geo.ballY) return;
    const n = 400, len = path.getTotalLength(), arr = new Float32Array((n + 1) * 2);
    for (let i = 0; i <= n; i++) { const pt = path.getPointAtLength((len * i) / n); arr[i * 2] = pt.x; arr[i * 2 + 1] = pt.y; }
    lut.current = arr;
  }, [geo]);

  useEffect(() => {
    const update = () => {
      const y = scrollY.get(), { w, vh, handoff } = geo;
      svgRef.current?.setAttribute("viewBox", `0 ${y} ${w} ${vh}`);
      if (!geo.ballY) return;
      const k = reduce ? 1 : clamp01(y / handoff); // 1 exactly when the ball scene starts
      drawn.set(k);
      const tip = tipRef.current, core = coreRef.current, t = lut.current;
      if (!tip || !core || !t) return;
      const f = k * 400, i = Math.min(399, Math.floor(f)), r = f - i;
      const cx = String(t[i * 2] + (t[i * 2 + 2] - t[i * 2]) * r), cy = String(t[i * 2 + 1] + (t[i * 2 + 3] - t[i * 2 + 1]) * r);
      tip.setAttribute("cx", cx); tip.setAttribute("cy", cy); core.setAttribute("cx", cx); core.setAttribute("cy", cy);
      // Last 6% of the run: the tip swells and solidifies into a ball the size of the real one.
      const m = clamp01((k - 0.94) / 0.06);
      tip.setAttribute("r", String(22 + 26 * m));
      core.setAttribute("r", String((BALL_SIZE / 2) * (0.35 + 0.65 * m)));
      const live = k > 0.002 && k < 1;
      tip.style.opacity = live ? "1" : "0";
      core.style.opacity = live ? String(m) : "0";
    };
    update();
    return scrollY.on("change", update);
  }, [scrollY, geo, reduce, drawn]);

  const { w, vh, ballX, ballY } = geo;
  const top = vh * 0.92;
  const d = w && ballY ? ribbonPath(w, top, ballX, ballY) : "";
  const d2 = w && ballY ? ribbonPath(w, top, ballX, ballY, 14) : "";
  return (
    <div className="page-ribbon" ref={boxRef} aria-hidden="true">
      {d && (
        <svg ref={svgRef} width={w} height={vh} viewBox={`0 0 ${w} ${vh}`} preserveAspectRatio="none" style={{ width: w, height: vh }} /* the page’s icon rule sizes every svg to 1em */>
          <defs>
            <radialGradient id="ribbon-tip"><stop offset="0" stopColor="#fff" stopOpacity="0.38" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
            <radialGradient id="ribbon-core" cx="0.36" cy="0.32" r="0.75"><stop offset="0" stopColor="#fbfbf9" /><stop offset="0.55" stopColor="#c9c9c4" /><stop offset="1" stopColor="#4a4a47" /></radialGradient>
          </defs>
          <motion.path d={d} className="ribbon-glow" style={{ pathLength: drawn }} />
          <motion.path d={d2} className="ribbon-strand" style={{ pathLength: drawn }} />
          <motion.path ref={mainRef} d={d} className="ribbon-line" style={{ pathLength: drawn }} />
          {!reduce && <>
            <circle ref={tipRef} r="22" fill="url(#ribbon-tip)" className="ribbon-tip" />
            <circle ref={coreRef} r="0" fill="url(#ribbon-core)" className="ribbon-tip" />
          </>}
        </svg>
      )}
    </div>
  );
}
