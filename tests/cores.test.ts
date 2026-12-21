import { describe, expect, it } from "vitest";
import { folderName, samePath } from "../src/lib/cores";
import { FILE } from "../src/lib/brand";
import { exportName, freeName } from "../src/lib/package";

describe("cores", () => {
  it("a new core's folder is its name, plain", () => {
    expect(folderName("Sam Field")).toBe("sam-field");
    expect(folderName("  Zoë & Ana's things! ")).toBe("zoe-ana-s-things");
    expect(folderName("👁")).toBe("core");
  });
  it("the same folder, however it's written", () => {
    expect(samePath("C:\\Vault\\Sam\\", "c:\\vault\\sam")).toBe(true);
    expect(samePath("C:\\Vault\\Sam", "C:\\Vault\\Sam-2")).toBe(false);
  });
  it("an export is named after when it was made (local time) and its core", () => {
    expect(exportName("Sam Field", new Date(2026, 11, 17, 13, 54))).toBe(`2026-12-17-1354-sam-field.${FILE}`);
    expect(exportName("Demo", new Date(2027, 0, 5, 9, 3))).toBe(`2027-01-05-0903-demo.${FILE}`);
  });
  it("an imported core gets a name no core in the vault has", () => {
    expect(freeName("Sam", ["ana"])).toBe("Sam");
    expect(freeName("Sam", ["sam", "ana"])).toBe("Sam (2)");
    expect(freeName("Sam", ["Sam", "sam-2"])).toBe("Sam (3)");
  });
});
