// THE LOOK: how the screen is drawn, all of it in one setting ("look", in the core: the person's). A theme is a named
// set of settings; changing any one setting makes the look "custom". The colours themselves live in app.css, one block
// per palette; applyLook only names which ones the page uses.

import type { Db } from "./db";
import { getSetting, setSetting } from "./domain/settings";

export type Palette = "solar-dark" | "night" | "crayola-dark" | "crayola-light" | "paper" | "solar-light";
export type Pattern = "grid" | "hours" | "dots" | "ruled" | "none";
export type Type = "sans" | "plex" | "atkinson" | "mixed" | "hand";
export type ThemeName = "marcus-dark" | "marcus-bright";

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

const dark: Look = { theme: "marcus-dark", palette: "solar-dark", pattern: "grid", strength: 2, type: "sans", cards: "hours", shadows: false, tint: false, text: 100, headings: 100 };

export const THEMES: Record<ThemeName, Look> = {
  "marcus-dark": dark,
  "marcus-bright": { ...dark, theme: "marcus-bright", palette: "crayola-light", strength: 1, type: "hand" },
};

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
