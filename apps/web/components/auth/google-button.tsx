"use client";

import { useEffect, useRef, useState } from "react";
import { startGoogle } from "@/app/(auth)/google";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/lib/use-hydrated";

export function ClearLoginFragment() {
  useEffect(() => {
    if (location.hash) history.replaceState(history.state, "", location.pathname + location.search);
  }, []);
  return null;
}

export function GoogleButton({ next, screen }: { next: string; screen: "login" | "signup" }) {
  const hydrated = useHydrated();
  const starting = useRef(false);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    function restore() {
      starting.current = false;
      setPending(false);
    }
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

  async function begin() {
    if (starting.current) return;
    starting.current = true;
    setPending(true);
    try {
      const result = await startGoogle(next, screen);
      if ("url" in result) {
        window.location.assign(result.url);
        return;
      }
      window.location.assign(errorUrl(result.error));
    } catch {
      window.location.assign(errorUrl("network"));
    }
  }

  function errorUrl(category: string) {
    const query = new URLSearchParams({ auth_error: category });
    if (next !== "/dashboard") query.set("next", next);
    return "/login?" + query;
  }

  return (
    <div className="mb-4 flex flex-col gap-3">
      <Button type="button" size="lg" variant="outline"
        className="min-h-11 w-full bg-background text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        disabled={!hydrated || pending} aria-busy={pending} onClick={begin}>
        <svg aria-hidden="true" viewBox="0 0 18 18" className="size-5">
          <path fill="#4285F4" d="M17.64 9.205c0-.638-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.258h2.909c1.702-1.567 2.683-3.875 2.683-6.614Z" />
          <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.957-2.181l-2.909-2.258c-.806.54-1.837.859-3.048.859-2.344 0-4.328-1.583-5.036-3.71H.957v2.331A9 9 0 0 0 9 18Z" />
          <path fill="#FBBC05" d="M3.964 10.71a5.41 5.41 0 0 1 0-3.42V4.959H.957a9 9 0 0 0 0 8.082l3.007-2.331Z" />
          <path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.346l2.582-2.581C13.463.892 11.427 0 9 0A9 9 0 0 0 .957 4.959L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58Z" />
        </svg>
        Continue with Google
      </Button>
      {screen === "signup" && (
        <p className="text-center text-sm text-muted-foreground">
          First time signing in with Google? You’ll review the Terms and Privacy Policy next.
        </p>
      )}
      <p className="flex items-center gap-3 text-sm text-muted-foreground">
        <span className="flex-1 border-t" />or continue with email<span className="flex-1 border-t" />
      </p>
    </div>
  );
}
