import { GoogleButton } from "@/components/auth/google-button";
import { headers } from "next/headers";
import { authDestination, authLink } from "@/lib/auth-destination";
import { googleEnabled } from "@/lib/google-auth";
import { parseLandingChoice, type LandingChoice } from "@jobtechuko/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { SignUpForm } from "@/components/auth/signup-form";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Create your free account",
  description:
    "Sign up free and build a job-ready, ATS-friendly resume in minutes. Made for final-year students and freshers in India.",
  alternates: { canonical: "/signup" },
};

const INTENT_COPY: Record<LandingChoice["intent"], string> = {
  optimize: "Create a free account to optimize your resume for a job.",
  edit: "Create a free account to improve your resume.",
  build: "Create a free account to build your first resume.",
};

const LINK_CLASS = "inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4";

export default function SignUpPage(props: PageProps<"/signup">) {
  return (
    <Card className="shadow-md">
      <CardHeader>
        <CardTitle className="text-xl">
          <h1>Create your account</h1>
        </CardTitle>
        {/* searchParams is request-time data, so the choice-aware parts stream in. */}
        <Suspense fallback={<CardDescription>Build a job-ready resume in minutes.</CardDescription>}>
          <ChoiceDescription searchParams={props.searchParams} />
        </Suspense>
      </CardHeader>
      <CardContent>
        {/* Mount the interactive form only once, after the landing choice resolves. */}
        <Suspense fallback={<Skeleton className="h-96 w-full" aria-hidden />}>
          <SignUpFormWithChoice searchParams={props.searchParams} />
        </Suspense>
      </CardContent>
      <CardFooter className="text-sm text-muted-foreground">
        Already have an account?&nbsp;
        <Suspense
          fallback={
            <Link href="/login" className={LINK_CLASS}>
              Log in
            </Link>
          }
        >
          <LoginLink searchParams={props.searchParams} />
        </Suspense>
      </CardFooter>
    </Card>
  );
}

type Params = Pick<PageProps<"/signup">, "searchParams">;

async function ChoiceDescription({ searchParams }: Params) {
  const choice = parseLandingChoice(await searchParams);
  return (
    <CardDescription>
      {choice ? INTENT_COPY[choice.intent] : "Build a job-ready resume in minutes."}
    </CardDescription>
  );
}

async function SignUpFormWithChoice({ searchParams }: Params) {
  const next = authDestination(await searchParams);
  const choice = parseLandingChoice(new URL(next, "https://app.invalid").searchParams);
  const enabled = googleEnabled((await headers()).get("host"));
  return (
    <>
      {enabled && <GoogleButton screen="signup" next={next} />}
      <SignUpForm choice={choice} />
    </>
  );
}

async function LoginLink({ searchParams }: Params) {
  const href = authLink("login", authDestination(await searchParams));
  return (
    <Link href={href} className={LINK_CLASS}>
      Log in
    </Link>
  );
}
