import { postingUrl } from "@jobtechuko/shared";
import { z } from "zod";

export const SHARE_COOKIE = "job-share";
export const SHARE_SECONDS = 600;
export const shareOptions = {
  httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/",
} as const;

const title = z.string().max(200).regex(/^[^<>\p{Cc}\p{Cf}]*$/u)
  .refine(value => !/www\.|[a-z][\w+.-]*:/i.test(value));
const draft = z.object({
  id: z.uuid(), owner: z.string().nullable(), expires: z.number(),
  url: z.string().refine(value => !!postingUrl(value)), role: title,
});
export type SharedJob = Pick<z.infer<typeof draft>, "id" | "url" | "role">;

export function extractShare(fields: URLSearchParams) {
  const explicit = fields.get("url")?.trim();
  const embedded = fields.get("text")?.match(/(?:^|[\s(<"'])((?:https?):\/\/[^\s<>"']+)/i)?.[1]
    .replace(/[),.!;\]]+$/, "");
  const url = explicit || embedded;
  if (!url || !postingUrl(url)) return null;
  const suggestion = title.safeParse(fields.get("title")?.trim());
  return { url, role: suggestion.success ? suggestion.data : "" };
}

export function encodeShare(value: z.infer<typeof draft>) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

export function readShare(raw?: string) {
  if (!raw || raw.length > 3900) return null;
  try {
    const value = draft.parse(JSON.parse(Buffer.from(raw, "base64url").toString()));
    return value.expires > Date.now() && value.expires <= Date.now() + SHARE_SECONDS * 1000 ? value : null;
  } catch {
    return null;
  }
}
