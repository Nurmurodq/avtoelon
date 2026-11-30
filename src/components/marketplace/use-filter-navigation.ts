"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useTransition } from "react";

import { usePathname, useRouter } from "@/i18n/navigation";
import { useMarketplaceUi } from "@/stores/ui-store";

/** Updates URL search params (the single source of truth for marketplace filters). */
export function useFilterNavigation() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  const setPending = useMarketplaceUi((s) => s.setPending);

  useEffect(() => setPending(pending), [pending, setPending]);

  const update = useCallback(
    (patch: Record<string, string | string[] | null | undefined>, { resetPage = true } = {}) => {
      const params = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(patch)) {
        if (value === null || value === undefined || value === "" || (Array.isArray(value) && value.length === 0)) {
          params.delete(key);
        } else {
          params.set(key, Array.isArray(value) ? value.join(",") : value);
        }
      }
      if (resetPage) params.delete("page");
      const query = params.toString();
      startTransition(() => {
        router.replace(`${pathname}${query ? `?${query}` : ""}`, { scroll: false });
      });
    },
    [pathname, router, searchParams],
  );

  const clear = useCallback(() => {
    startTransition(() => router.replace(pathname, { scroll: false }));
  }, [pathname, router]);

  return { searchParams, update, clear, pending };
}
