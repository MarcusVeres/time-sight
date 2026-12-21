// OCCASIONS: birthdays, anniversaries and other days worth knowing about. One is on a date and takes no hours: it counts
// in no total, belongs to no project or chapter, and shows wherever its day does. `yearly`: it comes back every year from
// its own date on (one of 29 February on the 28th, in the years without). Marked on the map (DayPop.svelte).

import type { Db } from "../db";

export interface Occasion {
  id: number;
  name: string;
  day: string;
  yearly: boolean;
  icon: string; // one of lib/icons.ts
}

/** What the pop-up offers: an icon, what it says, and whether such a day usually comes back. */
export const KINDS: { icon: string; name: string; yearly: boolean }[] = [
  { icon: "cake", name: "Birthday", yearly: true },
  { icon: "heart", name: "Anniversary", yearly: true },
  { icon: "gift", name: "Celebration", yearly: true },
  { icon: "plane", name: "Trip", yearly: false },
  { icon: "flag", name: "Milestone", yearly: false },
  { icon: "star", name: "Special day", yearly: false },
];

export const listOccasions = async (db: Db): Promise<Occasion[]> =>
  (await db.all("SELECT id, name, day, yearly, icon FROM occasions ORDER BY day, id")).map((r: any) => ({ ...r, yearly: !!r.yearly }));

const named = (name: string) => {
  const clean = name.trim();
  if (!clean) throw new Error("It needs a name: whose birthday, or what's special");
  return clean;
};

export async function addOccasion(db: Db, o: Omit<Occasion, "id">): Promise<Occasion> {
  const name = named(o.name);
  const [done] = await db.write([{ sql: "INSERT INTO occasions (name, day, yearly, icon) VALUES (?, ?, ?, ?)", params: [name, o.day, o.yearly ? 1 : 0, o.icon] }]);
  return { ...o, name, id: done.lastId };
}

export async function saveOccasion(db: Db, o: Occasion): Promise<void> {
  await db.write([{ sql: "UPDATE occasions SET name = ?, day = ?, yearly = ?, icon = ? WHERE id = ?", params: [named(o.name), o.day, o.yearly ? 1 : 0, o.icon, o.id] }]);
}

export async function removeOccasion(db: Db, id: number): Promise<void> {
  await db.write([{ sql: "DELETE FROM occasions WHERE id = ?", params: [id] }]);
}

export async function restoreOccasion(db: Db, o: Occasion): Promise<void> {
  await db.write([{ sql: "INSERT INTO occasions (id, name, day, yearly, icon) VALUES (?, ?, ?, ?, ?)", params: [o.id, o.name, o.day, o.yearly ? 1 : 0, o.icon] }]);
}

const leap = (year: number) => new Date(year, 1, 29).getMonth() === 1;

/** Its date in a year, or null if it isn't in that one. */
export function fallsOn(o: Occasion, year: number): string | null {
  const own = Number(o.day.slice(0, 4)), date = o.day.slice(5);
  if (year === own) return o.day;
  if (!o.yearly || year < own) return null;
  return `${year}-${date === "02-29" && !leap(year) ? "02-28" : date}`;
}

export const occasionsOn = (list: Occasion[], day: string): Occasion[] => list.filter((o) => fallsOn(o, Number(day.slice(0, 4))) === day);

/** The next ones from today on, each once, soonest first. */
export function comingUp(list: Occasion[], today: string, n = 5): { occasion: Occasion; day: string }[] {
  const year = Number(today.slice(0, 4)), out: { occasion: Occasion; day: string }[] = [];
  for (const occasion of list) {
    const day = [year, year + 1, Number(occasion.day.slice(0, 4))].map((y) => fallsOn(occasion, y)).filter((d): d is string => !!d && d >= today).sort()[0];
    if (day) out.push({ occasion, day });
  }
  return out.sort((a, b) => a.day.localeCompare(b.day) || a.occasion.id - b.occasion.id).slice(0, n);
}
