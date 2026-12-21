import { ClearLoginFragment, GoogleButton } from "@/components/auth/google-button";
import { googleMessage } from "@/lib/google-errors";
import { Skeleton } from "@/components/ui/skeleton";
import { headers } from "next/headers";
import { authDestination, authLink } from "@/lib/auth-destination";
import { googleEnabled } from "@/lib/google-auth";
import { PRODUCT_NAME } from "@jobtechuko/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Log in",
  description: `Log in to ${PRODUCT_NAME} to keep building your ATS-friendly resume.`,
  alternates: { canonical: "/login" },
};

const ERRORS: Record<string, string> = {
  confirmation_failed: "That link is invalid or has expired. Try logging in, or sign up again.",
};

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <Card className="shadow-md">
      <ClearLoginFragment />
      <CardHeader>
        <CardTitle className="text-xl">
          <h1>Log in</h1>
        </CardTitle>
        <CardDescription>Welcome back to {PRODUCT_NAME}.</CardDescription>
      </CardHeader>
      <CardContent>
        {/* searchParams is request-time data, so it streams in behind Suspense. */}
        <Suspense fallback={<Skeleton className="h-72 w-full" aria-hidden />}>
          <LoginFormWithParams searchParams={props.searchParams} />
        </Suspense>
      </CardContent>
      <CardFooter className="text-sm text-muted-foreground">
        New here?&nbsp;
        <Suspense fallback={null}>
          <SignupLink searchParams={props.searchParams} />
        </Suspense>
      </CardFooter>
    </Card>
  );
}

async function LoginFormWithParams({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const params = await searchParams;
  const next = authDestination(params);
  const enabled = googleEnabled((await headers()).get("host"));
  const error = googleMessage(params.auth_error);
  return (
    <>
      {error && <p role="alert" className="mb-4 text-sm text-destructive">{error}</p>}
      {enabled && <GoogleButton screen="login" next={next} />}
      <LoginForm next={next} initialError={params.error === "confirmation_failed" ? ERRORS.confirmation_failed : undefined} />
    </>
  );
}

async function SignupLink({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  return (
    <Link href={authLink("signup", authDestination(await searchParams))}
      className="inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4">
      Create an account
    </Link>
  );
}
