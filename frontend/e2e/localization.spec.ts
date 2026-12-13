import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { API, L, LINA_ID, PARENT_LINA, TEACHER, api, expectNoMissingKeys, loginAs, setLocale, shot } from "./helpers";

test.describe("Localization scenarios", () => {
  test("1 — switching to Arabic sets lang/dir and translates the interface", async ({ page }) => {
    await page.goto("/");
    await setLocale(page, "fr");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(page.getByRole("link", { name: L("fr", "landing.ctaParent") }).first()).toBeVisible();
    await shot(page, "01-landing-fr");

    await page.getByTestId("language-switch").first().getByRole("button", { name: "العربية" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("link", { name: L("ar", "landing.ctaParent") }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: L("ar", "landing.ctaTeacher") }).first()).toBeVisible();
    await expectNoMissingKeys(page);
    await shot(page, "02-landing-ar");
  });

  test("2 — the Arabic choice survives a refresh with no French flash", async ({ page }) => {
    await page.goto("/");
    await setLocale(page, "ar");
    // The server renders the document in Arabic directly (cookie read server-side): check the raw HTML.
    const res = await page.request.get("/");
    const html = await res.text();
    expect(html).toMatch(/<html[^>]*lang="ar"[^>]*dir="rtl"|<html[^>]*dir="rtl"[^>]*lang="ar"/);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await page.goto("/auth/login");
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.getByRole("button", { name: L("ar", "auth.loginCta"), exact: true })).toBeVisible();
    await shot(page, "03-login-ar");
  });

  test("3 — parent routes in Arabic: sidebar on the right, Arabic labels, no missing key", async ({ page }) => {
    await loginAs(page, PARENT_LINA, "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    const nav = page.getByRole("navigation").first();
    await expect(nav.getByRole("link", { name: L("ar", "common.nav.overview") })).toBeVisible();
    await expect(nav.getByRole("link", { name: L("ar", "common.nav.library") })).toBeVisible();
    const box = await nav.boundingBox();
    expect(box && box.x > 1440 / 2, "sidebar should sit on the right in RTL").toBeTruthy();
    await expect(page.getByText(L("ar", "parent.greetingSub"))).toBeVisible();
    await expectNoMissingKeys(page);
    await shot(page, "06-parent-dashboard-ar");
    for (const route of ["/parent/children", "/parent/homework", "/parent/library", "/parent/progress", "/parent/messages", "/parent/settings", `/parent/children/${LINA_ID}`]) {
      await page.goto(route);
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => undefined);
      await expectNoMissingKeys(page);
    }
    await page.goto("/parent/library");
    await shot(page, "17-library-ar");
  });

  test("4 — teacher routes in Arabic", async ({ page }) => {
    await loginAs(page, TEACHER, "ar");
    const nav = page.getByRole("navigation").first();
    await expect(nav.getByRole("link", { name: L("ar", "common.nav.classes") })).toBeVisible();
    await expect(nav.getByRole("link", { name: L("ar", "common.nav.homework") })).toBeVisible();
    await expectNoMissingKeys(page);
    await shot(page, "08-teacher-dashboard-ar");
    for (const route of ["/teacher/classes", "/teacher/students", "/teacher/assignments", "/teacher/assignments/new", "/teacher/resources", "/teacher/messages", "/teacher/settings"]) {
      await page.goto(route);
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => undefined);
      await expectNoMissingKeys(page);
    }
  });

  test("5 — switching back to French restores LTR everywhere", async ({ page }) => {
    await loginAs(page, TEACHER, "ar");
    await page.getByTestId("language-switch").first().getByRole("button", { name: "FR" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(page.getByRole("navigation").first().getByRole("link", { name: L("fr", "common.nav.classes") })).toBeVisible();
    const box = await page.getByRole("navigation").first().boundingBox();
    expect(box && box.x < 1440 / 2, "sidebar should sit on the left in LTR").toBeTruthy();
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expectNoMissingKeys(page);
    await shot(page, "07-teacher-dashboard-fr");
  });

  test("6 — Arabic content generation keeps the teacher original and the verified answer", async ({ request }) => {
    const rooms = await api<{ id: string }[]>(request, "GET", "/api/classrooms", TEACHER);
    const created = await request.fetch(`${API}/api/assignments`, {
      method: "POST",
      headers: { Authorization: "Bearer dev:11111111-1111-4111-8111-111111111111", "Accept-Language": "ar" },
      multipart: { classroom_id: rooms[0].id, title: "Fractions — e2e AR", subject: "Mathématiques", manual_text: "Calcule les trois quarts de 12.", manual_correction: "12 ÷ 4 = 3 ; 3 × 3 = 9" },
    });
    expect(created.ok()).toBeTruthy();
    const a = await created.json();
    await api(request, "POST", `/api/assignments/${a.id}/extract`, TEACHER);
    await api(request, "POST", `/api/assignments/${a.id}/verify`, TEACHER, {
      title: "Fractions — e2e AR",
      items: [{ question: "Calcule les trois quarts de 12.", expected_answer: "9", correction_explanation: "12 ÷ 4 = 3 ; 3 × 3 = 9", concept_id: "fraction_of_quantity", learning_objective: "Calculer la fraction d'une quantité.", difficulty: 2 }],
    });
    await api(request, "POST", `/api/assignments/${a.id}/generate`, TEACHER, { child_ids: [LINA_ID], target_language: "ar" }, "ar");
    const detail = await api<{ assignment: { title: string }; items: { question: string }[]; variants: { id: string; content: { language: string; instruction: string; expected_answer: string } }[] }>(request, "GET", `/api/assignments/${a.id}`, TEACHER);
    expect(detail.assignment.title).toBe("Fractions — e2e AR");
    expect(detail.items[0].question).toBe("Calcule les trois quarts de 12.");
    const v = detail.variants[0];
    expect(v.content.language).toBe("ar");
    expect(v.content.instruction).toMatch(/[؀-ۿ]/);
    expect(v.content.expected_answer).toContain("9");
    test.info().annotations.push({ type: "variant", description: v.id });
    process.env.E2E_AR_VARIANT = v.id;
  });

  test("7 — Arabic PDF: RTL document, embedded Arabic font, worksheet without answers", async ({ request }) => {
    const variants = await api<{ id: string; content: { language: string } }[]>(request, "GET", `/api/variants?child_id=${LINA_ID}`, TEACHER).catch(() => []);
    let id = process.env.E2E_AR_VARIANT || variants.find((v) => v.content?.language === "ar")?.id;
    if (!id) {
      const list = await api<{ variants: { id: string; content: { language: string } }[] }[]>(request, "GET", "/api/assignments", TEACHER);
      id = list.flatMap((x) => x.variants || []).find((v) => v.content?.language === "ar")?.id;
    }
    expect(id, "an Arabic variant must exist (scenario 6)").toBeTruthy();
    const html = await api<string>(request, "GET", `/api/variants/${id}/print?kind=worksheet`, TEACHER, undefined, "ar");
    expect(html).toContain('lang="ar"');
    expect(html).toContain('dir="rtl"');
    expect(html).toContain("Tajawal");
    expect(html).toMatch(/<bdi dir="ltr" class="math">/);
    expect(html).not.toContain("pdf.expected");
    const res = await request.get(`${API}/api/variants/${id}/pdf?kind=worksheet`, { headers: { Authorization: "Bearer dev:11111111-1111-4111-8111-111111111111" } });
    expect(res.ok()).toBeTruthy();
    const buf = await res.body();
    expect(buf.subarray(0, 4).toString()).toBe("%PDF");
    expect(buf.length).toBeGreaterThan(10_000);
    const corr = await request.get(`${API}/api/variants/${id}/pdf?kind=correction`, { headers: { Authorization: "Bearer dev:11111111-1111-4111-8111-111111111111" } });
    expect(corr.ok()).toBeTruthy();
  });

  test("8 — validation errors are shown in Arabic", async ({ page }) => {
    await page.goto("/auth/login");
    await setLocale(page, "ar");
    await page.reload();
    await page.getByRole("button", { name: L("ar", "auth.loginCta"), exact: true }).click();
    await expect(page.getByText(L("ar", "errors.required")).first()).toBeVisible();
    await page.getByLabel(L("ar", "auth.email")).fill("pas-un-email");
    await page.getByRole("button", { name: L("ar", "auth.loginCta"), exact: true }).click();
    await expect(page.getByText(L("ar", "errors.emailInvalid"))).toBeVisible();
    // Backend error code translated by the frontend
    await page.getByLabel(L("ar", "auth.email")).fill("inconnu@exemple.tn");
    await page.getByLabel(L("ar", "auth.password"), { exact: true }).fill("DemoPassword2026!");
    await page.getByRole("button", { name: L("ar", "auth.loginCta"), exact: true }).click();
    await expect(page.getByText(L("ar", "errors.invalid_credentials"))).toBeVisible();
    await shot(page, "04-login-errors-ar", false);
  });

  test("9 — dictionary parity and key coverage", () => {
    const out = execFileSync(process.execPath, [path.resolve(__dirname, "../scripts/check-i18n.mjs")], { encoding: "utf-8" });
    expect(out).toContain("i18n check passed");
  });
});
