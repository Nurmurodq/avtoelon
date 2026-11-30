"use client";

import { Menu, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Link } from "@/i18n/navigation";

import { LocaleSwitcher } from "./locale-switcher";
import { Logo } from "./logo";

export function MobileNav({ links }: { links: { href: string; label: string }[] }) {
  const t = useTranslations("nav");
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="-ml-2 text-white hover:bg-white/10 hover:text-white lg:hidden"
          aria-label={t("openMenu")}
        >
          <Menu className="size-5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-80 border-r-0 bg-ink p-0 text-white">
        <SheetHeader className="border-b border-white/10 p-5">
          <SheetTitle className="text-left">
            <Logo inverted />
          </SheetTitle>
        </SheetHeader>
        <nav className="flex flex-col gap-1 p-3" aria-label={t("menu")}>
          {[{ href: "/", label: t("home") }, ...links, { href: "/kabinet", label: t("dashboard") }].map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setOpen(false)}
              className="rounded-lg px-3 py-3 text-base font-medium text-white/80 hover:bg-white/5 hover:text-white"
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto space-y-3 border-t border-white/10 p-5">
          <Button asChild className="w-full" size="lg">
            <Link href="/sotish" onClick={() => setOpen(false)}>
              <Plus className="size-4" />
              {t("sellCar")}
            </Link>
          </Button>
          <LocaleSwitcher tone="inverted" />
        </div>
      </SheetContent>
    </Sheet>
  );
}
