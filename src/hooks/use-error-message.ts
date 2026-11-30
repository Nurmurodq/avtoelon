"use client";

import { useTranslations } from "next-intl";

import type { ActionError } from "@/server/action";

/** Translates action error codes (and field validation keys) for toasts and forms. */
export function useErrorMessage() {
  const t = useTranslations("errors");
  return (error: ActionError | { code: string }) => {
    const code = error.code as Parameters<typeof t>[0];
    return t.has(code) ? t(code) : t("INTERNAL");
  };
}

export function useValidationMessage() {
  const t = useTranslations("validation");
  return (key: string | undefined) => {
    if (!key) return undefined;
    const k = key as Parameters<typeof t>[0];
    return t.has(k) ? t(k) : key;
  };
}
