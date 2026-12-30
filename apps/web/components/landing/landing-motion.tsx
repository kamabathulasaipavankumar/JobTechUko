"use client";

import { useEffect, useRef, type ReactNode } from "react";
import "./landing.css";

function useScrollReveals() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!root.current || !("IntersectionObserver" in window) ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Only arm off-screen content. A missing observer or JS leaves the page readable.
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.intersectionRatio < 0.2) continue;
        entry.target.classList.remove("landing-pending");
        observer.unobserve(entry.target);
      }
    }, { threshold: 0.2 });
    const items = root.current.querySelectorAll<HTMLElement>("[data-reveal]");
    for (const item of items) {
      if (item.getBoundingClientRect().top < window.innerHeight) continue;
      item.classList.add("landing-pending");
      observer.observe(item);
    }
    return () => {
      observer.disconnect();
      items.forEach(item => item.classList.remove("landing-pending"));
    };
  }, []);
  return root;
}

export function LandingMotion({ children }: { children: ReactNode }) {
  const root = useScrollReveals();
  return <div ref={root} className="landing-page">{children}</div>;
}
