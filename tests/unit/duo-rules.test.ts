import { describe, expect, it } from 'vitest';
import { fireBullet } from '../../src/game/bullets';
import { CONFIG } from '../../src/game/config';
import { allOut, playerSlots, playerTanks, slotView } from '../../src/game/players';
import { advanceLevel, createWorld, stepWorld, type StepInput } from '../../src/game/sim';
import { createEnemy } from '../../src/game/tanks';
import type { Dir, GameEvent, GameState, PlayerTank } from '../../src/game/types';

const STEP_MS = 1000 / 60;
const M = (1 - CONFIG.tankSize) / 2;
const IDLE: StepInput = { direction: null, fire: false, p2: { direction: null, fire: false } };
// Open map with only the base (row 12, col 6).
const EMPTY = Array.from({ length: 13 }, (_, r) => (r === 12 ? '......H......' : '.............'));

function duo(opts: { layout?: readonly string[]; level?: number } = {}): GameState {
  return createWorld({ seed: 1, level: opts.level ?? 1, layout: opts.layout ?? EMPTY, mode: 'duo' });
}

function p2(s: GameState): PlayerTank {
  const t = s.p2?.tank;
  if (!t) throw new Error('2P has no tank');
  return t;
}

function place(t: PlayerTank, col: number, row: number, dir: Dir): void {
  t.x = col + M;
  t.y = row + M;
  t.dir = dir;
}

function run(s: GameState, input: StepInput, steps: number): GameEvent[] {
  const all: GameEvent[] = [];
  for (let i = 0; i < steps; i += 1) all.push(...stepWorld(s, input, STEP_MS));
  return all;
}

function runUntil(s: GameState, done: (ev: GameEvent[]) => boolean, maxMs = 3000, input: StepInput = IDLE): GameEvent[] {
  const all: GameEvent[] = [];
  for (let i = 0; i < Math.round(maxMs / STEP_MS); i += 1) {
    const ev = stepWorld(s, input, STEP_MS);
    all.push(...ev);
    if (done(ev)) break;
  }
  return all;
}

/** An enemy three tiles above the given tank, facing down, with a bullet already in flight at it. */
function enemyShoots(s: GameState, target: PlayerTank): GameEvent[] {
  const col = Math.round(target.x - M);
  const row = Math.round(target.y - M);
  const e = createEnemy(s.nextId++, 'normal', col, row - 3);
  e.fireCooldownMs = 1e9;
  s.enemies.push(e);
  expect(fireBullet(s, e, 1, CONFIG.bulletSpeed)).not.toBeNull();
  const ev = runUntil(s, (x) => x.some((y) => y.type === 'lifeLost' || y.type === 'tankHit' || y.type === 'gameOver'));
  s.enemies = s.enemies.filter((t) => t !== e);
  return ev;
}

describe('UT-D1: duo world (AC-4, FR-006, FR-012)', () => {
  it('creates both tanks facing up at (4,12) and (8,12), each with 3 lives and 0 score', () => {
    const s = createWorld({ seed: 1, level: 1, mode: 'duo' });
    expect(s.mode).toBe('duo');
    expect(s.player).toMatchObject({ slot: 1, dir: 'up', x: 4 + M, y: 12 + M });
    expect(s.p2).toMatchObject({ slot: 2, score: 0, lives: 3 });
    expect(p2(s)).toMatchObject({ slot: 2, side: 'player', type: 'player', dir: 'up', x: 8 + M, y: 12 + M, firepower: 0 });
    expect(p2(s).id).not.toBe(s.player!.id);
    expect(s.score).toBe(0);
    expect(s.lives).toBe(3);
    expect(playerTanks(s)).toEqual([s.player, p2(s)]);
  });

  it('single mode stays as before: one tank, no second slot', () => {
    const s = createWorld({ seed: 1, level: 1 });
    expect(s.mode).toBe('single');
    expect(s.p2).toBeNull();
    expect(s.player?.slot).toBe(1);
    expect(playerSlots(s)).toHaveLength(1);
  });

  it('the 1P slot view reads and writes the existing state fields', () => {
    const s = duo();
    const v = slotView(s, 1);
    v.score = 500;
    v.lives = 2;
    expect(s.score).toBe(500);
    expect(s.lives).toBe(2);
    expect(slotView(s, 2)).toBe(s.p2);
  });
});

