import type { UsageSummary } from "@jobtechuko/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/(app)/delete-account", () => ({ deleteAccount: vi.fn() }));
vi.mock("@/app/(auth)/actions", () => ({ logout: async () => undefined }));

const { UsageMenu, aiUsesLeft } = await import("./usage-menu");
const { UserMenu, firstName, initial } = await import("./user-menu");

const usage: UsageSummary = {
  planId: "free",
  planName: "Free",
  credits: 0,
  periodMonth: "2026-12-01",
  nextMonthlyReset: "2027-01-01",
  monthly: {
    tailoring: { used: 0, limit: 5 },
    analysis: { used: 3, limit: 5 },
    cover_letter: { used: 0, limit: 3 },
    import: { used: 0, limit: 3 },
  },
  chat: { used: 0, limit: 20 },
};

describe("AI usage pill", () => {
  it("counts what's left of analyses + imports (the features that work today)", () => {
    expect(aiUsesLeft(usage)).toEqual({ left: 5, total: 8, percent: 63 });
    const overUsed = { ...usage, monthly: { ...usage.monthly, analysis: { used: 9, limit: 5 } } };
    expect(aiUsesLeft(overUsed)).toEqual({ left: 3, total: 8, percent: 38 });
  });

  it("names the pill with the numbers, and keeps the tour target", () => {
    const html = renderToStaticMarkup(<UsageMenu usage={usage} />);
    expect(html).toContain('aria-label="AI uses: 5 of 8 left this month"');
    expect(html).toContain('data-tour="usage"');
    expect(html).toContain("63% left");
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
