import type { VehicleCard } from "@/modules/vehicles/read-model";

export type SearchResult = {
  items: VehicleCard[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  engine: "meilisearch" | "postgres";
};
