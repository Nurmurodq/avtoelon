import { SearchX } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

export default async function NotFound() {
  const t = await getTranslations("errors");
  return (
    <div className="container-page grid flex-1 place-items-center py-24 text-center">
      <div>
        <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-primary/10 text-primary">
          <SearchX className="size-8" />
        </span>
        <p className="mt-6 font-heading text-6xl font-extrabold tracking-tight text-primary">404</p>
        <h1 className="mt-3 font-heading text-2xl font-bold">{t("notFoundTitle")}</h1>
        <p className="mt-2 text-muted-foreground">{t("notFoundText")}</p>
        <Button asChild className="mt-8">
          <Link href="/">{t("goHome")}</Link>
        </Button>
      </div>
    </div>
  );
}
