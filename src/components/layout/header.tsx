import { Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

import { LocaleSwitcher } from "./locale-switcher";
import { Logo } from "./logo";
import { MobileNav } from "./mobile-nav";
import { NavLinks } from "./nav-links";
import { UserNav } from "./user-nav";

/** Fully static header: personalised parts hydrate on the client via /api/me. */
export async function Header() {
  const t = await getTranslations("nav");
  const links = [
    { href: "/avtomobillar", label: t("cars") },
    { href: "/dilerlar", label: t("dealers") },
    { href: "/sotish", label: t("sell") },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-ink text-white">
      <div className="container-page flex h-16 items-center gap-3">
        <Suspense fallback={<div className="size-10 lg:hidden" />}>
          <MobileNav links={links} />
        </Suspense>
        <Link href="/" aria-label="AutoSavdo" className="shrink-0">
          <Logo inverted />
        </Link>
        <Suspense fallback={<div className="ml-6 hidden lg:block" />}>
          <NavLinks links={links} />
        </Suspense>
        <div className="ml-auto flex items-center gap-1.5">
          <Suspense fallback={null}>
            <LocaleSwitcher tone="inverted" className="hidden sm:inline-flex" />
          </Suspense>
          <Button asChild size="sm" className="hidden h-9 px-4 md:inline-flex">
            <Link href="/sotish">
              <Plus className="size-4" />
              {t("sellCar")}
            </Link>
          </Button>
          <UserNav tone="inverted" />
        </div>
      </div>
    </header>
  );
}
