import { Mail, Phone } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { Link } from "@/i18n/navigation";
import { formatUzPhone } from "@/lib/phone";
import { getPublicSettings } from "@/modules/settings/queries";

import { Logo } from "./logo";

async function SupportContacts() {
  const settings = await getPublicSettings();
  if (!settings.supportPhone && !settings.supportEmail) return null;
  return (
    <ul className="mt-5 space-y-2 text-sm text-white/70">
      {settings.supportPhone ? (
        <li>
          <a href={`tel:${settings.supportPhone}`} className="inline-flex items-center gap-2 hover:text-white">
            <Phone className="size-4" />
            {formatUzPhone(settings.supportPhone)}
          </a>
        </li>
      ) : null}
      {settings.supportEmail ? (
        <li>
          <a href={`mailto:${settings.supportEmail}`} className="inline-flex items-center gap-2 hover:text-white">
            <Mail className="size-4" />
            {settings.supportEmail}
          </a>
        </li>
      ) : null}
    </ul>
  );
}

async function CopyrightYear() {
  "use cache";
  return new Date().getFullYear();
}

export async function Footer() {
  const t = await getTranslations("footer");
  const year = await CopyrightYear();
  const columns = [
    {
      title: t("buyers"),
      links: [
        { href: "/avtomobillar", label: t("searchCars") },
        { href: "/avtomobillar?condition=new", label: t("newCars") },
        { href: "/dilerlar", label: t("forDealers") },
      ],
    },
    {
      title: t("sellers"),
      links: [
        { href: "/sotish", label: t("placeAd") },
        { href: "/kabinet/elonlar", label: t("promote") },
        { href: "/kabinet/diler", label: t("forDealers") },
      ],
    },
  ];

  return (
    <footer className="mt-auto bg-ink text-white">
      <div className="container-page grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Logo inverted />
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/60">{t("about")}</p>
          <Suspense fallback={null}>
            <SupportContacts />
          </Suspense>
        </div>
        {columns.map((col) => (
          <div key={col.title}>
            <h2 className="text-sm font-semibold tracking-wide text-white/90">{col.title}</h2>
            <ul className="mt-4 space-y-2.5">
              {col.links.map((l) => (
                <li key={l.href + l.label}>
                  <Link href={l.href} className="text-sm text-white/60 transition-colors hover:text-white">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10">
        <div className="container-page flex flex-col gap-2 py-6 text-xs text-white/50 sm:flex-row sm:items-center sm:justify-between">
          <p>{t("rights", { year })}</p>
          <p>{t("madeIn")} 🇺🇿</p>
        </div>
      </div>
    </footer>
  );
}
