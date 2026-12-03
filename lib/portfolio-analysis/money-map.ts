/**
 * The money map's layout and colours (components/portfolio/analysis/money-map.tsx draws it): pure, so the server's
 * sectors table can use the same tints as its key.
 */

export type Rect = { x: number; y: number; w: number; h: number };

/** The worst aspect ratio in a row of areas laid along a side of length `side`. */
function worst(row: number[], side: number): number {
  const sum = row.reduce((a, b) => a + b, 0);
  const max = Math.max(...row);
  const min = Math.min(...row);
  return Math.max((side * side * max) / (sum * sum), (sum * sum) / (side * side * min));
}

/** Squarified treemap (Bruls, Huizing, van Wijk): `values` biggest first, any scale; rects in the same order. */
export function squarify(values: number[], box: Rect): Rect[] {
  // A weight of zero (or less) has no area: it gets an empty rect at the corner and stays out of the rows, where it
  // would divide by zero.
  if (values.some((value) => !(value > 0))) {
    const kept = values.map((value, index) => ({ value, index })).filter((item) => item.value > 0);
    const placed = squarify(
      kept.map((item) => item.value),
      box,
    );
    const out: Rect[] = values.map(() => ({ x: box.x, y: box.y, w: 0, h: 0 }));
    kept.forEach((item, i) => (out[item.index] = placed[i]!));
    return out;
  }
  const total = values.reduce((a, b) => a + b, 0);
  if (total <= 0 || box.w <= 0 || box.h <= 0) return values.map(() => ({ x: box.x, y: box.y, w: 0, h: 0 }));
  const areas = values.map((value) => (value / total) * box.w * box.h);
  const out: Rect[] = [];
  let { x, y, w, h } = box;
  let i = 0;
  while (i < areas.length) {
    const side = Math.min(w, h);
    const row = [areas[i]!];
    let j = i + 1;
    while (j < areas.length && worst([...row, areas[j]!], side) <= worst(row, side)) {
      row.push(areas[j]!);
      j++;
    }
    const sum = row.reduce((a, b) => a + b, 0);
    if (w >= h) {
      // A column down the left side.
      const width = sum / h;
      let top = y;
      for (const area of row) {
        out.push({ x, y: top, w: width, h: area / width });
        top += area / width;
      }
      x += width;
      w -= width;
    } else {
      // A row across the top.
      const height = sum / w;
      let left = x;
      for (const area of row) {
        out.push({ x: left, y, w: area / height, h: height });
        left += area / height;
      }
      y += height;
      h -= height;
    }
    i = j;
  }
  return out;
}

/** Sector tints, warm and quiet, readable in light and dark (mixed into the card colour at draw time). */
const SECTOR_TINT: Record<string, string> = {
  Technology: "#c0622f",
  "Communication Services": "#8b5fa3",
  "Consumer Discretionary": "#cf8a2c",
  "Consumer Staples": "#6f8f3a",
  "Health Care": "#2d8b80",
  Financials: "#3d6c9c",
  Industrials: "#7d7160",
  Energy: "#b34732",
  Utilities: "#4a8a5a",
  "Real Estate": "#9c6a48",
  Materials: "#8f7c2c",
  Funds: "#6a7280",
};
export const OTHER_TINT = "#8a8378";

export function sectorTint(sector: string): string {
  return SECTOR_TINT[sector] ?? OTHER_TINT;
}

