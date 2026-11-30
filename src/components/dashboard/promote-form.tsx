"use client";

import { Check, Crown, Flame, Rocket } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { track } from "@/components/analytics/analytics-provider";
import { Button } from "@/components/ui/button";
import { useErrorMessage } from "@/hooks/use-error-message";
import type { AppLocale } from "@/i18n/routing";
import type { PaymentProvider } from "@/lib/enums";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { createCheckoutAction } from "@/modules/payments/actions";
import type { PlanView } from "@/modules/payments/queries";

const ICON = { featured: Crown, top: Rocket, urgent: Flame } as const;

export function PromoteForm({
  vehicleId,
  plans,
  providers,
}: {
  vehicleId: string;
  plans: PlanView[];
  providers: PaymentProvider[];
}) {
  const t = useTranslations("promote");
  const locale = useLocale() as AppLocale;
  const errorMessage = useErrorMessage();
  const [planId, setPlanId] = useState(plans[0]?.id ?? "");
  const [provider, setProvider] = useState<PaymentProvider | null>(providers[0] ?? null);
  const [pending, startTransition] = useTransition();
  const plan = plans.find((p) => p.id === planId);

  function pay() {
    if (!plan || !provider) return;
    startTransition(async () => {
      const res = await createCheckoutAction({ vehicleId, planId: plan.id, provider, locale });
      if (!res.ok) {
        toast.error(errorMessage(res.error));
        return;
      }
      track("checkout_started", { plan: plan.code, provider });
      toast.info(t("redirecting"));
      window.location.assign(res.data.redirectUrl);
    });
  }

  return (
    <div className="space-y-8">
      <section>
        <h2 className="mb-4 font-heading text-lg font-bold">{t("choosePlan")}</h2>
        <div role="radiogroup" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {plans.map((p) => {
            const Icon = ICON[p.type];
            const active = p.id === planId;
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setPlanId(p.id)}
                className={cn(
                  "relative flex flex-col rounded-2xl border bg-card p-5 text-left transition-all",
                  active ? "border-primary ring-2 ring-primary/30" : "hover:border-primary/40",
                )}
              >
                {active ? (
                  <span className="absolute top-4 right-4 grid size-6 place-items-center rounded-full bg-primary text-white">
                    <Check className="size-3.5" />
                  </span>
                ) : null}
                <span
                  className={cn(
                    "grid size-10 place-items-center rounded-xl",
                    p.type === "featured"
                      ? "bg-amber-400 text-ink"
                      : p.type === "top"
                        ? "bg-primary text-white"
                        : "bg-red-500 text-white",
                  )}
                >
                  <Icon className="size-5" />
                </span>
                <span className="mt-4 font-heading font-bold">{p.name[locale]}</span>
                <span className="mt-1 text-sm text-muted-foreground">{p.description[locale]}</span>
                <span className="mt-4 font-heading text-xl font-extrabold">
                  {formatPrice(p.priceUzs, "UZS", locale)}
                </span>
                <span className="text-xs text-muted-foreground">{t("days", { count: p.durationDays })}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className="mb-4 font-heading text-lg font-bold">{t("choosePayment")}</h2>
        {providers.length === 0 ? (
          <p className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">{t("unavailable")}</p>
        ) : (
          <div role="radiogroup" className="grid max-w-md grid-cols-2 gap-3">
            {providers.map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={provider === p}
                onClick={() => setProvider(p)}
                className={cn(
                  "rounded-2xl border bg-card px-5 py-4 font-heading text-lg font-extrabold transition-all",
                  provider === p ? "border-primary ring-2 ring-primary/30" : "hover:border-primary/40",
                  p === "click" ? "text-[#0090ff]" : "text-[#33cccc]",
                )}
              >
                {p === "click" ? "Click" : "Payme"}
              </button>
            ))}
          </div>
        )}
      </section>

      <Button size="lg" onClick={pay} disabled={pending || !plan || !provider}>
        {plan ? t("pay", { amount: formatPrice(plan.priceUzs, "UZS", locale) }) : t("choosePlan")}
      </Button>
    </div>
  );
}
