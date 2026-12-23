// THE UNIT: a whole number of pixels, the measure of everything (text, line heights, gaps, rows, the paper's squares):
// 13 px, the unit a 1920x1080 screen in full had when the themes' text sizes were set. The window doesn't change it: it
// decides only how much is shown (Marcus, 2026-12-23). THE ZOOM stretches the timeline, its days both ways: a quarter
// hour is the unit times the zoom (zv, kept to whole pixels so cards sit on the rows), and days widen with it. Text,
// panels and buttons stay put: "I just wanted the timeline to zoom in and out". Who asks for it ("Everything at once",
// lib/zoom.svelte.ts) gets the unit itself zoomed instead, text and all. Below 1x the timeline shrinks to show more:
// days share the width when they fit, and are never narrower than DAY units times the zoom. Pure.

export const BASE = 13; // px: the unit at 1x
const DAY = 6.5; // units: the narrowest a day gets at 1x, as wide as a card can be and still say its name, icon and hours

/** The zoom's steps; 1x is the size the themes were set at. */
export const ZOOMS = [0.5, 0.6, 0.75, 0.9, 1, 1.25, 1.5, 2, 2.5, 3];

export function units(o: { innerHeight: number; calWidth: number; days: number; zoom: number; all?: boolean }) {
  const u = Math.max(6, Math.round(BASE * (o.all ? o.zoom : 1)));
  const t = o.all ? 1 : o.zoom; // the timeline's own zoom
  const zv = Math.max(4, Math.round(u * t)) / u;
  const calu = Math.max(8, Math.floor((o.innerHeight - u * 7.4) / u));
  const fill = (o.calWidth - 5 * u) / Math.max(1, o.days);
  const dw = Math.floor(t >= 1 ? Math.max(fill, DAY * u) * t : Math.max(fill, DAY * u * t));
  return { u, zv, calu, dw, slim: dw < Math.max(Math.floor(DAY * u), 84), compact: dw < 5.5 * u };
}

/** Where the calendar opens: scrolled to the bottom, 24:00 last (5 units of day tiles + 96 quarter hours of the day, stretched by the zoom). */
export const openingScroll = (u: number, zv: number, calu: number): number => Math.max(0, 5 + 96 * zv - calu) * u;
