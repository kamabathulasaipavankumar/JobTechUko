import { z } from "zod";

export const EmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ message: "Enter a valid email address" }));

export const SignUpSchema = z.object({
  fullName: z.string().trim().min(1, { message: "Enter your full name" }).max(100),
  email: EmailSchema,
  // bcrypt (used by Supabase Auth) ignores bytes beyond 72.
  password: z
    .string()
    .min(8, { message: "Use at least 8 characters" })
    .max(72, { message: "Use at most 72 characters" }),
});

export const LoginSchema = z.object({
  email: EmailSchema,
  password: z.string().min(1, { message: "Enter your password" }),
});

export type SignUpInput = z.infer<typeof SignUpSchema>;
export type LoginInput = z.infer<typeof LoginSchema>;
