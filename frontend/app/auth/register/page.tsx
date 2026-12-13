"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { GraduationCap, Users } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useErrorText, useI18n } from "@/lib/i18n";
import { Button, Card, ChoiceCard, Input, Skeleton } from "@/components/ui";
import { AuthLayout } from "@/components/auth-layout";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function RegisterForm() {
  const params = useSearchParams();
  const { t } = useI18n();
  const errorText = useErrorText();
  const { register } = useAuth();
  const router = useRouter();

  const [role, setRole] = useState<"parent" | "teacher">(params.get("role") === "teacher" ? "teacher" : "parent");
  // Keep the role in the URL so the illustrated panel switches to the matching parent/teacher world.
  const chooseRole = (r: "parent" | "teacher") => {
    setRole(r);
    router.replace(`/auth/register?role=${r}`, { scroll: false });
  };
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; email?: string; password?: string; form?: string }>({});

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: typeof errors = {};
    if (displayName.trim().length < 2) errs.name = t("errors.nameShort");
    if (!EMAIL_RE.test(email.trim())) errs.email = email.trim() ? t("errors.emailInvalid") : t("errors.required");
    if (password.length < 8) errs.password = t("errors.passwordShort");
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const me = await register({ email, password, role, display_name: displayName.trim() });
      toast.success(t("auth.accountCreated"));
      router.push(me.role === "teacher" ? "/teacher/classes" : "/parent/onboarding");
    } catch (err) {
      setErrors({ form: errorText(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-6 sm:p-7">
      <form onSubmit={submit} className="space-y-5" noValidate>
        {errors.form && (
          <p role="alert" className="rounded-xl bg-danger-50 border border-danger/30 text-danger text-sm px-3 py-2">
            {errors.form}
          </p>
        )}
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold text-ink mb-2">{t("auth.iAm")}</legend>
          <div className="grid grid-cols-2 gap-3">
            <ChoiceCard selected={role === "parent"} onClick={() => chooseRole("parent")} tone="mint">
              <Users className="h-6 w-6 text-mint-700 mb-1" aria-hidden="true" />
              <span className="block font-bold">{t("auth.roleParent")}</span>
              <span className="block text-xs text-ink-soft">{t("auth.roleParentHint")}</span>
            </ChoiceCard>
            <ChoiceCard selected={role === "teacher"} onClick={() => chooseRole("teacher")} tone="sky">
              <GraduationCap className="h-6 w-6 text-sky-700 mb-1" aria-hidden="true" />
              <span className="block font-bold">{t("auth.roleTeacher")}</span>
              <span className="block text-xs text-ink-soft">{t("auth.roleTeacherHint")}</span>
            </ChoiceCard>
          </div>
        </fieldset>
        <Input label={t("auth.displayName")} autoComplete="name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} error={errors.name} />
        <Input label={t("auth.email")} type="email" autoComplete="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nom@exemple.tn" error={errors.email} />
        <Input
          label={t("auth.password")}
          type="password"
          autoComplete="new-password"
          dir="ltr"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint={t("auth.passwordHint")}
          error={errors.password}
        />
        <Button type="submit" size="lg" className="w-full" loading={busy}>
          {role === "parent" ? t("auth.createParent") : t("auth.createTeacher")}
        </Button>
        <p className="text-sm text-center text-ink-soft">
          {t("auth.alreadyRegistered")}{" "}
          <Link href="/auth/login" className="text-brand-700 font-bold hover:underline">
            {t("auth.loginCta")}
          </Link>
        </p>
      </form>
    </Card>
  );
}

export default function RegisterPage() {
  const { t } = useI18n();
  return (
    <AuthLayout variant="register" title={t("auth.registerTitle")} subtitle={t("auth.registerSubtitle")}>
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <RegisterForm />
      </Suspense>
    </AuthLayout>
  );
}
