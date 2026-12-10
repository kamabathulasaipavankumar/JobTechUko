import { describe, expect, it } from "vitest";
import { PRODUCT_TAGLINE } from "./brand";

describe("brand", () => {
  it("has a short tagline", () => {
    expect(PRODUCT_TAGLINE.length).toBeGreaterThan(0);
    expect(PRODUCT_TAGLINE.length).toBeLessThanOrEqual(60);
  });
});