describe('UT-D2: independent controls, quotas, blocking and no friendly fire (AC-4, AC-12, FR-010, FR-011, FR-014)', () => {
  it('each input moves only its own tank', () => {
    const s = duo();
    const x2 = p2(s).x;
    const y2 = p2(s).y;
    run(s, { direction: 'up', fire: false, p2: { direction: null, fire: false } }, 10);
    expect(s.player!.y).toBeLessThan(12 + M);
    expect(p2(s).x).toBe(x2);
    expect(p2(s).y).toBe(y2);
    const y1 = s.player!.y;
    run(s, { direction: null, fire: false, p2: { direction: 'up', fire: false } }, 10);
    expect(s.player!.y).toBe(y1);
    expect(p2(s).y).toBeLessThan(y2);
  });

  it('both tanks move and fire in the same step; each bullet carries its owner slot', () => {
    const s = duo();
    const ev = stepWorld(s, { direction: 'up', fire: true, p2: { direction: 'up', fire: true } }, STEP_MS);
    expect(ev.responded).toBe(true);
    expect(ev.responded2).toBe(true);
    expect(s.player!.moving).toBe(true);
    expect(p2(s).moving).toBe(true);
    expect(s.bullets.map((b) => b.ownerSlot).sort()).toEqual([1, 2]);
    expect(ev.filter((e) => e.type === 'fire')).toHaveLength(2);
  });

  it("one player's bullet does not take the other's bullet slot", () => {
    const s = duo();
    stepWorld(s, { direction: null, fire: true, p2: { direction: null, fire: false } }, STEP_MS);
    expect(s.bullets).toHaveLength(1);
    stepWorld(s, { direction: null, fire: true, p2: { direction: null, fire: true } }, STEP_MS);
    expect(s.bullets).toHaveLength(2);
    expect(s.bullets.filter((b) => b.ownerSlot === 1)).toHaveLength(1);
  });

  it('the two player tanks block each other', () => {
    const s = duo();
    place(s.player!, 4, 6, 'right');
    place(p2(s), 6, 6, 'left');
    run(s, { direction: 'right', fire: false, p2: { direction: 'left', fire: false } }, 120);
    expect(p2(s).x - s.player!.x).toBeGreaterThanOrEqual(CONFIG.tankSize - 1e-6);
  });

  it.each([
    [1, 2],
    [2, 1],
  ] as const)('a %iP bullet hitting the %iP tank vanishes and changes nothing on it', (shooter, target) => {
    const s = duo();
    const a = shooter === 1 ? s.player! : p2(s);
    const b = target === 1 ? s.player! : p2(s);
    place(a, 2, 6, 'right');
    place(b, 6, 6, 'up');
    b.shieldMs = 0;
    const before = { ...b };
    const input: StepInput =
      shooter === 1 ? { direction: null, fire: true, p2: { direction: null, fire: false } } : { direction: null, fire: false, p2: { direction: null, fire: true } };
    const ev = stepWorld(s, input, STEP_MS);
    expect(s.bullets).toHaveLength(1);
    let lastX = 0;
    for (let i = 0; i < 120 && s.bullets.length > 0; i += 1) {
      lastX = s.bullets[0].x;
      ev.push(...stepWorld(s, IDLE, STEP_MS));
    }
    expect(s.bullets).toHaveLength(0);
    // The bullet stopped at the teammate (column 6) instead of flying on to the map edge.
    expect(lastX).toBeLessThan(7);
    expect(ev.filter((e) => e.type === 'tankHit' || e.type === 'explode' || e.type === 'lifeLost')).toEqual([]);
    const v = slotView(s, target);
    expect(v.lives).toBe(3);
    expect(v.tank).toBe(b);
    expect({ ...b }).toEqual(before);
  });
});

