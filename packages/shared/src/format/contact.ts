/**
 * Contact helpers shared by the editor (on blur) and import (mapping parsed
 * values). They make common Indian inputs fit the schema without changing it.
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
  if (/^\+?91[6-9]\d{9}$/.test(compact)) return `+${compact.replace(/^\+/, "")}`;
  if (/^00[1-9]\d{6,14}$/.test(compact)) return `+${compact.slice(2)}`;
  return compact;
}

/** "linkedin.com/in/me" → "https://linkedin.com/in/me"; leaves full URLs alone. */
export function normalizeUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

const KNOWN_HOSTS: ReadonlyArray<readonly [string, string]> = [
  ["linkedin.", "LinkedIn"],
  ["github.", "GitHub"],
  ["gitlab.", "GitLab"],
  ["leetcode.", "LeetCode"],
  ["kaggle.", "Kaggle"],
  ["behance.", "Behance"],
  ["dribbble.", "Dribbble"],
  ["medium.", "Medium"],
  ["hackerrank.", "HackerRank"],
  ["codechef.", "CodeChef"],
  ["codeforces.", "Codeforces"],
];

/** A label for a link from its host: "LinkedIn", "GitHub", … or "Website". */
export function linkLabelFor(url: string): string {
  // No URL global here (shared runs in React Native too): read the host with a regex.
  const host = (/^[a-z][a-z0-9+.-]*:\/\/([^/?#:]+)/i.exec(normalizeUrl(url))?.[1] ?? "").toLowerCase().replace(/^www\./, "");
  if (!host) return "Website";
  return KNOWN_HOSTS.find(([prefix]) => host.startsWith(prefix) || host.includes(`.${prefix}`))?.[1] ?? "Website";
}

/** "+919876543210" → "+91 98765 43210"; other numbers unchanged (the resume header and the email signature). */
export function formatPhone(phone: string) {
  const m = /^\+91(\d{5})(\d{5})$/.exec(phone);
  return m ? `+91 ${m[1]} ${m[2]}` : phone;
}
