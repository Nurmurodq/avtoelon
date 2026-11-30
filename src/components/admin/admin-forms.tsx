"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useErrorMessage } from "@/hooks/use-error-message";
import { useRouter } from "@/i18n/navigation";
import { BODY_TYPE_VALUES, PROMOTION_TYPES, type PromotionType } from "@/lib/enums";
import { addBrandAction, addModelAction, savePlanAction, updateSettingsAction } from "@/modules/admin/actions";
import type { PlatformSettings } from "@/modules/settings/queries";

type Localized = { uz: string; ru: string; en: string };
export type PlanFormValues = {
  id?: string;
  code: string;
  type: PromotionType;
  name: Localized;
  description: Localized;
  durationDays: number;
  priceUzs: number;
  isActive: boolean;
  sortOrder: number;
};

const EMPTY_PLAN: PlanFormValues = {
  code: "",
  type: "top",
  name: { uz: "", ru: "", en: "" },
  description: { uz: "", ru: "", en: "" },
  durationDays: 7,
  priceUzs: 10000,
  isActive: true,
  sortOrder: 10,
};

export function PlanEditor({ plan, trigger }: { plan?: PlanFormValues; trigger: React.ReactNode }) {
  const t = useTranslations("admin");
  const tc = useTranslations("common");
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<PlanFormValues>(plan ?? EMPTY_PLAN);
  const [pending, startTransition] = useTransition();
  const set = <K extends keyof PlanFormValues>(k: K, v: PlanFormValues[K]) => setValues((p) => ({ ...p, [k]: v }));

  function save() {
    startTransition(async () => {
      const res = await savePlanAction(values);
      if (!res.ok) {
        toast.error(errorMessage(res.error));
        return;
      }
      toast.success(t("planSaved"));
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{plan ? plan.code : t("addPlan")}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="plan-code">{t("planCode")}</Label>
            <Input
              id="plan-code"
              value={values.code}
              onChange={(e) => set("code", e.target.value.toLowerCase())}
              disabled={Boolean(plan)}
            />
          </div>
          <div className="space-y-2">
            <Label>{t("planType")}</Label>
            <Select value={values.type} onValueChange={(v) => set("type", v as PromotionType)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PROMOTION_TYPES.map((p) => (
                  <SelectItem key={p} value={p}>
                    {t(`promoTypes.${p}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="plan-days">{t("planDuration")}</Label>
            <Input
              id="plan-days"
              inputMode="numeric"
              value={values.durationDays}
              onChange={(e) => set("durationDays", Number(e.target.value.replace(/\D/g, "")) || 0)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="plan-price">{t("planPrice")}</Label>
            <Input
              id="plan-price"
              inputMode="numeric"
              value={values.priceUzs}
              onChange={(e) => set("priceUzs", Number(e.target.value.replace(/\D/g, "")) || 0)}
            />
          </div>
          {(["uz", "ru", "en"] as const).map((l) => (
            <div key={l} className="space-y-2 sm:col-span-2">
              <Label>
                {t("planName")} / {t("planDescription")} ({l.toUpperCase()})
              </Label>
              <Input
                value={values.name[l]}
                onChange={(e) => set("name", { ...values.name, [l]: e.target.value })}
                placeholder={t("planName")}
              />
              <Textarea
                rows={2}
                value={values.description[l]}
                onChange={(e) => set("description", { ...values.description, [l]: e.target.value })}
                placeholder={t("planDescription")}
              />
            </div>
          ))}
          <label className="flex items-center justify-between gap-3 rounded-xl border p-3 sm:col-span-2">
            <span className="text-sm font-medium">{t("planActive")}</span>
            <Switch checked={values.isActive} onCheckedChange={(v) => set("isActive", v)} />
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            {tc("cancel")}
          </Button>
          <Button onClick={save} disabled={pending}>
            {tc("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function SettingsForm({ settings }: { settings: PlatformSettings }) {
  const t = useTranslations("admin");
  const tc = useTranslations("common");
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const [values, setValues] = useState({ ...settings, bannedWords: settings.bannedWords.join(", ") });
  const [pending, startTransition] = useTransition();

  const numberField = (
    key:
      "usdUzsRate" | "listingExpiryDays" | "maxActiveListingsUser" | "maxActiveListingsDealer" | "maxImagesPerListing",
  ) => (
    <div className="space-y-2">
      <Label htmlFor={key}>{t(`settings.${key}`)}</Label>
      <Input
        id={key}
        inputMode="numeric"
        value={values[key]}
        onChange={(e) => setValues((v) => ({ ...v, [key]: Number(e.target.value.replace(/[^\d.]/g, "")) || 0 }))}
      />
    </div>
  );
  const textField = (key: "supportPhone" | "supportEmail" | "maintenanceBanner") => (
    <div className="space-y-2">
      <Label htmlFor={key}>{t(`settings.${key}`)}</Label>
      <Input id={key} value={values[key]} onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))} />
    </div>
  );

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await updateSettingsAction(values);
          if (!res.ok) {
            toast.error(errorMessage(res.error));
            return;
          }
          toast.success(t("settingsSaved"));
          router.refresh();
        });
      }}
    >
      <div className="grid gap-5 sm:grid-cols-2">
        {numberField("usdUzsRate")}
        {numberField("listingExpiryDays")}
        {numberField("maxActiveListingsUser")}
        {numberField("maxActiveListingsDealer")}
        {numberField("maxImagesPerListing")}
        {textField("supportPhone")}
        {textField("supportEmail")}
        {textField("maintenanceBanner")}
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="bannedWords">{t("settings.bannedWords")}</Label>
          <Textarea
            id="bannedWords"
            rows={3}
            value={values.bannedWords}
            onChange={(e) => setValues((v) => ({ ...v, bannedWords: e.target.value }))}
          />
        </div>
        <label className="flex items-center justify-between gap-3 rounded-xl border p-4 sm:col-span-2">
          <span className="text-sm font-medium">{t("settings.autoApproveVerifiedDealers")}</span>
          <Switch
            checked={values.autoApproveVerifiedDealers}
            onCheckedChange={(c) => setValues((v) => ({ ...v, autoApproveVerifiedDealers: c }))}
          />
        </label>
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? tc("saving") : tc("save")}
      </Button>
    </form>
  );
}

export function CatalogForms({ brands }: { brands: { id: number; name: string }[] }) {
  const t = useTranslations("admin");
  const tv = useTranslations("vehicle.bodyTypes");
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [brand, setBrand] = useState({ name: "", country: "" });
  const [model, setModel] = useState<{ brandId: string; name: string; bodyType: string }>({
    brandId: "",
    name: "",
    bodyType: "",
  });

  const done = (res: { ok: boolean; error?: { code: string } }, reset: () => void) => {
    if (!res.ok) toast.error(errorMessage(res.error ?? { code: "INTERNAL" }));
    else {
      toast.success(t("catalogSaved"));
      reset();
      router.refresh();
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form
        className="space-y-3 rounded-2xl border p-5"
        onSubmit={(e) => {
          e.preventDefault();
          startTransition(async () =>
            done(await addBrandAction({ name: brand.name, country: brand.country, isPopular: false }), () =>
              setBrand({ name: "", country: "" }),
            ),
          );
        }}
      >
        <h3 className="font-semibold">{t("addBrand")}</h3>
        <Input
          placeholder={t("brandName")}
          value={brand.name}
          onChange={(e) => setBrand((b) => ({ ...b, name: e.target.value }))}
          aria-label={t("brandName")}
        />
        <Input
          placeholder={t("country")}
          value={brand.country}
          onChange={(e) => setBrand((b) => ({ ...b, country: e.target.value }))}
          aria-label={t("country")}
        />
        <Button type="submit" size="sm" disabled={pending || !brand.name.trim()}>
          <Plus className="size-4" />
          {t("addBrand")}
        </Button>
      </form>
      <form
        className="space-y-3 rounded-2xl border p-5"
        onSubmit={(e) => {
          e.preventDefault();
          startTransition(async () =>
            done(
              await addModelAction({
                brandId: Number(model.brandId),
                name: model.name,
                bodyType: (model.bodyType || undefined) as never,
              }),
              () => setModel({ brandId: model.brandId, name: "", bodyType: "" }),
            ),
          );
        }}
      >
        <h3 className="font-semibold">{t("addModel")}</h3>
        <Select value={model.brandId} onValueChange={(v) => setModel((m) => ({ ...m, brandId: v }))}>
          <SelectTrigger className="w-full" aria-label={t("brandName")}>
            <SelectValue placeholder={t("brandName")} />
          </SelectTrigger>
          <SelectContent className="max-h-72">
            {brands.map((b) => (
              <SelectItem key={b.id} value={String(b.id)}>
                {b.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          placeholder={t("modelName")}
          value={model.name}
          onChange={(e) => setModel((m) => ({ ...m, name: e.target.value }))}
          aria-label={t("modelName")}
        />
        <Select value={model.bodyType} onValueChange={(v) => setModel((m) => ({ ...m, bodyType: v }))}>
          <SelectTrigger className="w-full" aria-label="Body">
            <SelectValue placeholder="—" />
          </SelectTrigger>
          <SelectContent>
            {BODY_TYPE_VALUES.map((b) => (
              <SelectItem key={b} value={b}>
                {tv(b)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button type="submit" size="sm" disabled={pending || !model.name.trim() || !model.brandId}>
          <Plus className="size-4" />
          {t("addModel")}
        </Button>
      </form>
    </div>
  );
}
