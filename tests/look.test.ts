import { describe, expect, it } from "vitest";
import { changed, changedThemes, getLook, isChanged, lookAfter, resetLook, setLook, THEMES } from "../src/lib/look";
import { setSetting } from "../src/lib/domain/settings";
import { coreDb } from "./node-db";

describe("the look", () => {
  it("opens in Code at Night (marcus-dark)", async () => {
    expect(await getLook(await coreDb())).toEqual(THEMES["marcus-dark"]);
    expect(THEMES["marcus-dark"]).toMatchObject({ palette: "solar-dark", pattern: "grid", strength: 2, type: "sans", cards: "hours", shadows: false, tint: false, text: 80, headings: 110 });
    expect(THEMES["marcus-bright"]).toMatchObject({ palette: "crayola-light", strength: 1, type: "marker", text: 70, headings: 115 });
  });

  it("a change keeps the theme, marked as changed", () => {
    const look = changed(THEMES["marcus-dark"], { tint: true });
    expect(look).toEqual({ ...THEMES["marcus-dark"], tint: true });
    expect(isChanged(look)).toBe(true);
    expect(isChanged(THEMES["universe"])).toBe(false);
  });

  it("each theme remembers its changes: picking it again brings them back", async () => {
    const db = await coreDb();
    const mine = changed(THEMES["pastel-paper"], { text: 95 });
    await setLook(db, mine);
    await setLook(db, await lookAfter(db, mine, { theme: "universe" }));
    expect(await getLook(db)).toEqual(THEMES["universe"]);
    expect(await changedThemes(db)).toEqual(["pastel-paper"]);
    expect(await lookAfter(db, THEMES["universe"], { theme: "pastel-paper" })).toEqual(mine);
  });

  it("reset puts a theme back as it comes, and forgets its changes", async () => {
    const db = await coreDb();
    const mine = changed(THEMES["neon-night"], { headings: 140 });
    await setLook(db, mine);
    await setLook(db, resetLook(mine));
    expect(await getLook(db)).toEqual(THEMES["neon-night"]);
    expect(await changedThemes(db)).toEqual([]);
    expect(await lookAfter(db, THEMES["universe"], { theme: "neon-night" })).toEqual(THEMES["neon-night"]);
  });

  it("an old custom look becomes changes to Code at Night, kept when another theme is picked", async () => {
    const db = await coreDb();
    await setSetting(db, "look", { ...THEMES["marcus-dark"], theme: "custom", text: 120 });
    const look = await getLook(db);
    expect(look).toEqual({ ...THEMES["marcus-dark"], text: 120 });
    await setLook(db, await lookAfter(db, look, { theme: "rose-evening" }));
    expect(await lookAfter(db, THEMES["rose-evening"], { theme: "marcus-dark" })).toEqual(look);
  });
});
