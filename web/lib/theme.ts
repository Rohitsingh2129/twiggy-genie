export const THEMES = ["light", "dark", "system"] as const;
export type Theme = (typeof THEMES)[number];

export const THEME_COOKIE = "twiggy_theme";
/** The colour of the browser's own bars, the same as the header. */
export const BAR_COLOURS = { light: "#0e5a3c", dark: "#0b3f2b" };

export function readTheme(value: string | undefined): Theme {
  return THEMES.find((theme) => theme === value) ?? "system";
}
