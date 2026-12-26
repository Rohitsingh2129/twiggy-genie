"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { ErrorNote } from "@/components/ui/States";
import { api } from "@/lib/api";
import { AuthShell } from "./AuthShell";
import { focusFirstError, looksLikeEmail, useSubmit, withoutEdited, type FieldErrors } from "./form-help";
import { welcomeHref, withNext, type NextPage } from "./next-page";
import { PasswordField } from "./PasswordField";

type Values = { name: string; email: string; password: string };

function check({ name, email, password }: Values): FieldErrors<keyof Values> {
  return {
    name: name.trim() ? undefined : "Enter your name.",
    email: looksLikeEmail(email) ? undefined : "Enter an email address like name@example.com.",
    password: password.length >= 8 ? undefined : "Use at least 8 characters.",
  };
}

export function SignupPage({ badge, next }: { badge: ReactNode; next: NextPage }) {
  const router = useRouter();
  const { isBusy, problem, submit } = useSubmit();
  const [errors, setErrors] = useState<FieldErrors<keyof Values>>({});

  const signUp = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form)) as Values;
    const found = check(values);
    setErrors(found);
    if (focusFirstError(form, found)) return;
    void submit(
      () => api.signUp({ ...values, name: values.name.trim(), email: values.email.trim() }),
      () => router.push(welcomeHref(next)),
    );
  };

  return (
    <AuthShell badge={badge} title="Create an account" intro="Next, you tell Twiggy where you are and what you can't eat.">
      <form method="post" noValidate onSubmit={signUp} onChange={(event) => setErrors(withoutEdited(errors, event))} className="grid gap-5">
        {problem && <ErrorNote message={problem} />}
        <TextField label="Name" name="name" autoComplete="name" maxLength={60} required error={errors.name} />
        <TextField label="Email" name="email" type="email" autoComplete="email" required error={errors.email} />
        <PasswordField name="password" autoComplete="new-password" hint="At least 8 characters." error={errors.password} />
        <Button type="submit" look="main" disabled={isBusy} className="mt-2 text-lg">{isBusy ? "Creating your account" : "Create account"}</Button>
      </form>
      <p className="mt-6">Already have an account? <Link href={withNext("/login", next)} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">Log in</Link></p>
    </AuthShell>
  );
}
