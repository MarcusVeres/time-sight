// The plan page's data, all of it from the open core: the chapters and the open one, projects (their types, colours and the orders of their lists), blocks and the look. Today is this
// computer's local date. While a new person has yet to draw their first chapter (guide.ts) there is none: a stand-in, id 0. No core open: empty, with the defaults.
import { listBlocks, type Block } from "$lib/domain/blocks";
import { getChapter, listChapters, startChapters, type Chapter } from "$lib/domain/chapters";
import { getGuide, type Guide } from "$lib/domain/guide";
import { defaultPlan } from "$lib/domain/plan";
import { listOccasions, type Occasion } from "$lib/domain/occasions";
import { getPattern, type Pattern } from "$lib/domain/patterns";
import { getOrder, PROJECT_ORDERS, TIME_ORDERS, type Order } from "$lib/domain/project-order";
import { listProjects, type Project } from "$lib/domain/projects";
import { getColorBy, listTypes, startTypes, type ColorBy, type Type } from "$lib/domain/types";
import { changedThemes, getLook, THEMES, type ThemeName } from "$lib/look";
import { getWeekStart, type WeekStart } from "$lib/domain/settings";
import { computersFirstDay } from "$lib/window";
import { tauriDb } from "$lib/tauri-db";
import { isoDate } from "$lib/time";

const none = (today: string): Chapter => ({ id: 0, name: "", ...defaultPlan(today) });

export async function load({ parent, depends }) {
  depends("app:plan"); // a write reloads only this (invalidate("app:plan")), not the layout that opens the core
  const { ready, core } = await parent();
  const today = isoDate(new Date());
  if (!ready) return { today, guide: "none" as Guide, chapter: none(today), chapters: [] as Chapter[], projects: [] as Project[], blocks: [] as Block[], occasions: [] as Occasion[], pattern: { mode: "hand", length: "week" } as Pattern, weekStart: "auto" as WeekStart, begins: 1, look: THEMES["marcus-dark"], mine: [] as ThemeName[], order: "added" as Order, timeOrder: "placed" as Order, types: [] as Type[], colorBy: "event" as ColorBy };
  await startTypes(tauriDb);
  const guide = await getGuide(tauriDb);
  if (guide !== "draw") await startChapters(tauriDb, today, core?.name);
  const chapters = await listChapters(tauriDb), chapter = chapters.length ? await getChapter(tauriDb, chapters) : none(today);
  const [projects, blocks, look, mine, order, timeOrder, types, colorBy, occasions, pattern, weekStart] = await Promise.all([listProjects(tauriDb), listBlocks(tauriDb), getLook(tauriDb), changedThemes(tauriDb), getOrder(tauriDb, PROJECT_ORDERS), getOrder(tauriDb, TIME_ORDERS), listTypes(tauriDb), getColorBy(tauriDb), listOccasions(tauriDb), getPattern(tauriDb), getWeekStart(tauriDb)]);
  return { today, guide, chapter, chapters, projects, blocks, look, mine, order, timeOrder, types, colorBy, occasions, pattern, weekStart, begins: weekStart === "auto" ? computersFirstDay() : weekStart };
}
