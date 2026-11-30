import type { MetadataRoute } from "next";

import { routing } from "@/i18n/routing";
import { localizedUrl } from "@/lib/seo";
import { getCatalog } from "@/modules/catalog/queries";
import { getSitemapDealers } from "@/modules/dealerships/queries";
import { getSitemapVehicles } from "@/modules/vehicles/queries";

function entry(
  path: string,
  lastModified?: string,
  priority = 0.6,
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"] = "daily",
) {
  return {
    url: localizedUrl(path, routing.defaultLocale),
    lastModified,
    changeFrequency,
    priority,
    alternates: { languages: Object.fromEntries(routing.locales.map((l) => [l, localizedUrl(path, l)])) },
  };
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [vehicles, dealers, catalog] = await Promise.all([
    getSitemapVehicles().catch(() => []),
    getSitemapDealers().catch(() => []),
    getCatalog().catch(() => []),
  ]);
  return [
    entry("/", undefined, 1, "hourly"),
    entry("/avtomobillar", undefined, 0.9, "hourly"),
    entry("/dilerlar", undefined, 0.7),
    entry("/sotish", undefined, 0.5, "monthly"),
    ...catalog.map((b) => entry(`/avtomobillar/marka/${b.slug}`, undefined, 0.7)),
    ...dealers.map((d) => entry(`/dilerlar/${d.slug}`, d.updatedAt, 0.6)),
    ...vehicles.map((v) => entry(`/avtomobillar/${v.slug}`, v.updatedAt, 0.8, "weekly")),
  ];
}
