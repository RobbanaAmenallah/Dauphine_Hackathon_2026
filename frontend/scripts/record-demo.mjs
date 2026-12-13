// Records the REAL application (no mock) as a 1920x1080 demo with French narration (local TTS: Microsoft Hortense).
// Usage (backend on :8001, frontend on :3100):  node scripts/record-demo.mjs [--fast]
//  --fast : no narration waits, short pauses, used to debug the flow quickly.
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { spawnSync, execFileSync } from "node:child_process";
import os from "node:os";

const BASE = process.env.BASE || "http://localhost:3000";
const FAST = process.argv.includes("--fast");
const WORK = path.join(os.tmpdir(), "demo-rec-" + Date.now());
const FRAMES = path.join(WORK, "frames"), AUDIO = path.join(WORK, "audio");
fs.mkdirSync(FRAMES, { recursive: true }); fs.mkdirSync(AUDIO, { recursive: true });
const OUT = path.resolve("../docs/demo-video");
fs.mkdirSync(OUT, { recursive: true });
const L = (ns) => JSON.parse(fs.readFileSync(path.resolve(`locales/fr/${ns}.json`), "utf-8"));
const adv = L("adventure"), assign = L("assign"), compare = L("compare"), ca = L("childAccount"), cl = L("childLogin"), st = L("studio"), pro = L("pro"), ad = L("adaptive"), bk = L("books");
const failures = [];

// ------------------------------------------------------------------ narration (local TTS)
const events = []; // {t, text, wav, dur}
const fastRanges = []; // [startTs, endTs] segments accelerated x3
let t0 = null;
function tts(text) {
  const wav = path.join(AUDIO, `n${events.length}.wav`);
  const ps = "Add-Type -AssemblyName System.Speech; $s=New-Object System.Speech.Synthesis.SpeechSynthesizer;" +
    "$s.SelectVoice('Microsoft Hortense Desktop'); $s.Rate=0; $s.SetOutputToWaveFile('" + wav + "'); $s.Speak([Console]::In.ReadToEnd()); $s.Dispose()";
  spawnSync("powershell", ["-NoProfile", "-Command", ps], { input: Buffer.from(text, "utf-8") });
  const dur = parseFloat(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", wav]).toString().trim());
  return { wav, dur };
}

// ------------------------------------------------------------------ browser + CDP screencast (high-quality frames)
const browser = await chromium.launch({ args: ["--force-device-scale-factor=1"] });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, locale: "fr-FR", deviceScaleFactor: 1 });
await ctx.addInitScript(() => {
  const css = "position:fixed;left:50%;bottom:22px;transform:translateX(-50%);max-width:1500px;pointer-events:none;z-index:2147483647;background:rgba(37,35,77,.94);color:#fff;font:600 28px/1.3 system-ui,Segoe UI,sans-serif;padding:12px 28px;border-radius:20px;text-align:center;box-shadow:0 8px 30px rgba(0,0,0,.3);display:none";
  const cur = "position:fixed;width:28px;height:28px;border-radius:50%;background:rgba(117,101,189,.6);border:3px solid #fff;z-index:2147483647;pointer-events:none;transform:translate(-50%,-50%);left:-60px;top:-60px;box-shadow:0 2px 8px rgba(0,0,0,.35)";
  const ensure = () => {
    if (!document.documentElement) return;
    let d = document.getElementById("__cap");
    if (!d) { d = document.createElement("div"); d.id = "__cap"; d.style.cssText = css; document.documentElement.appendChild(d); }
    let c = document.getElementById("__cur");
    if (!c) { c = document.createElement("div"); c.id = "__cur"; c.style.cssText = cur; document.documentElement.appendChild(c); }
    const t = sessionStorage.getItem("__cap") || "";
    if (d.textContent !== t) d.textContent = t;
    d.style.display = t ? "block" : "none";
  };
  addEventListener("mousemove", (e) => { const c = document.getElementById("__cur"); if (c) { c.style.left = e.clientX + "px"; c.style.top = e.clientY + "px"; } }, true);
  setInterval(ensure, 120);
});
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
const frames = [];
cdp.on("Page.screencastFrame", async (f) => {
  const file = path.join(FRAMES, String(frames.length).padStart(6, "0") + ".jpg");
  fs.writeFileSync(file, Buffer.from(f.data, "base64"));
  frames.push({ file, ts: f.metadata.timestamp });
  if (t0 === null) t0 = f.metadata.timestamp;
  cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
});
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 88, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
const now = () => Date.now() / 1000;

