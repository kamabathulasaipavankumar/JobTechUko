/**
 * Input helpers applied on blur. They make common Indian inputs fit the
 * shared schema without changing the schema itself.
 */

/**
 * "98765 43210" → "+919876543210", "098765-43210" → "+919876543210",
 * "91 98765 43210" → "+919876543210", "0044 20…" → "+4420…".
 * Anything else is only stripped of spaces/dashes/brackets/dots and left for
 * the schema to validate.
 */
export function normalizePhone(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const compact = trimmed.replace(/[\s\-().]/g, "");
  if (/^0?[6-9]\d{9}$/.test(compact)) return `+91${compact.slice(-10)}`;
  if (/^91[6-9]\d{9}$/.test(compact)) return `+${compact}`;
  if (/^00[1-9]\d{6,14}$/.test(compact)) return `+${compact.slice(2)}`;
  return compact;
}

/** "linkedin.com/in/me" → "https://linkedin.com/in/me"; leaves full URLs alone. */
export function normalizeUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

/** Optional text inputs: empty → undefined, so optional schema fields stay absent. */
export function emptyToUndefined(value: unknown) {
  return typeof value === "string" && value.trim() === "" ? undefined : value;
}
