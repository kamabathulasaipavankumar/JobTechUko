/**
 * A short, visible reason for a failed save (the full message stays in the
 * status's title). Plain module: no "use client", so tests and server code can import it.
 */
export function saveFailureReason(message: string): string {
  const text = message.toLowerCase();
  if (text.includes("connection") || text.includes("network") || text.includes("fetch")) return "Check your connection";
  if (text.includes("not found")) return "This resume may have been deleted";
  if (text.includes("invalid") || text.includes("highlighted")) return "Check the highlighted fields";
  return "Try again in a moment";
}
