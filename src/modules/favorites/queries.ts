import "server-only";

import { desc, eq } from "drizzle-orm";

import { withUser } from "@/db";
import { favorites, vehicles } from "@/db/schema";
import { selectCards, toCard, type VehicleCard } from "@/modules/vehicles/read-model";

/** The user's saved listings (RLS: own favorites; vehicle rows visible if public or owned). */
export async function getFavoriteVehicles(userId: string): Promise<VehicleCard[]> {
  return withUser(userId, async (tx) => {
    const rows = await selectCards(tx)
      .innerJoin(favorites, eq(favorites.vehicleId, vehicles.id))
      .where(eq(favorites.userId, userId))
      .orderBy(desc(favorites.createdAt));
    return rows.map((r) => toCard(r));
  });
}
