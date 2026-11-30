"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

export type ThemeId = "neo-brutalism" | "minimalist" | "dark-glass";

export const DEFAULT_THEME: ThemeId = "neo-brutalism";
export const THEME_STORAGE_KEY = "rs_ui_theme";

export interface ThemeOption {
  id: ThemeId;
  label: string;
  shortLabel: string;
  swatches: [string, string, string];
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: "neo-brutalism",
    label: "Neo-Brutalism",
    shortLabel: "Brutalist",
    swatches: ["#DCC9A9", "#4E6851", "#B83A2D"],
  },
  {
    id: "minimalist",
    label: "Minimalist",
    shortLabel: "Minimal",
    swatches: ["#ffffff", "#0f766e", "#09090b"],
  },
  {
    id: "dark-glass",
    label: "Dark Glass",
    shortLabel: "Dark Glass",
    swatches: ["#090d16", "#38bdf8", "#f97316"],
  },
];

export function isValidThemeId(value: string | null | undefined): value is ThemeId {
  return value === "neo-brutalism" || value === "minimalist" || value === "dark-glass";
}

interface ThemeContextValue {
  theme: ThemeId;
  setTheme: (next: ThemeId) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: DEFAULT_THEME,
  setTheme: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeId>(DEFAULT_THEME);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      const fromDom = document.documentElement.dataset.theme;
      const resolved = isValidThemeId(saved)
        ? saved
        : isValidThemeId(fromDom)
        ? fromDom
        : DEFAULT_THEME;
      document.documentElement.dataset.theme = resolved;
      setThemeState(resolved);
    } catch {
      document.documentElement.dataset.theme = DEFAULT_THEME;
    }
  }, []);

  const setTheme = useCallback((next: ThemeId) => {
    if (!isValidThemeId(next)) return;
    setThemeState(next);
    if (typeof document !== "undefined") {
      document.documentElement.dataset.theme = next;
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage failures in private browsing
    }
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
