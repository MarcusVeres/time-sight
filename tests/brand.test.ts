import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FILE, FILE_TYPES, NAME } from "../src/lib/brand";

const conf = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8"));

describe("the brand", () => {
  it("the window and the installer say what brand.json says", () => {
    expect(conf.productName).toBe(NAME);
    expect(conf.app.windows[0].title).toBe(NAME);
    expect(conf.mainBinaryName).toBe(NAME.toLowerCase().replace(/\s+/g, "-"));
  });

  it("opens both apps' files, this one's first", () => {
    expect(FILE).toBe(NAME.toLowerCase().replace(/\s+/g, ""));
    expect(FILE_TYPES[0]).toBe(FILE);
    expect([...FILE_TYPES].sort()).toEqual(["allsight", "timesight"]);
  });
});
