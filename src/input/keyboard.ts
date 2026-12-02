import type { Dir, GameMode, PlayerSlotId } from '../game/types';
import type { InputState } from './input-state';

export type KeyAction = Dir | 'fire';

const KEY_MAP: Record<string, KeyAction> = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'fire',
};

export function keyToAction(code: string): KeyAction | null {
  return KEY_MAP[code] ?? null;
}

/** Duo mode (FR-007): 1P keeps W/A/S/D + Space, 2P takes the arrow keys + Enter (main or numpad). */
const DUO_MAP: Record<string, { player: PlayerSlotId; action: KeyAction }> = {
  KeyW: { player: 1, action: 'up' },
  KeyS: { player: 1, action: 'down' },
  KeyA: { player: 1, action: 'left' },
  KeyD: { player: 1, action: 'right' },
  Space: { player: 1, action: 'fire' },
  ArrowUp: { player: 2, action: 'up' },
  ArrowDown: { player: 2, action: 'down' },
  ArrowLeft: { player: 2, action: 'left' },
  ArrowRight: { player: 2, action: 'right' },
  Enter: { player: 2, action: 'fire' },
  NumpadEnter: { player: 2, action: 'fire' },
};

/** Which player and action a key (`event.code`) means in a mode; single mode is the original map, all 1P. */
export function keyBinding(code: string, mode: GameMode): { player: PlayerSlotId; action: KeyAction } | null {
  if (mode === 'duo') return DUO_MAP[code] ?? null;
  const action = keyToAction(code);
  return action === null ? null : { player: 1, action };
}

/**
 * Binds keyboard events (by `event.code`) to the players' input states for the current mode.
 * A key is only taken (and its default prevented) while its player's input is enabled. Returns an unbind function.
 */
export function bindKeyboard(target: Window, inputs: { p1: InputState; p2: InputState }, mode: () => GameMode): () => void {
  const lookup = (code: string): { input: InputState; action: KeyAction } | null => {
    const b = keyBinding(code, mode());
    return b === null ? null : { input: b.player === 2 ? inputs.p2 : inputs.p1, action: b.action };
  };
  const onDown = (e: KeyboardEvent): void => {
    const b = lookup(e.code);
    if (b === null || !b.input.isEnabled) return;
    e.preventDefault();
    if (e.repeat) return;
    if (b.action === 'fire') b.input.pressFire(e.timeStamp);
    else b.input.pressDirection(b.action, e.timeStamp);
  };
  const onUp = (e: KeyboardEvent): void => {
    const b = lookup(e.code);
    if (b === null) return;
    if (b.input.isEnabled) e.preventDefault();
    if (b.action === 'fire') b.input.releaseFire();
    else b.input.releaseDirection(b.action);
  };
  const clearAll = (): void => {
    inputs.p1.clear();
    inputs.p2.clear();
  };
  const onBlur = (): void => clearAll();
  const onVisibility = (): void => {
    if (target.document.visibilityState !== 'visible') clearAll();
  };
  target.addEventListener('keydown', onDown);
  target.addEventListener('keyup', onUp);
  target.addEventListener('blur', onBlur);
  target.document.addEventListener('visibilitychange', onVisibility);
  return () => {
    target.removeEventListener('keydown', onDown);
    target.removeEventListener('keyup', onUp);
    target.removeEventListener('blur', onBlur);
    target.document.removeEventListener('visibilitychange', onVisibility);
  };
}
