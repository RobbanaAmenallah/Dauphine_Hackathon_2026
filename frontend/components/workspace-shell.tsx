"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  FileText,
  GraduationCap,
  Home,
  LogOut,
  Menu,
  MessageSquare,
  Settings,
  Users,
  X,
} from "lucide-react";
import { useAuth, homeFor } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { apiFetch } from "@/lib/api";
import { Owl } from "./illustrations";
import { Hills, SceneBackground } from "./scenery";
import { A11yButton, DemoModeBanner, DisplaySettingsPanel, LanguageSwitch, cn } from "./ui";

interface NavItem {
  href: string;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
  tint: string; // icon chip colour (identity only; the label always carries the meaning)
}

interface Notification {
  id: string;
  title: string;
  body?: string | null;
  link?: string | null;
  read_at?: string | null;
  created_at?: string;
}

const PARENT_NAV: NavItem[] = [
  { href: "/parent", labelKey: "common.nav.overview", icon: Home, tint: "bg-brand-100 text-brand-700" },
  { href: "/parent/children", labelKey: "common.nav.children", icon: Users, tint: "bg-peach-100 text-peach-800" },
  { href: "/parent/homework", labelKey: "common.nav.homework", icon: FileText, tint: "bg-sky-100 text-sky-800" },
  { href: "/parent/adaptive", labelKey: "common.nav.adaptive", icon: Bot, tint: "bg-mint-100 text-mint-800" },
  { href: "/parent/library", labelKey: "common.nav.library", icon: BookOpen, tint: "bg-sun-100 text-sun-800" },
  { href: "/parent/progress", labelKey: "common.nav.progress", icon: BarChart3, tint: "bg-mint-100 text-mint-800" },
  { href: "/parent/messages", labelKey: "common.nav.messages", icon: MessageSquare, tint: "bg-candy-100 text-candy-800" },
  { href: "/parent/settings", labelKey: "common.nav.settings", icon: Settings, tint: "bg-white text-ink-soft" },
];

const PRO_NAV: NavItem[] = [
  { href: "/pro", labelKey: "common.nav.proChildren", icon: Users, tint: "bg-brand-100 text-brand-700" },
];

const TEACHER_NAV: NavItem[] = [
  { href: "/teacher", labelKey: "common.nav.dashboard", icon: Home, tint: "bg-white/15 text-white" },
  { href: "/teacher/classes", labelKey: "common.nav.classes", icon: GraduationCap, tint: "bg-sky-300/30 text-sky-100" },
  { href: "/teacher/students", labelKey: "common.nav.students", icon: Users, tint: "bg-peach-300/30 text-peach-100" },
  { href: "/teacher/assignments", labelKey: "common.nav.homework", icon: FileText, tint: "bg-mint-300/30 text-mint-100" },
  { href: "/teacher/resources", labelKey: "common.nav.library", icon: BookOpen, tint: "bg-sun-300/30 text-sun-100" },
  { href: "/teacher/textbooks", labelKey: "common.nav.books", icon: BookOpen, tint: "bg-sun-300/30 text-sun-100" },
  { href: "/teacher/studio", labelKey: "common.nav.studio", icon: Bot, tint: "bg-mint-300/30 text-mint-100" },
  { href: "/teacher/messages", labelKey: "common.nav.messages", icon: MessageSquare, tint: "bg-candy-300/30 text-candy-100" },
  { href: "/teacher/settings", labelKey: "common.nav.settings", icon: Settings, tint: "bg-white/10 text-white/90" },
];

function Brand({ role, onDark }: { role: "parent" | "teacher" | "professional"; onDark?: boolean }) {
  const { t } = useI18n();
  return (
    <Link href={role === "professional" ? "/pro" : `/${role}`} className="flex items-center gap-3 rounded-2xl focus-visible:outline-offset-4">
      <span className={cn("grid place-items-center w-12 h-12 rounded-2xl shadow-soft", onDark ? "bg-white" : "bg-white")}>
        <Owl size={40} mood="welcome" />
      </span>
      <span className="min-w-0">
        <span className={cn("block text-[0.98rem] font-extrabold truncate", onDark ? "text-white" : "text-ink")}>{t("common.appName")}</span>
        <span className={cn("block text-xs font-semibold", onDark ? "text-sun-300" : "text-brand-700")}>
          {t(role === "parent" ? "common.parentSpace" : role === "teacher" ? "common.teacherSpace" : "common.proSpace")}
        </span>
      </span>
    </Link>
  );
}

