import { ChevronLeft, ChevronRight } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

function pageWindow(current: number, total: number): (number | "…")[] {
  const pages = new Set([1, total, current, current - 1, current + 1, current - 2, current + 2]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const result: (number | "…")[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1]! > 1) result.push("…");
    result.push(p);
  });
  return result;
}

export async function PaginationNav({
  page,
  totalPages,
  basePath,
  query,
}: {
  page: number;
  totalPages: number;
  basePath: string;
  query: Record<string, string>;
}) {
  if (totalPages <= 1) return null;
  const t = await getTranslations("common");
  const href = (p: number) => {
    const params = new URLSearchParams(query);
    if (p > 1) params.set("page", String(p));
    else params.delete("page");
    const qs = params.toString();
    return `${basePath}${qs ? `?${qs}` : ""}`;
  };
  const itemClass =
    "grid h-10 min-w-10 place-items-center rounded-lg border px-3 text-sm font-medium transition-colors";

  return (
    <nav aria-label={t("page")} className="mt-10 flex items-center justify-center gap-1.5">
      {page > 1 ? (
        <Link
          href={href(page - 1)}
          className={cn(itemClass, "border-border hover:bg-muted")}
          aria-label={t("previous")}
          rel="prev"
        >
          <ChevronLeft className="size-4" />
        </Link>
      ) : null}
      {pageWindow(page, totalPages).map((p, i) =>
        p === "…" ? (
          <span key={`gap-${i}`} className="px-1 text-muted-foreground">
            …
          </span>
        ) : (
          <Link
            key={p}
            href={href(p)}
            aria-current={p === page ? "page" : undefined}
            className={cn(
              itemClass,
              p === page ? "border-primary bg-primary text-white" : "border-border hover:bg-muted",
            )}
          >
            {p}
          </Link>
        ),
      )}
      {page < totalPages ? (
        <Link
          href={href(page + 1)}
          className={cn(itemClass, "border-border hover:bg-muted")}
          aria-label={t("nextPage")}
          rel="next"
        >
          <ChevronRight className="size-4" />
        </Link>
      ) : null}
    </nav>
  );
}
