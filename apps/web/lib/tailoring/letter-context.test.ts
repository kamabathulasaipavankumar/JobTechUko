import { expect, it, vi } from "vitest";
import { createFakeSupabase } from "@/test/fake-supabase";

const db = createFakeSupabase();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db.client }));
vi.mock("./run", () => ({ loadJob: vi.fn() }));
const { loadTailoringContext } = await import("./context");

it("loads a letter with no email after the linked job was deleted", async () => {
  const letter = { v: 1, source: "ai", jobId: "0b9c6a1e-5d4f-4e3a-8b2c-1d0e9f8a7b6c",
    createdAt: "2026-12-18T08:00:00Z", editedAt: null, paragraphs: ["Opening", "Evidence", "Closing"] };
  db.respond({ data: [] }, { data: { application_email: null, cover_letter: letter } });
  const context = await loadTailoringContext("owner", { id: "copy", job_id: null, base_resume_id: "base", updated_at: letter.createdAt });
  expect(context).toMatchObject({ letter, email: { draft: null, jobAvailable: false } });
  expect(db.queries[1]?.ops).toContainEqual(["eq", "user_id", "owner"]);
});
