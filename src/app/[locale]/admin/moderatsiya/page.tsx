import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import Image from "next/image";
import { Suspense } from "react";

import { ModerationButtons } from "@/components/admin/admin-controls";
import { DashboardSkeleton, PageHeader } from "@/components/dashboard/page-header";
import { Badge } from "@/components/ui/badge";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { TimeAgo } from "@/components/vehicles/time-ago";
import { formatDate, formatMileage, formatPrice, maskVin } from "@/lib/format";
import { formatUzPhone } from "@/lib/phone";
import { getModerationQueue } from "@/modules/admin/queries";
import { requirePageStaff } from "@/server/page-auth";

async function Queue() {
  await requirePageStaff("/admin/moderatsiya");
  const [t, locale, queue] = await Promise.all([getTranslations("admin"), getLocale(), getModerationQueue()]);
  return (
    <>
      <PageHeader title={t("moderationQueue")} description={`${queue.length}`} />
      {queue.length === 0 ? (
        <Empty className="rounded-2xl border border-dashed bg-card py-16">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CheckCircle2 />
            </EmptyMedia>
            <EmptyTitle>{t("queueEmpty")}</EmptyTitle>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="space-y-4">
          {queue.map((v) => (
            <li
              key={v.id}
              className="rounded-2xl border border-border/70 bg-card p-5 shadow-card"
              data-testid="moderation-item"
            >
              <div className="flex flex-col gap-5 lg:flex-row">
                <div className="grid shrink-0 grid-cols-3 gap-1.5 lg:w-80">
                  {v.images.length ? (
                    v.images.map((src, i) => (
                      <span
                        key={src}
                        className={
                          i === 0
                            ? "relative col-span-3 aspect-[16/10] overflow-hidden rounded-xl"
                            : "relative aspect-square overflow-hidden rounded-lg"
                        }
                      >
                        <Image src={src} alt="" fill sizes={i === 0 ? "320px" : "100px"} className="object-cover" />
                      </span>
                    ))
                  ) : (
                    <span className="col-span-3 grid aspect-[16/10] place-items-center rounded-xl bg-muted text-xs text-muted-foreground">
                      —
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-muted-foreground">
                        № {v.number} · {t("submitted")}: {v.submittedAt ? <TimeAgo date={v.submittedAt} /> : "—"}
                      </p>
                      <h2 className="mt-1 font-heading text-xl font-bold">
                        {v.brandName} {v.modelName} {v.year}{" "}
                        {v.trim ? (
                          <span className="text-base font-medium text-muted-foreground">· {v.trim}</span>
                        ) : null}
                      </h2>
                      <p className="text-sm">
                        <span className="font-semibold">
                          {v.price ? formatPrice(v.price, v.currency, locale) : "—"}
                        </span>
                        <span className="text-muted-foreground">
                          {" "}
                          · {formatMileage(v.mileageKm, locale)}
                          {v.vin ? ` · VIN ${maskVin(v.vin)}` : ""}
                        </span>
                      </p>
                    </div>
                    <ModerationButtons vehicleId={v.id} />
                  </div>
                  {v.flags.length ? (
                    <div className="flex flex-wrap gap-2">
                      {v.flags.map((f, i) => (
                        <Badge key={i} variant="warning" className="h-auto gap-1 py-1">
                          <AlertTriangle className="size-3" />
                          {t(`flags.${f.kind}`)}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                  {v.description ? (
                    <p className="line-clamp-4 text-sm whitespace-pre-line text-foreground/80">{v.description}</p>
                  ) : null}
                  <p className="text-xs text-muted-foreground">
                    {t("owner")}: <span className="font-medium text-foreground">{v.ownerName ?? "—"}</span> ·{" "}
                    {formatUzPhone(v.ownerPhone)} · {t("joined")} {formatDate(v.ownerSince, locale)}
                    {v.dealershipName ? ` · ${v.dealershipName}` : ""}
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export default function ModerationPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Queue />
    </Suspense>
  );
}
