"use client";

/**
 * Adult-facing display preferences (parent & teacher workspaces).
 * These settings really modify the interface: they are applied as classes on <html>.
 * Child activities use the child's own stored accessibility profile instead (see AccessibilityPanel).
 */
import React, { createContext, useContext, useEffect, useState } from "react";

export interface DisplayPrefs {
  textScale: number; // 1 = 100 %
  highContrast: boolean;
  comfortableSpacing: boolean;
  reducedMotion: boolean;
  calm: boolean; // reduces decorative illustrations and colour intensity
}

export const DEFAULT_DISPLAY: DisplayPrefs = {
  textScale: 1,
  highContrast: false,
  comfortableSpacing: false,
  reducedMotion: false,
  calm: false,
};

const KEY = "edu_display_prefs";

const Ctx = createContext<{ prefs: DisplayPrefs; setPrefs: (p: DisplayPrefs) => void }>({
  prefs: DEFAULT_DISPLAY,
  setPrefs: () => {},
});

export function A11yProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefsState] = useState<DisplayPrefs>(DEFAULT_DISPLAY);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate from storage once
      if (raw) setPrefsState({ ...DEFAULT_DISPLAY, ...JSON.parse(raw) });
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    const el = document.documentElement;
    el.style.fontSize = prefs.textScale === 1 ? "" : `${prefs.textScale * 100}%`;
    el.classList.toggle("a11y-high-contrast", prefs.highContrast);
    el.classList.toggle("a11y-spacing", prefs.comfortableSpacing);
    el.classList.toggle("a11y-reduced-motion", prefs.reducedMotion);
    el.classList.toggle("a11y-calm", prefs.calm);
  }, [prefs]);

  const setPrefs = (p: DisplayPrefs) => {
    setPrefsState(p);
    try {
      localStorage.setItem(KEY, JSON.stringify(p));
    } catch {
      /* ignore */
    }
  };

  return <Ctx.Provider value={{ prefs, setPrefs }}>{children}</Ctx.Provider>;
}

export function useDisplayPrefs() {
  return useContext(Ctx);
}
