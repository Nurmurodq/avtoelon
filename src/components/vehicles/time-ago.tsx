"use client";

import { useLocale } from "next-intl";
import { useEffect, useState } from "react";

import { formatDate, formatRelative } from "@/lib/format";

/** Relative time rendered on the client (keeps server output cacheable & deterministic). */
export function TimeAgo({ date, className }: { date: string; className?: string }) {
  const locale = useLocale();
  const [label, setLabel] = useState(() => formatDate(date, locale));
  useEffect(() => {
    setLabel(formatRelative(date, locale));
    const id = setInterval(() => setLabel(formatRelative(date, locale)), 60_000);
    return () => clearInterval(id);
  }, [date, locale]);
  return (
    <time dateTime={date} className={className} suppressHydrationWarning>
      {label}
    </time>
  );
}
