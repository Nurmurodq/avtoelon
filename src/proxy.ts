import createIntlMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";

import { routing } from "@/i18n/routing";
import { refreshSupabaseSession } from "@/lib/supabase/proxy";

const intlMiddleware = createIntlMiddleware(routing);

const PROTECTED_PREFIXES = ["/kabinet", "/admin", "/sotish"];

function stripLocale(pathname: string) {
  for (const locale of routing.locales) {
    if (pathname === `/${locale}`) return { locale, path: "/" };
    if (pathname.startsWith(`/${locale}/`)) return { locale, path: pathname.slice(locale.length + 1) };
  }
  return { locale: routing.defaultLocale, path: pathname };
}

export default async function proxy(request: NextRequest) {
  const response = intlMiddleware(request);

  // Redirects issued by next-intl (locale normalisation) are returned as-is.
  if (response.headers.get("location")) return response;

  const { response: withSession, userId } = await refreshSupabaseSession(request, response as NextResponse);

  // Optimistic gate for private areas — every page/action still authorises on the server.
  const { locale, path } = stripLocale(request.nextUrl.pathname);
  if (!userId && PROTECTED_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`))) {
    const loginPath = locale === routing.defaultLocale ? "/kirish" : `/${locale}/kirish`;
    const url = new URL(loginPath, request.url);
    url.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.redirect(url);
  }

  return withSession;
}

export const config = {
  // Skip API routes, Next internals, Vercel internals and static files.
  matcher: ["/((?!api|_next|_vercel|monitoring|.*\\..*).*)"],
};
