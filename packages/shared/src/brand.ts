/**
 * The product's display name: the one place it's written. Every page title,
 * the header and footer, the landing page, legal pages, the OG image and the
 * PDF's creator metadata read it from here (web and, later, mobile).
 */
export const PRODUCT_NAME = "JobTechUko";

/**
 * The name as the logo sets it: "JobTech" in the text colour, "Uko" in the
 * brand blue. Joined, the parts are exactly PRODUCT_NAME (tested).
 */
export const PRODUCT_NAME_PARTS = Object.freeze(["JobTech", "Uko"] as const);

/** The logo's tagline (the "full" logo, the OG image). */
export const PRODUCT_TAGLINE = "Your first job starts with an honest resume";
