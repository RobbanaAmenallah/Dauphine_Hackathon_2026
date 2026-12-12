"use client";

import { Toaster } from "sonner";
import { useI18n } from "@/lib/i18n";

export function LocalizedToaster() {
  const { dir } = useI18n();
  return (
    <Toaster
      dir={dir}
      position={dir === "rtl" ? "bottom-left" : "bottom-right"}
      richColors
      closeButton
      toastOptions={{ style: { fontFamily: "var(--font-sans)" } }}
    />
  );
}
