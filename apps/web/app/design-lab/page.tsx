import { notFound } from "next/navigation";
import Lab from "./lab";

export default function DesignLabPage() {
  if (process.env.NODE_ENV !== "development" || process.env.VERCEL_ENV === "preview") notFound();
  return <Lab />;
}
