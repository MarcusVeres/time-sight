// FREE ROAM: what the map of the year draws (RoamYear.svelte, a row per month; RoamYears.svelte, years down and months
// across), and where a click on it lands: the chapter that has the day, or the day's own week, which belongs to no
// chapter. `begins`: the day weeks begin on (0 Sunday, 1 Monday, 6 Saturday). Pure: no Db, no screen.

import { addDays } from "../time";
import type { Block } from "./blocks";
import type { Chapter } from "./chapters";
import { biggest, inPlan, stacks, type Part } from "./insights";
import type { Project } from "./projects";

const pad = (n: number) => String(n).padStart(2, "0");
/** A day's place in its week, from 0. */
export const weekday = (iso: string, begins = 1) => (new Date(iso + "T12:00").getDay() - begins + 7) % 7;
const length = (year: number, month: number) => new Date(year, month, 0).getDate(); // month 1 to 12

/** The week a day is in. */
export function weekOf(day: string, begins = 1): { first: string; last: string } {
  const first = addDays(day, -weekday(day, begins));
  return { first, last: addDays(first, 6) };
}

export interface MonthRow { month: string; pad: number; days: string[] }

/** Months in a row, from "2026-10" on, a row of days each; `pad` empty places first, so the weekdays line up (37 columns). */
export const monthRows = (from: string, count: number, begins = 1): MonthRow[] => Array.from({ length: count }, (_, i) => {
  const at = Number(from.slice(0, 4)) * 12 + Number(from.slice(5)) - 1 + i, year = Math.floor(at / 12), m = (at % 12) + 1, month = `${year}-${pad(m)}`;
  return { month, pad: weekday(month + "-01", begins), days: Array.from({ length: length(year, m) }, (_, d) => `${month}-${pad(d + 1)}`) };
});
export const yearRows = (year: number, begins = 1): MonthRow[] => monthRows(`${year}-01`, 12, begins);

export interface Band { chapter: Chapter; lane: number }

/** The chapters touching these days, each in the first lane that's free: ones that overlap sit one under the other. */
export function bands(chapters: Chapter[], first: string, last: string): Band[] {
  const ends: string[] = [];
  return chapters.filter((c) => c.first <= last && c.last >= first)
    .sort((a, b) => a.first.localeCompare(b.first) || b.last.localeCompare(a.last) || a.id - b.id)
    .map((chapter) => {
      const free = ends.findIndex((end) => end < chapter.first), lane = free < 0 ? ends.length : free;
      ends[lane] = chapter.last;
      return { chapter, lane };
    });
}

/** The chapter a day opens: of several, the shortest (a week inside a month). */
export function chapterOn(chapters: Chapter[], day: string): Chapter | undefined {
  const span = (c: Chapter) => Date.parse(c.last) - Date.parse(c.first);
  return chapters.filter((c) => c.first <= day && day <= c.last).sort((a, b) => span(a) - span(b) || a.id - b.id)[0];
}

/** Where a chapter lies along a year whose months are all drawn equally wide: its left edge and width, 0 to 1. */
export function alongYear(c: { first: string; last: string }, year: number): { left: number; width: number } {
  const at = (iso: string, end: number) => {
    const [y, m, d] = iso.split("-").map(Number);
    return y < year ? 0 : y > year ? 1 : (m - 1 + (d - 1 + end) / length(y, m)) / 12;
  };
  const left = at(c.first, 0);
  return { left, width: at(c.last, 1) - left };
}

/** The years worth showing: from the first thing kept (or this year) to the last, and always the next one. */
export function yearsOf(chapters: Chapter[], blocks: Block[], today: string): number[] {
  const now = Number(today.slice(0, 4)), all = [now, now + 1, ...chapters.flatMap((c) => [c.first, c.last]).concat(blocks.map((b) => b.day)).map((d) => Number(d.slice(0, 4)))];
  const from = all.reduce((a, b) => Math.min(a, b)), to = all.reduce((a, b) => Math.max(a, b));
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

export interface Weight { done: number; plan: number; perDay: number | null; parts: Part[] }

/** What a chapter (or a day) came to, to lay beside others: its hours, how many were done a day (of its days so far; null before it
 * has begun), and what they were made of, done first, the biggest first. */
export function weigh(c: { first: string; last: string }, history: Block[], projects: Project[], today: string): Weight {
  const mine = inPlan(history, c as Chapter), sum = (done: boolean) => mine.reduce((a, b) => a + (b.done === done ? b.end - b.start : 0), 0);
  const until = c.last < today ? c.last : today, days = Math.round((Date.parse(until) - Date.parse(c.first)) / 86_400_000) + 1;
  return { done: sum(true), plan: sum(false), perDay: days > 0 ? sum(true) / days : null, parts: stacks(mine.map((b) => ({ ...b, day: "all" })), ["all"], projects)[0] };
}

export interface Sum { done: number; plan: number; projectId: number }

/** The hours of each day ("2027-01-04") or month ("2027-01") that has any, and the thing that took the most of them:
 * of what's done, or of what's pencilled when nothing is yet. */
export function sums(blocks: Block[], by: "day" | "month", projects: Project[]): Map<string, Sum> {
  const groups = new Map<string, Block[]>();
  for (const b of blocks) {
    const key = by === "day" ? b.day : b.day.slice(0, 7), mine = groups.get(key);
    if (mine) mine.push({ ...b, day: key }); else groups.set(key, [{ ...b, day: key }]);
  }
  return new Map([...groups].map(([key, mine]) => {
    const hours = (done: boolean) => mine.reduce((a, b) => a + (b.done === done ? b.end - b.start : 0), 0);
    const top = (biggest(mine, key, true, projects) ?? biggest(mine, key, false, projects))!;
    return [key, { done: hours(true), plan: hours(false), projectId: top.projectId }];
  }));
}
