"use client";

import { useEffect } from "react";
import { toast } from "sonner";

// A short-lived, non-sensitive flash flag lets the landing page stay static.
export function DeletionNotice() {
  useEffect(() => {
    if (document.cookie.split("; ").includes("account-deleted=1")) {
      document.cookie = "account-deleted=; Path=/; Max-Age=0; SameSite=Lax";
      toast.success("Your account has been deleted.");
    }
  }, []);
  return null;
}
