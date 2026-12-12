#!/usr/bin/env node
/**
 * i18n guard (run with `npm run i18n:check`):
 *  1. FR and AR dictionaries have exactly the same keys (plural suffixes are compared on their base key).
 *  2. No empty translation values.
 *  3. Every static key used in source (t("ns.key"), labelKey: "ns.key") exists in both languages.
 *  4. Arabic values must not be identical copies of the French value (catches untranslated copies),
 *     except for an allow-list of language-neutral strings.
 * Exits with code 1 on any problem.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const LOCALES = join(ROOT, "locales");
const PLURAL = /_(zero|one|two|few|many|other)$/;
const NEUTRAL_ALLOWED = new Set(["Supabase", "PDF", "A4", "IA"]);

function flatten(obj, prefix = "", out = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object") flatten(v, key, out);
    else out[key] = v;
  }
  return out;
}

function load(lang) {
  const dir = join(LOCALES, lang);
  const out = {};
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    const ns = f.replace(/\.json$/, "");
    Object.assign(out, flatten(JSON.parse(readFileSync(join(dir, f), "utf8")), ns));
  }
  return out;
}

const fr = load("fr");
const ar = load("ar");
const problems = [];

const base = (k) => k.replace(PLURAL, "");
const frBases = new Set(Object.keys(fr).map(base));
const arBases = new Set(Object.keys(ar).map(base));
for (const k of frBases) if (!arBases.has(k)) problems.push(`missing in ar: ${k}`);
for (const k of arBases) if (!frBases.has(k)) problems.push(`missing in fr: ${k}`);
for (const [lang, dict] of [["fr", fr], ["ar", ar]]) {
  for (const [k, v] of Object.entries(dict)) {
    if (typeof v !== "string" || !v.trim()) problems.push(`empty value (${lang}): ${k}`);
  }
}
for (const [k, v] of Object.entries(ar)) {
  if (fr[k] === v && /[A-Za-zÀ-ÿ]{3,}/.test(v) && !NEUTRAL_ALLOWED.has(v)) problems.push(`ar value is a French copy: ${k} = "${v}"`);
}

// Collect static keys used in source.
function walk(dir, files = []) {
  for (const name of readdirSync(dir)) {
    if (["node_modules", ".next", "e2e", "scripts", "locales"].includes(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, files);
    else if (/\.(tsx?|mjs)$/.test(name)) files.push(p);
  }
  return files;
}
const KEY_RE = /(?<![\w.])t\(\s*["']([a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)*)["']/g;
const LABEL_RE = /\b(?:labelKey|titleKey|hintKey|i18nKey)\s*:\s*["']([a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)+)["']/g;
const has = (dict, k) => k in dict || Object.keys(dict).some((x) => x.startsWith(`${k}_`) && PLURAL.test(x));
let used = 0;
for (const file of walk(ROOT)) {
  const src = readFileSync(file, "utf8");
  for (const re of [KEY_RE, LABEL_RE]) {
    for (const m of src.matchAll(re)) {
      used++;
      const k = m[1];
      for (const [lang, dict] of [["fr", fr], ["ar", ar]]) {
        if (!has(dict, k)) problems.push(`unknown key (${lang}) "${k}" used in ${relative(ROOT, file)}`);
      }
    }
  }
}

// 5. Hardcoded user-facing French in UI code (JSX text or common text attributes) — must go through t().
const FR_CHARS = /[éèêàâùûçôîœÉÈÀÇ]|\b(?:le|la|les|des|du|une|pour|avec|votre|vos|mon|mes)\s+[a-zà-ÿ]{3,}/;
const JSX_TEXT = />\s*([^<>{}\n]*[A-Za-zÀ-ÿ][^<>{}\n]*)\s*</g;
const ATTR_TEXT = /\b(?:placeholder|aria-label|title|label|alt)=["']([^"']+)["']/g;
for (const file of walk(ROOT)) {
  if (!/[\\/](app|components)[\\/]/.test(file) || !file.endsWith(".tsx")) continue;
  const src = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
  for (const re of [JSX_TEXT, ATTR_TEXT]) {
    for (const m of src.matchAll(re)) {
      const text = m[1].trim();
      if (text && FR_CHARS.test(text) && !/^[=&|?:]/.test(text)) {
        problems.push(`hardcoded French text in ${relative(ROOT, file)}: "${text.slice(0, 60)}"`);
      }
    }
  }
}

const uniq = [...new Set(problems)];
if (uniq.length) {
  console.error(`i18n check failed with ${uniq.length} problem(s):`);
  for (const p of uniq) console.error("  - " + p);
  process.exit(1);
}
console.log(`i18n check passed: ${Object.keys(fr).length} fr keys, ${Object.keys(ar).length} ar keys, ${used} static usages verified.`);
