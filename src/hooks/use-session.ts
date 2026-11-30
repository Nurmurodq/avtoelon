"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";

import type { MeResponse } from "@/app/api/me/route";

export const SESSION_QUERY_KEY = ["me"] as const;

async function fetchMe(): Promise<MeResponse> {
  const res = await fetch("/api/me", { credentials: "same-origin", cache: "no-store" });
  if (!res.ok) return { user: null, favoriteIds: [], unreadNotifications: 0, unreadMessages: 0 };
  return res.json();
}

const subscribeNoop = () => () => {};

/** False during SSR and hydration, true afterwards (avoids hydration mismatches). */
export function useHydrated() {
  return useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );
}

/** Current user + personal counters, shared by every client component through TanStack Query. */
export function useSession() {
  const hydrated = useHydrated();
  const query = useQuery({ queryKey: SESSION_QUERY_KEY, queryFn: fetchMe, staleTime: 60_000 });
  if (!hydrated) {
    return {
      user: null,
      favoriteIds: [] as string[],
      unreadNotifications: 0,
      unreadMessages: 0,
      isLoading: true,
      refetch: query.refetch,
    };
  }
  return {
    user: query.data?.user ?? null,
    favoriteIds: query.data?.favoriteIds ?? [],
    unreadNotifications: query.data?.unreadNotifications ?? 0,
    unreadMessages: query.data?.unreadMessages ?? 0,
    isLoading: query.isLoading,
    refetch: query.refetch,
  };
}

export function useInvalidateSession() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: SESSION_QUERY_KEY });
}

export function useUpdateSession() {
  const client = useQueryClient();
  return (updater: (prev: MeResponse) => MeResponse) =>
    client.setQueryData<MeResponse>(SESSION_QUERY_KEY, (prev) =>
      updater(prev ?? { user: null, favoriteIds: [], unreadNotifications: 0, unreadMessages: 0 }),
    );
}
