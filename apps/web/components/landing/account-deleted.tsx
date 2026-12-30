"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";

export default function AccountDeleted() {
  useEffect(() => {
    if (document.cookie.split("; ").includes("account-deleted=1")) {
      document.cookie = "account-deleted=; Path=/; Max-Age=0; SameSite=Lax";
      toast.success("Your account has been deleted.");
    }
  }, []);
  return <Toaster />;
}
