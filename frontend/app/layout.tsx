import type { Metadata } from "next";
import localFont from "next/font/local";
import { cookies } from "next/headers";
import { I18nProvider, type Locale } from "@/lib/i18n";
import { translate } from "@/lib/i18n-core";
import { AuthProvider } from "@/lib/auth";
import { A11yProvider } from "@/lib/a11y";
import { LocalizedToaster } from "@/components/localized-toaster";
import "./globals.css";

// Fonts are bundled locally (SIL Open Font License) so Arabic glyphs never go missing during a demo.
const jakarta = localFont({
  variable: "--font-jakarta",
  display: "swap",
  src: [
    { path: "./fonts/plus-jakarta-sans-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/plus-jakarta-sans-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "./fonts/plus-jakarta-sans-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "./fonts/plus-jakarta-sans-latin-700-normal.woff2", weight: "700", style: "normal" },
    { path: "./fonts/plus-jakarta-sans-latin-800-normal.woff2", weight: "800", style: "normal" },
  ],
});

const tajawal = localFont({
  variable: "--font-tajawal",
  display: "swap",
  src: [
    { path: "./fonts/tajawal-arabic-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/tajawal-arabic-500-normal.woff2", weight: "500", style: "normal" },
    { path: "./fonts/tajawal-arabic-700-normal.woff2", weight: "700", style: "normal" },
    { path: "./fonts/tajawal-arabic-800-normal.woff2", weight: "800", style: "normal" },
  ],
});

// The layout reads the locale cookie so <html lang dir> is right on the very first byte.
export const instant = false;

async function getLocale(): Promise<Locale> {
  const store = await cookies();
  return store.get("edu_locale")?.value === "ar" ? "ar" : "fr";
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return {
    title: translate(locale, "common.appName"),
    description: translate(locale, "landing.metaDescription"),
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  return (
    <html lang={locale} dir={locale === "ar" ? "rtl" : "ltr"} className={`${jakarta.variable} ${tajawal.variable}`}>
      <body className="antialiased min-h-screen">
        <I18nProvider initialLocale={locale}>
          <A11yProvider>
            <AuthProvider>
              {children}
              <LocalizedToaster />
            </AuthProvider>
          </A11yProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
