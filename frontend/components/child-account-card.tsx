"use client";

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { KeyRound, Trash2 } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { apiFetch } from "@/lib/api";
import { useErrorText, useI18n } from "@/lib/i18n";

interface ChildLogin {
  login_id: string;
  created_at?: string;
  updated_at?: string;
}

/** Parent-side: create the child's login (identifier generated + 4-digit code chosen by the parent). */
export function ChildAccountCard({ childId }: { childId: string }) {
  const { t, formatDate } = useI18n();
  const errorText = useErrorText();
  const [login, setLogin] = useState<ChildLogin | null | undefined>(undefined);
  const [pin, setPin] = useState("");
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setLogin((await apiFetch<{ login: ChildLogin | null }>(`/api/children/${childId}/child-login`)).login);
    } catch {
      setLogin(null);
    }
  }, [childId]);

  useEffect(() => {
    load();
  }, [load]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(pin)) {
      setError(t("childAccount.pinInvalid"));
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      const res = await apiFetch<{ login: ChildLogin }>(`/api/children/${childId}/child-login`, { method: "PUT", json: { pin } });
      toast.success(t(login ? "childAccount.pinChanged" : "childAccount.created"));
      setLogin(res.login);
      setPin("");
      setEditing(false);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(t("childAccount.deleteConfirm"))) return;
    try {
      await apiFetch(`/api/children/${childId}/child-login`, { method: "DELETE" });
      toast.success(t("childAccount.deleted"));
      setLogin(null);
    } catch (err) {
      toast.error(errorText(err));
    }
  };

  const form = (
    <form onSubmit={save} className="space-y-2" noValidate>
      <label className="block space-y-1.5">
        <span className="text-sm font-bold">{t(login ? "childAccount.newPinLabel" : "childAccount.pinLabel")}</span>
        <input
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
          inputMode="numeric"
          autoComplete="new-password"
          maxLength={4}
          dir="ltr"
          placeholder="••••"
          aria-invalid={!!error}
          className="w-full rounded-xl border border-line-strong bg-white px-4 py-3 text-2xl font-extrabold tracking-[0.5em] text-center focus:border-brand-500 focus:ring-4 focus:ring-brand-100 outline-none"
        />
      </label>
      {error && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {error}
        </p>
      )}
      <p className="text-xs text-ink-soft">{t("childAccount.pinHelp")}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={busy}>
          <KeyRound className="h-4 w-4" aria-hidden="true" /> {t(login ? "childAccount.savePin" : "childAccount.create")}
        </Button>
        {login && (
          <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
            {t("common.cancel")}
          </Button>
        )}
      </div>
    </form>
  );

  return (
    <Card tone="sky" className="space-y-3">
      <h2 className="font-extrabold flex items-center gap-2">
        <KeyRound className="h-5 w-5 text-sky-700" aria-hidden="true" /> {t("childAccount.title")}
      </h2>
      {login === undefined ? null : !login ? (
        <>
          <p className="text-sm text-ink-soft">{t("childAccount.intro")}</p>
          {form}
        </>
      ) : (
        <>
          <div className="rounded-2xl bg-white p-4 space-y-2">
            <p className="text-sm text-ink-soft">{t("childAccount.idLabel")}</p>
            <bdi dir="ltr" className="block text-2xl font-extrabold tracking-wide text-brand-800 select-all">
              {login.login_id}
            </bdi>
            <p className="text-sm text-ink-soft">
              {t("childAccount.where")} <bdi dir="ltr" className="font-bold">/child/login</bdi>
            </p>
            {login.updated_at && <p className="text-xs text-ink-faint">{t("childAccount.updatedOn", { date: formatDate(login.updated_at) })}</p>}
          </div>
          {editing ? (
            form
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                <KeyRound className="h-4 w-4" aria-hidden="true" /> {t("childAccount.changePin")}
              </Button>
              <Button variant="ghost" size="sm" onClick={remove}>
                <Trash2 className="h-4 w-4" aria-hidden="true" /> {t("childAccount.delete")}
              </Button>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
