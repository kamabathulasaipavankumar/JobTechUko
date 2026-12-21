import { requestConsent } from "@/components/consent/request-consent";
import { formatPageBreaks } from "@jobtechuko/templates";

/**
 * Downloads `/api/resume/<id>/pdf` in the browser. Uses fetch (not a plain
 * link) so a failure shows a message instead of saving an error page as a file.
 * Throws an Error with a user-facing message on failure.
 *
 * `breaks`: the editor preview's page breaks for the saved document, so the
 * PDF's pages hold exactly what the preview showed. Without them the server
 * breaks the pages itself, with the same rules.
 *
 * Resolves with the number of "[X]"-style placeholders still in the resume
 * (from the route's `X-Resume-Placeholders`), so the caller can warn.
 */
export async function downloadResumePdf(
  id: string,
  { breaks }: { breaks?: readonly number[] } = {},
): Promise<{ placeholders: number }> {
  const query = breaks && breaks.length > 0 ? `?breaks=${formatPageBreaks(breaks)}` : "";
  let response: Response;
  try {
    response = await fetch(`/api/resume/${encodeURIComponent(id)}/pdf${query}`, { cache: "no-store" });
  } catch {
    throw new Error("Couldn't download the PDF. Check your connection and try again.");
  }

  const type = response.headers.get("Content-Type") ?? "";
  if (!response.ok || !type.startsWith("application/pdf")) {
    if (response.status === 403 && requestConsent((await response.json().catch(() => null))?.reason)) {
      throw new Error("Please review the Privacy Policy and Terms before downloading.");
    }
    // Redirected to /login (session expired) or a plain-text error from the route.
    if (response.redirected && new URL(response.url).pathname === "/login") {
      throw new Error("Your session has expired. Log in again to download.");
    }
    const text = type.startsWith("text/plain") ? (await response.text()).slice(0, 200) : "";
    throw new Error(text || "Couldn't create the PDF. Please try again.");
  }

  const fileName =
    /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") ?? "")?.[1] ?? "Resume.pdf";
  const url = URL.createObjectURL(await response.blob());
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.append(link);
    link.click();
    link.remove();
  } finally {
    // Let the browser start the download before releasing the blob.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
  return { placeholders: Number(response.headers.get("X-Resume-Placeholders")) || 0 };
}
