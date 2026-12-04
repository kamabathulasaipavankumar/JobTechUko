import { describe, expect, it } from "vitest";
import { isSameOrigin } from "./http";

const req = (headers: Record<string, string>) => new Request("https://app.example/api/x", { method: "POST", headers });

describe("isSameOrigin", () => {
  it("allows our own pages and clients without browser headers (mobile app)", () => {
    expect(isSameOrigin(req({ origin: "https://app.example", "sec-fetch-site": "same-origin" }))).toBe(true);
    expect(isSameOrigin(req({}))).toBe(true);
  });

  it("refuses other sites", () => {
    expect(isSameOrigin(req({ origin: "https://evil.example" }))).toBe(false);
    expect(isSameOrigin(req({ "sec-fetch-site": "cross-site" }))).toBe(false);
    expect(isSameOrigin(req({ "sec-fetch-site": "same-site", origin: "https://app.example" }))).toBe(false);
  });
});
