import { headers } from "next/headers";
import { googleEnabled } from "@/lib/google-auth";
import { consentGateState } from "@/lib/consent";
import { ConsentDialog, ProfileRetry } from "./consent-dialog";

export async function ConsentGate({ children }: { children?: React.ReactNode }) {
  const { state, user } = await consentGateState();
  if (state === "unavailable") return <ProfileRetry />;
  return (
    <>
      <span hidden data-consent={state} />
      <ConsentDialog showGoogle={googleEnabled((await headers()).get("host"))} key={state} needed={state === "needed"} user={user} />
      {state === "given" ? children : null}
    </>
  );
}
