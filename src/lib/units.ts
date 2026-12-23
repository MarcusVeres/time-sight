// THE UNIT: one quarter hour on the calendar, a whole number of pixels, and the measure of everything else (text, line
// heights, gaps, rows, the paper's squares). The zoom sets it, and nothing else does: at 1x it's 13 px, the unit a 1920x1080
// screen in full had when the themes' text sizes were set (Marcus, 2026-12-23: "Zoom should dictate the size of the
// days... window size dictates how much is shown"). So a bigger window shows more hours and days, not bigger ones; a
// smaller one scrolls. Days share the width when they fit, and are never narrower than DAY units: past that, the
// chapter scrolls sideways. zv stays 1: the zoom stretches the hours through the unit itself. Pure.

export const BASE = 13; // px: the unit at 1x
const DAY = 6.5; // units: the narrowest a day gets, as wide as a card can be and still say its name, icon and hours

/** The zoom's steps; 1x is the size the themes were set at. */
export const ZOOMS = [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];

export function units(o: { innerHeight: number; calWidth: number; days: number; zoom: number }) {
  const u = Math.max(6, Math.round(BASE * o.zoom));
  const zv = 1;
  const calu = Math.max(8, Math.floor((o.innerHeight - u * 7.4) / u));
  const dw = Math.floor(Math.max((o.calWidth - 5 * u) / Math.max(1, o.days), DAY * u));
  return { u, zv, calu, dw, slim: dw < Math.max(Math.floor(DAY * u), 84), compact: dw < 5.5 * u };
}

/** Where the calendar opens: scrolled to the bottom, 24:00 last (5 units of day tiles + 96 of the day per zoom step). */
export const openingScroll = (u: number, zv: number, calu: number): number => Math.max(0, 5 + 96 * zv - calu) * u;
