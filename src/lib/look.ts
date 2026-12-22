// THE LOOK: how the screen is drawn, all of it in one setting ("look", in the core: the person's). A theme is a named
// set of settings; changing any one setting makes the look "custom". The colours themselves live in app.css, one block
// per palette; applyLook only names which ones the page uses.

import type { Db } from "./db";
import { getSetting, setSetting } from "./domain/settings";

export type Palette = "solar-dark" | "night" | "crayola-dark" | "crayola-light" | "paper" | "solar-light" | "pastel" | "rose" | "neon" | "universe";
export type Pattern = "grid" | "hours" | "dots" | "ruled" | "none";
export type Type = "sans" | "plex" | "atkinson" | "mixed" | "hand" | "marker";
export type ThemeName = "marcus-dark" | "marcus-bright" | "pastel-paper" | "rose-evening" | "neon-night" | "universe";

export interface Look {
  theme: ThemeName | "custom";
  palette: Palette;
  pattern: Pattern;
  strength: number; // the pattern's opacity, in percent
  type: Type;
  cards: "hours" | "names";
  shadows: boolean;
  tint: boolean;
  text: number; // text size, in percent
  headings: number; // headings, tiles' numbers and titles, in percent
}

const dark: Look = { theme: "marcus-dark", palette: "solar-dark", pattern: "grid", strength: 2, type: "sans", cards: "hours", shadows: false, tint: false, text: 80, headings: 110 };

export const THEMES: Record<ThemeName, Look> = {
  "marcus-dark": dark,
  // Shown as Code at Night, Whiteboard, Pastel Journal, Dark Chocolate, Neon Night and Universe (SettingsMenu): the ids
  // stay, so a saved look keeps working.
  // The sizes are Marcus's, set by eye for each theme's font (2026-12-21): "the marker font looks GORGEOUS with smaller
  // font sizes". The zoom in the top bar sizes everything, whatever the theme.
  "marcus-bright": { ...dark, theme: "marcus-bright", palette: "crayola-light", strength: 1, type: "marker", text: 70, headings: 115 },
  "pastel-paper": { ...dark, theme: "pastel-paper", palette: "pastel", pattern: "dots", strength: 5, type: "hand", text: 80, headings: 110 },
  "rose-evening": { ...dark, theme: "rose-evening", palette: "rose", pattern: "dots", strength: 4, type: "mixed", text: 85, headings: 135 },
  "neon-night": { ...dark, theme: "neon-night", palette: "neon", pattern: "grid", strength: 3, type: "plex", text: 75, headings: 100 },
  universe: { ...dark, theme: "universe", palette: "universe", pattern: "dots", strength: 6, type: "plex", text: 70, headings: 115 },
};

/** The palettes on a light page; the rest are dark (the theme list marks each with a sun or a moon). */
export const LIGHT: Palette[] = ["crayola-light", "paper", "solar-light", "pastel"];

/** The look after a change: a theme brings all its settings; anything else makes it custom. */
export function changed(look: Look, patch: Partial<Look>): Look {
  if (patch.theme && patch.theme !== "custom") return { ...THEMES[patch.theme] };
  return { ...look, ...patch, theme: "custom" };
}

export function applyLook(look: Look, root: HTMLElement): void {
  Object.assign(root.dataset, { theme: look.palette, pattern: look.pattern, type: look.type, shadow: look.shadows ? "on" : "off", tint: look.tint ? "on" : "off" });
  root.style.setProperty("--pa", String(look.strength / 100));
  root.style.setProperty("--fs", String(look.text / 100));
  root.style.setProperty("--hs", String(look.headings / 100));
}

export const getLook = async (db: Db): Promise<Look> => ({ ...THEMES["marcus-dark"], ...(await getSetting<Partial<Look>>(db, "look", {})) });

export const setLook = (db: Db, look: Look): Promise<void> => setSetting(db, "look", look);
