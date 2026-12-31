import type { z } from "zod";

/**
 * Friendly, student-facing messages for zod issues, passed per parse
 * (`zodResolver(schema, { error: friendlyZodError })`). Messages written on
 * the schema itself (e.g. date/phone formats) take precedence over these.
 */
export const friendlyZodError: z.core.$ZodErrorMap = (issue) => {
  switch (issue.code) {
    case "too_small":
      if (issue.origin === "string") {
        return Number(issue.minimum) <= 1 ? "This field is required" : `Use at least ${issue.minimum} characters`;
      }
      if (issue.origin === "array") return `Add at least ${issue.minimum}`;
      if (issue.origin === "number") return `Must be ${issue.minimum} or more`;
      return undefined;
    case "too_big":
      if (issue.origin === "string") return `Use at most ${issue.maximum} characters`;
      if (issue.origin === "array") return `You can add up to ${issue.maximum}`;
      if (issue.origin === "number") return `Must be ${issue.maximum} or less`;
      return undefined;
    case "invalid_format":
      if (issue.format === "email") return "Enter a valid email address";
      if (issue.format === "url") return "Enter a full link, e.g. https://example.com";
      return undefined;
    case "invalid_type":
      if (issue.expected === "number") return "Enter a number";
      if (issue.expected === "string" && issue.input === undefined) return "This field is required";
      return undefined;
    case "invalid_value":
    case "invalid_union":
      // Nothing picked yet (a required select with no default) vs. an unknown value.
      return issue.input === undefined ? "Choose an option" : "Choose a valid option";
    default:
      return undefined;
  }
};
