import { PRODUCT_NAME } from "@jobtechuko/shared";
import type { Metadata } from "next";
import { DeletionNotice } from "@/components/landing/deletion-notice";
import { Hero } from "@/components/landing/hero";
import { LandingMotion } from "@/components/landing/landing-motion";
import { LandingSections } from "@/components/landing/sections";

export const metadata: Metadata = {
  title: { absolute: `${PRODUCT_NAME}: AI resume builder for final-year students and freshers` },
  description:
    "Build a job-ready, ATS-friendly resume in minutes. CGPA, Class X/XII, projects and internships built in, made for freshers in India.",
  alternates: { canonical: "/" },
  openGraph: { title: `${PRODUCT_NAME}: AI resume builder for final-year students and freshers` },
};

export default function LandingPage() {
  return (
    <LandingMotion>
      <DeletionNotice />
      <Hero />
      <LandingSections />
    </LandingMotion>
  );
}
