"use client";

import { EyeIcon, EyeOffIcon } from "lucide-react";
import { useState } from "react";
import { Field } from "@/components/forms/field";
import { Button } from "@/components/ui/button";

type Props = Omit<React.ComponentProps<typeof Field>, "type" | "adornment">;

/** Password input with a show/hide toggle (44px tap target on mobile). */
export function PasswordField(props: Props) {
  const [visible, setVisible] = useState(false);
  return (
    <Field
      {...props}
      type={visible ? "text" : "password"}
      adornment={
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="mr-0.5 text-muted-foreground hover:text-foreground sm:mr-0"
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          aria-controls={props.name}
          onClick={() => setVisible((v) => !v)}
        >
          {visible ? <EyeOffIcon aria-hidden /> : <EyeIcon aria-hidden />}
        </Button>
      }
    />
  );
}