describe('UT-D3: hits, respawn, outs, failure and scoring (AC-6, AC-7, AC-8, AC-10)', () => {
  it('an enemy hit on 2P costs only 2P a life; 2P respawns at (8,12) facing up with base firepower and no shield', () => {
    const s = duo();
    place(p2(s), 9, 8, 'left');
    p2(s).firepower = 1;
    p2(s).maxBullets = 2;
    const old = p2(s);
    const ev = enemyShoots(s, old);
    expect(ev).toContainEqual({ type: 'lifeLost', slot: 2, lives: 2 });
    expect(s.p2!.lives).toBe(2);
    expect(s.lives).toBe(3);
    expect(s.player).not.toBeNull();
    stepWorld(s, IDLE, STEP_MS);
    const t = p2(s);
    expect(t).not.toBe(old);
    expect(t).toMatchObject({ slot: 2, x: 8 + M, y: 12 + M, dir: 'up', firepower: 0, maxBullets: 1, shieldMs: 0 });
  });

  it('an enemy hit on 1P costs only 1P a life', () => {
    const s = duo();
    place(s.player!, 3, 8, 'up');
    const ev = enemyShoots(s, s.player!);
    expect(ev).toContainEqual({ type: 'lifeLost', slot: 1, lives: 2 });
    expect(s.lives).toBe(2);
    expect(s.p2!.lives).toBe(3);
    expect(p2(s)).toBeTruthy();
  });

  it('a shielded tank keeps its life', () => {
    const s = duo();
    place(p2(s), 9, 8, 'up');
    p2(s).shieldMs = 5000;
    const ev = enemyShoots(s, p2(s));
    expect(ev.some((e) => e.type === 'tankHit' && e.shielded)).toBe(true);
    expect(s.p2!.lives).toBe(3);
  });

  it('respawn waits while the own spawn point is occupied', () => {
    const s = duo();
    // 1P parks on the 2P spawn point before 2P is destroyed.
    place(s.player!, 8, 12, 'up');
    place(p2(s), 9, 8, 'up');
    enemyShoots(s, p2(s));
    run(s, IDLE, 5);
    expect(s.p2!.tank).toBeNull();
    place(s.player!, 3, 12, 'up');
    stepWorld(s, IDLE, STEP_MS);
    expect(p2(s)).toMatchObject({ x: 8 + M, y: 12 + M });
  });

  it('losing the last life puts that player out without losing the game; the other plays on', () => {
    const s = duo();
    s.p2!.lives = 1;
    s.p2!.score = 700;
    place(p2(s), 9, 8, 'up');
    const ev = enemyShoots(s, p2(s));
    expect(ev).toContainEqual({ type: 'lifeLost', slot: 2, lives: 0 });
    expect(ev.some((e) => e.type === 'gameOver')).toBe(false);
    run(s, IDLE, 120);
    expect(s.p2!.tank).toBeNull();
    expect(s.p2!.score).toBe(700);
    expect(s.lost).toBe(false);
    expect(allOut(s)).toBe(false);
    const y = s.player!.y;
    run(s, { direction: 'up', fire: false, p2: { direction: 'up', fire: true } }, 10);
    expect(s.player!.y).toBeLessThan(y);
    expect(s.p2!.tank).toBeNull();
    expect(s.bullets.filter((b) => b.ownerSlot === 2)).toEqual([]);
  });

  it('the game is lost once both players are out', () => {
    const s = duo();
    s.p2!.lives = 1;
    s.lives = 1;
    place(p2(s), 9, 8, 'up');
    enemyShoots(s, p2(s));
    expect(s.lost).toBe(false);
    place(s.player!, 3, 8, 'up');
    const ev = enemyShoots(s, s.player!);
    expect(ev.some((e) => e.type === 'gameOver')).toBe(true);
    expect(s.lost).toBe(true);
    expect(allOut(s)).toBe(true);
  });

  it.each([1, 2] as const)('a %iP bullet on the base loses the game at once', (slot) => {
    const layout = Array.from({ length: 13 }, (_, r) => (r === 11 ? '......B......' : r === 12 ? '......H......' : '.............'));
    const s = duo({ layout });
    const t = slot === 1 ? s.player! : p2(s);
    if (slot === 1) place(t, 4, 12, 'right');
    else place(t, 8, 12, 'left');
    const input: StepInput = slot === 1 ? { direction: null, fire: true, p2: { direction: null, fire: false } } : { direction: null, fire: false, p2: { direction: null, fire: true } };
    stepWorld(s, input, STEP_MS);
    const ev = runUntil(s, (x) => x.some((e) => e.type === 'gameOver'));
    expect(ev.some((e) => e.type === 'gameOver')).toBe(true);
    expect(s.base.destroyed).toBe(true);
  });

  it('a kill scores for the player whose bullet made it; a heavy tank scores for the last hit', () => {
    const s = duo();
    const e = createEnemy(s.nextId++, 'normal', 4, 3);
    e.fireCooldownMs = 1e9;
    e.speed = 0;
    s.enemies.push(e);
    stepWorld(s, { direction: null, fire: true, p2: { direction: null, fire: false } }, STEP_MS);
    const ev = runUntil(s, () => !s.enemies.includes(e), 2000);
    expect(ev).toContainEqual({ type: 'scoreChanged', slot: 1, score: 100 });
    expect(s.score).toBe(100);
    expect(s.p2!.score).toBe(0);

    // Heavy tank at column 6 row 2: 1P hits it twice from the left, 2P finishes it from the right.
    const h = createEnemy(s.nextId++, 'heavy', 6, 2);
    h.fireCooldownMs = 1e9;
    h.speed = 0;
    s.enemies.push(h);
    place(s.player!, 2, 2, 'right');
    place(p2(s), 10, 2, 'left');
    for (let k = 0; k < 2; k += 1) {
      stepWorld(s, { direction: null, fire: true, p2: { direction: null, fire: false } }, STEP_MS);
      runUntil(s, () => s.bullets.length === 0, 2000);
    }
    expect(h.hp).toBe(1);
    stepWorld(s, { direction: null, fire: false, p2: { direction: null, fire: true } }, STEP_MS);
    const ev2 = runUntil(s, () => !s.enemies.includes(h), 2000);
    expect(ev2).toContainEqual({ type: 'scoreChanged', slot: 2, score: 300 });
    expect(s.p2!.score).toBe(300);
    expect(s.score).toBe(100);
  });

  it('a kill still scores for its shooter after that shooter was destroyed', () => {
    const s = duo();
    const e = createEnemy(s.nextId++, 'fast', 8, 2);
    e.fireCooldownMs = 1e9;
    e.speed = 0;
    s.enemies.push(e);
    place(p2(s), 8, 9, 'up');
    stepWorld(s, { direction: null, fire: false, p2: { direction: null, fire: true } }, STEP_MS);
    s.p2!.tank = null;
    s.p2!.lives = 2;
    const ev = runUntil(s, () => !s.enemies.includes(e), 2000);
    expect(ev).toContainEqual({ type: 'scoreChanged', slot: 2, score: 200 });
  });
});

