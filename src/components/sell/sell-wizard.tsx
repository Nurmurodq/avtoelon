"use client";

import { AlertTriangle, ArrowLeft, ArrowRight, Check, CheckCircle2, Info, Loader2, Send } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import { useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";

import { track } from "@/components/analytics/analytics-provider";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useErrorMessage, useValidationMessage } from "@/hooks/use-error-message";
import { useHydrated, useInvalidateSession } from "@/hooks/use-session";
import { Link, useRouter } from "@/i18n/navigation";
import { formatMileage, formatPrice } from "@/lib/format";
import { formatUzPhone } from "@/lib/phone";
import { cn } from "@/lib/utils";
import type { VehicleBasics, VehiclePricing, VehicleSpecs } from "@/lib/validation/vehicle";
import type { CatalogBrand, RegionOption } from "@/modules/catalog/queries";
import { saveDraftAction, submitVehicleAction } from "@/modules/vehicles/actions";
import { SELL_STEPS, useSellDraft } from "@/stores/sell-draft-store";

import { PhotoUploader, type UploadedImage } from "./photo-uploader";
import { BasicsStep, PricingStep, SpecsStep } from "./steps";

export type SellWizardInitial = {
  vehicleId: string;
  number: number;
  status: string;
  rejectionReason: string | null;
  basics: Partial<VehicleBasics>;
  specs: Partial<VehicleSpecs>;
  pricing: Partial<VehiclePricing>;
  images: UploadedImage[];
};

const FORM_ID = "sell-step-form";

