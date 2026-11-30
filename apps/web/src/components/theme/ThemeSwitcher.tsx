"use client";

import React from "react";
import { THEME_OPTIONS, ThemeId, useTheme } from "./ThemeProvider";

interface ThemeSwitcherProps {
  compact?: boolean;
  className?: string;
}

export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({
  compact = false,
  className = "",
}) => {
  const { theme, setTheme } = useTheme();

  return (
    <div
      role="radiogroup"
      aria-label="Theme Switcher"
      data-testid="theme-switcher"
      className={`rs-theme-switcher ${compact ? "is-compact" : ""} ${className}`.trim()}
    >
      {THEME_OPTIONS.map((opt) => {
        const active = theme === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={`Switch theme to ${opt.label}`}
            data-theme-option={opt.id}
            onClick={() => setTheme(opt.id as ThemeId)}
            className={`rs-theme-option ${active ? "is-active" : ""}`}
            title={opt.label}
          >
            <span className="rs-theme-swatches" aria-hidden="true">
              {opt.swatches.map((hex, i) => (
                <span
                  key={i}
                  className="rs-theme-dot"
                  style={{ backgroundColor: hex }}
                />
              ))}
            </span>
            <span className="rs-theme-label">
              {compact ? opt.shortLabel : opt.shortLabel}
            </span>
          </button>
        );
      })}
    </div>
  );
};
