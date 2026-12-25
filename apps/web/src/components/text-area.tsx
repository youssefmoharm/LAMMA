import { useId, type ComponentProps } from "react";

type Props = Omit<ComponentProps<"textarea">, "id" | "className"> & { label: string; hint?: string; error?: string };

export function TextArea({ label, hint, error, ...textarea }: Props) {
  const id = useId();
  const describedBy = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(" ");
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">{label}</label>
      <textarea
        rows={4}
        {...textarea}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={`block w-full rounded-md border bg-surface px-3.5 py-2.5 text-base transition-colors ${error ? "border-danger" : "border-control hover:border-brand"}`}
      />
      {error && <p id={`${id}-error`} className="mt-1.5 text-sm font-medium text-danger">{error}</p>}
      {hint && <p id={`${id}-hint`} className="mt-1.5 text-sm text-text-muted">{hint}</p>}
    </div>
  );
}
