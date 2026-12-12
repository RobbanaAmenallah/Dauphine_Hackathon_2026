"use client";

import React, { useState } from "react";
import { toast } from "sonner";
import { Languages, SlidersHorizontal, UserRound } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { apiFetch } from "@/lib/api";
import { useErrorText, useI18n } from "@/lib/i18n";
import { Button, Card, DisplaySettingsPanel, Input, LanguageSwitch, PageHeader } from "./ui";

export function SettingsView({ role }: { role: "parent" | "teacher" }) {
  const { user, refreshUser } = useAuth();
  const { t } = useI18n();
  const errorText = useErrorText();
  const [name, setName] = useState(user?.display_name || "");
  const [school, setSchool] = useState(user?.school_name || "");
  const [nameError, setNameError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [displayOpen, setDisplayOpen] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setNameError(t("errors.nameShort"));
      return;
    }
    setNameError(undefined);
    setBusy(true);
    try {
      await apiFetch("/api/me", {
        method: "PATCH",
        json: role === "teacher" ? { display_name: name.trim(), school_name: school.trim() } : { display_name: name.trim() },
      });
      await refreshUser();
      toast.success(t("common.saved"));
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-8">
      <PageHeader title={t("common.nav.settings")} description={t("settings.intro")} />
      <Card className="space-y-5">
        <h2 className="flex items-center gap-2 text-lg font-extrabold">
          <UserRound className="h-5 w-5 text-brand-600" aria-hidden="true" /> {t("settings.profile")}
        </h2>
        <form onSubmit={save} className="space-y-4" noValidate>
          <Input label={t("auth.displayName")} value={name} onChange={(e) => setName(e.target.value)} error={nameError} />
          {role === "teacher" && <Input label={t("settings.school")} value={school} onChange={(e) => setSchool(e.target.value)} />}
          {user?.email && (
            <p className="text-sm text-ink-soft">
              {t("auth.email")} : <bdi dir="ltr">{user.email}</bdi>
            </p>
          )}
          <Button type="submit" loading={busy}>
            {t("common.save")}
          </Button>
        </form>
      </Card>
      <Card className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-extrabold">
          <Languages className="h-5 w-5 text-brand-600" aria-hidden="true" /> {t("settings.language")}
        </h2>
        <p className="text-sm text-ink-soft">{t("settings.languageHint")}</p>
        <LanguageSwitch />
      </Card>
      <Card className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-extrabold">
          <SlidersHorizontal className="h-5 w-5 text-brand-600" aria-hidden="true" /> {t("a11y.adultTitle")}
        </h2>
        <p className="text-sm text-ink-soft">{t("a11y.adultDescription")}</p>
        <Button variant="outline" onClick={() => setDisplayOpen(true)}>
          {t("a11y.open")}
        </Button>
      </Card>
      <DisplaySettingsPanel open={displayOpen} onClose={() => setDisplayOpen(false)} />
    </div>
  );
}
