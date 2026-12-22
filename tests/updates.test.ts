import { beforeEach, describe, expect, it, vi } from "vitest";

let version = "0.5.1";
vi.mock("@tauri-apps/api/app", () => ({ getVersion: async () => version }));
vi.mock("@tauri-apps/plugin-updater", () => ({ check: async () => null }));
vi.mock("@tauri-apps/plugin-process", () => ({ relaunch: async () => {} }));
const { updatedTo } = await import("../src/lib/updates");
const { FILE, NAME } = await import("../src/lib/brand");

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  version = "0.5.1";
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v),
    get length() { return store.size; }, key: (i: number) => [...store.keys()][i] ?? null,
  });
});

describe("after an update", () => {
  it("says nothing on a first run, then nothing while the version stays", async () => {
    expect(await updatedTo()).toBeNull();
    expect(await updatedTo()).toBeNull();
  });

  it("says the new version once, when it changed", async () => {
    await updatedTo();
    version = "0.5.2";
    expect(await updatedTo()).toBe(`Updated to ${NAME} 0.5.2`);
    expect(await updatedTo()).toBeNull();
  });

  it("counts an earlier version that didn't note itself as an update", async () => {
    store.set(`${FILE}.zoom`, "1");
    expect(await updatedTo()).toBe(`Updated to ${NAME} 0.5.1`);
  });
});
