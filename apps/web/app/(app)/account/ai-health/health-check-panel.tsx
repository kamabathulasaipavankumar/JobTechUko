"use client";

import { requestConsent } from "@/components/consent/request-consent";

import { ActivityIcon, LoaderCircleIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { runHealthCheck, type HealthCheckResult } from "./actions";

/** Two buttons: the normal path, and the fallback path (main model forced to fail). */
export function HealthCheckPanel() {
  const [result, setResult] = useState<{ label: string; value: HealthCheckResult } | null>(null);
  const [isPending, startTransition] = useTransition();

  function run(simulateMainFailure: boolean) {
    startTransition(async () => {
      const value = await runHealthCheck(simulateMainFailure);
      if (!value.ok && requestConsent(value.code)) return setResult(null);
      setResult({ label: simulateMainFailure ? "Fallback test" : "Health check", value });
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-3">
        <Button disabled={isPending} onClick={() => run(false)}>
          {isPending ? <LoaderCircleIcon className="animate-spin" aria-hidden /> : <ActivityIcon aria-hidden />}
          Run health check
        </Button>
        <Button variant="outline" disabled={isPending} onClick={() => run(true)}>
          Test fallback model
        </Button>
      </div>

      <div role="status" aria-live="polite">
        {result ? (
          <div className="rounded-xl border bg-card p-4 text-sm">
            <p className="font-heading font-semibold">
              {result.label}: {result.value.ok ? "passed" : "failed"}
            </p>
            {result.value.ok ? (
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                <dt className="text-muted-foreground">Provider</dt>
                <dd>{result.value.provider}</dd>
                <dt className="text-muted-foreground">Model</dt>
                <dd className="break-all">{result.value.model}</dd>
                <dt className="text-muted-foreground">Latency</dt>
                <dd>{result.value.latencyMs} ms</dd>
                <dt className="text-muted-foreground">Tokens</dt>
                <dd>
                  {result.value.inputTokens} in / {result.value.outputTokens} out
                </dd>
                <dt className="text-muted-foreground">Echo</dt>
                <dd>{result.value.echoMatches ? "matches" : "does not match"}</dd>
                <dt className="text-muted-foreground">Usage row</dt>
                <dd className="break-all font-mono text-xs">{result.value.usageId}</dd>
              </dl>
            ) : (
              <p className="mt-2 text-destructive">
                {result.value.error} <span className="font-mono text-xs">({result.value.code})</span>
              </p>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
