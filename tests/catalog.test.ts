import { describe, expect, it } from "vitest";
import { addBlock, listBlocks } from "../src/lib/domain/blocks";
import { catalog, parseNew, pencilIn, search } from "../src/lib/domain/catalog";
import { addProject, listProjects } from "../src/lib/domain/projects";
import { coreDb } from "./node-db";

async function setup() {
  const db = await coreDb();
  const garden = await addProject(db, "Garden", 6);
  const piano = await addProject(db, "Piano", 4);
  await addBlock(db, { projectId: garden.id, label: "Weeding", day: "2027-03-01", start: 10, end: 12 });
  await addBlock(db, { projectId: garden.id, label: "weeding", day: "2027-03-02", start: 10, end: 11 });
  await addBlock(db, { projectId: piano.id, label: "Scales", day: "2027-03-01", start: 19, end: 20 });
  return { db, garden, piano, blocks: await listBlocks(db), projects: await listProjects(db) };
}

describe("the catalog", () => {
  it("lists each thing once, most used first, with its newest length", async () => {
    const { blocks, garden, piano } = await setup();
    expect(catalog(blocks)).toEqual([
      { label: "weeding", projectId: garden.id, hours: 1, uses: 2 },
      { label: "Scales", projectId: piano.id, hours: 1, uses: 1 },
    ]);
  });

  it("searches labels and project names, and offers a new thing", async () => {
    const { blocks, projects } = await setup();
    const found = search(catalog(blocks), projects, "wee");
    expect(found.map((o) => (o.kind === "thing" ? o.thing.label : `new ${o.label}`))).toEqual(["weeding", "new wee"]);
    expect(search(catalog(blocks), projects, "pian").map((o) => (o.kind === "thing" ? o.thing.label : "new"))).toEqual(["Scales", "new"]);
  });

  it("offers no new thing when one is called exactly that", async () => {
    const { blocks, projects } = await setup();
    expect(search(catalog(blocks), projects, "Weeding").some((o) => o.kind === "new")).toBe(false);
  });

  it("lists the most used when nothing is typed", async () => {
    const { blocks, projects } = await setup();
    expect(search(catalog(blocks), projects, "").length).toBe(2);
  });

  it("reads 'Project: note' and known project names; a card takes its project's name", async () => {
    const { projects, garden } = await setup();
    expect(parseNew("garden: compost ", projects)).toEqual({ label: "Garden", note: "compost", projectId: garden.id, projectName: "Garden" });
    expect(parseNew("garden", projects)).toEqual({ label: "Garden", note: "", projectId: garden.id, projectName: "Garden" });
    expect(parseNew("Novel", projects)).toEqual({ label: "Novel", note: "", projectId: null, projectName: "Novel" });
    expect(parseNew("Exercise: Yoga", projects)).toEqual({ label: "Exercise", note: "Yoga", projectId: null, projectName: "Exercise" });
    expect(parseNew("Garden:", projects)).toEqual({ label: "Garden", note: "", projectId: garden.id, projectName: "Garden" });
  });

  it("pencils in a note with a new project, or under a known one", async () => {
    const { db, projects, garden } = await setup();
    const a = await pencilIn(db, { kind: "new", ...parseNew("Garden: compost", projects) }, "2027-03-03", 9, 10);
    expect(a).toMatchObject({ projectId: garden.id, label: "Garden", note: "compost" });
    const b = await pencilIn(db, { kind: "new", ...parseNew("Exercise: Yoga", projects) }, "2027-03-03", 18, 19);
    const exercise = (await listProjects(db)).find((p) => p.name === "Exercise")!;
    expect(b).toMatchObject({ projectId: exercise.id, label: "Exercise", note: "Yoga" });
  });

  it("pencilling in a new name makes its project with the selection's hours", async () => {
    const { db, projects } = await setup();
    const b = await pencilIn(db, { kind: "new", ...parseNew("Novel", projects) }, "2027-03-03", 19, 20.5);
    const novel = (await listProjects(db)).find((p) => p.name === "Novel")!;
    expect(novel.budget).toBe(1.5);
    expect(b).toMatchObject({ projectId: novel.id, label: "Novel", start: 19, end: 20.5, done: false });
  });

  it("pencilling in a known thing keeps its project", async () => {
    const { db, blocks, piano } = await setup();
    const scales = catalog(blocks).find((t) => t.label === "Scales")!;
    const b = await pencilIn(db, { kind: "thing", thing: scales }, "2027-03-03", 19, 20);
    expect(b.projectId).toBe(piano.id);
    expect((await listProjects(db)).length).toBe(2);
  });
});
