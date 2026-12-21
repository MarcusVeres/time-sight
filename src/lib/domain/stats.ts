// STATS: what the Stats page says about a stretch of time (the open chapter, a year, or everything): how much of the
// waking hours went to what, how that changed, how much of what was pencilled got done, and the story of one thing (a
// type or a project). Facts from the person's own cards; no goals, scores or advice. Pure: no Db, no screen.

import { addDays, dayText, rangeText } from "../time";
import type { Block } from "./blocks";
import type { Chapter } from "./chapters";
import { rhythms, stacks, type Part } from "./insights";
import type { Plan } from "./plan";
import type { Project } from "./projects";
import { bands, chapterOn, weekOf } from "./roam";
import type { Type } from "./types";

export type Scope = "chapter" | "year" | "all";
/** first to last: the days shown. from to until: the ones lived so far, since anything was kept (from > until: none). */
export interface Period { first: string; last: string; from: string; until: string }

const min = (a: string, b: string) => (a < b ? a : b), max = (a: string, b: string) => (a > b ? a : b);
const sum = (blocks: Block[], done?: boolean) => blocks.reduce((a, b) => a + (done === undefined || b.done === done ? b.end - b.start : 0), 0);
const daysIn = (first: string, last: string) => Math.round((Date.parse(last) - Date.parse(first)) / 86_400_000) + 1;

/** A chapter counts from its own first day; a year and everything only from the first card there is: before it, nothing
 * was kept, which isn't the same as nothing done. */
export function period(scope: Scope, chapter: Plan, year: number, blocks: Block[], today: string): Period {
  if (scope === "chapter") return { first: chapter.first, last: chapter.last, from: chapter.first, until: min(chapter.last, today) };
  const kept = blocks.reduce((a, b) => min(a, b.day), today), end = blocks.reduce((a, b) => max(a, b.day), today);
  if (scope === "all") return { first: kept, last: end, from: kept, until: today };
  const first = `${year}-01-01`, last = `${year}-12-31`, from = max(first, kept);
  return { first: min(from, last), last: max(min(from, last), min(last, end)), from, until: min(last, today) };
}

export const inside = (blocks: Block[], p: { first: string; last: string }): Block[] => blocks.filter((b) => b.day >= p.first && b.day <= p.last);

/** The waking hours of the days lived so far: each day's by the chapter that has it, or by `shape`. */
export function wakingHours(p: Period, chapters: Chapter[], shape: Plan): number {
  let hours = 0;
  for (let d = p.from; d <= p.until; d = addDays(d, 1)) { const c = chapterOn(chapters, d) ?? shape; hours += c.bed - c.wake; }
  return hours;
}

/** What was done in the days lived so far, by thing, the biggest first; and the waking hours it's a share of. */
export function life(p: Period, blocks: Block[], projects: Project[], chapters: Chapter[], shape: Plan): { waking: number; done: number; parts: Part[] } {
  const mine = blocks.filter((b) => b.done && b.day >= p.from && b.day <= p.until);
  return { waking: wakingHours(p, chapters, shape), done: sum(mine), parts: whole(mine, projects) };
}

const whole = (blocks: Block[], projects: Project[]): Part[] => stacks(blocks.map((b) => ({ ...b, day: "all" })), ["all"], projects)[0];

export type Unit = "day" | "week" | "month";
export interface Bucket { key: string; label: string; title: string }

/** The bars of a period: days up to three weeks, weeks up to half a year, then months; every one, empty or not. */
export function buckets(p: Period, begins = 1): { unit: Unit; list: Bucket[] } {
  const n = daysIn(p.first, p.last), unit: Unit = n <= 21 ? "day" : n <= 183 ? "week" : "month", list = new Map<string, Bucket>();
  for (let d = p.first; d <= p.last; d = addDays(d, 1)) {
    const key = bucketOf(d, unit, begins);
    if (list.has(key)) continue;
    const month = dayText(d, { year: false }).split(" ")[1];
    list.set(key, unit === "day" ? { key, label: String(Number(d.slice(8))), title: dayText(d, { weekday: true, year: false }) }
      : unit === "week" ? { key, label: `${Number(key.slice(8))} ${dayText(key).split(" ")[1].slice(0, 3)}`, title: rangeText(key, addDays(key, 6)) }
      : { key, label: key.endsWith("-01") ? key.slice(0, 4) : month.slice(0, 3), title: `${month} ${d.slice(0, 4)}` });
  }
  return { unit, list: [...list.values()] };
}

const bucketOf = (day: string, unit: Unit, begins: number) => (unit === "day" ? day : unit === "week" ? weekOf(day, begins).first : day.slice(0, 7));

