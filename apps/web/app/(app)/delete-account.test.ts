import { beforeEach, expect, it, vi } from "vitest";

const getUser = vi.fn();
const signOut = vi.fn();
const deleteUser = vi.fn();
const jar = {
  getAll: () => [{ name: "sb-localhost-auth-token.0" }, { name: "preferences" }],
  delete: vi.fn(), set: vi.fn(),
};
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => jar }));
vi.mock("next/navigation", () => ({ redirect: (path: string) => { throw new Error("redirect:" + path); } }));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SUPABASE_URL: "http://localhost:54321" } }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: async () => ({ id: "me" }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getUser, signOut } }) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ auth: { admin: { deleteUser } } }) }));
const { deleteAccount } = await import("./delete-account");
const phrase = "delete my account";

beforeEach(() => {
  vi.resetAllMocks();
  getUser.mockResolvedValue({ data: { user: { id: "me" } } });
  deleteUser.mockResolvedValue({ error: null });
  signOut.mockResolvedValue({ error: null });
});

it.each(["", "Delete my account", "delete my account "])("requires exact confirmation %s on the server", async (value) => {
  expect(await deleteAccount("me", value)).toHaveProperty("error");
  expect(deleteUser).not.toHaveBeenCalled();
});

it("blocks stale tabs and revoked sessions", async () => {
  await deleteAccount("other", phrase);
  getUser.mockResolvedValue({ data: { user: null }, error: { status: 401 } });
  await deleteAccount("me", phrase);
  expect(deleteUser).not.toHaveBeenCalled();
});

it("keeps the session and avoids a success notice when deletion fails", async () => {
  deleteUser.mockResolvedValue({ error: { message: "private details" } });
  expect((await deleteAccount("me", phrase)).error).not.toContain("private details");
  expect(signOut).not.toHaveBeenCalled();
  expect(jar.set).not.toHaveBeenCalled();
});

it.each([true, false])("deletes only the verified user before logout (logout available %s)", async (available) => {
  if (!available) signOut.mockRejectedValue(new Error("unavailable"));
  await expect(deleteAccount("me", phrase)).rejects.toThrow("redirect:/");
  expect(deleteUser).toHaveBeenCalledWith("me", false);
  expect(deleteUser.mock.invocationCallOrder[0]).toBeLessThan(signOut.mock.invocationCallOrder[0]);
  expect(jar.delete).toHaveBeenCalledExactlyOnceWith("sb-localhost-auth-token.0");
  expect(jar.set).toHaveBeenCalledWith("account-deleted", "1", expect.objectContaining({ maxAge: 60 }));
});
