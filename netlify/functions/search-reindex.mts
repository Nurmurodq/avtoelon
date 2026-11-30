/**
 * Netlify scheduled function — nightly full search re-index (02:43 Tashkent = 21:43 UTC).
 * A no-op when Meilisearch is not configured (search then runs on Postgres FTS).
 */
export default async function searchReindex() {
  const base = process.env.URL;
  const secret = process.env.CRON_SECRET;
  if (!base || !secret) {
    console.warn("[search-reindex] URL or CRON_SECRET is not set — skipping");
    return;
  }
  const res = await fetch(`${base}/api/cron/maintenance?reindex=1`, { headers: { Authorization: `Bearer ${secret}` } });
  console.log("[search-reindex]", res.status, await res.text());
}

export const config = {
  schedule: "43 21 * * *", // 21:43 UTC = 02:43 Asia/Tashkent (UTC+5, no DST)
};
