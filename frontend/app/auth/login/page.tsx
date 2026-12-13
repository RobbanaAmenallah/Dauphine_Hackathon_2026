"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowRight, GraduationCap, KeyRound, Sparkles, Users } from "lucide-react";
import { useAuth, homeFor } from "@/lib/auth";
import { useErrorText, useI18n } from "@/lib/i18n";
import { Badge, Button, Card, Input } from "@/components/ui";
import { AuthLayout } from "@/components/auth-layout";

/** Fictitious demo accounts seeded by the backend (local demo only). */
const DEMO_USERS = [
  { key: "demoTeacher", email: "enseignante@demo.edu.tn", role: "teacher" as const },
  { key: "demoPsy", email: "pedopsy@demo.edu.tn", role: "professional" as const },
  { key: "demoErgo", email: "ergo@demo.edu.tn", role: "professional" as const },
  { key: "demoParentLina", email: "parent.lina@demo.edu.tn", role: "parent" as const },
  { key: "demoParentMehdi", email: "parent.mehdi@demo.edu.tn", role: "parent" as const },
  { key: "demoParentYoussef", email: "parent.youssef@demo.edu.tn", role: "parent" as const },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginPage() {
  const { login, requestPasswordReset, usesSupabase } = useAuth();
  const { t } = useI18n();
  const errorText = useErrorText();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});

  const validate = () => {
    const e: typeof errors = {};
    if (!email.trim()) e.email = t("errors.required");
    else if (!EMAIL_RE.test(email.trim())) e.email = t("errors.emailInvalid");
    if (!resetMode && !password) e.password = t("errors.required");
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setBusy(true);
    try {
      if (resetMode) {
        await requestPasswordReset(email);
        toast.success(t("auth.resetSent"));
        setResetMode(false);
      } else {
        const me = await login(email, password);
        toast.success(t("auth.welcomeBack", { name: me.display_name }));
        router.push(homeFor(me.role));
      }
    } catch (err) {
      setErrors({ form: errorText(err) });
    } finally {
      setBusy(false);
    }
  };

  const quickLogin = async (demoEmail: string) => {
    setBusy(true);
    try {
      const me = await login(demoEmail, "DemoPassword2026!");
      toast.success(t("auth.welcomeBack", { name: me.display_name }));
      router.push(homeFor(me.role));
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title={resetMode ? t("auth.resetTitle") : t("auth.loginTitle")} subtitle={t("auth.loginSubtitle")}>
      <Card className="p-6 sm:p-7">
        <form onSubmit={submit} className="space-y-4" noValidate>
          {errors.form && (
            <p role="alert" className="rounded-xl bg-danger-50 border border-danger/30 text-danger text-sm px-3 py-2">
              {errors.form}
            </p>
          )}
          <Input
            label={t("auth.email")}
            type="email"
            autoComplete="email"
            dir="ltr"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nom@exemple.tn"
            error={errors.email}
          />
          {!resetMode && (
            <Input
              label={t("auth.password")}
              type="password"
              autoComplete="current-password"
              dir="ltr"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={errors.password}
            />
          )}
          <Button type="submit" size="lg" className="w-full" loading={busy}>
            {resetMode ? t("auth.sendReset") : t("auth.loginCta")}
          </Button>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm pt-1">
            <button
              type="button"
              onClick={() => {
                setResetMode((r) => !r);
                setErrors({});
              }}
              className="text-brand-700 font-semibold hover:underline inline-flex items-center gap-1.5 cursor-pointer"
            >
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              {resetMode ? t("auth.backToLogin") : t("auth.forgot")}
            </button>
            <Link href="/auth/register" className="text-ink-soft hover:text-ink font-semibold">
              {t("auth.createAccount")}
            </Link>
          </div>
        </form>
      </Card>

      <Card className="bg-sun-50 border-sun-200 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-bold text-ink flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-sun-700" aria-hidden="true" /> {t("auth.demoAccounts")}
          </span>
          <Badge tone="warm">{usesSupabase ? "Supabase" : t("auth.localDemo")}</Badge>
        </div>
        <div className="grid gap-2">
          {DEMO_USERS.map((u) => (
            <button
              key={u.email}
              type="button"
              disabled={busy}
              onClick={() => quickLogin(u.email)}
              className="group text-start px-3.5 py-2.5 rounded-xl bg-white border border-line hover:border-brand-400 text-sm font-semibold flex items-center gap-3 cursor-pointer transition-colors disabled:opacity-60"
            >
              <span className="grid place-items-center w-8 h-8 rounded-lg bg-brand-50 text-brand-700 shrink-0">
                {u.role === "teacher" || u.role === "professional" ? <GraduationCap className="h-4 w-4" aria-hidden="true" /> : <Users className="h-4 w-4" aria-hidden="true" />}
              </span>
              <span className="flex-1">{t(`auth.${u.key}`)}</span>
              <ArrowRight className="h-4 w-4 text-brand-600 rtl-flip transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </button>
          ))}
        </div>
        <p className="text-xs text-ink-soft">{t("auth.demoNote")}</p>
      </Card>
    </AuthLayout>
  );
}
