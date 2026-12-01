import { z } from "zod";

/**
 * Social proof for the landing page. NEVER add placeholder or invented data:
 * only real, verifiable numbers and testimonials given with permission.
 * The section renders only when NEXT_PUBLIC_SHOW_SOCIAL_PROOF="true" AND the
 * relevant array is non-empty, so an empty list can never ship as "proof".
 */

const StatSchema = z.object({
  value: z.string().min(1).max(12), // e.g. "12,400"
  label: z.string().min(1).max(60), // e.g. "resumes created"
  /** Where the number comes from (internal note, not rendered). */
  source: z.string().min(1),
});

const TestimonialSchema = z.object({
  quote: z.string().min(10).max(280),
  name: z.string().min(1).max(60),
  /** e.g. "B.Tech CSE, 2026 · placed at …" */
  detail: z.string().max(80).optional(),
  /** Confirmation that the person agreed to be quoted (internal, not rendered). */
  consent: z.literal(true),
});

export type Stat = z.infer<typeof StatSchema>;
export type Testimonial = z.infer<typeof TestimonialSchema>;

// Add real entries here when they exist. Leave empty until then.
const stats: Stat[] = [];
const testimonials: Testimonial[] = [];

const enabled = process.env.NEXT_PUBLIC_SHOW_SOCIAL_PROOF === "true";

export function getSocialProof() {
  const parsedStats = z.array(StatSchema).parse(stats);
  const parsedTestimonials = z.array(TestimonialSchema).parse(testimonials);
  return {
    stats: enabled ? parsedStats : [],
    testimonials: enabled ? parsedTestimonials : [],
  };
}
