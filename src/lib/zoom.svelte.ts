// ZOOM, on every screen (lib/units.ts): by default it stretches the timeline (the days, both ways) and nothing else;
// "Everything at once" (Settings) sizes text, panels and all with it. 1x is the size the themes were set at; the window
// decides only how much is shown. Changed with Ctrl (Cmd on a Mac) and the wheel, a touchpad's pinch, Ctrl + plus,
// minus and 0, or the top bar's - and +. Remembered on this computer, not in a core. ("scale": the key "zoom" held a
// zoom with other steps.)

import { FILE } from "./brand";
import { ZOOMS } from "./units";

const KEY = `${FILE}.scale`, ALL = `${FILE}.zoomAll`;
const saved = Number(globalThis.localStorage?.getItem(KEY));

export const zoom = $state({ at: ZOOMS.includes(saved) ? saved : 1, all: globalThis.localStorage?.getItem(ALL) === "1" });

/** Sets it, remembered. */
export function setZoom(z: number) {
  zoom.at = z;
  localStorage.setItem(KEY, String(z));
}

/** What the zoom sizes: the timeline only (false), or everything at once (true). Remembered. */
export function setZoomAll(all: boolean) {
  zoom.all = all;
  localStorage.setItem(ALL, all ? "1" : "0");
}

/** Steps it in (1) or out (-1), and says the new size (null at either end, where nothing changed). */
export function stepZoom(by: number): number | null {
  const i = ZOOMS.indexOf(zoom.at), j = Math.min(ZOOMS.length - 1, Math.max(0, (i < 0 ? ZOOMS.indexOf(1) : i) + by));
  if (j === i) return null;
  setZoom(ZOOMS[j]);
  return ZOOMS[j];
}

/** How a zoom reads: "Zoom 1.25x". */
export const zoomText = (z: number) => `Zoom ${z}×`;
