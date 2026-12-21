// THE UNIT: one quarter hour on the calendar, a whole number of pixels, and the measure of everything else (line
// heights, gaps, rows, the paper's squares). The window's height sets it: header 5 + calendar at least 73 + status
// about 2.4, so 81 units. A day is never narrower than NARROWEST, so a card can always say its name: a chapter with more
// days than fit scrolls sideways (Days, Month and the map show it whole). The calendar takes every whole unit left, so nothing gaps below it. Zoom widens the days at
// any step; only whole steps (2x, 3x) stretch the hours, so cards stay on the paper's lines. Pure.

const NARROWEST = 3.6; // units

export const ZOOMS = [1, 1.25, 1.5, 2, 3];

export function units(o: { innerHeight: number; calWidth: number; days: number; zoom: number }) {
  const u = Math.max(8, Math.floor(o.innerHeight / 81));
  const zv = Math.max(1, Math.floor(o.zoom));
  const calu = Math.max(73, Math.floor((o.innerHeight - u * 7.4) / u));
  const dw = Math.floor(Math.max((o.calWidth - 5 * u) / Math.max(1, o.days), NARROWEST * u) * o.zoom);
  return { u, zv, calu, dw, slim: dw < Math.max(6.5 * u, 84), compact: dw < 5.5 * u };
}

/** Where the calendar opens: scrolled to the bottom, 24:00 last (5 units of day tiles + 96 of the day per zoom step). */
export const openingScroll = (u: number, zv: number, calu: number): number => Math.max(0, 5 + 96 * zv - calu) * u;
