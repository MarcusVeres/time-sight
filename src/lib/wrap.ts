// HOURS THAT WRAP: the calendar's day, drawn a few times one under another, so scrolling past 24:00 meets the same
// day's 00:00 again, like turning a globe (nothing moves to another date). Between two copies is a small gap, the day's
// seam. Positions are hours down the whole drawing, gaps included (`gap`: its size in hours at this zoom): copy k starts
// at k * (24 + gap). The view rests in the middle copy; when a scroll ends elsewhere, recenter() is the same hour there.

export const COPIES = 5;
export const MIDDLE = 2;
/** The gap, in rows (a row: a quarter hour, the unit stretched by the zoom, lib/units.ts): one row of the paper, so its
 *  lines stay in step in every copy. The same number of hours at every zoom. */
export const GAP_UNITS = 1;

const DAY = 24;

/** Where an hour of a copy is, as CSS (--u the unit, --z how far the zoom stretches it: a row is u times z). */
export const hourTop = (hour: number, copy: number): string =>
  `calc(var(--u) * var(--z) * ${copy * (DAY * 4 + GAP_UNITS) + hour * 4})`;

/** The copy a position is in; the gap belongs to the day above it. */
export const copyOf = (at: number, gap: number): number => Math.max(0, Math.min(COPIES - 1, Math.floor(at / (DAY + gap))));

/** The same hour in the middle copy. */
export const recenter = (at: number, gap: number): number => at + (MIDDLE - copyOf(at, gap)) * (DAY + gap);

/** The copies to draw a card in (start to end, 0-24): where it's in view, and `margin` hours beyond (a fast scroll
 * paints before the page hears of it); the one most in view first. In the middle one if none, so it's always there. */
export function copiesShown(start: number, end: number, viewTop: number, viewHours: number, gap: number, margin = 8): number[] {
  const seen = (k: number) => Math.min(k * (DAY + gap) + end, viewTop + viewHours) - Math.max(k * (DAY + gap) + start, viewTop); // hours in view
  const shown = Array.from({ length: COPIES }, (_, k) => k).filter((k) => seen(k) > -margin);
  return shown.length ? shown.sort((a, b) => Math.max(0, seen(b)) - Math.max(0, seen(a)) || a - b) : [MIDDLE];
}

/** A position's hour within one copy, stopping at its midnights: what's pressed in one copy stays in it. */
export const hourIn = (copy: number, at: number, gap: number): number => Math.max(0, Math.min(DAY, at - copy * (DAY + gap)));

/** Where to scroll to put `hour` at the top: the nearest way round from `from`. */
export function nearest(hour: number, from: number, gap: number): number {
  const all = Array.from({ length: COPIES }, (_, k) => k * (DAY + gap) + hour);
  return all.reduce((a, b) => (Math.abs(b - from) < Math.abs(a - from) ? b : a));
}
