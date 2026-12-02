import { fireBullet, stepBullets } from './bullets';
import { CONFIG } from './config';
import { LEVELS, levelCounts, levelDef } from './levels';
import { createMap } from './map';
import { stepEnemies } from './enemy-ai';
import { playerSlots, slotView } from './players';
import { collectPowerUps } from './powerups';
import { stepSpawner } from './spawner';
import { createPlayer, moveTank, tankBlocked } from './tanks';
import type { Dir, GameEvent, GameMode, GameState, Screen } from './types';

export interface PlayerInput {
  direction: Dir | null;
  fire: boolean;
}

/** 1P's input (`direction`, `fire`), plus 2P's in duo mode. */
export interface StepInput extends PlayerInput {
  p2?: PlayerInput;
}

const NO_INPUT: PlayerInput = { direction: null, fire: false };

export interface WorldOptions {
  seed: number;
  level: number;
  /** Test-only override of the level map. */
  layout?: readonly string[];
  screen?: Screen;
  score?: number;
  lives?: number;
  /** Bring enemies on. Defaults to true for real levels and false when a test layout is given. */
  spawnEnemies?: boolean;
  /** Defaults to single. `score`/`lives` above are 1P's; `p2` holds 2P's in duo mode. */
  mode?: GameMode;
  p2?: { score: number; lives: number };
}

export function createWorld(opts: WorldOptions): GameState {
  const def = levelDef(opts.level);
  const mode = opts.mode ?? 'single';
  const state: GameState = {
    mode,
    screen: opts.screen ?? 'playing',
    level: opts.level,
    score: opts.score ?? 0,
    lives: opts.lives ?? CONFIG.startLives,
    enemiesRemaining: levelCounts(def).total,
    enemiesSpawned: 0,
    spawnEnabled: opts.spawnEnemies ?? opts.layout === undefined,
    // The first enemy arrives one spawn interval after play starts, giving the player a moment to orient.
    spawnTimerMs: 0,
    spawnSlot: 0,
    lost: false,
    cleared: false,
    powerUpsDropped: 0,
    timeMs: 0,
    rngSeed: opts.seed >>> 0,
    rngState: opts.seed >>> 0,
    nextId: 1,
    map: createMap(opts.layout ?? def.layout),
    base: { x: CONFIG.baseTile.col, y: CONFIG.baseTile.row, destroyed: false },
    player: null,
    p2: mode === 'duo' ? { slot: 2, tank: null, score: opts.p2?.score ?? 0, lives: opts.p2?.lives ?? CONFIG.startLives } : null,
    enemies: [],
    bullets: [],
    powerUps: [],
  };
  // A duo player already out (no lives) does not take part in the next level (FR-024).
  if (mode === 'single' || state.lives > 0) state.player = createPlayer(state.nextId++, 1);
  if (state.p2 && state.p2.lives > 0) state.p2.tank = createPlayer(state.nextId++, 2);
  return state;
}

export interface StepResult extends Array<GameEvent> {
  /** True when 1P's tank responded to input this step (turned, moved or fired). */
  responded?: boolean;
  /** Same for 2P in duo mode. */
  responded2?: boolean;
}

/** One fixed simulation step. Pure with respect to the outside world (no clocks, no Math.random). */
export function stepWorld(state: GameState, input: StepInput, dtMs: number): StepResult {
  const events: StepResult = [];
  if (state.lost || state.cleared) return events;
  state.timeMs += dtMs;
  respawnPlayers(state);
  // Players act in order, 1P first (FR-008: each input drives only its own tank).
  for (const seat of playerSlots(state)) {
    const p = seat.tank;
    if (!p) continue;
    const own = seat.slot === 1 ? input : (input.p2 ?? NO_INPUT);
    p.recoilMs = Math.max(0, p.recoilMs - dtMs);
    p.fireCooldownMs = Math.max(0, p.fireCooldownMs - dtMs);
    p.shieldMs = Math.max(0, p.shieldMs - dtMs);
    const moved = moveTank(state, p, own.direction, dtMs);
    collectPowerUps(state, events);
    let fired = false;
    if (own.fire) {
      const speed = p.firepower ? CONFIG.bulletSpeedUpgraded : CONFIG.bulletSpeed;
      const b = fireBullet(state, p, p.maxBullets, speed);
      if (b) {
        fired = true;
        p.recoilMs = CONFIG.recoilMs;
        events.push({ type: 'fire', owner: 'player', x: b.x, y: b.y, dir: b.dir });
      }
    }
    if (seat.slot === 1) events.responded = moved || fired;
    else events.responded2 = moved || fired;
  }
  stepEnemies(state, dtMs, events);
  stepSpawner(state, dtMs, events);
  stepBullets(state, dtMs, events);
  respawnPlayers(state);
  collectPowerUps(state, events);
  checkLevelClear(state, events);
  return events;
}

/** All enemies of the level destroyed (none left to come, none on the field): the level is cleared; level 5 also means victory. */
function checkLevelClear(state: GameState, events: GameEvent[]): void {
  if (state.lost || state.cleared || state.enemiesRemaining > 0 || state.enemies.length > 0) return;
  state.cleared = true;
  events.push({ type: 'levelClear', level: state.level });
  if (state.level >= LEVELS.length) events.push({ type: 'victory' });
}

/**
 * Builds the next level's world after a clear (FR-026): score and lives carry over (per player in duo mode), and so does
 * firepower (A-3: kept until a life is lost or the game ends). Power-ups, bullets and the shield do not
 * (business decision after S45: a running shield is cleared at the start of the next level).
 */
export function advanceLevel(state: GameState): GameState {
  const next = createWorld({
    seed: state.rngSeed,
    level: Math.min(state.level + 1, LEVELS.length),
    screen: 'levelIntro',
    score: state.score,
    lives: state.lives,
    mode: state.mode,
    p2: state.p2 ? { score: state.p2.score, lives: state.p2.lives } : undefined,
  });
  next.rngState = state.rngState;
  for (const seat of playerSlots(state)) {
    const prev = seat.tank;
    const tank = slotView(next, seat.slot).tank;
    if (prev && tank && prev.firepower) {
      tank.firepower = prev.firepower;
      tank.maxBullets = prev.maxBullets;
    }
  }
  return next;
}

/**
 * After a lost life a player reappears at their own spawn point facing up with base firepower (A-12, FR-013);
 * waits while the spot is occupied. A player with no lives left stays out (FR-015).
 */
function respawnPlayers(state: GameState): void {
  if (state.lost) return;
  for (const seat of playerSlots(state)) {
    if (seat.tank || seat.lives <= 0) continue;
    const p = createPlayer(state.nextId, seat.slot);
    if (tankBlocked(state, p, p.x, p.y)) continue;
    state.nextId += 1;
    seat.tank = p;
  }
}
