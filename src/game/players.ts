import { CONFIG } from './config';
import type { GameEvent, GameState, PlayerSlotId, PlayerTank } from './types';

/** One player's seat: tank on the field (null while out or waiting to respawn), score and lives. */
export interface PlayerSlot {
  readonly slot: PlayerSlotId;
  tank: PlayerTank | null;
  score: number;
  lives: number;
}

/** 1P's view reads and writes the original single-player fields (`player`, `score`, `lives`) (TD-201). */
function p1View(state: GameState): PlayerSlot {
  return {
    slot: 1,
    get tank() {
      return state.player;
    },
    set tank(t) {
      state.player = t;
    },
    get score() {
      return state.score;
    },
    set score(v) {
      state.score = v;
    },
    get lives() {
      return state.lives;
    },
    set lives(v) {
      state.lives = v;
    },
  };
}

export function slotView(state: GameState, slot: PlayerSlotId): PlayerSlot {
  if (slot === 2) {
    if (!state.p2) throw new Error('no 2P in single mode');
    return state.p2;
  }
  return p1View(state);
}

/** Every player of this game, 1P first: [1P] in single mode, [1P, 2P] in duo mode. */
export function playerSlots(state: GameState): PlayerSlot[] {
  return state.p2 ? [p1View(state), state.p2] : [p1View(state)];
}

/** Player tanks on the field, 1P first. */
export function playerTanks(state: GameState): PlayerTank[] {
  const list: PlayerTank[] = [];
  if (state.player) list.push(state.player);
  if (state.p2?.tank) list.push(state.p2.tank);
  return list;
}

/** No player has a life left (single mode: the one player is out). */
export function allOut(state: GameState): boolean {
  return playerSlots(state).every((v) => v.lives <= 0);
}

export function spawnOf(slot: PlayerSlotId): { col: number; row: number } {
  return slot === 2 ? CONFIG.player2Spawn : CONFIG.playerSpawn;
}

/** Tags a player event with its player in duo mode; single-mode events stay exactly as before (AC-2). */
export function withSlot<E extends GameEvent & { slot?: PlayerSlotId }>(state: GameState, event: E, slot: PlayerSlotId): E {
  return state.mode === 'duo' ? { ...event, slot } : event;
}
