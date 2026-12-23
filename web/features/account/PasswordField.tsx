"use client";

import { useState, type ComponentProps } from "react";
import { TextField } from "@/components/ui/Field";

/** A password box with a button that shows what was typed. */
export function PasswordField(props: Omit<ComponentProps<typeof TextField>, "type" | "label">) {
  const [isShown, setShown] = useState(false);
  return (
    <div className="relative">
      <TextField label="Password" type={isShown ? "text" : "password"} required {...props} />
      <button type="button" onClick={() => setShown(!isShown)}
        className="absolute -top-3 right-0 flex h-11 items-center underline decoration-edge underline-offset-4 hover:decoration-aubergine">
        {isShown ? "Hide password" : "Show password"}
      </button>
    </div>
  );
}
