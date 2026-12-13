/** Server-safe translation core (no React, no "use client"). */
import { dictionaries, type Locale } from "@/locales";

export type { Locale };

type Params = Record<string, string | number | null | undefined>;


export function lookup(locale: Locale, key: string): string | undefined {
  const parts = key.split(".");
  let node: unknown = dictionaries[locale];
  for (const p of parts) {
    if (node && typeof node === "object" && p in (node as Record<string, unknown>)) {
      node = (node as Record<string, unknown>)[p];
    } else {
      return undefined;
    }
  }
  return typeof node === "string" ? node : undefined;
}

const pluralRules: Record<Locale, Intl.PluralRules> = {
  fr: new Intl.PluralRules("fr"),
  ar: new Intl.PluralRules("ar"),
};

/**
 * In Arabic, a Latin value (a first name, a title) inside a right-to-left sentence would otherwise
 * drag neighbouring punctuation to the wrong side. First-strong isolates keep it self-contained.
 */
function interpolate(template: string, params?: Params, locale?: Locale) {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_, k) => {
    const v = params[k];
    if (v === undefined || v === null) return "";
    const text = String(v);
    return locale === "ar" && typeof v === "string" && /[A-Za-z\u00C0-\u024F]/.test(text) ? `\u2068${text}\u2069` : text;
  });
}

export function translate(locale: Locale, key: string, params?: Params): string {
  let template: string | undefined;
  if (params && typeof params.count === "number") {
    const rule = pluralRules[locale].select(params.count);
    template = lookup(locale, `${key}_${rule}`) ?? lookup(locale, `${key}_other`);
  }
  template = template ?? lookup(locale, key);
  if (template === undefined) {
    if (process.env.NODE_ENV !== "production") {

      console.error(`[i18n] Missing "${locale}" translation for key: ${key}`);
    }
    return `⟦${key}⟧`;
  }
  return interpolate(template, params, locale);
}

