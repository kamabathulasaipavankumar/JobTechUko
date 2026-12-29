export const letterMarker = "Application position Software platform Testing time files flow office staff letter efficient outfit.";

// Even without the header, A4 minus two 54 pt margins allows only 63 lines
// at 10 pt × 1.15. Exercise both bundled fonts in the PDF route test.
// Each 32-W word takes more than half the printable width in both fonts.
// 65 words force overflow with far fewer glyphs to shape at each size.
export const oversizedParagraph = [letterMarker, ...Array<string>(65).fill("W".repeat(32))].join(" ");
