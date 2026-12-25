import { ChevronDown } from "lucide-react";
import { useId, type ComponentProps } from "react";

type Props = Omit<ComponentProps<"select">, "id" | "className"> & {
  label: string;
  options: { value: string; label: string }[];
  error?: string;
  /** Keeps the label for screen readers only, where the choice explains itself. */
  hideLabel?: boolean;
};

export function SelectField({ label, options, error, hideLabel, ...select }: Props) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={hideLabel ? "sr-only" : "mb-1.5 block text-sm font-semibold"}>{label}</label>
      <div className="relative">
        <select
          {...select}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`block min-h-12 w-full cursor-pointer appearance-none rounded-md border bg-surface py-2.5 ps-3.5 pe-10 text-base transition-colors ${
            error ? "border-danger" : "border-control hover:border-brand"
          }`}
        >
          {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <ChevronDown className="pointer-events-none absolute inset-y-0 end-3 my-auto size-5 text-text-muted" aria-hidden="true" />
      </div>
      {error && <p id={`${id}-error`} className="mt-1.5 text-sm font-medium text-danger">{error}</p>}
    </div>
  );
}
