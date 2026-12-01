/**
 * Cleans raw form values before validation so half-filled inputs don't block
 * autosave: empty optional strings → undefined, blank list entries dropped,
 * empty `dates`/`score` objects removed, untouched link rows removed.
 * Pure and recursive; never invents data.
 */

type Plain = Record<string, unknown>;

const isPlain = (v: unknown): v is Plain => typeof v === "object" && v !== null && !Array.isArray(v);

function cleanDates(value: unknown) {
  if (!isPlain(value)) return undefined;
  const start = cleanString(value.start);
  const end = value.current ? undefined : cleanString(value.end);
  const current = Boolean(value.current);
  if (!start && !end && !current) return undefined;
  return { start, end, current };
}

function cleanScore(value: unknown) {
  if (!isPlain(value) || !value.type) return undefined;
  const raw = value.value;
  if (raw === undefined || raw === null || (typeof raw === "string" && raw.trim() === "")) return undefined;
  if (value.type === "grade") return { type: "grade", value: String(raw).trim() };
  // Numbers typed as text become numbers; anything unparseable is kept so validation can flag it.
  const num = typeof raw === "number" ? raw : Number(String(raw).trim());
  const out: Plain = { type: value.type, value: Number.isFinite(num) ? num : raw };
  if (value.type === "cgpa") {
    const outOf = value.outOf === "" || value.outOf === undefined ? 10 : Number(value.outOf);
    out.outOf = Number.isFinite(outOf) ? outOf : value.outOf;
  }
  return out;
}

function cleanString(value: unknown) {
  if (typeof value !== "string") return value;
  return value.trim() === "" ? undefined : value;
}

function cleanValue(key: string, value: unknown): unknown {
  if (key === "dates") return cleanDates(value);
  if (key === "score") return cleanScore(value);
  if (typeof value === "string") return cleanString(value);
  if (Array.isArray(value)) {
    if (value.every((v) => typeof v === "string" || v === undefined || v === null)) {
      return value.filter((v): v is string => typeof v === "string" && v.trim() !== "");
    }
    if (key === "links") {
      return value
        .filter((l) => isPlain(l) && (cleanString(l.label) || cleanString(l.url)))
        .map((l) => cleanObject(l as Plain));
    }
    return value.map((v) => (isPlain(v) ? cleanObject(v) : v));
  }
  if (isPlain(value)) return cleanObject(value);
  return value;
}

export function cleanObject<T extends Plain>(obj: T): T {
  const out: Plain = {};
  for (const [key, value] of Object.entries(obj)) {
    const cleaned = cleanValue(key, value);
    if (cleaned !== undefined) out[key] = cleaned;
  }
  return out as T;
}

/** Cleans every item of a list section. */
export function cleanItems<T extends Plain>(items: readonly T[] | undefined): T[] {
  return (items ?? []).filter(isPlain).map((item) => cleanObject(item));
}
