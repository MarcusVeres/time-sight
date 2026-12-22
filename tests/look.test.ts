import { describe, expect, it } from "vitest";
import { changed, getLook, setLook, THEMES } from "../src/lib/look";
import { coreDb } from "./node-db";

describe("the look", () => {
  it("opens in Code at Night (marcus-dark)", async () => {
    expect(await getLook(await coreDb())).toEqual(THEMES["marcus-dark"]);
    expect(THEMES["marcus-dark"]).toMatchObject({ palette: "solar-dark", pattern: "grid", strength: 2, type: "sans", cards: "hours", shadows: false, tint: false, text: 80, headings: 110 });
    expect(THEMES["marcus-bright"]).toMatchObject({ palette: "crayola-light", strength: 1, type: "marker", text: 70, headings: 115 });
  });

  it("any change makes the look custom", () => {
    expect(changed(THEMES["marcus-dark"], { tint: true })).toEqual({ ...THEMES["marcus-dark"], tint: true, theme: "custom" });
  });

  it("picking a theme takes all its settings", () => {
    const custom = changed(THEMES["marcus-dark"], { text: 120 });
    expect(changed(custom, { theme: "marcus-bright" })).toEqual(THEMES["marcus-bright"]);
  });

  it("keeps the look in the core", async () => {
    const db = await coreDb();
    const look = changed(THEMES["marcus-bright"], { headings: 120 });
    await setLook(db, look);
    expect(await getLook(db)).toEqual(look);
  });
});
