import { describe, expect, it } from "vitest";
import { COLUMNS, migrate, TABLES } from "../src/lib/domain/schema";
import { getSetting, setSetting } from "../src/lib/domain/settings";
import { coreDb, emptyDb } from "./node-db";

describe("the schema", () => {
  it("makes everything in a new core, then finds nothing to add", async () => {
    const db = emptyDb();
    expect(await migrate(db)).toEqual(Object.keys(TABLES));
    expect(await migrate(db)).toEqual([]);
  });

  it("gives a new core every column an old one gets", async () => {
    const db = await coreDb();
    for (const [table, columns] of Object.entries(COLUMNS)) {
      const have = (await db.all<{ name: string }>("SELECT name FROM pragma_table_info(?)", [table])).map((c) => c.name);
      for (const column of Object.keys(columns)) expect(have, `${table}.${column}`).toContain(column);
    }
  });

  it("adds a missing column to an old core and keeps its rows", async () => {
    const db = emptyDb("CREATE TABLE things (id INTEGER PRIMARY KEY, name TEXT); INSERT INTO things (name) VALUES ('old');");
    const tables = { things: "CREATE TABLE things (id INTEGER PRIMARY KEY, name TEXT, note TEXT)", more: "CREATE TABLE more (id INTEGER)" };
    const columns = { things: { note: "TEXT" } };
    expect(await migrate(db, tables, columns)).toEqual(["more", "things.note"]);
    expect(await db.all("SELECT * FROM things")).toEqual([{ id: 1, name: "old", note: null }]);
    expect(await migrate(db, tables, columns)).toEqual([]);
  });

  it("gives the cards of a core from before notes an empty note (2026-12-20)", async () => {
    const db = emptyDb("CREATE TABLE blocks (id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL, label TEXT NOT NULL, day TEXT NOT NULL, " +
      "starts REAL NOT NULL, ends REAL NOT NULL, done INTEGER NOT NULL DEFAULT 0); INSERT INTO blocks (project_id, label, day, starts, ends) VALUES (1, 'Garden', '2027-03-01', 9, 10);");
    expect(await migrate(db)).toContain("blocks.note");
    expect(await db.all("SELECT note FROM blocks")).toEqual([{ note: "" }]);
  });

  it("adds everything or nothing", async () => {
    const db = emptyDb();
    await expect(migrate(db, { good: "CREATE TABLE good (id INTEGER)", bad: "CREATE TABLE bad (" }, {})).rejects.toThrow();
    expect(await db.all("SELECT name FROM sqlite_master")).toEqual([]);
  });
});

describe("settings", () => {
  it("keep any JSON value, and fall back when there's none", async () => {
    const db = await coreDb();
    expect(await getSetting(db, "look", "plain")).toBe("plain");
    await setSetting(db, "look", { name: "night", size: 2 });
    await setSetting(db, "look", { name: "day", size: 3 });
    expect(await getSetting(db, "look", null)).toEqual({ name: "day", size: 3 });
    await db.write([{ sql: "UPDATE settings SET value = 'not json'" }]);
    expect(await getSetting(db, "look", "plain")).toBe("plain");
  });
});
