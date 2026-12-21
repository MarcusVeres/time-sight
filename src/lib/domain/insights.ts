// INSIGHTS: what the screen shows about the blocks, worked out from them alone. Pure: no Db, no screen.
// Callers pass the blocks of the plan's days (inPlan), so a block outside the period is kept in the core but counted
// nowhere. Hours are decimals.

import type { Block } from "./blocks";
import { planDays, type Plan } from "./plan";
import type { Project } from "./projects";

const hours = (bs: Block[]) => bs.reduce((a, b) => a + b.end - b.start, 0);

export function inPlan(blocks: Block[], plan: Plan): Block[] {
  const days = new Set(planDays(plan));
  return blocks.filter((b) => days.has(b.day));
}

export const tally = (blocks: Block[], projectId: number) => {
  const mine = blocks.filter((b) => b.projectId === projectId);
  return { done: hours(mine.filter((b) => b.done)), plan: hours(mine.filter((b) => !b.done)) };
};

export const dayBlocks = (blocks: Block[], day: string): Block[] => blocks.filter((b) => b.day === day);

/** empty: nothing placed; none, some or all of it done. */
export function dayState(blocks: Block[], day: string): "empty" | "none" | "some" | "all" {
  const mine = dayBlocks(blocks, day), done = mine.filter((b) => b.done).length;
  return !mine.length ? "empty" : done === mine.length ? "all" : done ? "some" : "none";
}

/** The project with the most hours on a day (done only, unless onlyDone is false). Given projects painted by type, the
 * one that stands for the type with the most: its own biggest. */
export function biggest(blocks: Block[], day: string, onlyDone = true, projects: Project[] = []): { projectId: number; hours: number } | null {
  const by = new Map<number, number>();
  for (const b of dayBlocks(blocks, day)) if (b.done || !onlyDone) by.set(b.projectId, (by.get(b.projectId) ?? 0) + b.end - b.start);
  const kin = new Map(projects.map((p) => [p.id, p.kin])), shared = new Map<string, number>();
  for (const [id, h] of by) { const k = kin.get(id); if (k) shared.set(k, (shared.get(k) ?? 0) + h); }
  const together = (id: number) => shared.get(kin.get(id) ?? "") ?? by.get(id)!;
  const [top] = [...by].sort((a, b) => together(b[0]) - together(a[0]) || b[1] - a[1]);
  return top ? { projectId: top[0], hours: top[1] } : null;
}

/** When sleep really ended and began: the usual edges, pushed out by anything done beyond them. */
export function sleepEdges(blocks: Block[], day: string, plan: Plan): [number, number] {
  const done = dayBlocks(blocks, day).filter((b) => b.done);
  return [Math.min(plan.wake, ...done.map((b) => b.start)), Math.max(plan.bed, ...done.map((b) => b.end))];
}

/** The open stretch around a clicked hour, between its neighbours (and wake and bed, unless the click is outside
 * them). Wider than three hours, two hours are offered from the click, floored to a half hour. */
export function gapAround(blocks: Block[], day: string, hour: number, plan: Plan): [number, number] {
  hour = Math.min(hour, 23.75); // at the very end of the day, its last quarter hour
  let lo = hour < plan.wake ? 0 : plan.wake, hi = hour >= plan.bed ? 24 : plan.bed;
  for (const b of dayBlocks(blocks, day)) {
    if (b.end <= hour) lo = Math.max(lo, b.end);
    if (b.start > hour) hi = Math.min(hi, b.start);
  }
  if (hi - lo > 3) {
    const s = Math.max(lo, Math.floor(hour * 2) / 2);
    return [s, Math.min(hi, s + 2)];
  }
  return [lo, hi];
}

/** The things done most often (placed at least twice), most first. A thing is a label in a project, in any case: the
 * same word in two projects is two things. */
export function rhythms(blocks: Block[], n = 5): { label: string; projectId: number; count: number }[] {
  const by = new Map<string, { label: string; projectId: number; count: number }>();
  for (const b of blocks) {
    const key = thingKey(b), r = by.get(key) ?? { label: b.label, projectId: b.projectId, count: 0 };
    r.count++;
    by.set(key, r);
  }
  return [...by.values()].filter((r) => r.count >= 2).sort((a, b) => b.count - a.count).slice(0, n);
}

export const thingKey = (b: { projectId: number; label: string }): string => `${b.projectId}:${b.label.toLowerCase()}`;

/** Of the hours placed for a project on days before today, the share done; null when there are none yet. */
export function usualRate(blocks: Block[], projectId: number, today: string): number | null {
  const past = blocks.filter((b) => b.projectId === projectId && b.day < today), all = hours(past);
  return all ? hours(past.filter((b) => b.done)) / all : null;
}

/** value as a percent of max: 0 when max is 0, above 100 when over. */
export const percent = (value: number, max: number): number => (max > 0 ? (value / max) * 100 : 0);

export interface Part { key: string; name: string; color: number; done: boolean; hours: number; of: { name: string; hours: number }[] }

/** Each day's hours as a stack: done first, pencilled above, and in both the same order every day (the most hours over
 * all the days at the bottom), so a colour can be followed across them. Projects painted by type stack as their type
 * (`of` says which projects); the ones without one together, on top. */
export function stacks(blocks: Block[], days: string[], projects: Project[]): Part[][] {
  const who = new Map(projects.map((p) => {
    const none = !p.kin && p.color === 0;
    return [p.id, { key: p.kin ?? (none ? "none" : `project ${p.id}`), name: p.kin ? (p.type ?? p.name) : none ? "No type" : p.name, color: p.color, project: p.name }];
  }));
  const seen = new Set(days), overall = new Map<string, number>();
  for (const b of blocks) {
    const w = who.get(b.projectId);
    if (w && seen.has(b.day)) overall.set(w.key, (overall.get(w.key) ?? 0) + b.end - b.start);
  }
  const rank = new Map([...overall].sort((a, b) => Number(a[0] === "none") - Number(b[0] === "none") || b[1] - a[1]).map(([key], i) => [key, i]));
  return days.map((day) => {
    const parts = new Map<string, Part>();
    for (const b of blocks) {
      const w = who.get(b.projectId);
      if (!w || b.day !== day) continue;
      const id = `${w.key}:${b.done}`, h = b.end - b.start;
      const p = parts.get(id) ?? { key: w.key, name: w.name, color: w.color, done: b.done, hours: 0, of: [] };
      p.hours += h;
      const mine = p.of.find((x) => x.name === w.project);
      if (mine) mine.hours += h; else p.of.push({ name: w.project, hours: h });
      parts.set(id, p);
    }
    for (const p of parts.values()) p.of.sort((a, b) => b.hours - a.hours);
    return [...parts.values()].sort((a, b) => Number(b.done) - Number(a.done) || rank.get(a.key)! - rank.get(b.key)!);
  });
}
