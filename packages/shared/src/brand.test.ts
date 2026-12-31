import { describe, expect, it } from "vitest";
import { LOGO_ARTWORK_TAGLINE, PRODUCT_TAGLINE } from "./brand";

describe("brand", () => {
  it("has a short tagline", () => {
    expect(PRODUCT_TAGLINE.length).toBeGreaterThan(0);
    expect(PRODUCT_TAGLINE.length).toBeLessThanOrEqual(60);
  });

  it("speaks to first and later jobs, while the logo's alt still matches its artwork", () => {
    expect(PRODUCT_TAGLINE).not.toMatch(/first job/i);
    // Drawn in logo-full-*.svg: change it only together with that artwork.
    expect(LOGO_ARTWORK_TAGLINE).toBe("Your first job starts with an honest resume");
  });
});
