/**
 * A tiny stand-in for the Supabase query builder in unit tests: every chained
 * call is recorded per query (table + ops), and awaiting a query returns the
 * next queued result ({ data, error }). No network, no real database.
 */
export type Op = [method: string, ...args: unknown[]];
export type Query = { table: string; ops: Op[] };
export type Result = { status?: number; data?: unknown; count?: number; error?: { code: string; message?: string } | null };

export function createFakeSupabase() {
  const queries: Query[] = [];
  const results: Result[] = [];

  const builder = (query: Query): unknown => {
    const proxy: unknown = new Proxy(
      {},
      {
        get(_target, prop) {
          if (prop === "then") {
            const next = results.shift() ?? {};
            const value = { status: next.status, data: next.data ?? null, count: next.count ?? null, error: next.error ?? null };
            return (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
              Promise.resolve(value).then(resolve, reject);
          }
          return (...args: unknown[]) => {
            query.ops.push([String(prop), ...args]);
            return proxy;
          };
        },
      },
    );
    return proxy;
  };

  const client = {
    from(table: string) {
      const query: Query = { table, ops: [] };
      queries.push(query);
      return builder(query);
    },
  };

  return {
    client,
    queries,
    /** Queue the results of the next awaited queries, in order. */
    respond(...next: Result[]) {
      results.push(...next);
    },
    /** The first op with this method in a query (e.g. its insert payload). */
    op(query: Query | undefined, method: string): unknown[] | undefined {
      return query?.ops.find(([m]) => m === method)?.slice(1);
    },
    reset() {
      queries.length = 0;
      results.length = 0;
    },
  };
}
