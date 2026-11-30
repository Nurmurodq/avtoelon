"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Check } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import type { z } from "zod";

import { PhoneInput } from "@/components/auth/phone-input";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  vehicleBasicsSchema,
  vehiclePricingSchema,
  vehicleSpecsSchema,
  type VehicleBasics,
  type VehiclePricing,
  type VehicleSpecs,
} from "@/lib/validation/vehicle";
import {
  BODY_TYPES,
  COLORS,
  CONDITIONS,
  DRIVE_TYPES,
  FEATURES,
  FUEL_TYPES,
  MIN_YEAR,
  PAINT_CONDITIONS,
  TRANSMISSIONS,
} from "@/lib/vehicle-options";
import type { CatalogBrand, RegionOption } from "@/modules/catalog/queries";

import { ChipGroup, FormRow } from "./form-row";

export type StepProps<T> = {
  formId: string;
  defaultValues: Partial<T>;
  onValid: (values: T) => void;
  onChange?: (values: Record<string, unknown>) => void;
};

/* ------------------------------------------------------------------ Basics */

export function BasicsStep({
  formId,
  defaultValues,
  onValid,
  onChange,
  catalog,
}: StepProps<VehicleBasics> & { catalog: CatalogBrand[] }) {
  const t = useTranslations("sell");
  const tv = useTranslations("vehicle");
  const form = useForm<z.input<typeof vehicleBasicsSchema>, unknown, VehicleBasics>({
    resolver: zodResolver(vehicleBasicsSchema),
    defaultValues: { condition: "used", trim: "", ...defaultValues } as z.input<typeof vehicleBasicsSchema>,
  });
  const { control, register, handleSubmit, setValue, formState } = form;
  const brandId = useWatch({ control, name: "brandId" });
  const models = useMemo(() => catalog.find((b) => b.id === Number(brandId))?.models ?? [], [catalog, brandId]);
  const years = useMemo(() => {
    const max = new Date().getFullYear() + 1;
    return Array.from({ length: max - MIN_YEAR + 1 }, (_, i) => max - i);
  }, []);
  const errors = formState.errors;

  return (
    <form
      id={formId}
      onSubmit={handleSubmit(onValid)}
      onChange={() => onChange?.(form.getValues())}
      className="grid gap-6 sm:grid-cols-2"
    >
      <FormRow label={tv("brand")} htmlFor="brandId" error={errors.brandId?.message} required>
        <Controller
          control={control}
          name="brandId"
          render={({ field }) => (
            <Select
              value={field.value ? String(field.value) : undefined}
              onValueChange={(v) => {
                field.onChange(Number(v));
                setValue("modelId", undefined as never);
                onChange?.(form.getValues());
              }}
            >
              <SelectTrigger id="brandId" className="w-full" aria-invalid={Boolean(errors.brandId)}>
                <SelectValue placeholder={t("selectBrand")} />
              </SelectTrigger>
              <SelectContent className="max-h-80">
                {catalog.map((b) => (
                  <SelectItem key={b.id} value={String(b.id)}>
                    {b.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </FormRow>

      <FormRow label={tv("model")} htmlFor="modelId" error={errors.modelId?.message} required>
        <Controller
          control={control}
          name="modelId"
          render={({ field }) => (
            <Select
              value={field.value ? String(field.value) : ""}
              disabled={!brandId}
              onValueChange={(v) => {
                field.onChange(Number(v));
                const model = models.find((m) => m.id === Number(v));
                if (model?.defaultBodyType && !form.getValues("bodyType")) {
                  setValue("bodyType", model.defaultBodyType as VehicleBasics["bodyType"], { shouldValidate: true });
                }
                onChange?.(form.getValues());
              }}
            >
              <SelectTrigger id="modelId" className="w-full" aria-invalid={Boolean(errors.modelId)}>
                <SelectValue placeholder={t("selectModel")} />
              </SelectTrigger>
              <SelectContent className="max-h-80">
                {models.map((m) => (
                  <SelectItem key={m.id} value={String(m.id)}>
                    {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </FormRow>

      <FormRow label={tv("year")} htmlFor="year" error={errors.year?.message} required>
        <Controller
          control={control}
          name="year"
          render={({ field }) => (
            <Select
              value={field.value ? String(field.value) : undefined}
              onValueChange={(v) => field.onChange(Number(v))}
            >
              <SelectTrigger id="year" className="w-full" aria-invalid={Boolean(errors.year)}>
                <SelectValue placeholder={t("selectYear")} />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                {years.map((y) => (
                  <SelectItem key={y} value={String(y)}>
                    {y}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </FormRow>

      <FormRow label={tv("trim")} htmlFor="trim" error={errors.trim?.message}>
        <Input id="trim" placeholder={t("trimPlaceholder")} maxLength={60} {...register("trim")} />
      </FormRow>

      <FormRow label={tv("body")} error={errors.bodyType?.message} required className="sm:col-span-2">
        <Controller
          control={control}
          name="bodyType"
          render={({ field }) => (
            <ChipGroup
              label={tv("body")}
              value={field.value}
              onChange={(v) => {
                field.onChange(v);
                onChange?.(form.getValues());
              }}
              options={BODY_TYPES.map((b) => ({ value: b, label: tv(`bodyTypes.${b}`) }))}
              columns="grid-cols-2 sm:grid-cols-4"
            />
          )}
        />
      </FormRow>

      <FormRow label={tv("condition")} error={errors.condition?.message} required className="sm:col-span-2">
        <Controller
          control={control}
          name="condition"
          render={({ field }) => (
            <ChipGroup
              label={tv("condition")}
              value={field.value}
              onChange={(v) => {
                field.onChange(v);
                onChange?.(form.getValues());
              }}
              options={CONDITIONS.map((c) => ({ value: c, label: tv(`conditions.${c}`) }))}
              columns="grid-cols-1 sm:grid-cols-3"
            />
          )}
        />
      </FormRow>
    </form>
  );
}

/* ------------------------------------------------------------------- Specs */

export function SpecsStep({ formId, defaultValues, onValid, onChange }: StepProps<VehicleSpecs>) {
  const t = useTranslations("sell");
  const tv = useTranslations("vehicle");
  const form = useForm<z.input<typeof vehicleSpecsSchema>, unknown, VehicleSpecs>({
    resolver: zodResolver(vehicleSpecsSchema),
    defaultValues: {
      driveType: "fwd",
      paintCondition: "original",
      customsCleared: true,
      features: [],
      engineVolume: "",
      powerHp: "",
      ownersCount: "",
      vin: "",
      ...defaultValues,
    } as z.input<typeof vehicleSpecsSchema>,
  });
  const { control, register, handleSubmit, formState } = form;
  const errors = formState.errors;
  const fuel = useWatch({ control, name: "fuelType" });
  const emit = () => onChange?.(form.getValues());

  return (
    <form id={formId} onSubmit={handleSubmit(onValid)} onChange={emit} className="grid gap-6 sm:grid-cols-2">
      <FormRow label={tv("fuel")} error={errors.fuelType?.message} required className="sm:col-span-2">
        <Controller
          control={control}
          name="fuelType"
          render={({ field }) => (
            <ChipGroup
              label={tv("fuel")}
              value={field.value}
              onChange={(v) => {
                field.onChange(v);
                emit();
              }}
              options={FUEL_TYPES.map((f) => ({ value: f, label: tv(`fuelTypes.${f}`) }))}
              columns="grid-cols-2 sm:grid-cols-3"
            />
          )}
        />
      </FormRow>

      <FormRow label={tv("transmission")} error={errors.transmission?.message} required className="sm:col-span-2">
        <Controller
          control={control}
          name="transmission"
          render={({ field }) => (
            <ChipGroup
              label={tv("transmission")}
              value={field.value}
              onChange={(v) => {
                field.onChange(v);
                emit();
              }}
              options={TRANSMISSIONS.map((x) => ({ value: x, label: tv(`transmissions.${x}`) }))}
            />
          )}
        />
      </FormRow>

      <FormRow label={tv("drive")} error={errors.driveType?.message} required className="sm:col-span-2">
        <Controller
          control={control}
          name="driveType"
          render={({ field }) => (
            <ChipGroup
              label={tv("drive")}
              value={field.value}
              onChange={(v) => {
                field.onChange(v);
                emit();
              }}
              options={DRIVE_TYPES.map((d) => ({ value: d, label: tv(`driveTypes.${d}`) }))}
              columns="grid-cols-3"
            />
          )}
        />
      </FormRow>

      <FormRow label={`${tv("mileage")}, km`} htmlFor="mileageKm" error={errors.mileageKm?.message} required>
        <Input
          id="mileageKm"
          inputMode="numeric"
          placeholder={t("mileagePlaceholder")}
          {...register("mileageKm")}
          aria-invalid={Boolean(errors.mileageKm)}
        />
      </FormRow>

      {fuel !== "electric" ? (
        <FormRow label={`${tv("engine")}, L`} htmlFor="engineVolume" error={errors.engineVolume?.message}>
          <Input
            id="engineVolume"
            inputMode="decimal"
            placeholder={t("enginePlaceholder")}
            {...register("engineVolume")}
          />
        </FormRow>
      ) : null}

      <FormRow label={`${tv("power")}`} htmlFor="powerHp" error={errors.powerHp?.message}>
        <Input id="powerHp" inputMode="numeric" placeholder={t("powerPlaceholder")} {...register("powerHp")} />
      </FormRow>

      <FormRow label={tv("owners")} htmlFor="ownersCount" error={errors.ownersCount?.message}>
        <Input id="ownersCount" inputMode="numeric" placeholder={t("ownersPlaceholder")} {...register("ownersCount")} />
      </FormRow>

      <FormRow label={tv("paint")} htmlFor="paintCondition" error={errors.paintCondition?.message} required>
        <Controller
          control={control}
          name="paintCondition"
          render={({ field }) => (
            <Select value={field.value} onValueChange={(v) => field.onChange(v)}>
              <SelectTrigger id="paintCondition" className="w-full">
                <SelectValue placeholder={t("select")} />
              </SelectTrigger>
              <SelectContent>
                {PAINT_CONDITIONS.map((p) => (
                  <SelectItem key={p} value={p}>
                    {tv(`paintConditions.${p}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </FormRow>

      <FormRow label={tv("vin")} htmlFor="vin" error={errors.vin?.message} hint={t("vinHint")}>
        <Input
          id="vin"
          placeholder={t("vinPlaceholder")}
          maxLength={17}
          className="font-mono uppercase"
          {...register("vin")}
        />
      </FormRow>

      <FormRow label={tv("color")} error={errors.color?.message} required className="sm:col-span-2">
        <Controller
          control={control}
          name="color"
          render={({ field }) => (
            <div role="radiogroup" aria-label={tv("color")} className="flex flex-wrap gap-2.5">
              {COLORS.map((c) => (
                <button
                  key={c.code}
                  type="button"
                  role="radio"
                  aria-checked={field.value === c.code}
                  aria-label={tv(`colors.${c.code}`)}
                  title={tv(`colors.${c.code}`)}
                  onClick={() => {
                    field.onChange(c.code);
                    emit();
                  }}
                  className={cn(
                    "grid size-10 place-items-center rounded-full border border-black/10 ring-offset-2 transition",
                    field.value === c.code && "ring-2 ring-primary",
                  )}
                  style={{ background: c.hex }}
                >
                  {field.value === c.code ? (
                    <Check
                      className={cn(
                        "size-4",
                        ["white", "beige", "yellow", "silver"].includes(c.code) ? "text-ink" : "text-white",
                      )}
                    />
                  ) : null}
                </button>
              ))}
            </div>
          )}
        />
      </FormRow>

      <div className="flex items-center justify-between rounded-xl border p-4 sm:col-span-2">
        <Label htmlFor="customsCleared" className="font-medium">
          {t("customsCleared")}
        </Label>
        <Controller
          control={control}
          name="customsCleared"
          render={({ field }) => (
            <Switch
              id="customsCleared"
              checked={field.value}
              onCheckedChange={(v) => {
                field.onChange(v);
                emit();
              }}
            />
          )}
        />
      </div>

      <FormRow label={t("featuresTitle")} className="sm:col-span-2">
        <Controller
          control={control}
          name="features"
          render={({ field }) => {
            const list = (field.value ?? []) as string[];
            return (
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {FEATURES.map((f) => (
                  <div key={f} className="flex items-center gap-2">
                    <Checkbox
                      id={`feature-${f}`}
                      checked={list.includes(f)}
                      onCheckedChange={(checked) => {
                        field.onChange(checked ? [...list, f] : list.filter((x) => x !== f));
                        emit();
                      }}
                    />
                    <Label htmlFor={`feature-${f}`} className="cursor-pointer text-sm font-normal">
                      {tv(`featureLabels.${f}`)}
                    </Label>
                  </div>
                ))}
              </div>
            );
          }}
        />
      </FormRow>
    </form>
  );
}

/* ----------------------------------------------------------------- Pricing */

export function PricingStep({
  formId,
  defaultValues,
  onValid,
  onChange,
  regions,
  canPostAsDealer,
}: StepProps<VehiclePricing> & { regions: RegionOption[]; canPostAsDealer: boolean }) {
  const t = useTranslations("sell");
  const tv = useTranslations("vehicle");
  const tc = useTranslations("common");
  const locale = useLocale();
  const form = useForm<z.input<typeof vehiclePricingSchema>, unknown, VehiclePricing>({
    resolver: zodResolver(vehiclePricingSchema),
    defaultValues: {
      currency: "USD",
      isNegotiable: false,
      exchangePossible: false,
      creditAvailable: false,
      showPhone: true,
      asDealership: canPostAsDealer,
      description: "",
      city: "",
      ...defaultValues,
    } as z.input<typeof vehiclePricingSchema>,
  });
  const { control, register, handleSubmit, formState } = form;
  const errors = formState.errors;
  const description = useWatch({ control, name: "description" }) ?? "";
  const emit = () => onChange?.(form.getValues());

  const toggles = [
    { name: "isNegotiable", label: t("negotiable") },
    { name: "exchangePossible", label: t("exchange") },
    { name: "creditAvailable", label: t("credit") },
  ] as const;

  return (
    <form id={formId} onSubmit={handleSubmit(onValid)} onChange={emit} className="grid gap-6 sm:grid-cols-2">
      <FormRow label={tv("price")} htmlFor="price" error={errors.price?.message} required className="sm:col-span-2">
        <div className="flex gap-2">
          <Input
            id="price"
            inputMode="numeric"
            placeholder={t("pricePlaceholder")}
            className="h-12 flex-1 text-lg font-semibold"
            aria-invalid={Boolean(errors.price)}
            {...register("price", { setValueAs: (v) => (typeof v === "string" ? v.replace(/\D/g, "") : v) })}
          />
          <Controller
            control={control}
            name="currency"
            render={({ field }) => (
              <div
                className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1"
                role="radiogroup"
                aria-label={tc("currency")}
              >
                {(["USD", "UZS"] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={field.value === c}
                    onClick={() => {
                      field.onChange(c);
                      emit();
                    }}
                    className={cn(
                      "rounded-lg px-4 text-sm font-semibold",
                      field.value === c ? "bg-background shadow-sm" : "text-muted-foreground",
                    )}
                  >
                    {c === "USD" ? "$" : tc("uzs")}
                  </button>
                ))}
              </div>
            )}
          />
        </div>
      </FormRow>

      <div className="grid gap-3 sm:col-span-2 sm:grid-cols-3">
        {toggles.map((tg) => (
          <label key={tg.name} className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-4">
            <span className="text-sm font-medium">{tg.label}</span>
            <Controller
              control={control}
              name={tg.name}
              render={({ field }) => (
                <Switch
                  checked={field.value}
                  onCheckedChange={(v) => {
                    field.onChange(v);
                    emit();
                  }}
                />
              )}
            />
          </label>
        ))}
      </div>

      <FormRow
        label={tv("description")}
        htmlFor="description"
        error={errors.description?.message}
        hint={`${t("descriptionHint")} · ${description.length}/4000`}
        className="sm:col-span-2"
      >
        <Textarea
          id="description"
          rows={6}
          maxLength={4000}
          placeholder={t("descriptionPlaceholder")}
          {...register("description")}
        />
      </FormRow>

      <FormRow label={tv("region")} htmlFor="regionCode" error={errors.regionCode?.message} required>
        <Controller
          control={control}
          name="regionCode"
          render={({ field }) => (
            <Select value={field.value} onValueChange={(v) => field.onChange(v)}>
              <SelectTrigger id="regionCode" className="w-full" aria-invalid={Boolean(errors.regionCode)}>
                <SelectValue placeholder={t("selectRegion")} />
              </SelectTrigger>
              <SelectContent className="max-h-80">
                {regions.map((r) => (
                  <SelectItem key={r.code} value={r.code}>
                    {locale === "ru" ? r.nameRu : locale === "en" ? r.nameEn : r.nameUz}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </FormRow>

      <FormRow label={tv("city")} htmlFor="city" error={errors.city?.message}>
        <Input id="city" placeholder={t("cityPlaceholder")} maxLength={60} {...register("city")} />
      </FormRow>

      <FormRow label={t("contactPhone")} htmlFor="contactPhone" error={errors.contactPhone?.message} required>
        <Controller
          control={control}
          name="contactPhone"
          render={({ field }) => (
            <PhoneInput
              id="contactPhone"
              value={(field.value ?? "").replace(/^\+?998/, "")}
              onValueChange={(digits) => field.onChange(digits ? `+998${digits}` : "")}
              aria-invalid={Boolean(errors.contactPhone)}
            />
          )}
        />
      </FormRow>

      <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border p-4">
        <span>
          <span className="block text-sm font-medium">{t("showPhone")}</span>
          <span className="block text-xs text-muted-foreground">{t("showPhoneHint")}</span>
        </span>
        <Controller
          control={control}
          name="showPhone"
          render={({ field }) => (
            <Switch
              checked={field.value}
              onCheckedChange={(v) => {
                field.onChange(v);
                emit();
              }}
            />
          )}
        />
      </label>

      {canPostAsDealer ? (
        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4 sm:col-span-2">
          <span className="text-sm font-medium">{t("asDealership")}</span>
          <Controller
            control={control}
            name="asDealership"
            render={({ field }) => (
              <Switch
                checked={field.value}
                onCheckedChange={(v) => {
                  field.onChange(v);
                  emit();
                }}
              />
            )}
          />
        </label>
      ) : null}
    </form>
  );
}
