"use client";

import { PauseIcon, PlayIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

export type DemoVideoSources = { webm: string; mp4: string; poster: string };

/**
 * The hero's product demo. Muted, looped, no preload; a fixed 16:10 box, so
 * nothing shifts when it loads. Plays only while at least half of it is on
 * screen and pauses when it leaves; with reduced motion it never starts by
 * itself (poster + Play). A Play/Pause button is always there (WCAG 2.2.2),
 * and a user's pause is kept. The poster is set after the page's load event,
 * so it never competes with the headline for first paint.
 */
export function DemoVideo({ sources, label, summary }: { sources: DemoVideoSources; label: string; summary: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const userPaused = useRef(false);
  const summaryId = useId();
  const [playing, setPlaying] = useState(false);
  const [poster, setPoster] = useState<string>();

  useEffect(() => {
    const show = () => setPoster(sources.poster);
    if (document.readyState === "complete") show();
    else window.addEventListener("load", show, { once: true });
    return () => window.removeEventListener("load", show);
  }, [sources.poster]);

  useEffect(() => {
    const el = video.current;
    if (!el || !("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        if (!userPaused.current) el.play().catch(() => undefined);
      } else el.pause();
    }, { threshold: 0.5 });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  function toggle() {
    const el = video.current;
    if (!el) return;
    userPaused.current = !el.paused;
    if (el.paused) el.play().catch(() => undefined);
    else el.pause();
  }

  return (
    <figure className="min-w-0">
      <div className="relative aspect-[16/10] overflow-hidden rounded-2xl border bg-muted shadow-lg">
        <video ref={video} muted loop playsInline preload="none" poster={poster} aria-label={label}
          aria-describedby={summaryId} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
          className="size-full object-cover">
          <source src={sources.webm} type="video/webm" />
          <source src={sources.mp4} type="video/mp4" />
        </video>
        {playing ? (
          <button type="button" onClick={toggle} aria-label="Pause demo video"
            className="absolute right-3 bottom-3 grid size-11 cursor-pointer place-items-center rounded-full bg-card text-foreground shadow-md">
            <PauseIcon aria-hidden className="size-5" />
          </button>
        ) : (
          <button type="button" onClick={toggle} aria-label="Play demo video"
            className="absolute inset-0 m-auto grid size-14 cursor-pointer place-items-center rounded-full bg-primary text-primary-foreground shadow-lg">
            <PlayIcon aria-hidden className="size-6" />
          </button>
        )}
      </div>
      <figcaption id={summaryId} className="mt-3 text-sm text-muted-foreground">{summary}</figcaption>
    </figure>
  );
}
