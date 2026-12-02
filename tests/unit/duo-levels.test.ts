import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/game/config';
import { LEVELS } from '../../src/game/levels';

type Cell = { row: number; col: number };

// Brick and open ground count as passable (brick can be shot away); steel and water do not.
function reachable(layout: readonly string[], start: Cell, goal: (c: Cell) => boolean): boolean {
  const ok = (r: number, c: number): boolean => r >= 0 && r < layout.length && c >= 0 && c < layout[0].length && (layout[r][c] === '.' || layout[r][c] === 'B');
  const seen = new Set([`${start.row},${start.col}`]);
  const queue = [start];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (goal(cur)) return true;
    for (const [r, c] of [
      [cur.row - 1, cur.col],
      [cur.row + 1, cur.col],
      [cur.row, cur.col - 1],
      [cur.row, cur.col + 1],
    ]) {
      if (layout[r]?.[c] === 'H' && goal({ row: r, col: c })) return true;
      if (!seen.has(`${r},${c}`) && ok(r, c)) {
        seen.add(`${r},${c}`);
        queue.push({ row: r, col: c });
      }
    }
  }
  return false;
}

describe('UT-duo-levels: the 2P spawn point (FR-006, FR-026)', () => {
  it('is row 12 column 8, mirroring 1P across the command post', () => {
    expect(CONFIG.player2Spawn).toEqual({ col: 8, row: 12 });
    expect(CONFIG.baseTile.col - CONFIG.playerSpawn.col).toBe(CONFIG.player2Spawn.col - CONFIG.baseTile.col);
  });

  it.each(LEVELS.map((lv) => [lv.level, lv] as const))('level %i: open ground, reaches the command post and the top row', (_n, lv) => {
    const sp = CONFIG.player2Spawn;
    expect(lv.layout[sp.row][sp.col]).toBe('.');
    expect(reachable(lv.layout, sp, (c) => lv.layout[c.row][c.col] === 'H')).toBe(true);
    expect(reachable(lv.layout, sp, (c) => c.row === 0)).toBe(true);
  });
});
