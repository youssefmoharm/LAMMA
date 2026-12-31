import type { ComponentProps } from "react";
import { Link } from "@/i18n/navigation";

type Variant = "primary" | "secondary" | "quiet" | "danger" | "onDark" | "outlineOnDark";

const base =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-md py-2.5 text-[0.9375rem] font-semibold " +
  "leading-tight transition-colors duration-150 disabled:opacity-55 aria-disabled:opacity-55";

const variants: Record<Variant, string> = {
  primary: "px-5 bg-brand text-on-brand hover:bg-brand-hover",
  secondary: "px-5 border border-control text-text hover:border-brand hover:bg-surface-muted",
  quiet: "px-1 text-brand underline decoration-line decoration-2 underline-offset-[6px] hover:decoration-brand",
  danger: "px-5 border border-danger text-danger hover:bg-danger hover:text-on-brand",
  onDark: "px-5 bg-accent text-brand hover:bg-on-brand",
  outlineOnDark: "px-5 border border-on-brand/60 text-on-brand hover:border-on-brand hover:bg-brand-hover",
};

export const buttonStyles = (variant: Variant = "primary", className = "") =>
  `${base} ${variants[variant]} ${className}`;

export function Button({
  variant,
  className,
  type = "button",
  ...props
}: ComponentProps<"button"> & { variant?: Variant }) {
  return <button type={type} className={buttonStyles(variant, className)} {...props} />;
}

export function ButtonLink({
  variant,
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={buttonStyles(variant, className)} {...props} />;
}
