// Visual review helper: captures the redesigned screens in FR / AR at several widths.
// Usage: node scripts/design-shots.mjs [baseUrl] [outDir] [filter]
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const BASE = process.argv[2] || "http://localhost:3100";
const OUT = process.argv[3] || "../docs/screenshots/design";
const FILTER = process.argv[4] || "";
const PARENT = "dev:22222222-2222-4222-8222-222222222221";
const TEACHER = "dev:11111111-1111-4111-8111-111111111111";
const CHILD = "33333333-3333-4333-8333-333333333331";

const screens = [
  { id: "landing", url: "/", full: true },
  { id: "login", url: "/auth/login" },
  { id: "register-parent", url: "/auth/register?role=parent" },
  { id: "register-teacher", url: "/auth/register?role=teacher" },
  { id: "parent", url: "/parent", token: PARENT, full: true },
  { id: "parent-child", url: `/parent/children/${CHILD}`, token: PARENT, full: true },
  { id: "parent-homework", url: "/parent/homework", token: PARENT },
  { id: "library", url: "/parent/library", token: PARENT, full: true },
  { id: "teacher", url: "/teacher", token: TEACHER, full: true },
  { id: "teacher-classes", url: "/teacher/classes", token: TEACHER },
  { id: "teacher-new", url: "/teacher/assignments/new", token: TEACHER },
  { id: "compare", url: "/teacher/assignments/77777777-7777-4777-8777-777777777771", token: TEACHER, full: true },
  { id: "parent-homework-detail", url: "/parent/homework", token: PARENT, act: async (p) => { await p.getByRole("link").filter({ hasText: /Commencer|Voir|عرض|ابدأ/ }).first().click({ timeout: 3000 }).catch(() => {}); } },
  { id: "game-welcome", url: `/child/assessment/${CHILD}`, token: PARENT },
  { id: "game-map", url: `/child/assessment/${CHILD}`, token: PARENT, act: async (p) => { await clickText(p, START); } },
  { id: "game-mission", url: `/child/assessment/${CHILD}`, token: PARENT, act: async (p) => { await clickText(p, START); await clickText(p, OPEN); } },
  { id: "game-feedback", url: `/child/assessment/${CHILD}`, token: PARENT, act: async (p) => {
      await clickText(p, START); await clickText(p, OPEN);
      await clickText(p, /^\s*(Passer|تجاوز)/); await p.waitForTimeout(800);
    } },
];
const START = /C'est parti|هيّا بنا/;
const OPEN = /Explorer|استكشاف/;
async function clickText(p, re) {
  await p.getByRole("button", { name: re }).first().click({ timeout: 8000 });
  await p.waitForTimeout(1200);
}

const widths = (process.env.WIDTHS || "1440,390").split(",").map(Number);
const locales = (process.env.LOCALES || "fr,ar").split(",");

fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
for (const locale of locales) {
  for (const w of widths) {
    for (const s of screens) {
      if (FILTER && !s.id.includes(FILTER)) continue;
      const ctx = await browser.newContext({ viewport: { width: w, height: w < 500 ? 844 : 900 }, deviceScaleFactor: 1 });
      await ctx.addCookies([{ name: "edu_locale", value: locale, url: BASE }]);
      await ctx.addInitScript(([tok, loc]) => {
        if (tok) localStorage.setItem("edu_access_token", tok);
        localStorage.setItem("edu_locale", loc);
      }, [s.token || "", locale]);
      const page = await ctx.newPage();
      await page.goto(BASE + s.url, { waitUntil: "domcontentloaded" });
      await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
      await page.waitForTimeout(1200);
      if (s.act) await s.act(page).catch((e) => console.log("act failed", s.id, e.message));
      const file = path.join(OUT, `${s.id}-${locale}-${w}.png`);
      await page.screenshot({ path: file, fullPage: !!s.full });
      console.log("shot", file, page.url());
      await ctx.close();
    }
  }
}
await browser.close();
