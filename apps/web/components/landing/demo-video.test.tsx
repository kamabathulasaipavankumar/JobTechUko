// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DemoVideo } from "./demo-video";
import { Hero } from "./hero";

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
  it("stays text only while the video files aren't in public/", () => {
    const html = renderToStaticMarkup(<Hero />);
    expect(html).not.toContain("<video");
    expect(html).toContain("Build a resume that");
  });
});
