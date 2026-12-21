// A CHAPTER'S DAYS: which days it covers (first to last, inclusive) and the shape of a day (wake, bed, hours for eating,
// whenever that happens). Free hours = every day's waking hours less eating: what budgets are given out of. checkPlan
// says what's wrong with one. Pure; chapters themselves: chapters.ts.

import { addDays } from "../time";

export interface Plan {
  first: string;
  last: string;
  wake: number;
  bed: number;
  eating: number;
}

export const defaultPlan = (today: string): Plan => ({ first: today, last: addDays(today, 11), wake: 8, bed: 23, eating: 0 });

const realDate = (iso: string) => /^\d{4}-\d{2}-\d{2}$/.test(iso) && addDays(iso, 0) === iso;
const quarter = (h: number) => Math.round(h * 4) / 4;

/** A plan as typed: snapped to quarter hours, or what's wrong with it, in words. */
export function checkPlan(p: Plan): { plan: Plan } | { error: string } {
  if (!realDate(p.first)) return { error: "The first day needs a date" };
  if (!realDate(p.last)) return { error: "The last day needs a date" };
  if (p.last < p.first) return { error: "The last day can't come before the first" };
  if (addDays(p.first, 365) < p.last) return { error: "A chapter is a year at most" };
  for (const [name, h] of [["Wake", p.wake], ["Bed", p.bed]] as const) {
    if (!Number.isFinite(h)) return { error: `${name} needs an hour` };
    if (h < 0 || h > 24) return { error: `${name} is an hour from 0 to 24` };
  }
  if (!Number.isFinite(p.eating)) return { error: "Eating needs a number of hours" };
  if (p.eating < 0) return { error: "Eating is 0 hours or more" };
  const plan = { ...p, wake: quarter(p.wake), bed: quarter(p.bed), eating: quarter(p.eating) };
  if (plan.bed <= plan.wake) return { error: "Bed comes after waking" };
  if (plan.eating > plan.bed - plan.wake) return { error: "Eating takes more than the waking day" };
  return { plan };
}

export function planDays(plan: Plan): string[] {
  const days: string[] = [];
  for (let d = plan.first; d <= plan.last && days.length < 366; d = addDays(d, 1)) days.push(d);
  return days;
}

export const freeHours = (plan: Plan): number => planDays(plan).length * Math.max(0, plan.bed - plan.wake - plan.eating);