export function SellWizard({
  catalog,
  regions,
  maxImages,
  canPostAsDealer,
  defaultPhone,
  initial,
}: {
  catalog: CatalogBrand[];
  regions: RegionOption[];
  maxImages: number;
  canPostAsDealer: boolean;
  defaultPhone: string | null;
  initial: SellWizardInitial | null;
}) {
  const t = useTranslations("sell");
  const tc = useTranslations("common");
  const tv = useTranslations("vehicle");
  const tDash = useTranslations("dashboard");
  const locale = useLocale();
  const router = useRouter();
  const errorMessage = useErrorMessage();
  const validationMessage = useValidationMessage();
  const invalidateSession = useInvalidateSession();
  const draft = useSellDraft();
  const hydrated = useHydrated();
  // Draft left over from a previous visit (captured once, before this session creates one).
  const [resumeId, setResumeId] = useState<string | null>(() => (initial ? null : useSellDraft.getState().vehicleId));
  const [images, setImages] = useState<UploadedImage[]>(initial?.images ?? []);
  const [pending, startTransition] = useTransition();
  const [done, setDone] = useState<null | { status: string; number: number }>(null);

  // Edit mode: server data wins over anything persisted locally.
  useEffect(() => {
    if (initial) {
      draft.hydrate({
        vehicleId: initial.vehicleId,
        number: initial.number,
        step: 0,
        maxStep: 4,
        basics: initial.basics as never,
        specs: initial.specs as never,
        pricing: initial.pricing as never,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial?.vehicleId]);

  const isLive = initial?.status === "active" || initial?.status === "paused";
  const step = draft.step;
  const stepKey = SELL_STEPS[step]!;

  const brand = useMemo(
    () => catalog.find((b) => b.id === Number(draft.basics?.brandId)),
    [catalog, draft.basics?.brandId],
  );
  const model = brand?.models.find((m) => m.id === Number(draft.basics?.modelId));

  function handleError(error: { code: string; fields?: Record<string, string[]> }) {
    const first = error.fields ? Object.values(error.fields)[0]?.[0] : undefined;
    toast.error(first ? (validationMessage(first) ?? errorMessage(error)) : errorMessage(error));
  }

  function next() {
    draft.goTo(Math.min(step + 1, SELL_STEPS.length - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function save<K extends "basics" | "specs" | "pricing">(
    key: K,
    data: K extends "basics" ? VehicleBasics : K extends "specs" ? VehicleSpecs : VehiclePricing,
  ) {
    startTransition(async () => {
      const res =
        key === "basics"
          ? await saveDraftAction({ step: "basics", vehicleId: draft.vehicleId, data: data as VehicleBasics })
          : key === "specs"
            ? await saveDraftAction({ step: "specs", vehicleId: draft.vehicleId!, data: data as VehicleSpecs })
            : await saveDraftAction({ step: "pricing", vehicleId: draft.vehicleId!, data: data as VehiclePricing });
      if (!res.ok) {
        handleError(res.error);
        return;
      }
      draft.saveValues(key, data as Record<string, unknown>);
      if (!draft.vehicleId) {
        draft.setVehicle(res.data.id, res.data.number);
        track("listing_draft_created");
      }
      next();
    });
  }

  function submit() {
    if (!draft.vehicleId) return;
    if (isLive) {
      toast.success(t("changesSaved"));
      draft.reset();
      router.push("/kabinet/elonlar");
      return;
    }
    startTransition(async () => {
      const res = await submitVehicleAction({ vehicleId: draft.vehicleId! });
      if (!res.ok) {
        handleError(res.error);
        return;
      }
      track("listing_submitted", { status: res.data.status });
      setDone({ status: res.data.status, number: res.data.number });
      draft.reset();
      await invalidateSession();
    });
  }

  if (!hydrated) {
    return <div className="skeleton-shimmer h-[520px] rounded-3xl" />;
  }

  if (done) {
    return (
      <div className="mx-auto max-w-lg rounded-3xl border bg-card p-10 text-center shadow-card">
        <span className="mx-auto grid size-16 place-items-center rounded-full bg-emerald-500/10 text-emerald-600">
          <CheckCircle2 className="size-9" />
        </span>
        <h2 className="mt-6 font-heading text-2xl font-extrabold">
          {done.status === "active" ? t("published") : t("submitted")}
        </h2>
        {done.status !== "active" ? <p className="mt-2 text-muted-foreground">{t("submittedText")}</p> : null}
        <div className="mt-8 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button asChild>
            <Link href="/kabinet/elonlar">{t("goToListings")}</Link>
          </Button>
          <Button variant="outline" onClick={() => setDone(null)}>
            {t("createAnother")}
          </Button>
        </div>
      </div>
    );
  }

  const resumeBanner =
    !initial && resumeId ? (
      <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-center gap-2 text-sm font-medium">
          <Info className="size-4 text-primary" />
          {t("resumeDraft")}
        </p>
        <div className="flex gap-2">
          <Button size="sm" onClick={() => router.replace(`/sotish?id=${resumeId}`)}>
            {tDash("actions.continue")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              draft.reset();
              setResumeId(null);
            }}
          >
            {t("startOver")}
          </Button>
        </div>
      </div>
    ) : null;

  return (
    <div>
      {resumeBanner}
      {initial?.status === "rejected" && initial.rejectionReason ? (
        <div className="mb-6 flex gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
          <AlertTriangle className="size-5 shrink-0 text-destructive" />
          <div>
            <p className="font-semibold text-destructive">{t("rejectedReason")}</p>
            <p className="mt-1">{initial.rejectionReason}</p>
          </div>
        </div>
      ) : null}
      {isLive ? (
        <div className="mb-6 flex gap-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
          <Info className="size-5 shrink-0" />
          {t("remoderationNote")}
        </div>
      ) : null}

      <ol className="mb-3 grid grid-cols-5 gap-2" aria-label={t("title")}>
        {SELL_STEPS.map((key, i) => {
          const reachable = i <= draft.maxStep && (i === 0 || draft.vehicleId);
          return (
            <li key={key}>
              <button
                type="button"
                disabled={!reachable || pending}
                onClick={() => draft.goTo(i)}
                aria-current={i === step ? "step" : undefined}
                className={cn(
                  "flex w-full flex-col items-center gap-2 text-center text-xs font-medium disabled:cursor-not-allowed",
                  i === step ? "text-primary" : reachable ? "text-foreground" : "text-muted-foreground",
                )}
              >
                <span
                  className={cn(
                    "grid size-9 place-items-center rounded-full border-2 text-sm font-bold transition-colors",
                    i < step || (i <= draft.maxStep && i !== step)
                      ? "border-primary bg-primary text-white"
                      : i === step
                        ? "border-primary bg-background text-primary"
                        : "border-border",
                  )}
                >
                  {i < step ? <Check className="size-4" /> : i + 1}
                </span>
                <span className="hidden sm:block">{t(`steps.${key}`)}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <Progress value={((step + 1) / SELL_STEPS.length) * 100} className="mb-8 h-1" />

      <section className="rounded-3xl border border-border/70 bg-card p-5 shadow-card sm:p-8">
        <p className="text-xs font-semibold tracking-wide text-primary uppercase">
          {t("stepOf", { current: step + 1, total: SELL_STEPS.length })}
        </p>
        <h2 className="mt-1 mb-6 font-heading text-2xl font-extrabold tracking-tight">
          {t(`${stepKey}Title` as "basicsTitle")}
        </h2>

        {stepKey === "basics" ? (
          <BasicsStep
            key={`basics-${draft.vehicleId}`}
            formId={FORM_ID}
            catalog={catalog}
            defaultValues={(draft.basics ?? {}) as Partial<VehicleBasics>}
            onValid={(v) => save("basics", v)}
          />
        ) : null}
        {stepKey === "specs" ? (
          <SpecsStep
            key={`specs-${draft.vehicleId}`}
            formId={FORM_ID}
            defaultValues={(draft.specs ?? {}) as Partial<VehicleSpecs>}
            onValid={(v) => save("specs", v)}
          />
        ) : null}
        {stepKey === "photos" && draft.vehicleId ? (
          <>
            <p className="-mt-3 mb-6 text-sm text-muted-foreground">{t("photosHint")}</p>
            <PhotoUploader
              vehicleId={draft.vehicleId}
              images={images}
              onImagesChange={setImages}
              maxImages={maxImages}
            />
          </>
        ) : null}
        {stepKey === "pricing" ? (
          <PricingStep
            key={`pricing-${draft.vehicleId}`}
            formId={FORM_ID}
            regions={regions}
            canPostAsDealer={canPostAsDealer}
            defaultValues={{ contactPhone: defaultPhone ?? "", ...((draft.pricing ?? {}) as Partial<VehiclePricing>) }}
            onValid={(v) => save("pricing", v)}
          />
        ) : null}
        {stepKey === "preview" ? (
          <div className="grid gap-6 md:grid-cols-[280px_1fr]">
            <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-muted">
              {images[0] ? <Image src={images[0].urlSm} alt="" fill sizes="280px" className="object-cover" /> : null}
            </div>
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">{t("previewHint")}</p>
              <h3 className="font-heading text-2xl font-extrabold">
                {brand?.name} {model?.name}{" "}
                <span className="text-muted-foreground">{String(draft.basics?.year ?? "")}</span>
              </h3>
              {draft.pricing?.price ? (
                <p className="font-heading text-3xl font-extrabold">
                  {formatPrice(Number(draft.pricing.price), (draft.pricing.currency ?? "USD") as "USD" | "UZS", locale)}
                </p>
              ) : null}
              <dl className="grid grid-cols-2 gap-3 text-sm">
                {[
                  [
                    tv("mileage"),
                    draft.specs?.mileageKm !== undefined ? formatMileage(Number(draft.specs.mileageKm), locale) : "—",
                  ],
                  [tv("fuel"), draft.specs?.fuelType ? tv(`fuelTypes.${draft.specs.fuelType}`) : "—"],
                  [
                    tv("transmission"),
                    draft.specs?.transmission ? tv(`transmissions.${draft.specs.transmission}`) : "—",
                  ],
                  [tv("body"), draft.basics?.bodyType ? tv(`bodyTypes.${draft.basics.bodyType}`) : "—"],
                  [tv("photos", { count: images.length }), ""],
                  [t("contactPhone"), formatUzPhone(draft.pricing?.contactPhone ?? "")],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-xl bg-muted/60 p-3">
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    {value ? <dd className="font-medium">{value}</dd> : null}
                  </div>
                ))}
              </dl>
              {images.length === 0 ? (
                <p className="text-sm font-medium text-destructive">{validationMessage("min_images")}</p>
              ) : null}
            </div>
          </div>
        ) : null}
      </section>

      <div className="sticky bottom-0 z-10 -mx-4 mt-6 flex items-center justify-between gap-3 border-t bg-background/95 px-4 py-4 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0">
        <Button type="button" variant="ghost" disabled={step === 0 || pending} onClick={() => draft.goTo(step - 1)}>
          <ArrowLeft className="size-4" />
          {tc("back")}
        </Button>
        {stepKey === "photos" ? (
          <Button type="button" size="lg" onClick={next} disabled={pending || images.length === 0}>
            {tc("next")}
            <ArrowRight className="size-4" />
          </Button>
        ) : stepKey === "preview" ? (
          <Button
            type="button"
            size="lg"
            onClick={submit}
            disabled={pending || images.length === 0}
            data-testid="submit-listing"
          >
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            {isLive ? t("saveChanges") : t("submit")}
          </Button>
        ) : (
          <Button type="submit" form={FORM_ID} size="lg" disabled={pending}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : null}
            {tc("next")}
            <ArrowRight className="size-4" />
          </Button>
        )}
      </div>
    </div>
  );
}
