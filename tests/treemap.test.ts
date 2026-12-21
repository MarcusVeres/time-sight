import { describe, expect, it } from "vitest";
import { squarify } from "../src/lib/domain/treemap";

describe("the treemap", () => {
  it("fills the box exactly", () => {
    const boxes = squarify([6, 4, 3, 2, 1].map((value, key) => ({ key, value })), 240, 150);
    expect(boxes.reduce((a, r) => a + r.w * r.h, 0)).toBeCloseTo(240 * 150, 2);
    for (const r of boxes) expect(r.x + r.w).toBeLessThanOrEqual(240.001), expect(r.y + r.h).toBeLessThanOrEqual(150.001);
  });

  it("drops zeros and sorts biggest first", () => {
    const boxes = squarify([{ key: "a", value: 1 }, { key: "b", value: 0 }, { key: "c", value: 5 }], 100, 100);
    expect(boxes.map((r) => r.key)).toEqual(["c", "a"]);
  });

  it("gives each box an area in proportion to its value", () => {
    const boxes = squarify([{ key: "a", value: 3 }, { key: "b", value: 1 }], 100, 100);
    expect(boxes[0].w * boxes[0].h).toBeCloseTo(7500, 2);
  });
});
