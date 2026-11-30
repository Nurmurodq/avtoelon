"use client";

import { useEffect } from "react";

import { useInvalidateSession } from "@/hooks/use-session";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

/**
 * Subscribes to the signed-in user's notifications and chat messages via
 * Supabase Realtime (RLS guarantees only the user's own rows are delivered)
 * and refreshes unread counters live.
 */
export function useRealtimeBadges(userId: string | null | undefined) {
  const invalidate = useInvalidateSession();

  useEffect(() => {
    if (!userId) return;
    const supabase = getSupabaseBrowserClient();
    const channel = supabase
      .channel(`badges:${userId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
        () => invalidate(),
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        (payload: { new: Record<string, unknown> }) => {
          if ((payload.new as { sender_id?: string }).sender_id !== userId) invalidate();
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, invalidate]);
}
