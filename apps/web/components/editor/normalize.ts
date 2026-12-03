/**
 * Input helpers applied on blur. They make common Indian inputs fit the
 * shared schema without changing the schema itself.
 */

// Phone and link helpers live in @resumora/shared (import reuses them).
export { normalizePhone, normalizeUrl } from "@resumora/shared";

/** Optional text inputs: empty → undefined, so optional schema fields stay absent. */
export function emptyToUndefined(value: unknown) {
  return typeof value === "string" && value.trim() === "" ? undefined : value;
}
