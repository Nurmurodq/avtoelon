"use client";

import { ArrowLeft, Mail, Smartphone } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { track } from "@/components/analytics/analytics-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useErrorMessage, useValidationMessage } from "@/hooks/use-error-message";
import { useInvalidateSession } from "@/hooks/use-session";
import { useRouter } from "@/i18n/navigation";
import { formatUzPhone } from "@/lib/phone";
import { safeRedirectPath } from "@/lib/safe-redirect";
import {
  completeProfileAction,
  emailSignInAction,
  emailSignUpAction,
  requestOtpAction,
  verifyOtpAction,
} from "@/modules/auth/actions";

import { PhoneInput } from "./phone-input";

type Step = "phone" | "code" | "name";

export function LoginForm({ next, phoneEnabled = true }: { next?: string; phoneEnabled?: boolean }) {
  const t = useTranslations("auth");
  const errorMessage = useErrorMessage();
  const validation = useValidationMessage();
  const router = useRouter();
  const invalidateSession = useInvalidateSession();
  const [pending, startTransition] = useTransition();

  const [step, setStep] = useState<Step>("phone");
  const [digits, setDigits] = useState("");
  const [code, setCode] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [fullName, setFullName] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [honeypot, setHoneypot] = useState("");

  const phone = `+998${digits}`;
  const redirectTarget = safeRedirectPath(next);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  useEffect(() => {
    if (step === "code") codeRef.current?.focus();
  }, [step]);

  async function finish(needsName: boolean) {
    await invalidateSession();
    if (needsName) {
      setStep("name");
      return;
    }
    toast.success(t("welcome"));
    router.replace(redirectTarget);
    router.refresh();
  }

  function sendCode() {
    setFieldError(null);
    startTransition(async () => {
      const res = await requestOtpAction({ phone, website: honeypot });
      if (!res.ok) {
        const key = res.error.fields?.phone?.[0];
        if (key) setFieldError(validation(key) ?? null);
        else toast.error(res.error.code === "INTERNAL" ? t("smsFailed") : errorMessage(res.error));
        return;
      }
      track("otp_requested");
      setStep("code");
      setCooldown(60);
    });
  }

  function verify(value = code) {
    setFieldError(null);
    startTransition(async () => {
      const res = await verifyOtpAction({ phone, token: value });
      if (!res.ok) {
        if (res.error.code === "VALIDATION") setFieldError(t("invalidCode"));
        else toast.error(errorMessage(res.error));
        return;
      }
      track("login", { method: "phone" });
      await finish(res.data.needsName);
    });
  }

  function saveName() {
    startTransition(async () => {
      const res = await completeProfileAction({ fullName });
      if (!res.ok) {
        setFieldError(validation(res.error.fields?.fullName?.[0]) ?? errorMessage(res.error));
        return;
      }
      await finish(false);
    });
  }

  function emailSubmit(event: React.FormEvent) {
    event.preventDefault();
    setFieldError(null);
    startTransition(async () => {
      if (mode === "signin") {
        const res = await emailSignInAction({ email, password });
        if (!res.ok) {
          setFieldError(res.error.code === "VALIDATION" ? t("invalidCredentials") : errorMessage(res.error));
          return;
        }
        track("login", { method: "email" });
        await finish(res.data.needsName);
      } else {
        const res = await emailSignUpAction({
          email,
          password,
          fullName,
          website: honeypot,
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(redirectTarget)}`,
        });
        if (!res.ok) {
          const first = Object.values(res.error.fields ?? {})[0]?.[0];
          setFieldError(first ? (validation(first) ?? first) : errorMessage(res.error));
          return;
        }
        track("sign_up", { method: "email" });
        if (res.data.confirmationRequired) toast.success(t("checkEmail"));
        else await finish(false);
      }
    });
  }

  if (step === "name") {
    return (
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          saveName();
        }}
      >
        <div>
          <h2 className="font-heading text-xl font-bold">{t("completeProfile")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("completeProfileText")}</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="fullName">{t("fullNameLabel")}</Label>
          <Input
            id="fullName"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            autoComplete="name"
            className="h-12"
            autoFocus
            maxLength={80}
          />
          {fieldError ? <p className="text-sm text-destructive">{fieldError}</p> : null}
        </div>
        <Button type="submit" size="lg" className="w-full" disabled={pending || fullName.trim().length < 2}>
          {t("continue")}
        </Button>
      </form>
    );
  }

  return (
    <Tabs defaultValue={phoneEnabled ? "phone" : "email"} className="gap-6">
      <TabsList className={phoneEnabled ? "grid h-11 w-full grid-cols-2" : "grid h-11 w-full grid-cols-1"}>
        {phoneEnabled ? (
          <TabsTrigger value="phone" className="gap-2">
            <Smartphone className="size-4" />
            {t("phoneTab")}
          </TabsTrigger>
        ) : null}
        <TabsTrigger value="email" className="gap-2">
          <Mail className="size-4" />
          {t("emailTab")}
        </TabsTrigger>
      </TabsList>

      <TabsContent value="phone">
        {step === "phone" ? (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              sendCode();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="phone">{t("phoneLabel")}</Label>
              <PhoneInput
                id="phone"
                value={digits}
                onValueChange={setDigits}
                aria-invalid={Boolean(fieldError)}
                autoFocus
              />
              {fieldError ? <p className="text-sm text-destructive">{fieldError}</p> : null}
            </div>
            <input
              type="text"
              name="website"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
              className="hidden"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden
            />
            <Button type="submit" size="lg" className="w-full" disabled={pending || digits.length !== 9}>
              {t("sendCode")}
            </Button>
          </form>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              verify();
            }}
          >
            <button
              type="button"
              onClick={() => setStep("phone")}
              className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="size-4" />
              {t("changePhone")}
            </button>
            <p className="text-sm">{t("codeSentTo", { phone: formatUzPhone(phone) })}</p>
            <div className="space-y-2">
              <Label htmlFor="code">{t("codeLabel")}</Label>
              <Input
                ref={codeRef}
                id="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, "").slice(0, 6);
                  setCode(v);
                  if (v.length === 6) verify(v);
                }}
                className="h-14 text-center font-mono text-2xl tracking-[0.5em]"
                aria-invalid={Boolean(fieldError)}
              />
              {fieldError ? <p className="text-sm text-destructive">{fieldError}</p> : null}
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={pending || code.length !== 6}>
              {t("verify")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="w-full"
              disabled={pending || cooldown > 0}
              onClick={sendCode}
            >
              {cooldown > 0 ? t("resendIn", { seconds: cooldown }) : t("resend")}
            </Button>
          </form>
        )}
      </TabsContent>

      <TabsContent value="email">
        <form className="space-y-4" onSubmit={emailSubmit}>
          {mode === "signup" ? (
            <div className="space-y-2">
              <Label htmlFor="signup-name">{t("fullNameLabel")}</Label>
              <Input
                id="signup-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                autoComplete="name"
                className="h-12"
                maxLength={80}
              />
            </div>
          ) : null}
          <div className="space-y-2">
            <Label htmlFor="email">{t("emailLabel")}</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              className="h-12"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">{t("passwordLabel")}</Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              className="h-12"
              required
              minLength={8}
            />
          </div>
          {fieldError ? <p className="text-sm text-destructive">{fieldError}</p> : null}
          <input
            type="text"
            name="website"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
            className="hidden"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden
          />
          <Button type="submit" size="lg" className="w-full" disabled={pending}>
            {mode === "signin" ? t("signIn") : t("signUp")}
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            {mode === "signin" ? t("noAccount") : t("haveAccount")}{" "}
            <button
              type="button"
              className="font-semibold text-primary hover:underline"
              onClick={() => {
                setMode(mode === "signin" ? "signup" : "signin");
                setFieldError(null);
              }}
            >
              {mode === "signin" ? t("signUp") : t("signIn")}
            </button>
          </p>
        </form>
      </TabsContent>
    </Tabs>
  );
}
