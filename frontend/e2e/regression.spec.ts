import { test, expect } from "@playwright/test";
import { L, LINA_ID, PARENT_LINA, TEACHER, api, expectNoMissingKeys, loginAs, openChildPage, shot } from "./helpers";

/**
 * Full workflow regression, run once in French and once in Arabic:
 * teacher upload → review → generate → compare → approve → publish,
 * child adventure (islands, feedback, hand-back) → adult summary,
 * supervised homework on the parent's device → parent confirmation → next adapted activity.
 */
for (const loc of ["fr", "ar"] as const) {
  test.describe.serial(`Regression workflow (${loc})`, () => {
    const title = `Trois quarts — ${loc} ${Date.now()}`;
    let assignmentId = "";
    let linaVariant = "";

    test(`teacher creates, compares and publishes an adapted homework (${loc})`, async ({ page, request }) => {
      await loginAs(page, TEACHER, loc);
      await expectNoMissingKeys(page);
      await page.goto("/teacher/assignments/new");
      await expect(page.getByRole("heading", { name: L(loc, "assign.newTitle") })).toBeVisible();
      await page.getByLabel(L(loc, "assign.title")).fill(title);
      await shot(page, `11-upload-${loc}`);
      await page.getByRole("button", { name: L(loc, "assign.uploadCta") }).click();

      await expect(page.getByRole("heading", { name: L(loc, "assign.reviewTitle") })).toBeVisible();
      await page.getByLabel(new RegExp(L(loc, "assign.expectedAnswer"))).first().fill("9");
      await page.getByRole("button", { name: L(loc, "assign.confirmExtraction") }).click();

      await expect(page.getByRole("heading", { name: L(loc, "assign.studentsTitle") })).toBeVisible();
      await page.getByLabel(L(loc, "common.contentLanguage")).selectOption(loc);
      await page.getByRole("button", { name: L(loc, "assign.generateCta") }).click();
      await page.waitForURL((u) => /\/teacher\/assignments\/[^/]+$/.test(u.pathname) && !u.pathname.endsWith("/new"), { timeout: 60_000 });
      assignmentId = page.url().split("/").pop()!;

      await expect(page.getByRole("heading", { name: L(loc, "compare.original") })).toBeVisible();
      await expect(page.getByText(title)).toBeVisible();
      await expectNoMissingKeys(page);
      await shot(page, `12-comparison-${loc}`);

      // Pick Lina's version, approve it, then publish.
      await page.getByRole("tab", { name: /Lina/ }).click();
      await page.getByRole("button", { name: L(loc, "compare.approve") }).click();
      await expect(page.getByRole("button", { name: L(loc, "compare.publish") })).toBeEnabled();
      await page.getByRole("button", { name: L(loc, "compare.publish") }).click();
      await expect(page.getByText(L(loc, "common.status.published")).first()).toBeVisible();

      const detail = await api<{ variants: { id: string; child_id: string; status: string; content: { language: string } }[] }>(request, "GET", `/api/assignments/${assignmentId}`, TEACHER);
      const v = detail.variants.find((x) => x.child_id === LINA_ID)!;
      expect(v.status).toBe("published");
      expect(v.content.language).toBe(loc);
      linaVariant = v.id;

      if (loc === "ar") {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.reload();
        await expect(page.getByRole("tablist", { name: L(loc, "compare.viewAria") })).toBeVisible();
        await shot(page, "21-mobile-comparison-ar");
      }
    });

    test(`child adventure: islands, feedback, hand-back, adult summary (${loc})`, async ({ page }) => {
      await loginAs(page, PARENT_LINA, loc);
      await shot(page, `05-parent-dashboard-${loc}`);
      await page.goto("/parent/onboarding");
      await expectNoMissingKeys(page);
      await shot(page, `05b-onboarding-${loc}`);

      await openChildPage(page, `/child/assessment/${LINA_ID}`);
      await expect(page.getByRole("heading", { name: L(loc, "adventure.handoffTitle").split("{")[0].trim(), exact: false })).toBeVisible();
      await page.getByRole("button", { name: L(loc, "adventure.giveDevice") }).click();
      const letsGo = page.getByRole("button", { name: L(loc, "adventure.letsGo") });
      const nextMission = page.getByRole("button", { name: L(loc, "adventure.nextMission") });
      await expect(letsGo.or(nextMission)).toBeVisible();
      if (await letsGo.isVisible()) {
        await shot(page, `09-game-welcome-${loc}`);
        await letsGo.click();
        // Unscored calibration tutorial
        await page.getByRole("button", { name: L(loc, "adventure.bigStar") }).click();
        await page.getByRole("button", { name: L(loc, "adventure.obj_ball") }).click();
        await page.getByRole("button", { name: L(loc, "adventure.iHear"), exact: true }).click();
        await page.getByRole("button", { name: L(loc, "adventure.continue") }).click();
        await page.getByRole("button", { name: L(loc, "adventure.toTheMap") }).click();
      }
      await expect(page.getByRole("button", { name: L(loc, "adventure.nextMission") })).toBeVisible();
      await shot(page, `10-game-map-${loc}`);
      await page.getByRole("button", { name: L(loc, "adventure.nextMission") }).click();

      let feedbackShot = false;
      for (let i = 0; i < 40; i++) {
        if (await page.getByRole("button", { name: L(loc, "adventure.giveBack") }).isVisible().catch(() => false)) break;
        if (await page.getByRole("button", { name: L(loc, "adventure.resume") }).isVisible().catch(() => false)) {
          await page.getByRole("button", { name: L(loc, "adventure.resume") }).click();
          continue;
        }
        const done = page.getByRole("button", { name: L(loc, "adventure.done") });
        await expect(done).toBeVisible();
        const radios = page.locator("main [role=radiogroup] [role=radio]");
        if (await radios.count()) {
          await radios.first().click();
          if (i === 0) await shot(page, `10b-game-mission-${loc}`);
          await done.click();
        } else {
          // Skipping is never counted as a failure.
          await page.getByRole("button", { name: L(loc, "adventure.skip") }).click();
        }
        const cont = page.getByRole("button", { name: L(loc, "adventure.continue") });
        await expect(cont).toBeVisible();
        if (!feedbackShot) {
          await shot(page, `13-game-feedback-${loc}`);
          feedbackShot = true;
        }
        await cont.click();
      }
      await page.getByRole("button", { name: L(loc, "adventure.giveBack") }).click();
      await shot(page, `14-game-completion-${loc}`);
      await page.getByRole("button", { name: L(loc, "adventure.seeResults") }).click();
      await page.waitForURL(/\/parent\/assessment\/.+\/results/);
      await expect(page.getByRole("heading", { name: L(loc, "results.title").replace("{name}", loc === "ar" ? "\u2068Lina\u2069" : "Lina"), exact: false })).toBeVisible();
      await expectNoMissingKeys(page);
      const body = await page.locator("body").innerText();
      expect(body).not.toMatch(/diagnosti(c|que)\s*:|TDAH|dyslexie\s+confirm/i);
      expect(body).not.toMatch(/\d{1,3}\s?%/); // no scores, no mastery percentages
      await shot(page, `16-adult-summary-${loc}`);
    });

    test(`supervised homework → parent confirmation → next activity (${loc})`, async ({ page }) => {
      expect(linaVariant).toBeTruthy();
      await loginAs(page, PARENT_LINA, loc);
      await openChildPage(page, `/child/homework/${linaVariant}`);
      await expect(page.getByLabel(L(loc, "child.yourAnswer"))).toBeVisible();
      await expect(page.locator(`[lang="${loc}"]`).first()).toBeVisible();
      await shot(page, `18-child-homework-${loc}`);
      await page.getByLabel(L(loc, "child.yourAnswer")).fill("9");
      await page.getByRole("button", { name: L(loc, "child.finishedButton") }).click();
      await page.getByRole("button", { name: L(loc, "child.toParentConfirm") }).click();
      await page.waitForURL(/\/parent\/homework\//);

      await expect(page.getByLabel(L(loc, "homework.childAnswer"))).toHaveValue("9");
      await page.getByLabel(L(loc, "homework.assist_independent")).check();
      await page.getByRole("button", { name: L(loc, "homework.confirm") }).click();
      await expect(page.getByText(L(loc, "homework.resultSaved"))).toBeVisible();
      await expectNoMissingKeys(page);
      await shot(page, `15-adaptive-feedback-${loc}`);
    });

    test(`mobile layouts (${loc})`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 780 });
      await page.goto("/");
      await page.context().addCookies([{ name: "edu_locale", value: loc, domain: new URL(page.url()).hostname, path: "/" }]);
      await page.reload();
      await expect(page.locator("html")).toHaveAttribute("lang", loc);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, "no horizontal scroll at 360px").toBeLessThanOrEqual(1);
      await shot(page, `22-mobile-landing-${loc}`);
      await loginAs(page, PARENT_LINA, loc);
      const overflow2 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow2, "no horizontal scroll at 360px (dashboard)").toBeLessThanOrEqual(1);
      await shot(page, `23-mobile-parent-${loc}`);
    });
  });
}

