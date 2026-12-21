"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { Menu } from "@/components/Menu";
import {
  THEME_STORAGE_KEY,
  THEMES,
  applyTheme,
  readStoredTheme,
  type ThemeId,
} from "@/lib/themes";

type ThemeContextValue = {
  theme: ThemeId;
  setTheme: (id: ThemeId) => void;
};

const ThemeContext = createContext<ThemeContextValue>({
  theme: "",
  setTheme: () => undefined,
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeId>("");

  useEffect(() => {
    const stored = readStoredTheme();
    setThemeState(stored);
    applyTheme(stored);
  }, []);

  const value = useMemo(
    () => ({
      theme,
      setTheme: (id: ThemeId) => {
        setThemeState(id);
        applyTheme(id);
        if (id) localStorage.setItem(THEME_STORAGE_KEY, id);
        else localStorage.removeItem(THEME_STORAGE_KEY);
      },
    }),
    [theme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}

export function ThemeSwitcher({ className = "" }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  return (
    <select
      className={`theme-switch ${className}`}
      value={theme}
      onChange={(e) => setTheme(e.target.value as ThemeId)}
      aria-label="Theme"
    >
      {THEMES.map((t) => (
        <option key={t.id || "default"} value={t.id}>
          {t.label}
        </option>
      ))}
    </select>
  );
}

function Swatch({ colours }: { colours: readonly string[] }) {
  return (
    <span className="theme-swatch" aria-hidden="true" style={{ background: colours[0] }}>
      <span style={{ background: colours[1] }} />
    </span>
  );
}

/** Header theme menu: one click to open, one to choose. Shows each theme's own colours. */
export function ThemeMenu({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme } = useTheme();
  const current = THEMES.find((t) => t.id === theme) ?? THEMES[0];
  return (
    <Menu
      label={
        <span className="inline-flex items-center gap-2">
          <Swatch colours={current.swatch} />
          <span className={compact ? "sr-only" : "hidden sm:inline"}>Theme</span>
          <span className="sr-only">: {current.label}</span>
        </span>
      }
      panelClassName="theme-menu"
    >
      <div role="group" aria-label="Theme">
        {THEMES.map((t) => (
          <button
            key={t.id || "default"}
            type="button"
            className="theme-option"
            aria-pressed={t.id === theme}
            data-menu-close
            onClick={() => setTheme(t.id)}
          >
            <Swatch colours={t.swatch} />
            <span>{t.label}</span>
          </button>
        ))}
      </div>
    </Menu>
  );
}
