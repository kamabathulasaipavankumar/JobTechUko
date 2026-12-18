import { ResumeIdSchema } from "../schemas/resume-record";

// Server reservation only. UUIDv5 hashes namespace bytes followed by the fixed ASCII name.
export async function coverLetterResourceId(copyId: string): Promise<string> {
  const hex = ResumeIdSchema.parse(copyId).replaceAll("-", "");
  const name = "cover-letter";
  const input = new Uint8Array(16 + name.length);
  for (let i = 0; i < 16; i++) input[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  for (let i = 0; i < name.length; i++) input[16 + i] = name.charCodeAt(i);
  // Shared targets ES2022 without DOM or Node typings. Use the server runtime’s Web Crypto.
  const { crypto } = globalThis as typeof globalThis & {
    crypto: { subtle: { digest(algorithm: string, data: Uint8Array): Promise<ArrayBuffer> } };
  };
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-1", input));
  bytes[6] = (bytes[6]! & 0x0f) | 0x50;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const id = Array.from(bytes.subarray(0, 16), b => b.toString(16).padStart(2, "0")).join("");
  return [id.slice(0, 8), id.slice(8, 12), id.slice(12, 16), id.slice(16, 20), id.slice(20)].join("-");
}
