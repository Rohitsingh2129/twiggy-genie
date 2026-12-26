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
import { withNext, type NextPage } from "./next-page";
import { PasswordField } from "./PasswordField";

type Values = { email: string; password: string };
interface LoginPageProps { badge: ReactNode; demo: Values | null; isExpired: boolean; next: NextPage }

export function LoginPage({ badge, demo, isExpired, next }: LoginPageProps) {
  const router = useRouter();
  const { isBusy, problem, submit } = useSubmit();
  const [errors, setErrors] = useState<FieldErrors<keyof Values>>({});

  const logInWith = (values: Values) => void submit(() => api.logIn(values), () => router.push(next));

  const logIn = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const { email, password } = Object.fromEntries(new FormData(form)) as Values;
    const found = {
      email: looksLikeEmail(email) ? undefined : "Enter the email address you signed up with.",
      password: password ? undefined : "Enter your password.",
    };
    setErrors(found);
    if (!focusFirstError(form, found)) logInWith({ email: email.trim(), password });
  };

  return (
    <AuthShell badge={badge} title="Log in" intro="Pick up where you left off.">
      {isExpired && !problem && <p role="status" className="mb-5 border-l-4 border-turmeric bg-turmeric-wash px-4 py-3">You were logged out. Log in again.</p>}
      <form method="post" noValidate onSubmit={logIn} onChange={(event) => setErrors(withoutEdited(errors, event))} className="grid gap-5">
        {problem && <ErrorNote message={problem} />}
        <TextField label="Email" name="email" type="email" autoComplete="email" required error={errors.email} />
        <PasswordField name="password" autoComplete="current-password" error={errors.password} />
        <Button type="submit" look="main" disabled={isBusy} className="mt-2 text-lg">{isBusy ? "Logging in" : "Log in"}</Button>
      </form>
      {demo && (
        <div id="demo" className="mt-6 border-t border-rule pt-6">
          <p className="mb-3">Only looking around? The demo account has a saved address and some past orders.</p>
          <Button disabled={isBusy} onClick={() => logInWith(demo)}>Use the demo account</Button>
        </div>
      )}
      <p className="mt-6">New to Twiggy? <Link href={withNext("/signup", next)} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">Create an account</Link></p>
    </AuthShell>
  );
}
