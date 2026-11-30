/**
 * Netlify scheduled function — hourly platform maintenance (listing expiry,
 * promotion expiry, cleanup). Equivalent of the Vercel cron in vercel.json.
 * It calls the app's protected endpoint with CRON_SECRET.
 */
export default async function maintenance() {
  const base = process.env.URL;
  const secret = process.env.CRON_SECRET;
  if (!base || !secret) {
    console.warn("[maintenance] URL or CRON_SECRET is not set — skipping");
    return;
  }
  const res = await fetch(`${base}/api/cron/maintenance`, { headers: { Authorization: `Bearer ${secret}` } });
  console.log("[maintenance]", res.status, await res.text());
}

export const config = {
  schedule: "17 * * * *", // every hour at :17 UTC
};
