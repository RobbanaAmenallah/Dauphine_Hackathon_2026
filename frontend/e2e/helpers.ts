import { expect, type APIRequestContext, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

export const API = process.env.E2E_API_URL || "http://127.0.0.1:8001";
export const SHOTS = path.resolve(__dirname, "../../docs/screenshots");

export const TEACHER = "enseignante@demo.edu.tn";
export const PARENT_LINA = "parent.lina@demo.edu.tn";
export const LINA_ID = "33333333-3333-4333-8333-333333333331";

type Dict = Record<string, unknown>;
const cache: Record<string, Dict> = {};
/** Reads a dictionary value, e.g. L("ar", "common.nav.dashboard"). */
export function L(locale: "fr" | "ar", key: string): string {
  const [ns, ...rest] = key.split(".");
  const file = `${locale}/${ns}`;
  cache[file] ??= JSON.parse(fs.readFileSync(path.resolve(__dirname, `../locales/${file}.json`), "utf-8"));
  let cur: unknown = cache[file];
  for (const k of rest) cur = (cur as Dict)?.[k];
  if (typeof cur !== "string") throw new Error(`missing key ${locale}:${key}`);
  return cur;
}

export async function setLocale(page: Page, locale: "fr" | "ar") {
  const url = new URL(page.url().startsWith("http") ? page.url() : (process.env.E2E_BASE_URL || "http://127.0.0.1:3100"));
  await page.context().addCookies([{ name: "edu_locale", value: locale, domain: url.hostname, path: "/" }]);
}

/** Signs in through the real login page (quick demo button) so the auth flow itself is exercised. */
export async function loginAs(page: Page, email: string, locale: "fr" | "ar") {
  await page.goto("/auth/login");
  await setLocale(page, locale);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", locale);
  await page.getByLabel(L(locale, "auth.email")).fill(email);
  await page.getByLabel(L(locale, "auth.password"), { exact: true }).fill("DemoPassword2026!");
  await page.getByRole("button", { name: L(locale, "auth.loginCta"), exact: true }).click();
  await page.waitForURL(/\/(parent|teacher)/);
}

export function token(email: string) {
  const ids: Record<string, string> = {
    [TEACHER]: "11111111-1111-4111-8111-111111111111",
    [PARENT_LINA]: "22222222-2222-4222-8222-222222222221",
  };
  return `dev:${ids[email]}`;
}

export async function api<T = unknown>(request: APIRequestContext, method: "GET" | "POST", url: string, email: string, body?: unknown, lang = "fr"): Promise<T> {
  const res = await request.fetch(`${API}${url}`, {
    method,
    headers: { Authorization: `Bearer ${token(email)}`, "Accept-Language": lang, "Content-Type": "application/json" },
    data: body === undefined ? undefined : JSON.stringify(body),
  });
  expect(res.ok(), `${method} ${url} -> ${res.status()} ${await res.text().catch(() => "")}`).toBeTruthy();
  const ct = res.headers()["content-type"] || "";
  return (ct.includes("json") ? await res.json() : await res.text()) as T;
}

export async function shot(page: Page, name: string, fullPage = true) {
  fs.mkdirSync(SHOTS, { recursive: true });
  // Never wait for full network idle (polling keeps requests open).
  await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => undefined);
  await page.evaluate(() => document.fonts.ready);
  // Screenshots are documentation, not assertions: a file locked by a sync client (OneDrive)
  // must not fail the test. Capture in memory, then retry the write a few times.
  const png = await page.screenshot({ fullPage });
  for (let i = 0; i < 4; i++) {
    try {
      fs.writeFileSync(path.join(SHOTS, `${name}.png`), png);
      return;
    } catch {
      await page.waitForTimeout(500);
    }
  }
  console.warn(`[shot] could not write ${name}.png (file locked); test continues.`);
}

/** Asserts there is no untranslated marker and no raw i18n key on screen. */
export async function expectNoMissingKeys(page: Page) {
  const text = await page.locator("body").innerText();
  expect(text, "a translation key is missing").not.toContain("⟦");
}

/** Opens a supervised child page (game / homework) inside the parent's session. */
export async function openChildPage(page: Page, url: string): Promise<boolean> {
  await page.goto(url);
  return true;
}
