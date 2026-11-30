import type { Currency } from "@/db/schema";
import { formatCompactUzs, formatPrice, toUsd, toUzs } from "@/lib/format";
import { cn } from "@/lib/utils";

export function Price({
  price,
  currency,
  rate,
  locale,
  size = "md",
  className,
  showSecondary = true,
}: {
  price: number;
  currency: Currency;
  rate: number;
  locale: string;
  size?: "sm" | "md" | "lg";
  className?: string;
  showSecondary?: boolean;
}) {
  const secondary =
    currency === "USD"
      ? formatCompactUzs(toUzs(price, currency, rate), locale)
      : formatPrice(toUsd(price, currency, rate), "USD");
  return (
    <div className={cn("flex flex-col", className)}>
      <span
        className={cn(
          "font-heading font-extrabold tracking-tight text-foreground",
          size === "sm" && "text-lg",
          size === "md" && "text-xl",
          size === "lg" && "text-3xl sm:text-4xl",
        )}
      >
        {formatPrice(price, currency, locale)}
      </span>
      {showSecondary ? (
        <span className={cn("text-muted-foreground", size === "lg" ? "text-base" : "text-xs")}>≈ {secondary}</span>
      ) : null}
    </div>
  );
}
