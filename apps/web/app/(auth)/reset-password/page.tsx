import { ResetForm } from "@/components/auth/recovery-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = { title: "Reset password", robots: { index: false } };

export default function Page() {
  return (
    <Card className="shadow-md">
      <CardHeader>
        <CardTitle className="text-xl"><h1>Reset password</h1></CardTitle>
      </CardHeader>
      <CardContent><ResetForm /></CardContent>
    </Card>
  );
}
