import { createHash } from "node:crypto";

export function trackerFingerprint(description: string, role: string, company: string) {
  return createHash("sha256").update(JSON.stringify([description, role, company])).digest("hex");
}
