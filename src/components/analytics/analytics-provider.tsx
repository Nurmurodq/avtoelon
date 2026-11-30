"use client";

import posthog from "posthog-js";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, type ReactNode } from "react";

import { useSession } from "@/hooks/use-session";
import { publicEnv } from "@/env";

let initialised = false;

function PageViews() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user } = useSession();

  useEffect(() => {
    if (!initialised) return;
    posthog.capture("$pageview", { $current_url: window.location.href });
  }, [pathname, searchParams]);

  useEffect(() => {
    if (!initialised) return;
    if (user) posthog.identify(user.id, { role: user.role, dealer: Boolean(user.dealership) });
    else posthog.reset();
  }, [user]);

  return null;
}

/**
 * PostHog product analytics (enabled only when NEXT_PUBLIC_POSTHOG_KEY is set).
 * No personal data (name, phone, e-mail) is ever sent — only the user id and role.
 */
export function AnalyticsProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    if (initialised || !publicEnv.posthogKey) return;
    posthog.init(publicEnv.posthogKey, {
      api_host: publicEnv.posthogHost,
      capture_pageview: false,
      capture_pageleave: true,
      persistence: "localStorage+cookie",
      person_profiles: "identified_only",
      mask_all_text: false,
      autocapture: true,
    });
    initialised = true;
  }, []);

  return (
    <>
      {children}
      {publicEnv.posthogKey ? (
        <Suspense fallback={null}>
          <PageViews />
        </Suspense>
      ) : null}
    </>
  );
}

export function track(event: string, properties?: Record<string, unknown>) {
  if (initialised) posthog.capture(event, properties);
}
