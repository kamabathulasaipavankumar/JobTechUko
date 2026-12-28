"use client";

import { ChevronDownIcon, LayoutDashboardIcon, LogOutIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { DeleteAccountDialog } from "./delete-account-dialog";
import { useState, useTransition } from "react";
import { clearTailoringSessionsExcept } from "@/components/tailor/session-cleanup";
import { logout } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/** "Priya" for "Priya Sharma" (the menu trigger shows the first name from sm). */
export function firstName(name: string) {
  return name.trim().split(/\s+/)[0] ?? name;
}

/** One letter in the avatar: the first name's initial. */
export function initial(name: string) {
  return (name.trim()[0] ?? "?").toUpperCase();
}

export function UserMenu({ userId, name, email, showGoogle, showJobs }: { showJobs?: boolean; showGoogle: boolean; userId: string; name: string; email: string | null }) {
  const [deleting, setDeleting] = useState(false);
  const [isPending, startTransition] = useTransition();

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              className="min-w-11 gap-2 rounded-full px-1 sm:pr-2"
              aria-label={`Account menu for ${name}`}
              data-tour="account-menu"
            />
          }
        >
          <span className="inline-flex size-8 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
            {initial(name)}
          </span>
          <span aria-hidden className="hidden max-w-32 truncate text-sm font-medium sm:inline">
            {firstName(name)}
          </span>
          <ChevronDownIcon className="hidden size-4 text-muted-foreground sm:block" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuGroup>
            <DropdownMenuLabel className="flex flex-col gap-0.5 py-2">
              <span className="truncate text-sm font-semibold text-foreground">{name}</span>
              {email ? (
                <span className="truncate text-xs font-normal text-muted-foreground">{email}</span>
              ) : null}
            </DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          {showJobs && <DropdownMenuItem className="min-h-11 lg:hidden" render={<Link href="/jobs" />}>Jobs</DropdownMenuItem>}
          <DropdownMenuItem render={<Link href="/dashboard" />}>
            <LayoutDashboardIcon aria-hidden />
            Dashboard
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled={isPending} onClick={() => startTransition(() => { clearTailoringSessionsExcept(); return logout(); })}>
            <LogOutIcon aria-hidden />
            {isPending ? "Logging out…" : "Log out"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" disabled={isPending} onClick={() => setDeleting(true)}>
            <Trash2Icon aria-hidden />
            Delete account
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {deleting && <DeleteAccountDialog showGoogle={showGoogle} userId={userId} email={email} close={() => setDeleting(false)} />}
    </>
  );
}