describe('UT-D4: power-ups belong to the picker (AC-9, FR-017, FR-019)', () => {
  it('a shield picked up by 1P protects only 1P', () => {
    const s = duo();
    place(s.player!, 3, 8, 'up');
    place(p2(s), 9, 8, 'up');
    s.powerUps.push({ id: s.nextId++, type: 'shield', x: 3, y: 8 });
    const ev = stepWorld(s, IDLE, STEP_MS);
    expect(ev).toContainEqual(expect.objectContaining({ type: 'pickup', powerUp: 'shield', slot: 1 }));
    expect(s.player!.shieldMs).toBeGreaterThan(0);
    expect(p2(s).shieldMs).toBe(0);
    const hit = enemyShoots(s, p2(s));
    expect(hit).toContainEqual({ type: 'lifeLost', slot: 2, lives: 2 });
    expect(s.lives).toBe(3);
  });

  it('firepower picked up by 2P upgrades only 2P', () => {
    const s = duo();
    place(p2(s), 9, 8, 'up');
    s.powerUps.push({ id: s.nextId++, type: 'firepower', x: 9, y: 8 });
    const ev = stepWorld(s, IDLE, STEP_MS);
    expect(ev).toContainEqual(expect.objectContaining({ type: 'pickup', powerUp: 'firepower', slot: 2 }));
    expect(p2(s)).toMatchObject({ firepower: 1, maxBullets: CONFIG.playerMaxBulletsUpgraded });
    expect(s.player).toMatchObject({ firepower: 0, maxBullets: CONFIG.playerMaxBullets });
    stepWorld(s, { direction: null, fire: true, p2: { direction: null, fire: true } }, STEP_MS);
    const speeds = Object.fromEntries(s.bullets.map((b) => [b.ownerSlot, b.speed]));
    expect(speeds).toEqual({ 1: CONFIG.bulletSpeed, 2: CONFIG.bulletSpeedUpgraded });
  });

  it('when both touch a power-up in the same step it goes to 1P', () => {
    const s = duo();
    place(s.player!, 3, 8, 'right');
    place(p2(s), 4, 8, 'left');
    s.player!.x = 3 + M + 0.2;
    p2(s).x = 3 + M + 0.2 + CONFIG.tankSize;
    s.powerUps.push({ id: s.nextId++, type: 'firepower', x: 4, y: 8 });
    const ev = stepWorld(s, IDLE, STEP_MS);
    expect(ev.filter((e) => e.type === 'pickup')).toEqual([expect.objectContaining({ slot: 1 })]);
    expect(s.player!.firepower).toBe(1);
    expect(p2(s).firepower).toBe(0);
  });

  it("losing a life drops only that player's own power-ups", () => {
    const s = duo();
    place(s.player!, 3, 8, 'up');
    place(p2(s), 9, 8, 'up');
    s.player!.firepower = 1;
    s.player!.maxBullets = 2;
    p2(s).firepower = 1;
    p2(s).maxBullets = 2;
    enemyShoots(s, p2(s));
    stepWorld(s, IDLE, STEP_MS);
    expect(p2(s).firepower).toBe(0);
    expect(s.player!.firepower).toBe(1);
  });
});

