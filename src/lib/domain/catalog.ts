// THE CATALOG: the things the person does, learned from their blocks (no list to keep up). One thing per project and
// label (any case); it takes the newest block's label and length, and counts how often it's been placed. A name typed
// that isn't there yet is a new thing: "Garden: compost" is a Garden card with the note "compost" (a project made first
// if there's no Garden yet), "garden" a Garden card; anything else becomes a project of its own, budgeted with the hours
// it's pencilled for ("new ideas are added... they join the budget"). A new card takes its project's name.

import type { Db } from "../db";
import { addBlock, type Block } from "./blocks";
import { addProject, findProject, joinChapter, type Project } from "./projects";

export interface Thing {
  label: string;
  projectId: number;
  hours: number;
  uses: number;
}

export type Option =
  | { kind: "thing"; thing: Thing }
  | { kind: "new"; label: string; note: string; projectId: number | null; projectName: string };

export function catalog(blocks: Block[]): Thing[] {
  const things = new Map<string, Thing>();
  for (const b of [...blocks].sort((a, b) => a.id - b.id)) {
    const key = `${b.projectId}:${b.label.toLowerCase()}`;
    const uses = (things.get(key)?.uses ?? 0) + 1;
    things.set(key, { label: b.label, projectId: b.projectId, hours: b.end - b.start, uses });
  }
  return [...things.values()].sort((a, b) => b.uses - a.uses || a.label.localeCompare(b.label));
}

export function search(things: Thing[], projects: Project[], query: string): Option[] {
  const q = query.trim().toLowerCase();
  if (!q) return things.slice(0, 7).map((thing) => ({ kind: "thing", thing }));
  const name = (id: number) => projects.find((p) => p.id === id)?.name.toLowerCase() ?? "";
  const found: Option[] = things.filter((t) => t.label.toLowerCase().includes(q) || name(t.projectId).includes(q)).slice(0, 8)
    .map((thing) => ({ kind: "thing", thing }));
  if (things.some((t) => t.label.toLowerCase() === q)) return found;
  return [...found, { kind: "new", ...parseNew(query, projects) }];
}

export function parseNew(query: string, projects: Project[]): { label: string; note: string; projectId: number | null; projectName: string } {
  const text = query.trim(), colon = text.indexOf(":"), head = colon > 0 ? text.slice(0, colon).trim() : "";
  const [name, note] = head ? [head, text.slice(colon + 1).trim()] : [text, ""];
  const known = findProject(projects, name);
  if (known) return { label: known.name, note, projectId: known.id, projectName: known.name };
  return { label: name, note, projectId: null, projectName: name };
}

/** Places a chosen thing (or a new one, making its project first) on a day, pencilled. In a chapter its project joins the
 * budgets; roaming outside them (`joins` false), no budget changes. */
export async function pencilIn(db: Db, choice: Option, day: string, start: number, end: number, joins = true): Promise<Block> {
  const known = choice.kind === "thing" ? choice.thing.projectId : choice.projectId;
  if (known !== null && joins) await joinChapter(db, known, end - start); // new to this chapter: it joins with these hours
  if (choice.kind === "thing") return addBlock(db, { projectId: choice.thing.projectId, label: choice.thing.label, day, start, end });
  const projectId = choice.projectId ?? (await addProject(db, choice.projectName, joins ? end - start : null)).id;
  return addBlock(db, { projectId, label: choice.label, note: choice.note, day, start, end });
}
