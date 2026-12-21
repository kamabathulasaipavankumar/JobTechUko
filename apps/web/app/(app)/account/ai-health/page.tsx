import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { aiStatusSummary, isHealthCheckUser } from "@/lib/ai/health";
import { consentGateState } from "@/lib/consent";
import { ConsentGate } from "@/components/consent/consent-gate";
import { HealthCheckPanel } from "./health-check-panel";

export const metadata: Metadata = { title: "AI health check" };

/** Owner-only page (AI_HEALTHCHECK_USER_IDS): test the real AI path once. Everyone else gets a 404. */
export default function AiHealthPage() {
  return (
    <PageContainer size="narrow">
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
        <AiHealth />
      </Suspense>
    </PageContainer>
  );
}

async function AiHealth() {
  const gate = await consentGateState();
  if (gate.state !== "given") return <ConsentGate />;
  const { user } = gate;
  if (!isHealthCheckUser(user.id)) notFound();
  const s = aiStatusSummary();

  const rows: Array<[string, string]> = [
    ["AI enabled", s.enabled ? "yes" : "no (AI_ENABLED)"],
    ["Provider", s.provider],
    ["Main model", s.mainModel],
    ["Fallback model", s.fallbackModel],
    ["Groq key set", s.groqKeySet ? "yes" : "no"],
    ["Gemini", s.geminiEnabled ? "on" : "off"],
    ["Global daily cap", String(s.globalDailyCap)],
  ];

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="AI health check"
        description="Runs one real call through reserve, model, validation and complete. It counts toward your daily and the global caps, not toward any feature quota."
      />
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 rounded-xl border bg-card p-4 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="break-all">{v}</dd>
          </div>
        ))}
      </dl>
      {s.problem ? (
        <p role="alert" className="text-sm font-medium text-destructive">
          {s.problem}
        </p>
      ) : null}
      <HealthCheckPanel />
    </div>
  );
}
