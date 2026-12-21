// PATTERNS: how the next chapter comes about, the person's choice (the setting "pattern"). By hand: only when they start
// one. Suggest: the next one shows faintly on the map, and a click keeps it. Make: it's made for them, one at a time,
// once the latest is under way. Nothing is made or suggested while one is already waiting ahead.
// The next one follows the latest, takes its projects along, and scales their hours to its own free time.
// Made once per chapter (the setting "patternAfter"): one that's undone or removed doesn't come back by itself.

import type { Db } from "../db";
import { rangeText } from "../time";
import { addChapter, lastDay, latestChapter, listChapters, nextChapter, type Chapter, type Length } from "./chapters";
import { freeHours, type Plan } from "./plan";
import { getSetting, setSetting } from "./settings";

export interface Pattern {
  mode: "hand" | "suggest" | "make";
  length: Length;
}

const BY_HAND: Pattern = { mode: "hand", length: "week" };

export const getPattern = async (db: Db): Promise<Pattern> => ({ ...BY_HAND, ...(await getSetting<Partial<Pattern>>(db, "pattern", {})) });

/** Choosing again also lets it make the one after the latest chapter again. */
export async function setPattern(db: Db, p: Pattern): Promise<void> {
  await setSetting(db, "pattern", p);
  await setSetting(db, "patternAfter", 0);
}

/** The days of the next chapter, or null while one is waiting ahead. */
export function following(chapters: Chapter[], today: string, length: Length): Plan | null {
  if (!chapters.length || latestChapter(chapters).first > today) return null;
  const next = nextChapter(chapters, today);
  return { ...next, last: lastDay(next.first, length) };
}

/** Adds these days as a chapter that takes the latest one's projects along, their hours scaled to its free time and
 * rounded to whole ones (a project with any keeps at least one). It doesn't open. */
export async function addFollowing(db: Db, plan: Plan): Promise<Chapter> {
  const from = latestChapter(await listChapters(db)), was = freeHours(from), share = was > 0 ? freeHours(plan) / was : 1;
  const had = await db.all<{ projectId: number; hours: number }>("SELECT project_id AS projectId, hours FROM budgets WHERE chapter_id = ? ORDER BY project_id", [from.id]);
  const chapter = { ...plan, name: rangeText(plan.first, plan.last) };
  const id = await addChapter(db, chapter, had.map((b) => ({ projectId: b.projectId, hours: b.hours > 0 ? Math.max(1, Math.round(b.hours * share)) : 0 })), false);
  return { ...chapter, id };
}

/** Makes the next chapter if the pattern says to and it's time; returns it, or null. */
export async function continueChapters(db: Db, today: string): Promise<Chapter | null> {
  const pattern = await getPattern(db);
  if (pattern.mode !== "make") return null;
  const chapters = await listChapters(db), plan = following(chapters, today, pattern.length);
  if (!plan) return null;
  const after = latestChapter(chapters).id;
  if ((await getSetting(db, "patternAfter", 0)) === after) return null;
  const made = await addFollowing(db, plan);
  await setSetting(db, "patternAfter", after);
  return made;
}
