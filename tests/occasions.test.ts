import { describe, expect, it } from "vitest";
import { addOccasion, comingUp, fallsOn, KINDS, listOccasions, occasionsOn, removeOccasion, restoreOccasion, saveOccasion, type Occasion } from "../src/lib/domain/occasions";
import { migrate, TABLES } from "../src/lib/domain/schema";
import { ICONS } from "../src/lib/icons";
import { dayText } from "../src/lib/time";
import { coreDb, emptyDb } from "./node-db";

const on = (day: string, yearly = false, id = 1): Occasion => ({ id, name: "Kite day", day, yearly, icon: "star" });

describe("when an occasion falls", () => {
  it("once, on its date; or every year from its own on", () => {
    expect([2026, 2027, 2028].map((y) => fallsOn(on("2027-03-04"), y))).toEqual([null, "2027-03-04", null]);
    expect([2026, 2027, 2028].map((y) => fallsOn(on("2027-03-04", true), y))).toEqual([null, "2027-03-04", "2028-03-04"]);
  });

  it("a yearly one of 29 February is on the 28th in the years without", () => {
    const o = on("2028-02-29", true);
    expect(fallsOn(o, 2029)).toBe("2029-02-28");
    expect(fallsOn(o, 2032)).toBe("2032-02-29");
    expect(occasionsOn([o], "2032-02-28")).toEqual([]);
    expect(occasionsOn([o], "2029-02-28")).toEqual([o]);
  });

  it("coming up: today counts, the past doesn't, a yearly one passed is next year's, the soonest first", () => {
    const list = [on("2020-01-10", true, 1), on("2027-06-01", false, 2), on("2027-03-01", false, 3), on("2027-02-28", false, 4), on("2030-01-01", true, 5)];
    expect(comingUp(list, "2027-03-01").map((x) => [x.occasion.id, x.day])).toEqual([[3, "2027-03-01"], [2, "2027-06-01"], [1, "2028-01-10"], [5, "2030-01-01"]]);
    expect(comingUp(list, "2027-03-01", 1)).toHaveLength(1);
  });
});

describe("a day in words", () => {
  it("day first, as ranges are; weekday and year when asked", () => {
    expect([dayText("2027-07-14"), dayText("2027-07-14", { weekday: true }), dayText("2027-07-14", { year: false })]).toEqual(["14 July 2027", "Wednesday 14 July 2027", "14 July"]);
  });
});

describe("occasions in the core", () => {
  it("are added (trimmed, never nameless), changed, removed and put back as they were", async () => {
    const db = await coreDb();
    const o = await addOccasion(db, { name: " Robin ", day: "2027-03-04", yearly: true, icon: "cake" });
    expect(await listOccasions(db)).toEqual([{ id: o.id, name: "Robin", day: "2027-03-04", yearly: true, icon: "cake" }]);
    await expect(addOccasion(db, { name: "  ", day: "2027-03-04", yearly: true, icon: "cake" })).rejects.toThrow("needs a name");
    await saveOccasion(db, { ...o, name: "Robin's party", yearly: false });
    const [changed] = await listOccasions(db);
    expect([changed.name, changed.yearly]).toEqual(["Robin's party", false]);
    await removeOccasion(db, o.id);
    expect(await listOccasions(db)).toEqual([]);
    await restoreOccasion(db, changed);
    expect(await listOccasions(db)).toEqual([changed]);
  });

  it("a core from before them gets the table, and nothing else of it changes", async () => {
    const { occasions: _, ...before } = TABLES;
    const db = emptyDb(Object.values(before).join(";"));
    expect(await migrate(db)).toEqual(["occasions"]);
    expect(await listOccasions(db)).toEqual([]);
  });

  it("every kind has an icon", () => {
    for (const k of KINDS) expect(ICONS[k.icon], k.icon).toBeTruthy();
  });
});
