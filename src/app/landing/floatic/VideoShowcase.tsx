"use client";

// "How it works" video (public/landing_page_video.mp4, 40s, narrated, subtitles burned in).
// Custom player in the page's glass/HUD style. Plays muted while in view; "Watch with sound"
// restarts it with narration. The frame zooms in as it reaches the middle of the screen and
// back out as it leaves.

import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { Maximize2, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Reveal, ScrollFade } from "./floatic-motion";

const fmt = (s: number) => {
  if (!Number.isFinite(s)) return "00:00";
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
};

export default function VideoShowcase() {
  const sectionRef = useRef<HTMLElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const fillRef = useRef<HTMLSpanElement>(null);
  const userPaused = useRef(false);
  const dragging = useRef(false);
  const idleTimer = useRef(0);
  const reduce = useReducedMotion();

  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [soundOffered, setSoundOffered] = useState(true);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(40);
  const [idle, setIdle] = useState(false);

  // Zoom in towards the middle of the screen, out again on the way past.
  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ["start end", "end start"] });
  const scale = useTransform(scrollYProgress, [0, 0.38, 0.62, 1], [0.74, 1, 1, 0.8]);
  const radius = useTransform(scrollYProgress, [0, 0.38, 0.62, 1], [34, 14, 14, 30]);
  const glow = useTransform(scrollYProgress, [0.15, 0.45, 0.6, 0.9], [0, 1, 1, 0]);

  // Smooth progress fill while playing (timeupdate alone only fires ~4×/s).
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const v = videoRef.current;
      if (v && fillRef.current && v.duration) fillRef.current.style.transform = `scaleX(${v.currentTime / v.duration})`;
      raf = requestAnimationFrame(tick);
    };
    if (playing) raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  // Autoplay (muted) only while on screen, unless the visitor paused it or prefers reduced motion.
  useEffect(() => {
    const v = videoRef.current, frame = frameRef.current;
    if (!v || !frame || reduce) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !userPaused.current) void v.play().catch(() => {});
      else if (!e.isIntersecting) v.pause();
    }, { threshold: 0.45 });
    io.observe(frame);
    return () => io.disconnect();
  }, [reduce]);

  const wake = useCallback(() => {
    setIdle(false);
    window.clearTimeout(idleTimer.current);
    idleTimer.current = window.setTimeout(() => setIdle(true), 2400);
  }, []);
  useEffect(() => () => window.clearTimeout(idleTimer.current), []);

  function toggle() {
    const v = videoRef.current;
    if (!v) return;
    wake();
    if (v.paused) { userPaused.current = false; void v.play().catch(() => {}); }
    else { userPaused.current = true; v.pause(); }
  }
  function toggleMute() {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
    setSoundOffered(false);
    wake();
  }
  function playWithSound() {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = 0;
    v.muted = false;
    setMuted(false);
    setSoundOffered(false);
    userPaused.current = false;
    void v.play().catch(() => {});
    wake();
  }
  function fullscreen() {
    const el = shellRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.();
  }
  function seekFrom(e: ReactPointerEvent<HTMLDivElement>) {
    const v = videoRef.current;
    if (!v || !v.duration) return;
    const r = e.currentTarget.getBoundingClientRect();
    const k = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    v.currentTime = k * v.duration;
    if (fillRef.current) fillRef.current.style.transform = `scaleX(${k})`;
    setTime(v.currentTime);
  }

  const showControls = !playing || !idle;

  return (
    <section className="video-section" ref={sectionRef} aria-labelledby="video-title">
      <ScrollFade className="section-heading video-heading">
        <Reveal as="p" from="left" className="eyebrow">03 / Watch it work</Reveal>
        <h2 id="video-title">Forty seconds.<br /><span className="hero-serif">The whole idea.</span></h2>
        <p>What happens when buyers ask AI about your business, and how Floatic puts those answers on your own site.</p>
      </ScrollFade>

      <div className="video-stage">
        <motion.span className="video-glow" style={{ opacity: glow }} aria-hidden="true" />
        <motion.div ref={shellRef} className="video-shell" style={reduce ? undefined : { scale }}>
        <motion.div
          ref={frameRef}
          className={`video-frame${showControls ? "" : " is-idle"}`}
          style={reduce ? undefined : { borderRadius: radius }}
          onPointerMove={wake}
          onPointerLeave={() => playing && setIdle(true)}
        >
          <video
            ref={videoRef}
            className="video-el"
            poster="/landing_page_video_poster.jpg"
            muted
            playsInline
            loop
            preload="metadata"
            aria-label="How Floatic works: a 40-second narrated walkthrough with on-screen subtitles"
            onClick={toggle}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
            onTimeUpdate={(e) => { if (!dragging.current) setTime(e.currentTarget.currentTime); }}
          >
            {/* VP9/Opus is ~3.5× smaller; browsers that can't decode it fall through to the H.264 file. */}
            <source src="/landing_page_video.webm" type='video/webm; codecs="vp9, opus"' />
            <source src="/landing_page_video.mp4" type="video/mp4" />
          </video>

          {!playing && (
            <button type="button" className="video-big-play" onClick={toggle} aria-label="Play video"><Play aria-hidden="true" /></button>
          )}

          {soundOffered && muted && (
            <button type="button" className="video-sound-pill" onClick={playWithSound}>
              <Volume2 aria-hidden="true" /> Watch with sound
            </button>
          )}


          <span className="panel-brackets video-brackets" aria-hidden="true" />
        </motion.div>
        {/* Controls sit below the picture so they never cover the video's burned-in subtitles. */}
          <div className="video-controls" role="group" aria-label="Video controls">
            <button type="button" className="vc-btn" onClick={toggle} aria-label={playing ? "Pause" : "Play"}>{playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}</button>
            <span className="vc-time">{fmt(time)} <i>/</i> {fmt(duration)}</span>
            <div
              className="vc-track"
              role="slider"
              tabIndex={0}
              aria-label="Seek"
              aria-valuemin={0}
              aria-valuemax={Math.round(duration)}
              aria-valuenow={Math.round(time)}
              aria-valuetext={`${fmt(time)} of ${fmt(duration)}`}
              onPointerDown={(e) => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); seekFrom(e); }}
              onPointerMove={(e) => { if (dragging.current) seekFrom(e); }}
              onPointerUp={() => { dragging.current = false; }}
              onKeyDown={(e) => {
                const v = videoRef.current;
                if (!v) return;
                if (e.key === "ArrowRight") v.currentTime = Math.min(v.duration, v.currentTime + 5);
                if (e.key === "ArrowLeft") v.currentTime = Math.max(0, v.currentTime - 5);
              }}
            >
              <span className="vc-rail"><span className="vc-fill" ref={fillRef} /></span>
            </div>
            <button type="button" className="vc-btn" onClick={toggleMute} aria-label={muted ? "Turn sound on" : "Mute"}>{muted ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}</button>
            <button type="button" className="vc-btn" onClick={fullscreen} aria-label="Full screen"><Maximize2 aria-hidden="true" /></button>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
