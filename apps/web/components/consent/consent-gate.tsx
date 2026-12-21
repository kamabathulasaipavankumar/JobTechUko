import { consentGateState } from "@/lib/consent";
import { ConsentDialog, ProfileRetry } from "./consent-dialog";

export async function ConsentGate({ children }: { children?: React.ReactNode }) {
  const { state, user } = await consentGateState();
  if (state === "unavailable") return <ProfileRetry />;
  return (
    <>
      <span hidden data-consent={state} />
      <ConsentDialog key={state} needed={state === "needed"} user={user} />
      {state === "given" ? children : null}
    </>
  );
}
