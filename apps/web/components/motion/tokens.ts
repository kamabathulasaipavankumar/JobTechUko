/** Motion tokens (mirror of the CSS vars in app/globals.css; see docs/design-system/tokens.md). */
export const duration = { fast: 0.15, base: 0.22, slow: 0.32 } as const;
export const easeOut = [0.22, 1, 0.36, 1] as const;
export const stagger = 0.04;
/** Small vertical offset for entering content: reads as a fade, not a slide. */
export const rise = 8;