describe('UT-D7: next level carry-over (AC-11, FR-024)', () => {
  it('carries both scores, lives and firepower; not shields or bullets', () => {
    const s = duo();
    s.score = 1200;
    s.lives = 2;
    s.p2!.score = 900;
    s.p2!.lives = 1;
    p2(s).firepower = 1;
    p2(s).maxBullets = 2;
    p2(s).shieldMs = 4000;
    s.player!.shieldMs = 3000;
    stepWorld(s, { direction: null, fire: true, p2: { direction: null, fire: true } }, STEP_MS);
    const n = advanceLevel(s);
    expect(n.mode).toBe('duo');
    expect(n.level).toBe(2);
    expect(n.score).toBe(1200);
    expect(n.lives).toBe(2);
    expect(n.p2).toMatchObject({ score: 900, lives: 1 });
    expect(n.player).toMatchObject({ firepower: 0, shieldMs: 0, x: 4 + M, y: 12 + M });
    expect(n.p2!.tank).toMatchObject({ firepower: 1, maxBullets: 2, shieldMs: 0, x: 8 + M, y: 12 + M, dir: 'up' });
    expect(n.bullets).toEqual([]);
  });

  it.each([1, 2] as const)('a player out at the clear (%iP) has no tank next level and stays at 0 lives', (out) => {
    const s = duo();
    slotView(s, out).lives = 0;
    slotView(s, out).tank = null;
    const n = advanceLevel(s);
    expect(slotView(n, out).lives).toBe(0);
    expect(slotView(n, out).tank).toBeNull();
    const other = out === 1 ? 2 : 1;
    expect(slotView(n, other).tank).not.toBeNull();
    run(n, IDLE, 30);
    expect(slotView(n, out).tank).toBeNull();
    expect(playerTanks(n)).toHaveLength(1);
  });

  it('single mode carry-over is unchanged', () => {
    const s = createWorld({ seed: 1, level: 1, layout: EMPTY });
    s.score = 500;
    s.lives = 2;
    const n = advanceLevel(s);
    expect(n.mode).toBe('single');
    expect(n.p2).toBeNull();
    expect(n.score).toBe(500);
    expect(n.lives).toBe(2);
  });
});
