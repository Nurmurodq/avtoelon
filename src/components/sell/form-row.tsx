"use client";

import { Label } from "@/components/ui/label";
import { useValidationMessage } from "@/hooks/use-error-message";
import { cn } from "@/lib/utils";

export function FormRow({
  label,
  htmlFor,
  error,
  hint,
  required,
  className,
  children,
}: {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const message = useValidationMessage();
  return (
    <div className={cn("space-y-2", className)}>
      <Label htmlFor={htmlFor} className="text-sm font-medium">
        {label}
        {required ? <span className="text-destructive">*</span> : null}
      </Label>
      {children}
      {error ? (
        <p role="alert" className="text-xs font-medium text-destructive">
          {message(error)}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

export function ChipGroup<T extends string>({
  value,
  options,
  onChange,
  label,
  columns,
}: {
  value: T | undefined | null;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
  columns?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("grid gap-2", columns ?? "grid-cols-2 sm:grid-cols-4")}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded-xl border px-3 py-2.5 text-sm font-medium transition-all",
            value === o.value
              ? "border-primary bg-primary/5 text-primary ring-1 ring-primary"
              : "border-border bg-background hover:border-primary/40",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
