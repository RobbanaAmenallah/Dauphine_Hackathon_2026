# Localization, RTL and UX redesign — report

This report covers the work on the existing platform: full French/Arabic localization (Modern Standard Arabic, RTL), Arabic PDF worksheets, the redesigned parent, teacher and child experiences, and the checks that were actually run. Business logic, APIs, data access, authentication and access control were kept. No Bayesian or deep knowledge tracing, no reinforcement learning, no mastery percentages and no diagnosis were added.

## 1. Problems found and root causes

| Problem | Root cause |
|---|---|
| The language switch did not translate most screens | Most labels were French string literals in JSX. Only a few keys went through `t()`. |
| Arabic was incomplete, and missing keys fell back silently to French | There was no dictionary-parity check and no visible marker for a missing key. |
| No real RTL | `<html>` had no `lang`/`dir` derived from the locale. Physical CSS (`left`/`right`, `ml-`/`mr-`) and LTR-only icons were used. |
| French flash on refresh in Arabic | The locale was only known on the client, after hydration. |
| Server texts (feedback, summaries, validation checks, errors) were always in French | The backend ignored the language, and the frontend showed `detail.message` as-is. |
| Interface language and content language were mixed | Generation had no target language, and caches did not include the language. |
| PDFs were French-only, with broken Arabic shaping and bidi | There was no Arabic font, no `dir`, and no isolation of math runs. |

## 2. Translation architecture

- **Dictionaries:** `frontend/locales/{fr,ar}/<namespace>.json` (23 namespaces, 840 keys per language), indexed by the generated `frontend/locales/index.ts`.
- **Locale storage:** the `edu_locale` cookie (and `localStorage`). The root layout reads the cookie on the server and renders `<html lang dir>` directly, so there is no flash. The choice is also synced to the user profile (`PATCH /api/me {locale}`) at login and registration, so it persists across refreshes, navigation and logins.
- **`t(key, params)`:** `{param}` interpolation and ICU plural categories through `Intl.PluralRules` (Arabic `zero/one/two/few/many/other`). A missing key renders `⟦key⟧` and logs an error in development, so it is never a silent French fallback.
- **Locale-aware formatting:** `formatDate` and `formatNumber` use `Intl` with the active locale.
- **Error codes:** the backend returns `{code, message}`. `useErrorText()` maps `code` to `errors.<code>`, so validation and API errors appear in the interface language.
- **Language header:** every API call sends `Accept-Language`. The backend (`app/i18n.py`, `tr()`) uses it for feedback, summaries, check messages and PDF labels.
- **Content language vs interface language:** generation, regeneration, resource adaptation and attempts accept `target_language`. Variants store `language`, the cache keys include it, and teacher originals are never overwritten or translated. Recommendations keep their `language` and are labelled when it differs from the interface language. Messages are shown as written (`dir="auto"`), without translation.
- **Bidi:** numbers, fractions, codes and e-mails are isolated with `<bdi dir="ltr">` (`MathText`, `ForeignText`). The layout uses logical properties (`ms-/me-/ps-/pe-/start/end`), and directional icons use `.rtl-flip`. Charts use a reversed X axis and a right-hand Y axis in RTL. The fraction bar follows the content direction, so parts are counted from the right in Arabic.
- **Automated check:** `npm run i18n:check` (`scripts/check-i18n.mjs`) verifies:
  - FR/AR key parity (plural-aware);
  - no empty value;
  - Arabic values are not copies of the French;
  - every static `t("…")`/`labelKey` key exists;
  - no hardcoded French text in JSX or in `placeholder`/`aria-label`/`title`/`alt` attributes.

## 3. Arabic PDF

- `backend/app/services/pdf_service.py` embeds Tajawal and Plus Jakarta Sans as base64 `@font-face` and sets `lang`/`dir` from the exercise language. It wraps math expressions in `<bdi dir="ltr" class="math">`, mirrors the fraction bars and object groups for Arabic, and adds a localized footer ("صفحة X من Y").
- There are two separate documents:
  - the **student worksheet**: no answer, with answer boxes and lines;
  - the **adult correction**: expected answer, explanation and adaptation rationale, with an adult-only warning.
- Samples are in `docs/samples/` (worksheet and correction × FR/AR × two representations). Inspected renders are `docs/screenshots/pdf-{worksheet,correction}-{fr,ar}.png`.

## 4. UX/UI changes

- **Design tokens** (Tailwind v4 `@theme`): purple, mint, sun, sky and peach scales, plus ink, surface and line tokens.
- **Typography:** Tajawal for Arabic, Plus Jakarta Sans for Latin.
- **Illustrations:** original SVG illustrations, islands, and an owl guide with six moods.
- **Landing:** the requested FR/AR headlines and the « Je suis parent / أنا وليّ » and « Je suis enseignant / أنا معلّم » CTAs. It also has a before/after example, the adaptive loop, the no-device-for-the-child section, a roles section and trust cards. It contains no invented partners, testimonials or statistics.
- **Parent area:**
  - onboarding wizard with stable ids;
  - dashboard (« Chaque petit progrès compte. » / « كلّ خطوة صغيرة نحو التقدّم لها قيمة. »), with to-do homework, the next step, a timeline without scores, and home ideas;
  - child profile with invitation codes;
  - homework detail showing the loop, print preview and the confirmation form;
  - library, messages, progress (chart plus a table alternative) and settings.
