import "server-only";

import { eq } from "drizzle-orm";
import { getTranslations } from "next-intl/server";

import { db } from "@/db";
import { notifications, profiles, type NotificationType } from "@/db/schema";
import { env } from "@/env";
import { routing, type AppLocale } from "@/i18n/routing";
import { renderEmail, sendEmail } from "@/modules/email/send";

type NotifyOptions = {
  userId: string;
  type: NotificationType;
  /** Interpolation values for notifications.<type>.title/body messages. */
  params?: Record<string, string | number>;
  link?: string | null;
  data?: Record<string, unknown>;
  /** Also deliver by e-mail (respects the user's e-mail preference). */
  email?: boolean;
};

function localizedUrl(locale: AppLocale, path: string) {
  const prefix = locale === routing.defaultLocale ? "" : `/${locale}`;
  return `${env.NEXT_PUBLIC_SITE_URL}${prefix}${path}`;
}

/**
 * Creates an in-app notification (delivered live via Supabase Realtime) in the
 * recipient's language and optionally sends the matching e-mail.
 */
export async function notify(opts: NotifyOptions): Promise<void> {
  const [user] = await db
    .select({ locale: profiles.locale, email: profiles.email, emailNotifications: profiles.emailNotifications })
    .from(profiles)
    .where(eq(profiles.id, opts.userId))
    .limit(1);
  if (!user) return;

  const locale = (routing.locales as readonly string[]).includes(user.locale)
    ? (user.locale as AppLocale)
    : routing.defaultLocale;
  const t = await getTranslations({ locale, namespace: "notifications" });
  const params = opts.params ?? {};
  const title = t(`${opts.type}.title`, params);
  const body = t(`${opts.type}.body`, params);

  await db.insert(notifications).values({
    userId: opts.userId,
    type: opts.type,
    title,
    body,
    link: opts.link ?? null,
    data: opts.data ?? {},
  });

  if (opts.email && user.email && user.emailNotifications) {
    const { html, text } = renderEmail({
      title,
      body,
      ctaLabel: opts.link ? t("emailCta") : undefined,
      ctaUrl: opts.link ? localizedUrl(locale, opts.link) : undefined,
      footer: t("emailFooter"),
    });
    await sendEmail({ to: user.email, subject: `${title} — AutoSavdo`, html, text });
  }
}
