import "server-only";

import { revalidateTag, updateTag } from "next/cache";

import { invalidateNamespace } from "@/server/cache";

import { vehicleTag } from "./queries";

export type InvalidationContext = "action" | "route";

/**
 * Expires every cache layer that can contain the given listings:
 * Next.js `use cache` entries (tags) and the shared Redis namespaces.
 */
export async function invalidateVehicleCaches(numbers: number[], ctx: InvalidationContext = "action") {
  const tags = ["vehicles", "featured", ...numbers.map(vehicleTag)];
  for (const tag of tags) {
    if (ctx === "action") updateTag(tag);
    else revalidateTag(tag, { expire: 0 });
  }
  await invalidateNamespace("vehicles", "search", "stats");
}

export async function invalidateTag(tag: string, ctx: InvalidationContext = "action") {
  if (ctx === "action") updateTag(tag);
  else revalidateTag(tag, { expire: 0 });
}
