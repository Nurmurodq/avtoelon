"use client";

import { forwardRef } from "react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Formats national digits as "90 123 45 67" with a fixed +998 prefix. */
export function formatNational(digits: string) {
  const d = digits.replace(/\D/g, "").slice(0, 9);
  return [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean).join(" ");
}

export const PhoneInput = forwardRef<
  HTMLInputElement,
  Omit<React.ComponentProps<"input">, "value" | "onChange"> & { value: string; onValueChange: (digits: string) => void }
>(function PhoneInput({ value, onValueChange, className, ...props }, ref) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm font-medium text-muted-foreground">
        +998
      </span>
      <Input
        ref={ref}
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        placeholder="90 123 45 67"
        value={formatNational(value)}
        onChange={(e) => {
          let digits = e.target.value.replace(/\D/g, "");
          if (digits.startsWith("998") && digits.length > 9) digits = digits.slice(3);
          onValueChange(digits.slice(0, 9));
        }}
        className={cn("h-12 pl-14 text-base tracking-wide", className)}
        {...props}
      />
    </div>
  );
});
