"use client"

import { CircleCheckIcon, InfoIcon, Loader2Icon, OctagonXIcon, TriangleAlertIcon } from "lucide-react"
import { Toaster as Sonner, type ToasterProps } from "sonner"

/**
 * Toasts styled only with design tokens (popover surface + semantic icon
 * colors), so they follow the `.dark` class without a theme provider.
 * Sonner renders an aria-live region and never moves focus.
 */
const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="light"
      className="toaster group"
      position="top-center"
      duration={4000}
      closeButton
      icons={{
        success: <CircleCheckIcon className="size-4 text-success" aria-hidden />,
        info: <InfoIcon className="size-4 text-primary" aria-hidden />,
        warning: <TriangleAlertIcon className="size-4 text-highlight-foreground" aria-hidden />,
        error: <OctagonXIcon className="size-4 text-destructive" aria-hidden />,
        loading: <Loader2Icon className="size-4 animate-spin text-muted-foreground" aria-hidden />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast font-sans shadow-md",
          description: "text-muted-foreground",
          closeButton: "border-border bg-popover text-muted-foreground",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
