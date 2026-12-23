import { useId, type ComponentProps, type ReactNode } from "react";

const CONTROL = "min-h-11 w-full rounded-sm border border-edge bg-ticket px-3 py-2 text-aubergine placeholder:text-aubergine-soft aria-invalid:border-2 aria-invalid:border-rani-ink";

interface Extras { label: string; hint?: string; error?: string }

function describe(id: string, { hint, error }: Extras) {
  return { "aria-invalid": error ? true : undefined, "aria-describedby": error || hint ? `${id}-note` : undefined };
}

function FieldShell({ id, label, hint, error, children }: Extras & { id: string; children: ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="font-semibold">{label}</label>
      {children}
      {(error || hint) && <p id={`${id}-note`} className={error ? "text-rani-ink" : "text-aubergine-soft"}>{error ?? hint}</p>}
    </div>
  );
}

export function TextField({ label, hint, error, className = "", ...props }: ComponentProps<"input"> & Extras) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <input id={id} className={`${CONTROL} ${className}`} {...describe(id, { label, hint, error })} {...props} />
    </FieldShell>
  );
}

export function SelectField({ label, hint, error, className = "", children, ...props }: ComponentProps<"select"> & Extras) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <select id={id} className={`${CONTROL} ${className}`} {...describe(id, { label, hint, error })} {...props}>{children}</select>
    </FieldShell>
  );
}
