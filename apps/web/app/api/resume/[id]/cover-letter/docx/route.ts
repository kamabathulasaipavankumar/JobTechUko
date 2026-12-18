import { downloadLetter } from "../download";

export function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return downloadLetter(request, ctx, "docx");
}
