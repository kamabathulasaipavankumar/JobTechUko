import { RequestResetForm } from "@/components/auth/recovery-form";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export const metadata = { title: "Forgot password?", robots: { index: false } };

export default function Page() {
  return (
    <Card className="shadow-md">
      <CardHeader>
        <CardTitle className="text-xl"><h1>Forgot password?</h1></CardTitle>
        <CardDescription>Enter the email address you use to log in.</CardDescription>
      </CardHeader>
      <CardContent><RequestResetForm /></CardContent>
    </Card>
  );
}
