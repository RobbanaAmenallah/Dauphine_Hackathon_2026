"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  BookOpen,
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
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { apiFetch } from "@/lib/api";
import { Owl } from "./illustrations";
import { A11yButton, DemoModeBanner, DisplaySettingsPanel, LanguageSwitch, cn } from "./ui";

interface NavItem {
  href: string;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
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
  { href: "/parent", labelKey: "common.nav.overview", icon: Home },
  { href: "/parent/children", labelKey: "common.nav.children", icon: Users },
  { href: "/parent/homework", labelKey: "common.nav.homework", icon: FileText },
  { href: "/parent/library", labelKey: "common.nav.library", icon: BookOpen },
  { href: "/parent/progress", labelKey: "common.nav.progress", icon: BarChart3 },
  { href: "/parent/messages", labelKey: "common.nav.messages", icon: MessageSquare },
  { href: "/parent/settings", labelKey: "common.nav.settings", icon: Settings },
];

const TEACHER_NAV: NavItem[] = [
  { href: "/teacher", labelKey: "common.nav.dashboard", icon: Home },
  { href: "/teacher/classes", labelKey: "common.nav.classes", icon: GraduationCap },
  { href: "/teacher/students", labelKey: "common.nav.students", icon: Users },
  { href: "/teacher/assignments", labelKey: "common.nav.homework", icon: FileText },
  { href: "/teacher/resources", labelKey: "common.nav.library", icon: BookOpen },
  { href: "/teacher/messages", labelKey: "common.nav.messages", icon: MessageSquare },
  { href: "/teacher/settings", labelKey: "common.nav.settings", icon: Settings },
];

function Brand({ role }: { role: "parent" | "teacher" }) {
  const { t } = useI18n();
  return (
    <Link href={`/${role}`} className="flex items-center gap-3 rounded-2xl focus-visible:outline-offset-4">
      <span className="grid place-items-center w-11 h-11 rounded-2xl bg-brand-50 shadow-soft">
        <Owl size={36} mood="welcome" />
      </span>
      <span className="min-w-0">
        <span className="block text-[0.95rem] font-extrabold text-ink truncate">{t("common.appName")}</span>
        <span className="block text-xs text-ink-soft">{t(role === "parent" ? "common.parentSpace" : "common.teacherSpace")}</span>
      </span>
    </Link>
  );
}

function NavList({ items, role, onNavigate }: { items: NavItem[]; role: string; onNavigate?: () => void }) {
  const { t } = useI18n();
  const pathname = usePathname();
  return (
    <ul className="space-y-1">
      {items.map((item) => {
        const active = item.href === `/${role}` ? pathname === item.href : pathname.startsWith(item.href);
        const Icon = item.icon;
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-[0.95rem] font-semibold transition-colors",
                active ? "bg-brand-600 text-white shadow-soft" : "text-ink-soft hover:bg-brand-50 hover:text-ink",
              )}
            >
              <span
                className={cn(
                  "grid place-items-center w-8 h-8 rounded-xl shrink-0 transition-colors",
                  active ? "bg-white/20" : "bg-surface group-hover:bg-white",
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

export function WorkspaceShell({ role, children }: { role: "parent" | "teacher"; children: React.ReactNode }) {
  const { user, loading, logout, health } = useAuth();
  const { t, dir } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [displayOpen, setDisplayOpen] = useState(false);

  useEffect(() => {
    if (!loading) {
      if (!user) router.replace("/auth/login");
      else if (user.role !== role) router.replace(user.role === "teacher" ? "/teacher" : "/parent");
    }
  }, [loading, user, role, router]);

  useEffect(() => setMobileOpen(false), [pathname]);

  const nav = role === "parent" ? PARENT_NAV : TEACHER_NAV;

  const doLogout = async () => {
    await logout();
    router.push("/");
  };

  if (loading || !user || user.role !== role) {
    return (
      <div className="min-h-screen grid place-items-center bg-cream" role="status" aria-live="polite">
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
    <div className="min-h-screen flex flex-col bg-cream">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-[100] focus:bg-white focus:px-4 focus:py-2 focus:rounded-xl focus:shadow-lift"
      >
        {t("common.skipToContent")}
      </a>
      <DemoModeBanner mode={health?.ai?.mode} storage={health?.storage} />
      <div className="flex flex-1 min-h-0">
        {/* Sidebar: sits on the inline-start side, i.e. on the right in Arabic */}
        <aside className="hidden lg:flex lg:flex-col lg:w-72 shrink-0 bg-white border-e border-line sticky top-0 h-screen">
          <div className="p-5">
            <Brand role={role} />
          </div>
          <nav className="flex-1 px-4 overflow-y-auto" aria-label={t("common.mainNav")}>
            <NavList items={nav} role={role} />
          </nav>
          <div className="m-4 p-4 rounded-2xl bg-surface flex items-center gap-3">
            <span className="grid place-items-center w-10 h-10 rounded-full bg-brand-100 text-brand-800 font-bold text-sm shrink-0" aria-hidden="true">
              {initials}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-ink truncate" dir="auto">
                {user.display_name}
              </span>
              {user.email && (
                <bdi className="block text-xs text-ink-soft truncate" dir="ltr">
                  {user.email}
                </bdi>
              )}
            </span>
            <button
              type="button"
              onClick={doLogout}
              className="grid place-items-center w-9 h-9 rounded-xl text-ink-soft hover:bg-white hover:text-danger cursor-pointer"
              aria-label={t("common.logout")}
              title={t("common.logout")}
            >
              <LogOut className="h-[18px] w-[18px] rtl-flip" aria-hidden="true" />
            </button>
          </div>
        </aside>

        <div className="flex-1 flex flex-col min-w-0">
          <header className="sticky top-0 z-30 bg-cream/90 backdrop-blur border-b border-line">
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
              <div className="relative w-80 max-w-[86vw] bg-white h-full p-5 flex flex-col shadow-lift motion-safe:animate-rise">
                <div className="flex items-center justify-between pb-4">
                  <Brand role={role} />
                  <button
                    type="button"
                    onClick={() => setMobileOpen(false)}
                    aria-label={t("common.menuClose")}
                    className="grid place-items-center w-10 h-10 rounded-xl hover:bg-brand-50 cursor-pointer"
                  >
                    <X className="h-5 w-5" aria-hidden="true" />
                  </button>
                </div>
                <nav className="flex-1 overflow-y-auto" aria-label={t("common.mainNav")}>
                  <NavList items={nav} role={role} onNavigate={() => setMobileOpen(false)} />
                </nav>
                <div className="pt-4 space-y-3 border-t border-line">
                  <LanguageSwitch />
                  <button
                    type="button"
                    onClick={doLogout}
                    className="w-full flex items-center justify-center gap-2 rounded-2xl border border-line px-4 py-2.5 text-sm font-semibold text-ink hover:bg-brand-50 cursor-pointer"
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