- **Teacher area:**
  - dashboard with KPIs and a to-review list;
  - classes (create, redeem a code, remove with confirmation) and student follow-up (accept or reject suggestions, observations);
  - homework table with search and filters;
  - **5-step upload** with real stage messages (« Analyse du document… » / « جارٍ تحليل المستند… »);
  - **original vs adapted comparison**: split view on desktop, tabs on mobile. Edit, regenerate (representation and content language), approve, A4 preview, PDF and publish all call the real endpoints.
- **Child adventure:**
  - islands map and welcome « Bonjour ! Prêt pour une petite aventure ? » / « مرحبًا! هل أنت مستعدّ لمغامرة صغيرة؟ »;
  - mission with audio, help, "not clear" and skip; pause; retry after an incorrect answer;
  - the requested positive feedback messages;
  - no timer and no ranking;
  - a hand-back screen to the parent, then an adult summary.
  - Responses still record the item, representation, answer, correctness, help, replays, attempts and time.
- **Adaptive loop** visual (تمرين ← إجابة ← ملاحظة ← قرار التكييف ← طريقة عرض جديدة ← تمرين جديد), on the landing page, the dashboards and the homework pages.
- **States and labels:** loading (skeletons and owl), empty and error (retry) states everywhere. AI and demo content is labelled (`ProvenanceBadge`, demo banner).

## 5. Accessibility

- A skip link and `#main` landmark; `aria-current` in the navigation; labelled form fields with `role="alert"` errors; and `aria-live` for progress, stage and feedback messages.
- Choices use radio semantics and progress uses `role=progressbar`. Charts have text alternatives. The minimum touch target is 44 px (60–72 px in the child area).
- A display settings panel (text size, contrast, spacing, reduced motion, reduced distractions, audio and transcript) persists per device. A separate child accessibility panel is saved to the child profile.
- **Not done:** no automated axe audit and no screen-reader pass were run. WCAG 2.2 AA compliance is therefore a design target, not a verified result.

## 6. Checks actually run (final run)

| Check | Result |
|---|---|
| `pytest` (backend) | **11 passed** (6 existing + 5 new in `tests/test_i18n.py`) |
| `npm run i18n:check` | **passed**: 840 FR / 840 AR keys, 696 static usages verified |
| `npm run typecheck` | **0 errors** |
| `npm run lint` | **0 errors, 18 warnings**: all are `react-hooks/set-state-in-effect`, which `eslint.config.mjs` lowers from error to warning (load-on-mount pattern, explained in the config) |
| `next build` | **success**, 27 routes |
| Playwright e2e (`npm run test:e2e`) | **17 passed**: localization scenarios 1–9 plus the regression workflow ×2 (FR, AR) |

The e2e regression covers, in each language:
- teacher upload → review → generate (content language) → compare → approve → publish;
- child adventure through all islands → feedback text checked against the dictionary → hand-back → adult summary, checked to contain no percentage and no diagnosis wording;
- supervised homework → parent confirmation → "result saved";
- no horizontal scroll at 360 px.

## 7. Screenshots (`docs/screenshots/`)

| # | File |
|---|---|
| Landing FR / AR | `01-landing-fr.png`, `02-landing-ar.png` |
| Login AR, Arabic validation errors | `03-login-ar.png`, `04-login-errors-ar.png` |
| Parent dashboard FR / AR | `05-parent-dashboard-fr.png`, `05-parent-dashboard-ar.png`, `06-parent-dashboard-ar.png` |
| Parent onboarding FR / AR | `05b-onboarding-fr.png`, `05b-onboarding-ar.png` |
| Teacher dashboard FR / AR | `07-teacher-dashboard-fr.png`, `08-teacher-dashboard-ar.png` |
| Game welcome, map, mission FR / AR | `09-game-welcome-*.png`, `10-game-map-*.png`, `10b-game-mission-*.png` |
| Homework upload FR / AR | `11-upload-*.png` |
| Original vs adapted comparison FR / AR, mobile AR | `12-comparison-*.png`, `21-mobile-comparison-ar.png` |
| Game feedback, completion (hand-back) FR / AR | `13-game-feedback-*.png`, `14-game-completion-*.png` |
| Adaptive feedback after parent confirmation FR / AR | `15-adaptive-feedback-*.png` |
| Adult summary FR / AR | `16-adult-summary-*.png` |
| Library AR | `17-library-ar.png` |
| Child supervised homework FR / AR | `18-child-homework-*.png` |
| Mobile 360 px landing and parent FR / AR | `22-mobile-landing-*.png`, `23-mobile-parent-*.png` |
| Worksheets and corrections FR / AR | `pdf-worksheet-*.png`, `pdf-correction-*.png` |

The screenshots were taken against the dev server, so the Next.js dev indicator ("N" badge) is visible in the bottom corner. Full-page captures show the sticky top bar at the scroll position where it was captured.

## 8. Known limitations

- **AI:** only the demo AI fixtures (`AI_MODE=demo`) were exercised. Arabic adapted content comes from demo templates, and live-AI Arabic output was not tested.
- **Database:** all tests use the in-memory development store. The Supabase path was not run.
- **Notifications and messages:** notifications are stored in the recipient's locale when they are created. Messages are never machine-translated (there is no translation service).
- **Demo extraction:** it returns a French learning objective, even when the teacher writes the statement in Arabic. The value stays editable in the review step.
- **Child game e2e:** count/tap missions were exercised through help + skip, not by selecting objects.
- **Not done:** no automated accessibility audit, and no explicit 1920 px pass (1440, 390 and 360 px were captured).
- **Not captured:** a French login screen and a French library screenshot.
