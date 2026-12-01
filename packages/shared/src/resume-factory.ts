import { RESUME_SCHEMA_VERSION, ResumeSchema, type Resume } from "./schemas/resume";

/**
 * A new, valid resume. ResumeSchema requires a name and email, so they are
 * prefilled (they are the first fields a user fills anyway); every list
 * section and `meta` comes from the schema defaults.
 */
export function createEmptyResume({ fullName, email }: { fullName: string; email: string }): Resume {
  return ResumeSchema.parse({
    schemaVersion: RESUME_SCHEMA_VERSION,
    personal: { fullName, email },
  });
}
