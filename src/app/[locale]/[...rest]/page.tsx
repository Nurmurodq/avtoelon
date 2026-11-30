import { notFound } from "next/navigation";

export const instant = false;

/** Catch-all so unknown localized URLs render the localized 404 page. */
export default function CatchAll() {
  notFound();
}
