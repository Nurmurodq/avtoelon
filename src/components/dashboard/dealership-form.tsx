"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";

import { PhoneInput } from "@/components/auth/phone-input";
import { FormRow } from "@/components/sell/form-row";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useErrorMessage } from "@/hooks/use-error-message";
import { useInvalidateSession } from "@/hooks/use-session";
import { useRouter } from "@/i18n/navigation";
import { dealershipSchema } from "@/lib/validation/profile";
import type { RegionOption } from "@/modules/catalog/queries";
import { saveDealershipAction } from "@/modules/dealerships/actions";

import { ImageUploadButton } from "./image-upload-button";

type Values = z.input<typeof dealershipSchema>;

export function DealershipForm({
  defaults,
  regions,
  exists,
  logoUrl,
  coverUrl,
}: {
  defaults: Partial<Values>;
  regions: RegionOption[];
  exists: boolean;
  logoUrl: string | null;
  coverUrl: string | null;
}) {
  const t = useTranslations("dealers");
  const tv = useTranslations("vehicle");
  const tc = useTranslations("common");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const invalidate = useInvalidateSession();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [logo, setLogo] = useState(logoUrl);
  const [cover, setCover] = useState(coverUrl);
  const form = useForm<Values, unknown, z.output<typeof dealershipSchema>>({
    resolver: zodResolver(dealershipSchema),
    defaultValues: { website_hp: "", ...defaults } as Values,
  });
  const { register, control, handleSubmit, formState } = form;
  const errors = formState.errors;

  const onSubmit = handleSubmit((values) =>
    startTransition(async () => {
      const res = await saveDealershipAction(values);
      if (!res.ok) {
        toast.error(errorMessage(res.error));
        return;
      }
      toast.success(res.data.created ? t("applicationSent") : t("profileSaved"));
      await invalidate();
      router.refresh();
    }),
  );

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      {exists ? (
        <section className="grid gap-4 rounded-2xl border border-border/70 bg-card p-6 shadow-card sm:grid-cols-2">
          <div className="flex items-center gap-4">
            <span className="relative grid size-16 place-items-center overflow-hidden rounded-2xl bg-ink font-heading text-2xl font-bold text-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {logo ? <img src={logo} alt="" className="size-full object-cover" /> : (defaults.name ?? "A").slice(0, 1)}
            </span>
            <ImageUploadButton kind="dealer-logo" label={t("logo")} onUploaded={setLogo} />
          </div>
          <div className="flex items-center gap-4">
            <span className="relative h-16 w-32 overflow-hidden rounded-xl bg-gradient-to-br from-ink to-brand-700">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {cover ? <img src={cover} alt="" className="size-full object-cover" /> : null}
            </span>
            <ImageUploadButton kind="dealer-cover" label={t("cover")} onUploaded={setCover} />
          </div>
        </section>
      ) : null}

      <section className="grid gap-5 rounded-2xl border border-border/70 bg-card p-6 shadow-card sm:grid-cols-2">
        <FormRow label={t("name")} htmlFor="name" error={errors.name?.message} required>
          <Input id="name" maxLength={80} {...register("name")} />
        </FormRow>
        <FormRow label={t("legalName")} htmlFor="legalName" error={errors.legalName?.message}>
          <Input id="legalName" maxLength={120} {...register("legalName")} />
        </FormRow>
        <FormRow label={t("tin")} htmlFor="tin" error={errors.tin?.message} hint={t("tinHint")}>
          <Input id="tin" inputMode="numeric" maxLength={9} {...register("tin")} />
        </FormRow>
        <FormRow label={t("phone")} htmlFor="dealer-phone" error={errors.phone?.message} required>
          <Controller
            control={control}
            name="phone"
            render={({ field }) => (
              <PhoneInput
                id="dealer-phone"
                value={(field.value ?? "").replace(/^\+?998/, "")}
                onValueChange={(d) => field.onChange(d ? `+998${d}` : "")}
              />
            )}
          />
        </FormRow>
        <FormRow label={t("email")} htmlFor="dealer-email" error={errors.email?.message}>
          <Input id="dealer-email" type="email" {...register("email")} />
        </FormRow>
        <FormRow label={t("website")} htmlFor="website" error={errors.website?.message}>
          <Input id="website" placeholder={t("websitePlaceholder")} {...register("website")} />
        </FormRow>
        <FormRow label="Telegram" htmlFor="dealer-telegram" error={errors.telegram?.message}>
          <Input id="dealer-telegram" placeholder="@username" {...register("telegram")} />
        </FormRow>
        <FormRow label={tv("region")} htmlFor="dealer-region" error={errors.regionCode?.message} required>
          <Controller
            control={control}
            name="regionCode"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="dealer-region" className="w-full">
                  <SelectValue placeholder="—" />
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
        <FormRow label={tv("city")} htmlFor="dealer-city" error={errors.city?.message}>
          <Input id="dealer-city" maxLength={60} {...register("city")} />
        </FormRow>
        <FormRow label={t("address")} htmlFor="address" error={errors.address?.message}>
          <Input id="address" maxLength={200} {...register("address")} />
        </FormRow>
        <FormRow label={t("workingHours")} htmlFor="workingHours" error={errors.workingHours?.message}>
          <Input id="workingHours" maxLength={120} placeholder="Du–Sha: 09:00–19:00" {...register("workingHours")} />
        </FormRow>
        <FormRow
          label={t("description")}
          htmlFor="dealer-description"
          error={errors.description?.message}
          className="sm:col-span-2"
        >
          <Textarea id="dealer-description" rows={5} maxLength={3000} {...register("description")} />
        </FormRow>
        <input
          type="text"
          className="hidden"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden
          {...register("website_hp")}
        />
      </section>
      {exists ? <p className="text-xs text-muted-foreground">{t("reverifyNote")}</p> : null}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? tc("saving") : exists ? t("updateProfile") : t("submitApplication")}
      </Button>
    </form>
  );
}
