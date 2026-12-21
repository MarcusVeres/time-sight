// TIME, as the app writes it: a 24-hour clock (08:30, 24:00 for the day's end), hours as "2.5 h", days as local ISO
// dates (YYYY-MM-DD). Hours of the day are decimals: 8.5 is 08:30. Pure: no Db, no screen.

const pad = (n: number) => String(n).padStart(2, "0");

/** A local date as YYYY-MM-DD (not UTC: the day the person is living). */
export const isoDate = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** The ISO date n days after (or before) another. */
export function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return isoDate(new Date(y, m - 1, d + n));
}

/** 8.5 -> "08:30", 24 -> "24:00". */
export function clock(h: number): string {
  const whole = Math.floor(h), minutes = Math.round((h - whole) * 60);
  return `${pad(whole)}:${pad(minutes)}`;
}

export const hoursText = (n: number): string => `${new Intl.NumberFormat("en", { maximumFractionDigits: 2 }).format(n)} h`;

/** The time of day now, as a decimal hour. */
export const nowHour = (d: Date): number => d.getHours() + d.getMinutes() / 60;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "14 July 2027"; its weekday first and its year last, or not. */
export function dayText(iso: string, o: { weekday?: boolean; year?: boolean } = {}): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${o.weekday ? `${new Date(iso + "T12:00").toLocaleDateString("en", { weekday: "long" })} ` : ""}${d} ${MONTHS[m - 1]}${o.year === false ? "" : ` ${y}`}`;
}

/** "17 – 28 December 2026"; months and years are written once when they're shared. */
export function rangeText(first: string, last: string): string {
  const [y1, m1, d1] = first.split("-").map(Number), [y2, m2, d2] = last.split("-").map(Number);
  const full = (y: number, m: number, d: number) => `${d} ${MONTHS[m - 1]} ${y}`;
  if (first === last) return full(y1, m1, d1);
  if (y1 !== y2) return `${full(y1, m1, d1)} – ${full(y2, m2, d2)}`;
  if (m1 !== m2) return `${d1} ${MONTHS[m1 - 1]} – ${full(y2, m2, d2)}`;
  return `${d1} – ${full(y2, m2, d2)}`;
}
