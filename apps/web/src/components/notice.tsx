import type { ReactNode } from "react";

export function Notice({ tone, children }: { tone: "danger" | "success" | "neutral"; children: ReactNode }) {
  const styles = {
    danger: "border-danger text-danger",
    success: "border-success text-success",
    neutral: "border-brand text-text",
  }[tone];
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={`border-s-2 ps-3 text-[0.9375rem] font-medium ${styles}`}>
      {children}
    </div>
  );
}
