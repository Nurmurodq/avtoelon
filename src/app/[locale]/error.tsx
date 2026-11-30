"use client";

import * as Sentry from "@sentry/nextjs";
import { AlertTriangle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("errors");
  const tc = useTranslations("common");
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <div className="container-page grid flex-1 place-items-center py-24 text-center">
      <div>
        <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-destructive/10 text-destructive">
          <AlertTriangle className="size-8" />
        </span>
        <h1 className="mt-6 font-heading text-2xl font-bold">{t("errorTitle")}</h1>
        <p className="mt-2 text-muted-foreground">{t("errorText")}</p>
        {error.digest ? <p className="mt-2 font-mono text-xs text-muted-foreground">#{error.digest}</p> : null}
        <div className="mt-8 flex justify-center gap-3">
          <Button onClick={reset}>{tc("retry")}</Button>
          <Button asChild variant="outline">
            <Link href="/">{t("goHome")}</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
