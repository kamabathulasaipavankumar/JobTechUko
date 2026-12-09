import { describe, expect, it } from "vitest";
import { PRODUCT_NAME, PRODUCT_NAME_PARTS, PRODUCT_TAGLINE } from "./brand";

describe("brand", () => {
  it("splits the name into the logo's two colours without changing it", () => {
    expect(PRODUCT_NAME_PARTS.join("")).toBe(PRODUCT_NAME);
    expect(PRODUCT_NAME_PARTS).toHaveLength(2);
    expect(PRODUCT_NAME_PARTS.every((part) => part.length > 0)).toBe(true);
  });

  it("has a short tagline", () => {
    expect(PRODUCT_TAGLINE.length).toBeGreaterThan(0);
    expect(PRODUCT_TAGLINE.length).toBeLessThanOrEqual(60);
  });
});
