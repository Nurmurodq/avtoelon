/**
 * Rebuilds the Meilisearch index from PostgreSQL (`pnpm search:reindex`).
 * Equivalent to the admin "Rebuild search index" button / nightly cron.
 */
import { Meilisearch } from "meilisearch";

try {
  process.loadEnvFile(".env.local");
} catch {
  // env provided by the environment
}

async function main() {
  const host = process.env.MEILISEARCH_HOST;
  if (!host) throw new Error("MEILISEARCH_HOST is not set");
  const res = await fetch(
    `${process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"}/api/cron/maintenance?reindex=1`,
    {
      headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
    },
  );
  const body = await res.json();
  console.log(body);
  const meili = new Meilisearch({ host, apiKey: process.env.MEILISEARCH_API_KEY });
  const stats = await meili.index(process.env.MEILISEARCH_INDEX ?? "vehicles").getStats();
  console.log(`Index contains ${stats.numberOfDocuments} documents`);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
