import { BadgeCheck, Clock, Globe, Mail, MapPin, Phone, Send } from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import Image from "next/image";
import { notFound } from "next/navigation";

import { MarketplaceView } from "@/components/marketplace/marketplace-view";
import { ReportButton } from "@/components/vehicles/listing-tools";
import type { AppLocale } from "@/i18n/routing";
import { formatUzPhone } from "@/lib/phone";
import { alternatesFor } from "@/lib/seo";
import { getDealerBySlug, type DealerProfile } from "@/modules/dealerships/queries";

export async function generateMetadata({ params }: PageProps<"/[locale]/dilerlar/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  const dealer = await getDealerBySlug(slug);
  if (!dealer) return { robots: { index: false } };
  return {
    title: dealer.name,
    description: dealer.description?.slice(0, 160) ?? dealer.name,
    alternates: alternatesFor(`/dilerlar/${dealer.slug}`, locale),
    openGraph: dealer.logoUrl ? { images: [{ url: dealer.logoUrl }] } : undefined,
  };
}

async function DealerProfileView({
  dealer,
  searchParams,
}: {
  dealer: DealerProfile;
  searchParams: PageProps<"/[locale]/dilerlar/[slug]">["searchParams"];
}) {
  const [t, locale] = await Promise.all([getTranslations("dealers"), getLocale()]);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "AutoDealer",
    name: dealer.name,
    telephone: dealer.phone,
    email: dealer.email ?? undefined,
    url: dealer.website ?? undefined,
    image: dealer.logoUrl ?? undefined,
    address: {
      "@type": "PostalAddress",
      streetAddress: dealer.address ?? undefined,
      addressLocality: dealer.city ?? undefined,
      addressCountry: "UZ",
    },
  };

  const contacts = [
    { icon: Phone, label: t("phone"), value: formatUzPhone(dealer.phone), href: `tel:${dealer.phone}` },
    dealer.email ? { icon: Mail, label: t("email"), value: dealer.email, href: `mailto:${dealer.email}` } : null,
    dealer.website
      ? { icon: Globe, label: t("website"), value: dealer.website.replace(/^https?:\/\//, ""), href: dealer.website }
      : null,
    dealer.telegram
      ? { icon: Send, label: "Telegram", value: `@${dealer.telegram}`, href: `https://t.me/${dealer.telegram}` }
      : null,
    dealer.address ? { icon: MapPin, label: t("address"), value: dealer.address, href: null } : null,
    dealer.workingHours ? { icon: Clock, label: t("workingHours"), value: dealer.workingHours, href: null } : null,
  ].filter((c): c is NonNullable<typeof c> => Boolean(c));

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <section className="relative bg-ink text-white">
        {dealer.coverUrl ? (
          <Image src={dealer.coverUrl} alt="" fill priority sizes="100vw" className="object-cover opacity-40" />
        ) : null}
        <div className="hero-gradient absolute inset-0 opacity-80" />
        <div className="container-page relative flex flex-col gap-6 py-12 md:flex-row md:items-end">
          <span className="relative grid size-24 shrink-0 place-items-center overflow-hidden rounded-3xl border-4 border-white/10 bg-white/10 font-heading text-4xl font-extrabold">
            {dealer.logoUrl ? (
              <Image src={dealer.logoUrl} alt="" fill sizes="96px" className="object-cover" />
            ) : (
              dealer.name.slice(0, 1)
            )}
          </span>
          <div className="min-w-0 flex-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/90 px-3 py-1 text-xs font-semibold">
              <BadgeCheck className="size-3.5" />
              {t("verified")}
            </span>
            <h1 className="mt-3 font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">{dealer.name}</h1>
            <p className="mt-2 text-white/70">
              {[dealer.city, dealer.regionName[locale as AppLocale]].filter(Boolean).join(", ")} ·{" "}
              {t("inventoryCount", { count: dealer.vehiclesCount })}
            </p>
          </div>
          <ReportButton targetType="dealership" targetId={dealer.id} />
        </div>
      </section>
      <div className="container-page grid gap-6 py-8 lg:grid-cols-[1fr_340px]">
        <div className="rounded-3xl border border-border/70 bg-card p-6">
          <h2 className="font-heading text-xl font-bold">{t("about")}</h2>
          <p className="mt-3 leading-relaxed whitespace-pre-line text-foreground/80">{dealer.description}</p>
        </div>
        <div className="rounded-3xl border border-border/70 bg-card p-6">
          <h2 className="font-heading text-xl font-bold">{t("contacts")}</h2>
          <ul className="mt-4 space-y-3">
            {contacts.map(({ icon: Icon, label, value, href }) => (
              <li key={label} className="flex gap-3 text-sm">
                <Icon className="mt-0.5 size-4 shrink-0 text-primary" />
                <span className="min-w-0">
                  <span className="block text-xs text-muted-foreground">{label}</span>
                  {href ? (
                    <a
                      href={href}
                      target={href.startsWith("http") ? "_blank" : undefined}
                      rel="noopener noreferrer"
                      className="font-medium break-words hover:text-primary"
                    >
                      {value}
                    </a>
                  ) : (
                    <span className="font-medium">{value}</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="border-t border-border/60">
        <MarketplaceView
          searchParams={searchParams.then((sp) => ({ ...sp, dealer: dealer.slug }))}
          basePath={`/dilerlar/${dealer.slug}`}
        />
      </div>
    </>
  );
}

/** Resolved before streaming: unknown or unverified dealerships return a real 404. */
export const instant = false;

export default async function DealerPage({ params, searchParams }: PageProps<"/[locale]/dilerlar/[slug]">) {
  const { slug } = await params;
  const dealer = await getDealerBySlug(slug);
  if (!dealer) notFound();
  return <DealerProfileView dealer={dealer} searchParams={searchParams} />;
}
