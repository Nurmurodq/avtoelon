"use client";

import { useLocale } from "next-intl";
import { useEffect, useState } from "react";

import { useHydrated } from "@/hooks/use-session";
import { formatDate, formatRelative } from "@/lib/format";

/** Relative time rendered on the client (keeps server output cacheable & deterministic). */
export function TimeAgo({ date, className }: { date: string; className?: string }) {
  const locale = useLocale();
  const hydrated = useHydrated();
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 60_000);
    return () => clearInterval(id);
  }, []);
  // Server render & hydration use the absolute date; the relative form appears after mount.
  const label = hydrated ? formatRelative(date, locale) : formatDate(date, locale);
  return (
    <time dateTime={date} className={className} suppressHydrationWarning>
      {label}
    </time>
  );
}
