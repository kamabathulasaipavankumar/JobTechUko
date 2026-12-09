import { untrusted, untrustedDataRule } from "@jobtechuko/shared";
import { z } from "zod";
import { defineTask } from "../task";

/**
 * Smallest possible real call: proves keys, model ids, structured output and
 * the usage ledger work. Metered as `health_check` (no feature quota).
 */
export const HealthCheckSchema = z.object({
  ok: z.literal(true),
  echo: z.string().max(64),
});

export const healthCheckTask = defineTask<{ nonce: string }, z.infer<typeof HealthCheckSchema>>({
  name: "health-check",
  version: 1,
  feature: "health_check",
  schema: HealthCheckSchema,
  strictSchema: true,
  maxOutputTokens: 200,
  instructions: [
    "You are a connectivity check for a resume app.",
    untrustedDataRule(["nonce"]),
    'Return a JSON object {"ok": true, "echo": <the exact text inside the nonce tags>}.',
  ].join("\n"),
  prompt: ({ nonce }) => untrusted("nonce", nonce, 64),
  fake: ({ nonce }) => ({ ok: true, echo: nonce }),
});
