// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DemoVideo } from "./demo-video";
import { existsSync } from "node:fs";
import path from "node:path";
import { DEMO_VIDEO, Hero } from "./hero";


const sources = { webm: "/landing/demo.webm", mp4: "/landing/demo.mp4", poster: "/landing/demo-poster.webp" };
let observed: ((entries: { isIntersecting: boolean }[]) => void) | undefined;

function setReducedMotion(reduce: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: reduce && query.includes("reduce"), media: query,
    addEventListener() {}, removeEventListener() {} }));
}

beforeEach(() => {
  observed = undefined;
  vi.stubGlobal("IntersectionObserver", class {
    constructor(callback: typeof observed) { observed = callback; }
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  // Media playback isn't implemented in happy-dom: play/pause just fire their events.
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function (this: HTMLMediaElement) {
    Object.defineProperty(this, "paused", { value: false, configurable: true });
    this.dispatchEvent(new Event("play"));
    return Promise.resolve();
  });
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(function (this: HTMLMediaElement) {
    Object.defineProperty(this, "paused", { value: true, configurable: true });
    this.dispatchEvent(new Event("pause"));
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const renderVideo = () => render(<DemoVideo sources={sources} label="Product demo" summary="What the demo shows." />);

describe("DemoVideo", () => {
  it("is muted, looped, inline, not preloaded, labelled and described", () => {
    setReducedMotion(false);
    const { container } = renderVideo();
    const video = container.querySelector("video")!;
    expect(video.muted).toBe(true);
    expect(video.loop).toBe(true);
    expect(video.hasAttribute("playsinline")).toBe(true);
    expect(video.getAttribute("preload")).toBe("none");
    expect(video.getAttribute("aria-label")).toBe("Product demo");
    expect(document.getElementById(video.getAttribute("aria-describedby")!)?.textContent).toBe("What the demo shows.");
    expect([...video.querySelectorAll("source")].map(s => s.getAttribute("type"))).toEqual(["video/webm", "video/mp4"]);
  });

  it("plays only while in view, pauses when it leaves, and keeps a user's pause", () => {
    setReducedMotion(false);
    renderVideo();
    act(() => observed!([{ isIntersecting: true }]));
    fireEvent.click(screen.getByRole("button", { name: "Pause demo video" }));
    act(() => observed!([{ isIntersecting: false }]));
    act(() => observed!([{ isIntersecting: true }]));
    expect(screen.getByRole("button", { name: "Play demo video" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Play demo video" }));
    act(() => observed!([{ isIntersecting: false }]));
    expect(screen.getByRole("button", { name: "Play demo video" })).toBeTruthy();
    act(() => observed!([{ isIntersecting: true }]));
    expect(screen.getByRole("button", { name: "Pause demo video" })).toBeTruthy();
  });

  it("never starts by itself with reduced motion: poster and Play", () => {
    setReducedMotion(true);
    renderVideo();
    expect(observed).toBeUndefined();
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Play demo video" }));
    expect(screen.getByRole("button", { name: "Pause demo video" })).toBeTruthy();
  });
});

describe("Hero", () => {
  it("always shows the demo video, without reading the filesystem", () => {
    setReducedMotion(false);
    const html = renderToStaticMarkup(<Hero />);
    expect(html).toContain("Build a resume that");
    expect(html).toContain("lg:grid-cols-");
    // Server markup: no poster yet (it's set after the page's load event).
    expect(html).toMatch(/<video[^>]*\bmuted\b/);
    expect(html).not.toMatch(/<video[^>]*\bposter=/);

    const { container } = render(<Hero />);
    const video = container.querySelector("video")!;
    expect(video.muted).toBe(true);
    expect(video.loop).toBe(true);
    expect(video.hasAttribute("playsinline")).toBe(true);
    expect(video.getAttribute("preload")).toBe("none");
    expect([...video.querySelectorAll("source")].map(s => [s.getAttribute("src"), s.getAttribute("type")])).toEqual([
      ["/landing/demo.webm", "video/webm"], ["/landing/demo.mp4", "video/mp4"],
    ]);
    // The page has loaded (happy-dom's readyState is "complete"), so the poster is set.
    expect(video.getAttribute("poster")).toBe("/landing/demo-poster.webp");
    expect(video.getAttribute("aria-label")).toBe("Product demo: editing a resume and saving a job");
    expect(document.getElementById(video.getAttribute("aria-describedby")!)?.textContent).toMatch(/^A 25-second demo: editing a bullet/);
    expect(screen.getByRole("button", { name: "Play demo video" })).toBeTruthy();
  });

  it.each(Object.entries(DEMO_VIDEO))("has its %s file committed in public/", (_kind, url) => {
    expect(url).toMatch(/^\/landing\/demo[\w-]*\.(webm|mp4|webp)$/);
    expect(existsSync(path.join(__dirname, "../../public", url)), `${url} is missing from apps/web/public`).toBe(true);
  });
});
