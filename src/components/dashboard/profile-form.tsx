"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";

import { FormRow } from "@/components/sell/form-row";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useErrorMessage } from "@/hooks/use-error-message";
import { useInvalidateSession } from "@/hooks/use-session";
import { usePathname, useRouter } from "@/i18n/navigation";
import { localeLabels, routing } from "@/i18n/routing";
import { formatUzPhone } from "@/lib/phone";
import { initials } from "@/lib/utils";
import { profileSchema } from "@/lib/validation/profile";
import type { RegionOption } from "@/modules/catalog/queries";
import { updateProfileAction } from "@/modules/users/actions";

import { ImageUploadButton } from "./image-upload-button";

type Values = z.input<typeof profileSchema>;

export function ProfileForm({
  defaults,
  regions,
  phone,
  email,
  avatarUrl,
}: {
  defaults: Values;
  regions: RegionOption[];
  phone: string | null;
  email: string | null;
  avatarUrl: string | null;
}) {
  const t = useTranslations("dashboard");
  const tc = useTranslations("common");
  const tv = useTranslations("vehicle");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const invalidate = useInvalidateSession();
  const router = useRouter();
  const pathname = usePathname();
  const [avatar, setAvatar] = useState(avatarUrl);
  const [pending, startTransition] = useTransition();
  const form = useForm<Values, unknown, z.output<typeof profileSchema>>({
    resolver: zodResolver(profileSchema),
    defaultValues: defaults,
  });
  const { register, control, handleSubmit, formState } = form;
  const errors = formState.errors;
  const name = useWatch({ control, name: "fullName" });

  const onSubmit = handleSubmit((values) =>
    startTransition(async () => {
      const res = await updateProfileAction(values);
      if (!res.ok) {
        toast.error(errorMessage(res.error));
        return;
      }
      toast.success(t("profileSaved"));
      await invalidate();
      if (values.locale !== defaults.locale) router.replace(pathname, { locale: values.locale });
      else router.refresh();
    }),
  );

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <section className="flex items-center gap-5 rounded-2xl border border-border/70 bg-card p-6 shadow-card">
        <Avatar className="size-20">
          {avatar ? <AvatarImage src={avatar} alt="" /> : null}
          <AvatarFallback className="bg-gradient-to-br from-brand-500 to-brand-700 text-xl font-bold text-white">
            {initials(name)}
          </AvatarFallback>
        </Avatar>
        <div>
          <p className="font-semibold">{t("avatar")}</p>
          <div className="mt-2">
            <ImageUploadButton
              kind="avatar"
              label={t("changeAvatar")}
              onUploaded={(url) => {
                setAvatar(url);
                void invalidate();
              }}
            />
          </div>
        </div>
      </section>

      <section className="grid gap-5 rounded-2xl border border-border/70 bg-card p-6 shadow-card sm:grid-cols-2">
        <FormRow label={t("fullName")} htmlFor="fullName" error={errors.fullName?.message} required>
          <Input id="fullName" maxLength={80} {...register("fullName")} />
        </FormRow>
        <FormRow label={t("phone")} hint={t("phoneManaged")}>
          <Input value={formatUzPhone(phone) || "—"} disabled readOnly />
        </FormRow>
        <FormRow label={t("email")}>
          <Input value={email ?? "—"} disabled readOnly />
        </FormRow>
        <FormRow label={t("telegram")} htmlFor="telegram" error={errors.telegram?.message}>
          <Input id="telegram" placeholder="@username" {...register("telegram")} />
        </FormRow>
        <FormRow label={t("preferredLanguage")} htmlFor="locale">
          <Controller
            control={control}
            name="locale"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="locale" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {routing.locales.map((l) => (
                    <SelectItem key={l} value={l}>
                      {localeLabels[l].name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </FormRow>
        <FormRow label={tv("region")} htmlFor="regionCode">
          <Controller
            control={control}
            name="regionCode"
            render={({ field }) => (
              <Select value={field.value ?? undefined} onValueChange={field.onChange}>
                <SelectTrigger id="regionCode" className="w-full">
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
        <FormRow label={t("bio")} htmlFor="bio" error={errors.bio?.message} className="sm:col-span-2">
          <Textarea id="bio" rows={3} maxLength={500} {...register("bio")} />
        </FormRow>
        <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border p-4 sm:col-span-2">
          <span className="text-sm font-medium">{t("emailNotifications")}</span>
          <Controller
            control={control}
            name="emailNotifications"
            render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />}
          />
        </label>
      </section>
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? tc("saving") : tc("save")}
      </Button>
    </form>
  );
}
