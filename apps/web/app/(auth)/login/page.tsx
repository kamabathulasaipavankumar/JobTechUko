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

const ERRORS: Record<string, string> = {
  confirmation_failed: "That link is invalid or has expired. Try logging in, or sign up again.",
};

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Log in</CardTitle>
        <CardDescription>Welcome back to Resumora.</CardDescription>
      </CardHeader>
      <CardContent>
        {/* searchParams is request-time data, so it streams in behind Suspense. */}
        <Suspense fallback={<LoginForm />}>
          <LoginFormWithParams searchParams={props.searchParams} />
        </Suspense>
      </CardContent>
      <CardFooter className="text-sm text-muted-foreground">
        New here?&nbsp;
        <Link href="/signup" className="font-medium text-foreground underline underline-offset-4">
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
