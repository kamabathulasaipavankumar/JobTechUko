"use client";

import { useEffect, useState, type ComponentType } from "react";

// Keep the toast runtime out of ordinary marketing visits. Check on every
// activation, including when Next restores a previously hidden landing page.
export function DeletionNotice() {
  const [Notice, setNotice] = useState<ComponentType | null>(null);
  useEffect(() => {
    if (!document.cookie.split("; ").includes("account-deleted=1")) return;
    let active = true;
    void import("./account-deleted").then(({ default: AccountDeleted }) => {
      if (active) setNotice(() => AccountDeleted);
    }).catch(() => {
      if (!active) return;
      document.cookie = "account-deleted=; Path=/; Max-Age=0; SameSite=Lax";
      setNotice(() => DeletionMessage);
    });
    return () => { active = false; };
  }, []);
  return Notice ? <Notice /> : null;
}

function DeletionMessage() {
  return <p role="status" className="p-4 text-center">Your account has been deleted.</p>;
}
