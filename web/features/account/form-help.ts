import { useRef, useState, type FormEvent } from "react";
import { messageOf } from "@/lib/api";

/** One message per field that needs fixing. */
export type FieldErrors<Name extends string> = Partial<Record<Name, string>>;

/** Same rule as the server, so people hear about a typo before sending. */
export const looksLikeEmail = (text: string) => /^\S+@\S+\.\S+$/.test(text.trim());

/** Moves focus to the first field, in page order, that has an error. */
export function focusFirstError(form: HTMLFormElement, errors: FieldErrors<string>): boolean {
  const field = [...form.elements].find((element) => errors[(element as HTMLInputElement).name]);
  (field as HTMLElement | undefined)?.focus();
  return field !== undefined;
}

/** Drops the message of the field being corrected. */
export function withoutEdited<Name extends string>(errors: FieldErrors<Name>, event: FormEvent<HTMLFormElement>): FieldErrors<Name> {
  const { name } = event.target as HTMLInputElement;
  return { ...errors, [name]: undefined };
}

/** Runs one request at a time and keeps the server's message if it fails.
 *  After a success it stays busy, because the page is about to change. */
export function useSubmit() {
  const [isBusy, setBusy] = useState(false);
  // State only changes on the next render, too late to stop a fast second click.
  const isSending = useRef(false);
  const [problem, setProblem] = useState<string | null>(null);

  const submit = async (request: () => Promise<unknown>, whenDone: () => void) => {
    if (isSending.current) return;
    isSending.current = true;
    setBusy(true);
    setProblem(null);
    try {
      await request();
      whenDone();
    } catch (error) {
      setProblem(messageOf(error));
      isSending.current = false;
      setBusy(false);
    }
  };
  return { isBusy, problem, submit };
}
