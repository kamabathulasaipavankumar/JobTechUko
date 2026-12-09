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
      <CardHeader>
        <CardTitle className="text-xl">
          <h1>Log in</h1>
        </CardTitle>
        <CardDescription>Welcome back to {PRODUCT_NAME}.</CardDescription>
      </CardHeader>
      <CardContent>
        {/* searchParams is request-time data, so it streams in behind Suspense. */}
        <Suspense fallback={<LoginForm />}>
          <LoginFormWithParams searchParams={props.searchParams} />
        </Suspense>
      </CardContent>
      <CardFooter className="text-sm text-muted-foreground">
        New here?&nbsp;
        <Link href="/signup" className="inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4">
          Create an account
        </Link>
      </CardFooter>
    </Card>
  );
}

async function LoginFormWithParams({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : undefined;
  const error = typeof params.error === "string" ? ERRORS[params.error] : undefined;
  return <LoginForm next={next} initialError={error} />;
}
