import { zodResolver } from "@hookform/resolvers/zod";
import type { FieldValues, Resolver } from "react-hook-form";
import type { z } from "zod";
import { friendlyZodError } from "@/components/forms/zod-errors";

/**
 * zodResolver that validates *cleaned* values (see clean.ts): blank optional
 * inputs are ignored and numbers typed as text are converted before checking,
 * so field errors match what autosave will actually send.
 */
export function cleanedResolver<T extends FieldValues>(
  schema: z.ZodType,
  clean: (values: T) => unknown,
): Resolver<T> {
  const resolve = zodResolver(schema as never, { error: friendlyZodError }) as unknown as Resolver<T>;
  return (values, context, options) => resolve(clean(values) as T, context, options);
}
