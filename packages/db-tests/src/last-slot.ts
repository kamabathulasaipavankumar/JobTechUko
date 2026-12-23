import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { expect } from "vitest";

export async function raceLastSlot<T>(
  pool: "resumes" | "tracker",
  ownerId: string,
  create: () => PromiseLike<T>,
  whileBlocked: () => Promise<void>,
) {
  // Hold the same key in a third session so both HTTP transactions are
  // demonstrably in flight before either can count. CI's local stack only.
  const holder = spawn("docker", [
    "exec", "-i", "supabase_db_Resumora", "psql", "-XqAt", "-U", "postgres", "-d", "postgres",
    "-v", "ON_ERROR_STOP=1", "-v", `owner=${ownerId}`,
  ]);
  const lines = createInterface({ input: holder.stdout })[Symbol.asyncIterator]();
  const query = async (sql: string) => {
    holder.stdin.write(sql + ";\n");
    const line = await lines.next();
    if (line.done) throw new Error("Local lock session closed unexpectedly");
    return line.value;
  };
  try {
    await query(`begin; select 1 from pg_advisory_xact_lock(hashtextextended('${pool}:' || :'owner', 0))`);
    const pending = Promise.all([create(), create()]);
    await expect.poll(
      () => query("select count(*) from pg_locks where locktype = 'advisory' and not granted and pg_backend_pid() = any(pg_blocking_pids(pid))"),
      { timeout: 10_000 },
    ).toBe("2");
    await whileBlocked();
    return pending;
  } finally {
    holder.stdin.end("rollback;\n");
  }
}
