import { describe, expect, it } from "vitest";

import { squarify } from "./money-map";

const box = { x: 0, y: 0, w: 600, h: 300 };
const area = (r: { w: number; h: number }) => r.w * r.h;

describe("squarify", () => {
  it("gives each weight its share of the box, inside the box", () => {
    const rects = squarify([50, 25, 15, 10], box);
    const total = rects.reduce((sum, r) => sum + area(r), 0);
    expect(total).toBeCloseTo(600 * 300, 3);
    expect(area(rects[0]!) / total).toBeCloseTo(0.5, 5);
    for (const r of rects) {
      expect(r.x).toBeGreaterThanOrEqual(-1e-6);
      expect(r.y).toBeGreaterThanOrEqual(-1e-6);
      expect(r.x + r.w).toBeLessThanOrEqual(600 + 1e-6);
      expect(r.y + r.h).toBeLessThanOrEqual(300 + 1e-6);
    }
  });

  it("gives a zero or negative weight an empty rect, and never NaN", () => {
    const rects = squarify([40, 0, 30, -2, 30], box);
    expect(area(rects[1]!)).toBe(0);
    expect(area(rects[3]!)).toBe(0);
    for (const r of rects) for (const v of [r.x, r.y, r.w, r.h]) expect(Number.isFinite(v)).toBe(true);
    expect(rects[0]!.w * rects[0]!.h).toBeGreaterThan(0);
  });

  it("returns empty rects for an empty or zero box", () => {
    expect(squarify([], box)).toEqual([]);
    expect(squarify([1, 2], { x: 0, y: 0, w: 0, h: 100 }).every((r) => r.w === 0 && r.h === 0)).toBe(true);
  });
});
