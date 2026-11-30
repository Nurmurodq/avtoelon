"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useTransition } from "react";

import { usePathname, useRouter } from "@/i18n/navigation";
import { useMarketplaceUi } from "@/stores/ui-store";

/** Updates URL search params (the single source of truth for marketplace filters). */
export function useFilterNavigation() {
  const router = useRouter();
  const pathname = usePathname();
  const urlParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  const setPending = useMarketplaceUi((s) => s.setPending);
  const optimisticQuery = useMarketplaceUi((s) => s.optimisticQuery);
  const setOptimisticQuery = useMarketplaceUi((s) => s.setOptimisticQuery);

  useEffect(() => setPending(pending), [pending, setPending]);
  // Once the URL catches up, the optimistic copy is no longer needed.
  useEffect(() => setOptimisticQuery(null), [urlParams, setOptimisticQuery]);

  // Controls reflect the user's latest choice immediately, even before the server responds.
  const searchParams = useMemo(
    () => (optimisticQuery !== null ? new URLSearchParams(optimisticQuery) : new URLSearchParams(urlParams.toString())),
    [optimisticQuery, urlParams],
  );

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
      setOptimisticQuery(query);
      startTransition(() => {
        router.replace(`${pathname}${query ? `?${query}` : ""}`, { scroll: false });
      });
    },
    [pathname, router, searchParams, setOptimisticQuery],
  );

  const clear = useCallback(() => {
    setOptimisticQuery("");
    startTransition(() => router.replace(pathname, { scroll: false }));
  }, [pathname, router, setOptimisticQuery]);

  return { searchParams, update, clear, pending };
}
