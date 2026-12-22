// THE LOOK: how the screen is drawn, all of it in one setting ("look", in the core: the person's). A theme is a named
// set of settings. Changing one changes that theme, for this person: each theme remembers its changes ("themes", the
// changed ones in full), picking it again brings them back, and resetting puts it back as it comes (Marcus, 2026-12-21:
// "most users will pick one, and then adjust it", and he flips between them). The colours themselves live in app.css,
// one block per palette; applyLook only names which ones the page uses.

import type { Db } from "./db";
import { getSetting, setSetting } from "./domain/settings";

export type Palette = "solar-dark" | "night" | "crayola-dark" | "crayola-light" | "paper" | "solar-light" | "pastel" | "rose" | "neon" | "universe";
export type Pattern = "grid" | "hours" | "dots" | "ruled" | "none";
export type Type = "sans" | "plex" | "atkinson" | "mixed" | "hand" | "marker";
export type ThemeName = "marcus-dark" | "marcus-bright" | "pastel-paper" | "rose-evening" | "neon-night" | "universe";

export interface Look {
  theme: ThemeName;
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

/** The person's changed themes, each in full. */
type Mine = Partial<Record<ThemeName, Look>>;
const MINE = "themes";

/** Whether a look differs from its theme as it comes. */
export const isChanged = (look: Look): boolean => (Object.keys(THEMES[look.theme]) as (keyof Look)[]).some((k) => look[k] !== THEMES[look.theme][k]);

/** The look after a change: a theme brings its settings (the person's version of it, if they changed it); anything
 *  else changes the theme in use. */
export function changed(look: Look, patch: Partial<Look>, mine: Mine = {}): Look {
  if (patch.theme) return { ...(mine[patch.theme] ?? THEMES[patch.theme]) };
  return { ...look, ...patch };
}

/** changed(), with the person's changed themes read from the core. */
export const lookAfter = async (db: Db, look: Look, patch: Partial<Look>): Promise<Look> =>
  changed(look, patch, patch.theme ? await getSetting<Mine>(db, MINE, {}) : {});

/** The theme in use, as it comes. */
export const resetLook = (look: Look): Look => ({ ...THEMES[look.theme] });

/** The themes the person has changed, in THEMES' order. */
export async function changedThemes(db: Db): Promise<ThemeName[]> {
  const mine = await getSetting<Mine>(db, MINE, {});
  return (Object.keys(THEMES) as ThemeName[]).filter((t) => mine[t]);
}

export function applyLook(look: Look, root: HTMLElement): void {
  Object.assign(root.dataset, { theme: look.palette, pattern: look.pattern, type: look.type, shadow: look.shadows ? "on" : "off", tint: look.tint ? "on" : "off" });
  root.style.setProperty("--pa", String(look.strength / 100));
  root.style.setProperty("--fs", String(look.text / 100));
  root.style.setProperty("--hs", String(look.headings / 100));
}

/** The look in use. One saved before themes remembered their changes ("custom") is Code at Night, changed. */
export async function getLook(db: Db): Promise<Look> {
  const saved = await getSetting<Partial<Omit<Look, "theme">> & { theme?: string }>(db, "look", {});
  const theme = saved.theme && saved.theme in THEMES ? (saved.theme as ThemeName) : "marcus-dark";
  const look = { ...THEMES[theme], ...saved, theme };
  if (saved.theme === "custom") await setLook(db, look); // remembered as Code at Night's changes, once
  return look;
}

/** Saves the look in use, and remembers it as the person's version of its theme (or forgets that, if it's as it comes). */
export async function setLook(db: Db, look: Look): Promise<void> {
  const mine = await getSetting<Mine>(db, MINE, {});
  if (isChanged(look)) mine[look.theme] = look;
  else delete mine[look.theme];
  await setSetting(db, "look", look);
  await setSetting(db, MINE, mine);
}
