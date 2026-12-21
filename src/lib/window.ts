// THE WINDOW, and what this computer remembers about it (localStorage, not a core: it isn't the person's data): full
// screen or not, and whether the title screen is light or dark. A core has its own look (look.ts), which begins as the
// title screen's.

import { FILE } from "./brand";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { applyLook, THEMES, type ThemeName } from "./look";

const FULL = `${FILE}.fullscreen`, SHADE = `${FILE}.shade`;

export const isFull = () => localStorage.getItem(FULL) === "1";

export async function setFull(full: boolean): Promise<void> {
  await getCurrentWindow().setFullscreen(full);
  if (full) localStorage.setItem(FULL, "1"); else localStorage.removeItem(FULL);
}

export const quit = () => getCurrentWindow().close();

export type Shade = "light" | "dark";

/** What was picked, else what the computer prefers. */
export function shade(): Shade {
  const kept = localStorage.getItem(SHADE);
  return kept === "light" || kept === "dark" ? kept : matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}
export const themeOf = (s: Shade): ThemeName => (s === "light" ? "marcus-bright" : "marcus-dark");

export function setShade(s: Shade): void {
  localStorage.setItem(SHADE, s);
  showShade(s);
}
export const showShade = (s: Shade) => applyLook(THEMES[themeOf(s)], document.documentElement);

/** The day a week begins on where this computer is set up to be: 0 Sunday, 1 Monday, 6 Saturday. */
export function computersFirstDay(): number {
  try {
    const locale = new Intl.Locale(navigator.language) as Intl.Locale & { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } };
    return ((locale.getWeekInfo?.() ?? locale.weekInfo)?.firstDay ?? 1) % 7;
  } catch {
    return 1;
  }
}
