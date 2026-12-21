// THE ORDER OF THE PROJECT LISTS: the budgets on the left, where the time goes on the right, each with its own choice,
// the person's (a setting in the core). The first of a list's orders is the one it starts with. Ties keep the order the
// projects were added in. The treemaps are always by size.

import type { Db } from "../db";
import type { Block } from "./blocks";
import { tally } from "./insights";
import type { Project } from "./projects";
import { getSetting, setSetting } from "./settings";

export type Order = "added" | "name" | "budget" | "placed" | "done" | "type";
export interface Orders { setting: string; title: string; choices: [Order, string][] }

export const PROJECT_ORDERS: Orders = { setting: "projectOrder", title: "Projects",
  choices: [["added", "As added"], ["name", "A to Z"], ["budget", "Biggest budget"], ["placed", "Most time placed"], ["type", "By type"]] };
export const TIME_ORDERS: Orders = { setting: "timeOrder", title: "Where the time goes",
  choices: [["placed", "Biggest first"], ["done", "Most done"], ["name", "A to Z"], ["type", "By type"]] };

export async function getOrder(db: Db, orders: Orders): Promise<Order> {
  const kept = await getSetting<string>(db, orders.setting, "");
  return (orders.choices.find(([o]) => o === kept) ?? orders.choices[0])[0];
}

export const setOrder = (db: Db, orders: Orders, order: Order): Promise<void> => setSetting(db, orders.setting, order);

const az = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });

/** By type: the types A to Z (projects without one last), the most time placed first inside each. */
export function sortProjects(projects: Project[], blocks: Block[], order: Order): Project[] {
  if (order === "added") return [...projects];
  if (order === "name") return [...projects].sort((a, b) => az(a.name, b.name));
  if (order === "budget") return [...projects].sort((a, b) => b.budget - a.budget);
  const hours = new Map(projects.map((p) => { const t = tally(blocks, p.id); return [p.id, order === "done" ? t.done : t.done + t.plan]; }));
  const most = [...projects].sort((a, b) => hours.get(b.id)! - hours.get(a.id)!);
  return order === "type" ? most.sort((a, b) => Number(!a.type) - Number(!b.type) || az(a.type ?? "", b.type ?? "")) : most;
}
