// THE FIRST CHAPTER (Marcus, 2026-12-21): a new person draws it themselves, on a map of the months around today, and then
// clicks it to go in. FirstChapter.svelte shows it. The setting "guide" says how far they are, so it goes on where it was
// left: draw (there's no chapter yet), enter (there is, not gone into yet), or none (everyone else).

import type { Db } from "../db";
import { rangeText } from "../time";
import { addChapter, lastDay, listChapters } from "./chapters";
import { defaultPlan } from "./plan";
import { getSetting, setSetting } from "./settings";

export type Guide = "draw" | "enter" | "none";

export const getGuide = (db: Db): Promise<Guide> => getSetting<Guide>(db, "guide", "none");
export const setGuide = (db: Db, g: Guide): Promise<void> => setSetting(db, "guide", g);

/** What a pull over these days makes: from today on, a year at most; null when all of it is over already. One day only (a
 * click) is taken as where it begins: a week from there. */
export function firstDays(first: string, last: string, today: string): { first: string; last: string } | null {
  if (last < today) return null;
  const from = first < today ? today : first, end = first === last ? lastDay(from, "week") : last, most = lastDay(from, "month").replace(/^\d+/, (y) => String(Number(y) + 1));
  return { first: from, last: end > most ? most : end };
}

/** Makes the first chapter of these days, named by them, and opens it; the next step is to go in. */
export async function drawFirst(db: Db, days: { first: string; last: string }): Promise<void> {
  if (!(await listChapters(db)).length) await addChapter(db, { ...defaultPlan(days.first), ...days, name: rangeText(days.first, days.last) }, []);
  await setGuide(db, "enter");
}

/** Takes it back, to draw another: only while it's the only one and nothing is in it. */
export async function redrawFirst(db: Db): Promise<void> {
  const [{ n }] = await db.all<{ n: number }>("SELECT (SELECT COUNT(*) FROM blocks) + (SELECT COUNT(*) FROM budgets) + (SELECT COUNT(*) FROM chapters) AS n");
  if (n !== 1) return;
  await db.write([{ sql: "DELETE FROM chapters" }]);
  await setGuide(db, "draw");
}
