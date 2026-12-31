import { PRODUCT_NAME } from "@jobtechuko/shared";
import type { Metadata } from "next";
import { DeletionNotice } from "@/components/landing/deletion-notice";
import { Hero } from "@/components/landing/hero";
import { LandingMotion } from "@/components/landing/landing-motion";
import { LandingSections } from "@/components/landing/sections";

export const metadata: Metadata = {
  title: { absolute: `${PRODUCT_NAME}: AI resume builder for students, freshers and job switchers` },
  description:
    "Build a job-ready, ATS-friendly resume in minutes. Work experience, projects, CGPA and Class X/XII all built in, for students, freshers and job switchers in India.",
  alternates: { canonical: "/" },
  openGraph: { title: `${PRODUCT_NAME}: AI resume builder for students, freshers and job switchers` },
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