function NavList({ items, role, onNavigate, onDark }: { items: NavItem[]; role: string; onNavigate?: () => void; onDark?: boolean }) {
  const { t } = useI18n();
  const pathname = usePathname();
  return (
    <ul className="space-y-1.5">
      {items.map((item) => {
        const active = item.href === (role === "professional" ? "/pro" : `/${role}`) ? pathname === item.href : pathname.startsWith(item.href);
        const Icon = item.icon;
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group flex items-center gap-3 px-3 py-2.5 rounded-2xl text-[0.95rem] font-bold transition-all",
                onDark
                  ? active
                    ? "bg-white text-brand-800 shadow-lift"
                    : "text-white/85 hover:bg-white/10 hover:text-white"
                  : active
                    ? "bg-brand-600 text-white shadow-[0_8px_18px_-10px_rgba(105,65,198,0.9)]"
                    : "text-ink-soft hover:bg-white/80 hover:text-ink",
              )}
            >
              <span
                className={cn(
                  "grid place-items-center w-9 h-9 rounded-xl shrink-0 transition-colors",
                  active ? (onDark ? "bg-brand-600 text-white" : "bg-white/20 text-white") : item.tint,
                )}
              >
                <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              <span className="truncate">{t(item.labelKey)}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function NotificationsMenu() {
  const { t, formatDate } = useI18n();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notification[]>([]);
  const ref = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      setItems(await apiFetch<Notification[]>("/api/notifications"));
    } catch {
      /* notifications are non-critical */
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const unread = items.filter((n) => !n.read_at).length;

  const openItem = async (n: Notification) => {
    setOpen(false);
    if (!n.read_at) {
      apiFetch(`/api/notifications/${n.id}/read`, { method: "POST" }).catch(() => {});
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)));
    }
    if (n.link) router.push(n.link);
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => {
          setOpen((o) => !o);
          if (!open) load();
        }}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={`${t("common.notifications")}${unread ? ` (${unread})` : ""}`}
        className="relative grid place-items-center w-10 h-10 rounded-xl border border-line bg-white text-ink hover:bg-brand-50 cursor-pointer"
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {unread > 0 && (
          <span className="absolute -top-1 -end-1 min-w-5 h-5 px-1 rounded-full bg-danger text-white text-[11px] font-bold grid place-items-center">
            {unread}
          </span>
        )}
      </button>
      {open && (
        <div
          role="region"
          aria-label={t("common.notifications")}
          className="absolute end-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-white rounded-2xl border border-line shadow-lift z-50 overflow-hidden"
        >
          <p className="px-4 py-3 text-sm font-bold border-b border-line">{t("common.notifications")}</p>
          {items.length === 0 ? (
            <p className="px-4 py-6 text-sm text-ink-soft text-center">{t("common.noNotifications")}</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto divide-y divide-line">
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => openItem(n)}
                    className="w-full text-start px-4 py-3 hover:bg-brand-50 cursor-pointer flex gap-3"
                  >
                    <span
                      className={cn("mt-1.5 w-2 h-2 rounded-full shrink-0", n.read_at ? "bg-transparent" : "bg-brand-600")}
                      aria-hidden="true"
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-ink" dir="auto">
                        {n.title}
                      </span>
                      {n.body && (
                        <span className="block text-xs text-ink-soft line-clamp-2" dir="auto">
                          {n.body}
                        </span>
                      )}
                      {n.created_at && <span className="block text-[11px] text-ink-faint mt-0.5">{formatDate(n.created_at)}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export function WorkspaceShell({ role, children }: { role: "parent" | "teacher" | "professional"; children: React.ReactNode }) {
  const { user, loading, logout, health } = useAuth();
  const { t, dir } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [displayOpen, setDisplayOpen] = useState(false);

  useEffect(() => {
    if (!loading) {
      if (!user) router.replace("/auth/login");
      else if (user.role !== role) router.replace(homeFor(user.role));
    }
  }, [loading, user, role, router]);

  useEffect(() => setMobileOpen(false), [pathname]);

  const nav = role === "parent" ? PARENT_NAV : role === "professional" ? PRO_NAV : TEACHER_NAV;
  const dark = role === "teacher"; // teacher navigation: deep violet, clearly differentiated and professional

  const doLogout = async () => {
    await logout();
    router.push("/");
  };

  if (loading || !user || user.role !== role) {
    return (
      <div className="relative min-h-screen grid place-items-center" role="status" aria-live="polite">
        <SceneBackground variant={role === "professional" ? "parent" : role} fixed hills={false} />
        <div className="flex flex-col items-center gap-3 text-ink-soft">
          <Owl size={72} mood="thinking" className="motion-safe:animate-float" />
          <p className="text-sm font-medium">{t("common.loadingSpace")}</p>
        </div>
      </div>
    );
  }

  const initials = user.display_name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

  return (
    <div className="relative isolate min-h-screen flex flex-col">
      <SceneBackground variant={role === "professional" ? "parent" : role} fixed hills={false} />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-[100] focus:bg-white focus:px-4 focus:py-2 focus:rounded-xl focus:shadow-lift"
      >
        {t("common.skipToContent")}
      </a>
      <DemoModeBanner mode={health?.ai?.mode} storage={health?.storage} />
      <div className="flex flex-1 min-h-0">
        {/* Sidebar: sits on the inline-start side, i.e. on the right in Arabic */}
        <aside
          className={cn(
            "hidden lg:flex lg:flex-col lg:w-72 shrink-0 sticky top-0 h-screen relative overflow-hidden",
            dark ? "bg-brand-800 text-white" : "bg-bg-lavender/90 backdrop-blur border-e border-brand-200/70",
          )}
        >
          <div className="decor pointer-events-none absolute inset-0" aria-hidden="true">
            {dark ? <div className="absolute inset-0 bg-doodles-light" /> : <div className="absolute inset-0 bg-doodles opacity-60" />}
            <Hills
              colors={dark ? ["#5A35AE", "#6941C6", "#7B56D6"] : ["#DCCFFF", "#C3ECD9", "#FFE3D6"]}
              className="h-24 opacity-90"
            />
          </div>
          <div className="relative p-5">
            <Brand role={role} onDark={dark} />
          </div>
          <nav className="relative flex-1 px-4 overflow-y-auto" aria-label={t("common.mainNav")}>
            <NavList items={nav} role={role} onDark={dark} />
          </nav>
          <div className={cn("relative m-4 p-3.5 rounded-2xl flex items-center gap-3 shadow-soft", dark ? "bg-white/10 border border-white/15" : "bg-white/90")}>
            <span
              className={cn("grid place-items-center w-10 h-10 rounded-full font-bold text-sm shrink-0", dark ? "bg-sun-300 text-ink" : "bg-peach-300 text-ink")}
              aria-hidden="true"
            >
              {initials}
            </span>
            <span className="min-w-0 flex-1">
              <span className={cn("block text-sm font-bold truncate", dark ? "text-white" : "text-ink")} dir="auto">
                {user.display_name}
              </span>
              {user.email && (
                <bdi className={cn("block text-xs truncate", dark ? "text-white/75" : "text-ink-soft")} dir="ltr">
                  {user.email}
                </bdi>
              )}
            </span>
            <button
              type="button"
              onClick={doLogout}
              className={cn("grid place-items-center w-9 h-9 rounded-xl cursor-pointer", dark ? "text-white/80 hover:bg-white/15 hover:text-white" : "text-ink-soft hover:bg-bg-peach hover:text-danger")}
              aria-label={t("common.logout")}
              title={t("common.logout")}
            >
              <LogOut className="h-[18px] w-[18px] rtl-flip" aria-hidden="true" />
            </button>
          </div>
        </aside>

        <div className="flex-1 flex flex-col min-w-0">
          <header className="sticky top-0 z-30 bg-white/55 backdrop-blur-md border-b border-white/70">
            <div className="flex items-center gap-3 px-4 sm:px-6 lg:px-8 h-16">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label={t("common.menuOpen")}
                aria-expanded={mobileOpen}
                className="lg:hidden grid place-items-center w-10 h-10 rounded-xl border border-line bg-white text-ink cursor-pointer"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>
              <div className="lg:hidden min-w-0">
                <span className="text-sm font-extrabold text-ink truncate block">{t("common.appName")}</span>
              </div>
              <div className="flex-1" />
              <LanguageSwitch compact className="hidden sm:inline-flex" />
              <A11yButton onClick={() => setDisplayOpen(true)} />
              <NotificationsMenu />
            </div>
          </header>

          {mobileOpen && (
            <div className="lg:hidden fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-label={t("common.mainNav")} dir={dir}>
              <div className="fixed inset-0 bg-ink/40" onClick={() => setMobileOpen(false)} aria-hidden="true" />
              <div className={cn("relative w-80 max-w-[86vw] h-full p-5 flex flex-col shadow-lift motion-safe:animate-rise", dark ? "bg-brand-800 text-white" : "bg-bg-lavender")}>
                <div className="flex items-center justify-between pb-4">
                  <Brand role={role} onDark={dark} />
                  <button
                    type="button"
                    onClick={() => setMobileOpen(false)}
                    aria-label={t("common.menuClose")}
                    className={cn("grid place-items-center w-10 h-10 rounded-xl cursor-pointer", dark ? "hover:bg-white/15" : "hover:bg-white")}
                  >
                    <X className="h-5 w-5" aria-hidden="true" />
                  </button>
                </div>
                <nav className="flex-1 overflow-y-auto" aria-label={t("common.mainNav")}>
                  <NavList items={nav} role={role} onNavigate={() => setMobileOpen(false)} onDark={dark} />
                </nav>
                <div className={cn("pt-4 space-y-3 border-t", dark ? "border-white/15" : "border-brand-200")}>
                  <LanguageSwitch />
                  <button
                    type="button"
                    onClick={doLogout}
                    className={cn(
                      "w-full flex items-center justify-center gap-2 rounded-2xl border px-4 py-2.5 text-sm font-semibold cursor-pointer",
                      dark ? "border-white/25 text-white hover:bg-white/10" : "border-brand-200 bg-white text-ink hover:bg-bg-peach",
                    )}
                  >
                    <LogOut className="h-4 w-4 rtl-flip" aria-hidden="true" /> {t("common.logout")}
                  </button>
                </div>
              </div>
            </div>
          )}

          <main id="main" className="flex-1 px-4 sm:px-6 lg:px-10 py-6 lg:py-8 max-w-7xl w-full mx-auto">
            {children}
          </main>
        </div>
      </div>
      <DisplaySettingsPanel open={displayOpen} onClose={() => setDisplayOpen(false)} />
    </div>
  );
}
