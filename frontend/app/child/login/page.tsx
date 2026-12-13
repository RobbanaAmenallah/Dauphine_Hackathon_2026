"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Delete, LogIn } from "lucide-react";
import { Owl } from "@/components/illustrations";
import { SceneBackground, SpeechBubble } from "@/components/scenery";
import { Button, LanguageSwitch, cn } from "@/components/ui";
import { apiFetch } from "@/lib/api";
import { setChildToken } from "@/lib/child-session";
import { useErrorText, useI18n } from "@/lib/i18n";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

export default function ChildLoginPage() {
  const { t } = useI18n();
  const errorText = useErrorText();
  const router = useRouter();
  const [loginId, setLoginId] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const pinRef = useRef<HTMLInputElement>(null);

  const press = (d: string) => setPin((p) => (p.length < 4 ? p + d : p));

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!loginId.trim() || pin.length !== 4) {
      setError(t("childLogin.fillBoth"));
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      const res = await apiFetch<{ token: string }>("/api/child-auth/login", { method: "POST", json: { login_id: loginId.trim(), pin }, token: null });
      setChildToken(res.token);
      router.replace("/child");
    } catch (err) {
      setError(errorText(err));
      setPin("");
      pinRef.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative isolate min-h-screen">
      <SceneBackground variant="hero" fixed />
      <header className="flex items-center justify-between gap-3 px-4 sm:px-8 h-16">
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-soft hover:text-ink">
          <ArrowLeft className="h-4 w-4 rtl-flip" aria-hidden="true" /> {t("childLogin.back")}
        </Link>
        <LanguageSwitch compact />
      </header>
      <main id="main" className="max-w-5xl mx-auto px-4 pb-12 grid lg:grid-cols-2 gap-8 items-center">
        <section className="text-center lg:text-start space-y-4">
          <div className="flex items-end justify-center lg:justify-start gap-2">
            <Owl size={130} mood="welcome" className="motion-safe:animate-float" />
            <SpeechBubble className="mb-16">{t("childLogin.bubble")}</SpeechBubble>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold">{t("childLogin.title")}</h1>
          <p className="text-lg text-ink-soft">{t("childLogin.body")}</p>
          <p className="text-sm text-ink-soft">{t("childLogin.adultNote")}</p>
        </section>

        <form onSubmit={submit} className="rounded-[2rem] bg-white border-[3px] border-white shadow-lift p-6 sm:p-8 space-y-5" noValidate>
          <label className="block space-y-2">
            <span className="font-bold">{t("childLogin.idLabel")}</span>
            <input
              value={loginId}
              onChange={(e) => setLoginId(e.target.value)}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              dir="ltr"
              placeholder="lina-4821"
              className="w-full rounded-2xl border-2 border-line-strong bg-white px-4 py-3.5 text-xl font-bold tracking-wide focus:border-brand-500 focus:ring-4 focus:ring-brand-100 outline-none"
            />
          </label>

          <div className="space-y-2">
            <label htmlFor="child-pin" className="font-bold block">
              {t("childLogin.pinLabel")}
            </label>
            <div className="relative">
              <input
                id="child-pin"
                ref={pinRef}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                inputMode="numeric"
                type="password"
                autoComplete="current-password"
                maxLength={4}
                className="absolute inset-0 opacity-0"
                aria-describedby="pin-hint"
              />
              <div className="flex justify-center gap-3" dir="ltr" aria-hidden="true" onClick={() => pinRef.current?.focus()}>
                {[0, 1, 2, 3].map((i) => (
                  <span
                    key={i}
                    className={cn(
                      "grid place-items-center w-14 h-16 rounded-2xl border-[3px] text-3xl font-extrabold",
                      i < pin.length ? "border-brand-500 bg-bg-lavender text-brand-700" : "border-line-strong bg-white",
                    )}
                  >
                    {i < pin.length ? "●" : ""}
                  </span>
                ))}
              </div>
            </div>
            <p id="pin-hint" className="text-sm text-ink-soft text-center">
              {t("childLogin.pinHint")}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5" dir="ltr" role="group" aria-label={t("childLogin.keypad")}>
            {KEYS.map((k) => (
              <button key={k} type="button" onClick={() => press(k)} className="h-14 rounded-2xl bg-bg-sky text-2xl font-extrabold text-ink hover:bg-sky-200 cursor-pointer">
                {k}
              </button>
            ))}
            <span />
            <button type="button" onClick={() => press("0")} className="h-14 rounded-2xl bg-bg-sky text-2xl font-extrabold text-ink hover:bg-sky-200 cursor-pointer">
              0
            </button>
            <button
              type="button"
              onClick={() => setPin((p) => p.slice(0, -1))}
              aria-label={t("childLogin.erase")}
              className="h-14 rounded-2xl bg-bg-peach grid place-items-center text-ink hover:bg-peach-200 cursor-pointer"
            >
              <Delete className="h-6 w-6" aria-hidden="true" />
            </button>
          </div>

          {error && (
            <p role="alert" className="rounded-2xl bg-bg-peach border border-peach-300 px-4 py-3 font-semibold text-center">
              {error}
            </p>
          )}

          <Button type="submit" variant="child" className="w-full" loading={busy}>
            <LogIn className="h-6 w-6 rtl-flip" aria-hidden="true" /> {t("childLogin.submit")}
          </Button>
        </form>
      </main>
    </div>
  );
}
