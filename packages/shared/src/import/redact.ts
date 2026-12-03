/**
 * Privacy for import: emails, phone numbers and links are replaced by
 * placeholders ([EMAIL_1], [PHONE_1], [LINK_1]) BEFORE the text goes to the AI,
 * and put back into the parsed result in code afterwards. The AI never sees
 * them. The same value always gets the same placeholder, so a value that
 * appears twice is restored twice.
 */

export type ContactKind = "EMAIL" | "PHONE" | "LINK";
/** Placeholder ("[EMAIL_1]") → the original text exactly as it appeared first. */
export type RedactionMap = Readonly<Record<string, string>>;

const EMAIL_RE = /(?<![\w.+-])[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}(?![\w-])/g;

/** Hosts students link to that are recognised even without a path. */
const KNOWN_HOSTS = "linkedin|github|gitlab|leetcode|kaggle|behance|dribbble|medium|hackerrank|codechef|codeforces|geeksforgeeks|hashnode|vercel|netlify";
const URL_RE = new RegExp(
  [
    // With a scheme or www.
    String.raw`\b(?:https?:\/\/|www\.)[^\s<>()"'\[\]{}|,]+`,
    // Known hosts, with or without a path: linkedin.com/in/x, github.com/x
    String.raw`\b(?:[a-z0-9-]+\.)*(?:${KNOWN_HOSTS})\.[a-z]{2,}(?:\.[a-z]{2})?(?:\/[^\s<>()"'\[\]{}|,]*)?`,
    // Any other bare domain, only with a path (so "Node.js", "ASP.NET" or "socket.io" never match).
    String.raw`\b(?:[a-z0-9-]+\.)+(?:com|in|io|dev|me|org|net|co|app|ai|tech|xyz|site|page|online|live)\/[^\s<>()"'\[\]{}|,]*`,
  ].join("|"),
  "gi",
);

/**
 * Indian mobiles (+91 / 91 / 0 prefixes, spaces or dashes) and +country
 * international numbers. Needs 10+ digits, so years, CGPA, percentages and
 * date ranges ("2019 - 2023") never match.
 */
const PHONE_RE =
  /(?<![\w+])(?:(?:\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}|(?:\+?91[\s-]?|0)?[6-9]\d{2}[\s-]?\d{3}[\s-]?\d{4}|\+(?!91)[1-9]\d{0,2}[\s-]?\d(?:[\s-]?\d){6,12})(?![\d])/g;

/** Same person, different spelling → same key. */
function keyFor(kind: ContactKind, value: string): string {
  if (kind === "EMAIL") return value.toLowerCase();
  if (kind === "PHONE") {
    const digits = value.replace(/\D/g, "");
    const indian = /^(?:91|0)?([6-9]\d{9})$/.exec(digits);
    return indian ? indian[1]! : digits;
  }
  return value
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/+$/, "");
}

/** Trailing sentence punctuation isn't part of a link ("see github.com/x."). */
function trimLink(match: string): string {
  return match.replace(/[.,;:!?)\]]+$/, "");
}

export function redactContacts(text: string): { text: string; values: RedactionMap } {
  const values: Record<string, string> = {};
  const seen = new Map<string, string>();
  const counters: Record<ContactKind, number> = { EMAIL: 0, PHONE: 0, LINK: 0 };

  const placeholder = (kind: ContactKind, raw: string) => {
    const key = `${kind}:${keyFor(kind, raw)}`;
    const existing = seen.get(key);
    if (existing) return existing;
    const ph = `[${kind}_${++counters[kind]}]`;
    seen.set(key, ph);
    values[ph] = raw;
    return ph;
  };

  // Emails first, so the domain of an email is never taken as a link.
  let out = text.replace(EMAIL_RE, (m) => placeholder("EMAIL", m));
  out = out.replace(URL_RE, (m) => {
    const link = trimLink(m);
    return placeholder("LINK", link) + m.slice(link.length);
  });
  out = out.replace(PHONE_RE, (m) => placeholder("PHONE", m));
  return { text: out, values };
}

const PLACEHOLDER_RE = /\[(EMAIL|PHONE|LINK)_(\d{1,3})\]/g;

/**
 * Puts the original values back into every string of `value` (deeply).
 * Placeholders that aren't in the map (made up by the model) are removed and
 * counted in `unknown`.
 */
export function restoreContacts<T>(value: T, values: RedactionMap): { value: T; unknown: number } {
  let unknown = 0;
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") {
      if (!v.includes("[")) return v;
      const restored = v.replace(PLACEHOLDER_RE, (ph) => {
        const original = values[ph];
        if (original === undefined) unknown++;
        return original ?? "";
      });
      return restored === v ? v : restored.replace(/\s{2,}/g, " ").trim();
    }
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") {
      return Object.fromEntries(Object.entries(v).map(([k, inner]) => [k, walk(inner)]));
    }
    return v;
  };
  return { value: walk(value) as T, unknown };
}