export const overTime = (list: Bucket[], unit: Unit, blocks: Block[], projects: Project[], begins = 1): Part[][] =>
  stacks(blocks.map((b) => ({ ...b, day: bucketOf(b.day, unit, begins) })), list.map((b) => b.key), projects);

export interface Kept { key: string; name: string; color: number; of: string[]; done: number; all: number }

/** Of the hours placed on days gone by, the ones done, thing by thing, the most hours first. Today isn't over yet. */
export function kept(blocks: Block[], projects: Project[], today: string): Kept[] {
  const rows = new Map<string, Kept>();
  for (const p of whole(blocks.filter((b) => b.day < today), projects)) {
    const r = rows.get(p.key) ?? { key: p.key, name: p.name, color: p.color, of: [], done: 0, all: 0 };
    r.all += p.hours;
    if (p.done) r.done += p.hours;
    r.of = [...new Set([...r.of, ...p.of.map((x) => x.name)])];
    rows.set(p.key, r);
  }
  return [...rows.values()].sort((a, b) => b.all - a.all || a.name.localeCompare(b.name));
}

// ---- one thing ----
/** A type (0: the projects without one) or a project; null: everything. */
export type Pick = { kind: "type" | "project"; id: number } | null;

export const pickedOf = (projects: Project[], pick: Pick): Project[] =>
  !pick ? projects : projects.filter((p) => (pick.kind === "project" ? p.id === pick.id : (p.typeId ?? 0) === pick.id));

/** Painted projects with a picked project standing on its own, even where its type is drawn as one. */
export const standOut = (projects: Project[], pick: Pick): Project[] =>
  pick?.kind !== "project" ? projects : projects.map((p) => (p.id === pick.id ? { ...p, kin: "picked", type: p.name } : p));

export interface Branch { id: number; name: string; color: number; icon: string | null; hours: number; projects: { project: Project; hours: number }[] }

/** The things with cards in a period, under their types, by hours done; the ones without a type last. */
export function tree(blocks: Block[], projects: Project[], types: Type[]): Branch[] {
  const placed = new Set(blocks.map((b) => b.projectId));
  return [...types, { id: 0, name: "No type", color: 0, icon: null }].map((t) => {
    const mine = projects.filter((p) => placed.has(p.id) && (p.typeId ?? 0) === t.id)
      .map((project) => ({ project, hours: sum(blocks.filter((b) => b.projectId === project.id), true) }))
      .sort((a, b) => b.hours - a.hours || a.project.name.localeCompare(b.project.name));
    return { id: t.id, name: t.name, color: t.color, icon: t.icon, hours: mine.reduce((a, p) => a + p.hours, 0), projects: mine };
  }).filter((b) => b.projects.length).sort((a, b) => Number(a.id === 0) - Number(b.id === 0) || b.hours - a.hours || a.name.localeCompare(b.name));
}

export interface Story {
  done: number; plan: number;
  rate: number | null; // the share done of what was placed on days gone by
  perWeek: number | null; // hours done a week, once there are two weeks to speak of
  first: string | null; last: string | null; // the first and last day something was done
  often: { label: string; projectId: number; count: number; hours: number }[];
  chapters: { chapter: Chapter; hours: number }[];
}

export function story(p: Period, blocks: Block[], chapters: Chapter[], today: string): Story {
  const done = blocks.filter((b) => b.done), past = blocks.filter((b) => b.day < today), all = sum(past), lived = p.from <= p.until ? daysIn(p.from, p.until) : 0;
  const days = done.map((b) => b.day).sort();
  return {
    done: sum(done), plan: sum(blocks, false), rate: all ? sum(past, true) / all : null,
    perWeek: lived >= 14 && done.length ? sum(done) / (lived / 7) : null,
    first: days[0] ?? null, last: days[days.length - 1] ?? null,
    often: rhythms(done, 6).map((r) => ({ ...r, hours: sum(done.filter((b) => b.projectId === r.projectId && b.label.toLowerCase() === r.label.toLowerCase())) })),
    chapters: bands(chapters, p.first, p.last).map(({ chapter }) => ({ chapter, hours: sum(inside(done, chapter)) })).filter((c) => c.hours > 0),
  };
}

/** The lines of a scale up to a value: at most five of them, on round numbers. */
export function ticks(top: number): number[] {
  let step = 1;
  for (const s of [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000]) { step = s; if (top / s <= 4) break; }
  return Array.from({ length: Math.ceil(Math.max(top, 1) / step) + 1 }, (_, i) => i * step);
}
