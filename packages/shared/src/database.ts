import type { TablesUpdate } from "./database.types";

/**
 * Columns a signed-in user may update on their own profile.
 * Mirrors the column-level UPDATE grant in supabase/migrations: `credits`,
 * `id` and the timestamps are deliberately excluded.
 */
export type ProfileUpdate = Pick<
  TablesUpdate<"profiles">,
  "full_name" | "college" | "graduation_year"
>;