// ------------------------------------------------------------------ helpers
const sleep = (ms) => page.waitForTimeout(FAST ? Math.min(ms, 250) : ms);
async function say(text, minMs = 1200) {
  await page.evaluate((t) => sessionStorage.setItem("__cap", t), text).catch(() => {});
  if (FAST) { await page.waitForTimeout(150); return; }
  const n = tts(text);
  events.push({ t: now(), text, wav: n.wav, dur: n.dur });
  await page.waitForTimeout(Math.max(minMs, n.dur * 1000 + 500));
}
async function clear() { await page.evaluate(() => sessionStorage.removeItem("__cap")).catch(() => {}); }
async function moveTo(loc) {
  await loc.scrollIntoViewIfNeeded().catch(() => {});
  const b = await loc.boundingBox();
  if (!b) return;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: FAST ? 2 : 22 });
  await page.waitForTimeout(FAST ? 30 : 250);
}
async function click(loc) { await loc.first().waitFor({ state: "visible", timeout: 15000 }); await moveTo(loc.first()); await loc.first().click(); }
async function type(loc, text, delay = 55) {
  await click(loc);
  await loc.first().fill("");
  await page.keyboard.type(text, { delay: FAST ? 5 : delay });
}
async function scrollBy(px, ms = 1500) { await page.evaluate((p) => window.scrollBy({ top: p, behavior: "smooth" }), px); await sleep(ms); }
async function scrollTop() { await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" })); await sleep(900); }
function speedUp(on) { if (on) fastRanges.push([now(), null]); else fastRanges[fastRanges.length - 1][1] = now(); }
async function step(name, fn) {
  console.log("▶", name);
  try { await fn(); } catch (e) {
    console.log("✗ FAILED:", name, String(e.message).split("\n")[0]);
    failures.push(name + ": " + String(e.message).split("\n")[0]);
    await page.screenshot({ path: path.join(OUT, `debug-fail-${failures.length}.png`) }).catch(() => {});
  }
}
async function logout() { await page.evaluate(() => { localStorage.clear(); sessionStorage.removeItem("edu_dummy"); }); }
async function loginDemo(buttonRe) {
  await logout();
  await page.goto(BASE + "/auth/login"); await sleep(1200);
  await click(page.getByRole("button", { name: buttonRe }));
  await page.waitForURL(/\/(parent|teacher|pro)/, { timeout: 15000 }); await sleep(1500);
}

// ------------------------------------------------------------------ assets: a real PDF textbook
const pdfPath = path.join(WORK, "manuel-maths.pdf");
{
  const p2 = await ctx.newPage();
  await p2.setContent(`<html><body style="font-family:Arial;font-size:18px;line-height:1.6;padding:30px">
  <h1>Mathématiques — 4e année primaire</h1><p>Objectif : comprendre l'addition et les fractions.</p>
  <h1 style="break-before:page">Chapitre 1 Les nombres et l'addition</h1>
  <h2>1.1 Compter</h2><p>Compter, c'est dire un nombre pour chaque objet, un par un. Le dernier nombre dit indique combien il y a d'objets.</p>
  <h2>1.2 Additionner</h2><p>Additionner, c'est réunir deux quantités. Exemple : 7 + 5 = 12. On compte tous les objets ensemble pour trouver le total.</p>
  <h1 style="break-before:page">Chapitre 2 Les fractions</h1>
  <h2>2.1 Les parts égales</h2><p>Pour partager un gâteau en parts égales, toutes les parts doivent avoir la même taille.</p>
  <h2>2.2 Comprendre une fraction</h2><p>Une fraction représente des parts égales d'un tout. Le dénominateur dit en combien de parts on partage le tout. Exemple : 1/4 signifie une part sur quatre parts égales.</p>
  </body></html>`);
  fs.writeFileSync(pdfPath, await p2.pdf({ format: "A4" })); await p2.close();
}

const stamp = Date.now();
let childId = "";

// ================================================================== SCENES
await step("1 landing", async () => {
  await page.goto(BASE + "/"); await sleep(1500);
  await say("Bienvenue sur Apprendre autrement : une plateforme d'inclusion scolaire. Même programme, représentations différentes, mêmes chances pour chaque enfant.");
  await scrollBy(900, 1200);
  await scrollBy(900, 1200);
  await say("Deux moteurs d'intelligence artificielle : un manuel personnalisé, et des devoirs adaptatifs. Avec, en plus, la supervision des professionnels, toujours avec l'accord des parents.");
  await scrollTop();
});

await step("2 register parent", async () => {
  await page.goto(BASE + "/auth/register"); await sleep(1200);
  await say("Commençons côté parent : la création d'un compte.");
  const f = page.locator("form input");
  await type(f.nth(0), "Karima Ben Salah");
  await type(f.nth(1), `karima${stamp}@demo.edu.tn`);
  await type(f.nth(2), "DemoPassword2026!");
  await click(page.getByRole("button", { name: /Créer mon compte parent/ }));
  await page.waitForURL(/onboarding/, { timeout: 20000 }); await sleep(1500);
});

await step("3 onboarding", async () => {
  await say("L'assistant demande peu d'informations : un simple pseudonyme suffit, aucun diagnostic n'est posé.");
  const ins = page.locator("main input");
  await type(ins.nth(0), "Amine"); await type(ins.nth(1), "9");
  await click(page.getByRole("button", { name: /^Continuer/ })); await sleep(900);
  await say("Le parent indique ce qui aide déjà son enfant : objets concrets, lecture audio, consignes courtes.");
  for (const re of [/Objets concrets/, /Lecture audio/, /Consignes courtes/]) await click(page.getByRole("button", { name: re }));
  await click(page.getByRole("button", { name: /^Continuer/ })); await sleep(900);
  await click(page.getByRole("button", { name: /^Dessin/ })); await click(page.getByRole("button", { name: /^Animaux/ }));
  await click(page.getByRole("button", { name: /^Continuer/ })); await sleep(900);
  await say("Confidentialité : le parent choisit ce que l'enseignant peut voir. Rien n'est partagé sans son accord.");
  await click(page.getByRole("button", { name: /^Continuer/ })); await sleep(900);
  childId = await page.evaluate(async () => {
    const t = localStorage.getItem("edu_access_token");
    const r = await fetch((window.__API || "http://127.0.0.1:8001") + "/api/children", { headers: { Authorization: "Bearer " + t } });
    const j = await r.json(); return (j[0] || {}).id || "";
  });
  console.log("childId", childId);
});

await step("4 game test", async () => {
  await say("Voici le Game Test : une aventure ludique et calme, sans note ni chronomètre, qui observe quelles présentations mettent l'enfant à l'aise.");
  await click(page.getByRole("button", { name: new RegExp(ad.none ? "Lancer l'aventure" : "Lancer") }));
  await sleep(1500);
  await click(page.getByRole("button", { name: new RegExp(adv.giveDevice) })); await sleep(1000);
  const letsGo = page.getByRole("button", { name: new RegExp(adv.letsGo.replace(/[!?]/g, "")) });
  if (await letsGo.isVisible().catch(() => false)) {
    await click(letsGo);
    await click(page.getByRole("button", { name: new RegExp(adv.bigStar.split(" ")[1] || "étoile") }));
    await click(page.getByRole("button", { name: new RegExp(adv.obj_ball) }));
    await click(page.getByRole("button", { name: new RegExp(adv.iHear), exact: false }));
    await click(page.getByRole("button", { name: new RegExp("^" + adv.continue) }));
    await click(page.getByRole("button", { name: new RegExp(adv.toTheMap) }));
  }
  await say("Chaque mission propose une activité : compter, reconnaître des formes, écouter une consigne. L'enfant peut passer, ou faire une pause, sans jamais être pénalisé.");
  await click(page.getByRole("button", { name: new RegExp(adv.nextMission) }));
  speedUp(true);
  for (let i = 0; i < 45; i++) {
    if (await page.getByRole("button", { name: new RegExp("rends l'appareil") }).isVisible().catch(() => false)) break;
    const resume = page.getByRole("button", { name: new RegExp("^" + adv.resume) });
    if (await resume.isVisible().catch(() => false)) { await click(resume); continue; }
    const done = page.getByRole("button", { name: new RegExp(adv.done.replace(/[!?]/g, "")) });
    await done.waitFor({ state: "visible", timeout: 8000 });
    const radios = page.locator("main [role=radiogroup] [role=radio]");
    if (await radios.count()) { await click(radios.first()); await click(done); }
    else await click(page.getByRole("button", { name: new RegExp("^" + adv.skip) }));
    await click(page.getByRole("button", { name: new RegExp("^" + adv.continue) }));
  }
  speedUp(false);
  await click(page.getByRole("button", { name: new RegExp("rends l'appareil") })); await sleep(1000);
  await click(page.getByRole("button", { name: new RegExp(adv.seeResults) }));
  await page.waitForURL(/results/, { timeout: 20000 }); await sleep(1500);
  await say("Le compte rendu pour l'adulte : des observations et des préférences, modifiables, jamais un diagnostic.");
  await scrollBy(800, 1200); await scrollBy(800, 1200); await scrollTop();
});

await step("5 parent adaptive + consent", async () => {
  await page.goto(BASE + "/parent/adaptive"); await sleep(1500);
  await say("Le parent active l'apprentissage adaptatif pour Amine. Son profil d'accessibilité est dérivé de ce qu'il a indiqué, et reste modifiable.");
  await click(page.getByRole("button", { name: new RegExp(ad.enable) })); await sleep(1500);
  await say("Il peut autoriser un professionnel : pédopsychiatre ou ergothérapeute. Il choisit quoi partager, et peut retirer l'autorisation à tout moment.");
  await page.locator("select").first().selectOption({ index: 1 }); await sleep(600);
  for (const s of ["Profil d'accessibilité", "Contrôle de l'adaptation"]) await click(page.getByLabel(s));
  await click(page.getByRole("button", { name: new RegExp("^" + ad.grant) })); await sleep(1500);
  await scrollBy(500, 1000);
});

// ---------------------------------------------------------------- teacher
await step("6 teacher login", async () => {
  await loginDemo(/Enseignante/);
  await say("Passons côté enseignant. Mme Gharbi retrouve sa classe et ses élèves, sans aucune information médicale.");
  await scrollBy(600, 900); await scrollTop();
});

await step("7 textbook upload", async () => {
  await page.goto(BASE + "/teacher/textbooks"); await sleep(1200);
  await say("Premier moteur : le manuel personnalisé. L'enseignant dépose un simple PDF, et rien d'autre.");
  await moveTo(page.locator("input[type=file]"));
  await page.locator("input[type=file]").setInputFiles(pdfPath);
  await page.getByText(/Prêt à adapter/).waitFor({ timeout: 40000 });
  await say("Chaque étape est réelle : lecture du PDF, compréhension, découpage par structure, indexation. Un même fichier n'est jamais ré-ingéré : il est reconnu par son empreinte.", 2500);
  await click(page.getByRole("link").filter({ hasText: new RegExp(bk.open) }).or(page.getByRole("button", { name: new RegExp(bk.open) })).last());
  await page.waitForURL(/textbooks\/.+/, { timeout: 15000 }); await sleep(1500);
  await say("La matière, la langue et les mots-clés sont détectés automatiquement. Ce qui n'est pas trouvé est marqué inconnu.");
  await page.locator("select").first().selectOption({ label: "Lina (fictif)" }).catch(() => {});
  await click(page.getByRole("button", { name: new RegExp(bk.adapt) })); await sleep(2500);
  await say("Toutes les sections sont adaptées au profil de l'enfant : consignes courtes, audio, objets pour 7 plus 5, parts égales pour une fraction.");
  await scrollBy(700, 1500); await scrollBy(700, 1500);
  await say("Studio de validation : le document original à gauche, la version personnalisée à droite, avec les vérifications automatiques. L'enseignant approuve avant publication.");
  const approve = page.getByRole("button", { name: new RegExp("^" + bk.approve) });
  const n = await approve.count();
  for (let i = 0; i < n; i++) { await click(approve.nth(i)); await sleep(500); }
  await scrollTop();
});

await step("8 homework upload", async () => {
  await page.goto(BASE + "/teacher/assignments/new"); await sleep(1200);
  await say("Deuxième moteur : les devoirs. L'enseignant dépose le devoir et son corrigé une seule fois.");
  await type(page.getByLabel(assign.title), "Trois quarts de douze");
  await click(page.getByRole("button", { name: new RegExp(assign.uploadCta) }));
  await page.getByRole("heading", { name: new RegExp(assign.reviewTitle) }).waitFor({ timeout: 30000 });
  await say("Le système extrait l'exercice, et l'enseignant vérifie l'association avec le corrigé.");
  await type(page.getByLabel(new RegExp(assign.expectedAnswer)).first(), "9");
  await click(page.getByRole("button", { name: new RegExp(assign.confirmExtraction) }));
  await page.getByRole("heading", { name: new RegExp(assign.studentsTitle) }).waitFor();
  await click(page.getByRole("button", { name: new RegExp(assign.generateCta) }));
  await page.waitForURL((u) => /\/teacher\/assignments\/[^/]+$/.test(u.pathname) && !u.pathname.endsWith("/new"), { timeout: 60000 });
  await sleep(1500);
  await say("Un seul dépôt, trois versions : chaque enfant reçoit une représentation différente du même exercice, avec les mêmes données et la même compétence.");
  for (const n of ["Lina", "Mehdi", "Youssef"]) { await click(page.getByRole("tab", { name: new RegExp(n) })); await sleep(1800); }
  await click(page.getByRole("button", { name: new RegExp("^" + compare.approve) })); await sleep(800);
  await click(page.getByRole("button", { name: new RegExp(compare.publish) })); await sleep(1500);
});

await step("9 studio loop", async () => {
  await page.goto(BASE + "/teacher/studio"); await sleep(2000);
  await say("Voici le studio de transparence : ce que fait réellement l'intelligence artificielle. Trois enfants fictifs, mais des calculs réels.");
  await click(page.getByRole("button", { name: /Adam/ })); await sleep(1200);
  await say("Adam reçoit l'exercice sept plus cinq, présenté de façon abstraite. Il répond dix : c'est faux.");
  await type(page.locator("main input").first(), "10");
  await click(page.getByRole("button", { name: new RegExp("^" + st.submit) })); await sleep(2500);
  await say("Le système corrige, met à jour la probabilité de maîtrise par Bayesian Knowledge Tracing, puis une règle explicite décide : changer de représentation.");
  await scrollBy(650, 1800);
  await say("Le moteur retrouve des stratégies dans la base d'accessibilité sourcée, génère l'exercice, et le valide : exactement sept objets, puis cinq objets.");
  await scrollBy(650, 1800); await scrollBy(650, 1800);
  await scrollTop();
  await say("Même exercice, mêmes données, mais avec des objets. Adam répond douze.");
  await type(page.locator("main input").first(), "12");
  await click(page.getByRole("button", { name: new RegExp("^" + st.submit) })); await sleep(2500);
  await say("Bonne réponse : la maîtrise remonte, et un exercice équivalent avec d'autres données vérifie qu'il ne l'a pas simplement mémorisé. La difficulté n'augmente qu'avec des preuves suffisantes.");
  await scrollBy(1500, 1800); await scrollTop();
});

// ---------------------------------------------------------------- parent Lina + child
let childLogin = "";
await step("10 parent lina child login", async () => {
  await loginDemo(/Parent de Lina/);
  await page.goto(BASE + "/parent/children/33333333-3333-4333-8333-333333333331"); await sleep(1500);
  await say("Côté parent : Amira crée l'accès de Lina. La plateforme génère un identifiant, et le parent choisit un code à quatre chiffres.");
  await scrollBy(1400, 1200);
  await type(page.getByLabel(new RegExp(ca.pinLabel)).first(), "4821");
  await click(page.getByRole("button", { name: new RegExp(ca.create) })); await sleep(1500);
  const txt = await page.locator("body").innerText();
  childLogin = (txt.match(/\b(lina-[a-z0-9]+)\b/i) || [])[1] || "";
  console.log("child login", childLogin);
  await scrollTop();
});

await step("11 child space", async () => {
  await logout();
  await page.goto(BASE + "/child/login"); await sleep(1200);
  await say("Lina se connecte seule, avec son identifiant et son code secret. Aucun e-mail pour l'enfant.");
  await type(page.getByLabel(new RegExp(cl.idLabel)), childLogin);
  await type(page.getByLabel(new RegExp("Mon code secret")), "4821");
  await click(page.getByRole("button", { name: new RegExp("^" + cl.submit) }));
  await page.waitForURL(/\/child$/, { timeout: 15000 }); await sleep(1500);
  await say("Son espace est calme et lisible : ses devoirs, son manuel personnalisé, et son exercice du jour.");
  await click(page.getByRole("link", { name: new RegExp(bk.readerTitle) })); await sleep(1800);
  await say("Le manuel personnalisé : sommaire, progression, texte adapté, lecture audio, objets et schémas. Taille et espacement réglables, mode concentration, et référence aux pages du manuel original.");
  await click(page.getByRole("button", { name: new RegExp(bk.focus) })); await sleep(1200);
  await click(page.getByRole("button", { name: new RegExp(bk.focus) })); await sleep(600);
  await click(page.getByRole("button", { name: /→/ })); await sleep(1500);
  await click(page.getByRole("button", { name: new RegExp(bk.showOriginal) })); await sleep(1500);
  await click(page.getByRole("button", { name: new RegExp(bk.showAdapted) })); await sleep(800);
  await page.goto(BASE + "/child"); await sleep(800);
  await click(page.getByRole("link", { name: new RegExp(ad.title) })); await sleep(1800);
  await say("Voici l'exercice. Lina répond dix, et se trompe.");
  await type(page.locator("main input").first(), "10");
  await click(page.getByRole("button", { name: new RegExp("^" + ad.send) })); await sleep(2500);
  await say("Aucun message culpabilisant : on essaie autrement. L'exercice est présenté avec une autre représentation, adaptée à son profil, toujours avec l'audio.");
  const listen = page.getByRole("button", { name: new RegExp(ad.listen) });
  if (await listen.count()) await click(listen.first());
  await sleep(1500);
  await type(page.locator("main input").first(), "12");
  await click(page.getByRole("button", { name: new RegExp("^" + ad.send) })); await sleep(2500);
  await say("Bravo ! La boucle continue : chaque réponse alimente l'estimation, et décide de la prochaine étape.");
});

// ---------------------------------------------------------------- professionals
await step("12 pedopsy", async () => {
  await loginDemo(/Pédopsychiatre/);
  await say("Voici l'espace du pédopsychiatre. Il ne voit que les enfants que les parents ont autorisés, et aucun diagnostic n'est produit par la plateforme.");
  await click(page.getByRole("link", { name: new RegExp(pro.open) }).first());
  await page.waitForURL(/pro\/children/, { timeout: 15000 }); await sleep(1800);
  await say("Il consulte le profil d'accessibilité, la maîtrise estimée par compétence, et chaque décision adaptative avec sa règle et sa justification réelles.");
  await scrollBy(700, 1500);
  await scrollBy(700, 1500);
  await say("Il garde le contrôle : approuver, signaler ou contester une décision.");
  const endorse = page.getByRole("button", { name: new RegExp("^" + pro.endorse) });
  if (await endorse.count()) await click(endorse.first());
  await scrollTop(); await scrollBy(450, 1200);
  await say("Il peut imposer une représentation, plafonner la difficulté, mettre l'adaptation en pause, ou exiger sa validation avant chaque nouvel exercice. Ces réglages ne retirent jamais un aménagement indispensable.");
  const sels = page.locator("main select");
  await sels.nth(0).selectOption("step_sequence"); await sleep(600);
  await sels.nth(1).selectOption("2"); await sleep(600);
  await click(page.getByLabel(new RegExp("validation avant chaque"))); await sleep(500);
  await click(page.getByRole("button", { name: new RegExp("^" + pro.save) })); await sleep(1500);
  await scrollBy(900, 1000);
  await type(page.locator("main textarea"), "Privilégier des consignes courtes et des objets concrets avant les symboles.");
  await click(page.getByRole("button", { name: new RegExp("^" + pro.addNote) })); await sleep(1500);
  await say("Ses recommandations sont visibles par les parents.");
});

await step("13 ergo", async () => {
  await loginDemo(/Ergothérapeute/);
  await say("L'ergothérapeute dispose du même espace, pour les enfants dont les parents l'ont autorisé : posture de travail, présentation, rythme et aménagements.");
  await click(page.getByRole("link", { name: new RegExp(pro.open) }).first());
  await page.waitForURL(/pro\/children/, { timeout: 15000 }); await sleep(2000);
  await scrollBy(700, 1500); await scrollTop();
});

await step("14 parent sees recommendation", async () => {
  await loginDemo(/Parent de Lina/);
  await page.goto(BASE + "/parent/adaptive"); await sleep(1800);
  await say("Le parent voit les recommandations reçues, le suivi, les autorisations actives, et peut les retirer à tout moment.");
  await scrollBy(700, 1500);
});

await step("15 outro", async () => {
  await page.evaluate(() => { const d = document.createElement("div"); d.id = "outro"; d.style.cssText = "position:fixed;inset:0;z-index:2147483646;background:#25234D;color:#fff;display:grid;place-items:center;text-align:center;font:700 54px/1.4 system-ui,sans-serif;padding:80px"; d.innerHTML = "Comprendre → Personnaliser → Générer → Observer → Estimer → Décider → Adapter<br><span style='font-size:36px;font-weight:500;color:#EDE9FA'>Même éducation. Représentations différentes. Mêmes chances.</span>"; document.body.appendChild(d); });
  await say("Comprendre, personnaliser, générer, observer, estimer, décider, adapter : une éducation commune, véritablement accessible et adaptative.", 4000);
});

await cdp.send("Page.stopScreencast");
await browser.close();
console.log("failures:", failures.length ? failures : "none");

// ------------------------------------------------------------------ assemble: frames (variable rate) → mp4 + narration + srt
const tEnd = frames.at(-1).ts + 2.5;
const inFast = (ts) => fastRanges.some(([a, b]) => ts >= a && ts <= (b ?? Infinity));
let list = "", warp = 0; const map = []; // map real ts → output time
for (let i = 0; i < frames.length; i++) {
  const next = i + 1 < frames.length ? frames[i + 1].ts : tEnd;
  const real = Math.max(0.001, next - frames[i].ts);
  const dur = inFast(frames[i].ts) ? real / 4 : real;
  map.push({ ts: frames[i].ts, out: warp });
  warp += dur;
  list += `file '${frames[i].file.replace(/\\/g, "/")}'\nduration ${dur.toFixed(4)}\n`;
}
list += `file '${frames.at(-1).file.replace(/\\/g, "/")}'\n`;
fs.writeFileSync(path.join(WORK, "list.txt"), list);
const outTime = (ts) => { let o = 0; for (const m of map) { if (m.ts <= ts) o = m.out + Math.min(ts - m.ts, 0) + (ts - m.ts) * 0; else break; } const f = [...map].reverse().find((m) => m.ts <= ts) || map[0]; return f.out + (ts - f.ts) / (inFast(f.ts) ? 4 : 1); };

const silent = path.join(WORK, "video.mp4");
execFileSync("ffmpeg", ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", path.join(WORK, "list.txt"), "-vf", "fps=30,scale=1920:1080,format=yuv420p", "-c:v", "libx264", "-preset", "medium", "-crf", "17", silent]);
const final = path.join(OUT, "demo-full-hd.mp4");
if (events.length) {
  const args = ["-y", "-v", "error", "-i", silent]; const filters = []; const labels = [];
  events.forEach((e, i) => { args.push("-i", e.wav); const ms = Math.max(0, Math.round(outTime(e.t) * 1000)); filters.push(`[${i + 1}:a]adelay=${ms}|${ms},volume=1.0[a${i}]`); labels.push(`[a${i}]`); });
  filters.push(`${labels.join("")}amix=inputs=${events.length}:normalize=0:dropout_transition=0[aout]`);
  args.push("-filter_complex", filters.join(";"), "-map", "0:v", "-map", "[aout]", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-shortest", final);
  execFileSync("ffmpeg", args);
  const srt = events.map((e, i) => { const a = outTime(e.t), b = a + e.dur + 0.4; const f = (s) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${x.toFixed(3).padStart(6, "0").replace(".", ",")}`; }; return `${i + 1}\n${f(a)} --> ${f(b)}\n${e.text}\n`; }).join("\n");
  fs.writeFileSync(path.join(OUT, "demo-full-hd.srt"), srt);
} else fs.copyFileSync(silent, final);
console.log("VIDEO:", final, "frames:", frames.length, "duration_s:", warp.toFixed(1));
