import type { UsageSummary } from "@jobtechuko/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/(app)/delete-account", () => ({ deleteAccount: vi.fn() }));
vi.mock("@/app/(auth)/actions", () => ({ logout: async () => undefined }));

const { UsageMenu, aiUsesLeft, usagePillLabel } = await import("./usage-menu");
const { UserMenu, firstName, initial } = await import("./user-menu");

const usage: UsageSummary = {
  planId: "free",
  planName: "Free",
  credits: 0,
  periodMonth: "2026-12-01",
  nextMonthlyReset: "2027-01-01",
  monthly: {
    tailoring: { used: 1, limit: 5 },
    analysis: { used: 3, limit: 5 },
    cover_letter: { used: 2, limit: 3 },
    import: { used: 0, limit: 3 },
  },
  chat: { used: 0, limit: 20 },
};

describe("AI usage pill", () => {
  it("sums all four monthly rows, clamping each separately and excluding daily chat", () => {
    expect(aiUsesLeft(usage)).toEqual({ left: 10, total: 16, percent: 63 });
    const overUsed = { ...usage, monthly: { ...usage.monthly, analysis: { used: 9, limit: 5 } } };
    expect(aiUsesLeft(overUsed)).toEqual({ left: 8, total: 16, percent: 50 });
  });

  it("shows and names the pill with what's left, and keeps the tour target", () => {
    const html = renderToStaticMarkup(<UsageMenu usage={usage} />);
    expect(html).toContain('aria-label="AI · 10 left"');
    expect(html).toContain(">AI · 10 left<");
    expect(html).toContain('data-tour="usage"');
    // No bare fraction or percentage that could read as uses consumed or a score.
    expect(html).not.toContain("10/16");
    expect(html).not.toContain("% left");
  });

  it("counts top-up credits as uses left, and 0 when everything is used", () => {
    expect(usagePillLabel({ ...usage, credits: 4 })).toBe("AI · 14 left");
    const usedUp = Object.fromEntries(Object.entries(usage.monthly).map(([k, v]) => [k, { ...v, used: v.limit }]));
    expect(usagePillLabel({ ...usage, monthly: usedUp as UsageSummary["monthly"] })).toBe("AI · 0 left");
  });

  it("falls back to a plain label when usage couldn't load", () => {
    expect(renderToStaticMarkup(<UsageMenu usage={null} />)).toContain('aria-label="AI usage"');
  });
});

describe("account menu", () => {
  it("shows the first name and its initial", () => {
    expect(firstName("  Priya Sharma ")).toBe("Priya");
    expect(initial("priya")).toBe("P");
    const html = renderToStaticMarkup(<UserMenu showGoogle={false} userId="test" name="Priya Sharma" email={null} />);
    expect(html).toContain('aria-label="Account menu for Priya Sharma"');
    expect(html).toContain('data-tour="account-menu"');
    expect(html).toContain(">Priya<");
  });
});
