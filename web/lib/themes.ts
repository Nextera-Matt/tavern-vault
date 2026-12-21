// swatch = [ground, accent], drawn in the theme menu so each choice shows its colours before you pick it.
export const THEMES = [
  { id: "", label: "Table", swatch: ["#13201a", "#d9a74c"] },
  { id: "vellum", label: "Graph paper", swatch: ["#f1f4f2", "#255688"] },
  { id: "ash", label: "Gilded ash", swatch: ["#12100c", "#dcc792"] },
  { id: "lake", label: "Moonlit lake", swatch: ["#0e141b", "#9fcaf2"] },
  { id: "hunter", label: "Hunter\u2019s night", swatch: ["#0d0f12", "#cfd2d4"] },
  { id: "bloodmoon", label: "Blood moon", swatch: ["#13090d", "#e5585f"] },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];

export const THEME_STORAGE_KEY = "theme";

const THEME_IDS: readonly string[] = THEMES.map((t) => t.id).filter(Boolean);

export function resolveTheme(stored: string | null): ThemeId {
  if (stored && THEME_IDS.includes(stored)) return stored as ThemeId;
  return "";
}

export function readStoredTheme(): ThemeId {
  if (typeof window === "undefined") return "";
  const stored = localStorage.getItem(THEME_STORAGE_KEY);
  const resolved = resolveTheme(stored);
  if (stored && stored !== resolved) {
    if (resolved) localStorage.setItem(THEME_STORAGE_KEY, resolved);
    else localStorage.removeItem(THEME_STORAGE_KEY);
  }
  return resolved;
}

export function applyTheme(id: ThemeId): void {
  if (id) document.documentElement.setAttribute("data-theme", id);
  else document.documentElement.removeAttribute("data-theme");
}
