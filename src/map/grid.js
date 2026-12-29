// The logic grid. This is the ONLY file that knows cells are squares.
// Everything else asks the grid for centres, neighbours and distances, so the
// cell shape can still change without touching the rules or the map generator.
//
// Units are the same as in version 1 (one old hex = 1 unit centre to corner).

export const CELL = 0.125; // side of a cell; an old hex tile covers about 166 cells

export function createGrid(cols, rows, x0 = -cols * CELL / 2, z0 = -rows * CELL / 2) {
  const count = cols * rows;
  const inside = (c, r) => c >= 0 && r >= 0 && c < cols && r < rows;
  return {
    cols, rows, x0, z0, count, cell: CELL,
    cellArea: CELL * CELL,
    /** Cell index at world (x, z), or -1 outside the map. */
    cellAt(x, z) {
      const c = Math.floor((x - x0) / CELL), r = Math.floor((z - z0) / CELL);
      return inside(c, r) ? r * cols + c : -1;
    },
    centerX: (i) => x0 + (i % cols + 0.5) * CELL,
    centerZ: (i) => z0 + (Math.floor(i / cols) + 0.5) * CELL,
    /** Cells that share a side. Fills and returns `out`, so loops needn't allocate. */
    neighbours(i, out = []) {
      out.length = 0;
      const c = i % cols, r = (i - c) / cols;
      if (c > 0) out.push(i - 1);
      if (c < cols - 1) out.push(i + 1);
      if (r > 0) out.push(i - cols);
      if (r < rows - 1) out.push(i + cols);
      return out;
    },
    /** All cells that touch cell i, at a side or a corner (roads step this way). */
    touching(i, out = []) {
      out.length = 0;
      const c = i % cols, r = (i - c) / cols;
      for (let b = Math.max(0, r - 1); b <= Math.min(rows - 1, r + 1); b++) for (let a = Math.max(0, c - 1); a <= Math.min(cols - 1, c + 1); a++) if (a !== c || b !== r) out.push(b * cols + a);
      return out;
    },
    /** Straight-line distance between two cell centres, in world units. */
    distance(i, j) {
      const dc = i % cols - j % cols, dr = Math.floor(i / cols) - Math.floor(j / cols);
      return Math.sqrt(dc * dc + dr * dr) * CELL;
    },
    /** All cells whose centre is within `radius` world units of cell i (a town's reach). */
    within(i, radius) {
      const out = [], c0 = i % cols, r0 = (i - c0) / cols, n = Math.floor(radius / CELL), lim = (radius / CELL) ** 2;
      for (let r = Math.max(0, r0 - n); r <= Math.min(rows - 1, r0 + n); r++) {
        for (let c = Math.max(0, c0 - n); c <= Math.min(cols - 1, c0 + n); c++) {
          if ((c - c0) ** 2 + (r - r0) ** 2 <= lim) out.push(r * cols + c);
        }
      }
      return out;
    },
  };
}
