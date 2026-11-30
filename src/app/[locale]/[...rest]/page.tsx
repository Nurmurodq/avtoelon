import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const instant = false;

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Catch-all so unknown localized URLs render the localized 404 page. */
export default function CatchAll() {
  notFound();
}
