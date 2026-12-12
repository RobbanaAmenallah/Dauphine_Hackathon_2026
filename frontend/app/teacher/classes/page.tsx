"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowRight, FileText, KeyRound, Plus, Trash2 } from "lucide-react";
import { WorkspaceShell } from "@/components/workspace-shell";
import { AccommodationChips, Button, Card, EmptyState, ErrorState, ForeignText, Input, Modal, PageHeader, Skeleton, cn, useLabels } from "@/components/ui";
import { GuideCharacter } from "@/components/math-visuals";
import { apiFetch } from "@/lib/api";
import { useErrorText, useI18n } from "@/lib/i18n";

interface Room {
  id: string;
  name: string;
  grade?: string;
  student_count?: number;
}
interface Student {
  id: string;
  pseudonym: string;
  avatar?: string;
  current_objective_concept_id?: string | null;
  current_objective_label?: string;
  accommodations?: string[];
  pending_homework_count?: number;
}

export default function TeacherClassesPage() {
  const { t } = useI18n();
  const labels = useLabels();
  const errorText = useErrorText();
  const [rooms, setRooms] = useState<Room[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [students, setStudents] = useState<Student[] | null>(null);
  const [newRoomName, setNewRoomName] = useState("");
  const [roomError, setRoomError] = useState<string>();
  const [inviteCode, setInviteCode] = useState("");
  const [codeError, setCodeError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [toRemove, setToRemove] = useState<Student | null>(null);

  const loadRooms = useCallback(async () => {
    try {
      const list = await apiFetch<Room[]>("/api/classrooms");
      setRooms(list);
      setSelectedId((cur) => cur || list[0]?.id || "");
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    if (!id) return;
    setStudents(null);
    try {
      const d = await apiFetch<{ students: Student[] }>(`/api/classrooms/${id}`);
      setStudents(d.students);
    } catch {
      setStudents([]);
    }
  }, []);

  useEffect(() => {
    loadRooms();
  }, [loadRooms]);
  useEffect(() => {
    if (selectedId) loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const createRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomName.trim()) {
      setRoomError(t("errors.required"));
      return;
    }
    setRoomError(undefined);
    setBusy(true);
    try {
      const r = await apiFetch<Room>("/api/classrooms", {
        method: "POST",
        json: { name: newRoomName.trim(), grade: "4e année primaire", subject: "Mathématiques" },
      });
      setNewRoomName("");
      toast.success(t("classes.created"));
      await loadRooms();
      setSelectedId(r.id);
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const redeemCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim()) {
      setCodeError(t("errors.required"));
      return;
    }
    setCodeError(undefined);
    setBusy(true);
    try {
      const res = await apiFetch<{ child?: { pseudonym: string } }>("/api/invitations/redeem", {
        method: "POST",
        json: { code: inviteCode.trim(), classroom_id: selectedId },
      });
      setInviteCode("");
      toast.success(t("classes.linked", { name: res.child?.pseudonym || "" }));
      loadRooms();
      loadDetail(selectedId);
    } catch (err) {
      setCodeError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const removeStudent = async () => {
    if (!toRemove) return;
    try {
      await apiFetch(`/api/classrooms/${selectedId}/members/${toRemove.id}`, { method: "DELETE" });
      toast.success(t("classes.removed"));
      setToRemove(null);
      loadRooms();
      loadDetail(selectedId);
    } catch (err) {
      toast.error(errorText(err));
    }
  };

  return (
    <WorkspaceShell role="teacher">
      <div className="space-y-8">
        <PageHeader title={t("common.nav.classes")} description={t("classes.intro")} illustration="classroom" />
        {failed ? (
          <ErrorState onRetry={loadRooms} />
        ) : (
          <div className="grid lg:grid-cols-12 gap-6">
            <aside className="lg:col-span-4 space-y-5">
              <Card className="space-y-3">
                <h2 className="font-extrabold">{t("classes.listTitle")}</h2>
                {!rooms ? (
                  <Skeleton className="h-24" />
                ) : rooms.length === 0 ? (
                  <p className="text-sm text-ink-soft">{t("teacher.noClasses")}</p>
                ) : (
                  <ul className="space-y-2">
                    {rooms.map((r) => (
                      <li key={r.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedId(r.id)}
                          aria-pressed={selectedId === r.id}
                          className={cn(
                            "w-full text-start p-4 rounded-2xl border-2 transition-colors cursor-pointer",
                            selectedId === r.id ? "bg-brand-50 border-brand-400" : "bg-surface border-transparent hover:border-brand-200",
                          )}
                        >
                          <ForeignText text={r.name} className="block font-bold" />
                          <span className="block text-sm text-ink-soft">
                            {labels.grade(r.grade)} · {t("common.studentCount", { count: r.student_count || 0 })}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <form onSubmit={createRoom} className="pt-4 border-t border-line space-y-3" noValidate>
                  <Input label={t("classes.newClass")} value={newRoomName} onChange={(e) => setNewRoomName(e.target.value)} placeholder={t("classes.newClassPlaceholder")} error={roomError} />
                  <Button type="submit" variant="outline" className="w-full" loading={busy}>
                    <Plus className="h-4 w-4" aria-hidden="true" /> {t("classes.create")}
                  </Button>
                </form>
              </Card>

              {selectedId && (
                <Card className="border-mint-300 bg-mint-50 space-y-3">
                  <h2 className="font-extrabold flex items-center gap-2 text-mint-800">
                    <KeyRound className="h-5 w-5" aria-hidden="true" /> {t("classes.inviteTitle")}
                  </h2>
                  <p className="text-sm text-ink-soft">{t("classes.inviteBody")}</p>
                  <form onSubmit={redeemCode} className="space-y-3" noValidate>
                    <Input
                      label={t("classes.inviteCode")}
                      value={inviteCode}
                      onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                      placeholder="ABCD-2345"
                      dir="ltr"
                      autoComplete="off"
                      className="font-mono tracking-widest"
                      error={codeError}
                    />
                    <Button type="submit" className="w-full" loading={busy}>
                      {t("common.confirm")}
                    </Button>
                  </form>
                </Card>
              )}
            </aside>

            <div className="lg:col-span-8">
              {!selectedId ? (
                <EmptyState illustration="classroom" title={t("classes.selectTitle")} description={t("classes.selectBody")} />
              ) : !students ? (
                <div className="grid sm:grid-cols-2 gap-4">
                  {[0, 1].map((i) => (
                    <Skeleton key={i} className="h-44" />
                  ))}
                </div>
              ) : students.length === 0 ? (
                <EmptyState illustration="connect" title={t("classes.noStudentsTitle")} description={t("classes.noStudentsBody")} />
              ) : (
                <div className="grid sm:grid-cols-2 gap-4">
                  {students.map((s) => (
                    <Card key={s.id} className="flex flex-col gap-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="grid place-items-center w-14 h-14 rounded-2xl bg-brand-50 shrink-0">
                            <GuideCharacter avatar={s.avatar} size={46} />
                          </span>
                          <div className="min-w-0">
                            <h3 className="font-extrabold text-lg truncate">{s.pseudonym}</h3>
                            <p className="text-sm text-ink-soft">
                              {t("profile.currentGoal")} {s.current_objective_concept_id ? labels.concept(s.current_objective_concept_id) : labels.concept("fraction_of_quantity")}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setToRemove(s)}
                          aria-label={t("classes.removeAria", { name: s.pseudonym })}
                          className="grid place-items-center w-9 h-9 rounded-xl text-ink-faint hover:text-danger hover:bg-danger-50 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                      <AccommodationChips items={s.accommodations} empty={t("parent.helpfulEmpty")} />
                      <div className="flex items-center justify-between text-sm pt-3 border-t border-line mt-auto">
                        <span className="flex items-center gap-1.5 text-ink-soft">
                          <FileText className="h-4 w-4" aria-hidden="true" /> {t("classes.activeHomework", { count: s.pending_homework_count || 0 })}
                        </span>
                        <Link href={`/teacher/students?child=${s.id}`} className="text-brand-700 font-bold hover:underline inline-flex items-center gap-1">
                          {t("classes.follow")} <ArrowRight className="h-4 w-4 rtl-flip" aria-hidden="true" />
                        </Link>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      <Modal
        open={!!toRemove}
        onOpenChange={(o) => !o && setToRemove(null)}
        title={t("classes.removeTitle")}
        description={t("classes.removeBody", { name: toRemove?.pseudonym || "" })}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setToRemove(null)}>
              {t("common.cancel")}
            </Button>
            <Button variant="danger" onClick={removeStudent}>
              {t("classes.removeConfirm")}
            </Button>
          </div>
        }
      >
        <p className="text-sm text-ink-soft">{t("classes.removeNote")}</p>
      </Modal>
    </WorkspaceShell>
  );
}
