import { describe, expect, it } from 'vitest';
import type { GameMode } from '../../src/game/types';
import { InputState } from '../../src/input/input-state';
import { bindKeyboard, keyBinding, keyToAction } from '../../src/input/keyboard';

describe('UT-D5: key bindings by mode (AC-2, AC-4, FR-005, FR-007)', () => {
  it('single mode keeps the old map for 1P and ignores Enter', () => {
    for (const code of ['ArrowUp', 'KeyW', 'ArrowDown', 'KeyS', 'ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD', 'Space']) {
      expect(keyBinding(code, 'single')).toEqual({ player: 1, action: keyToAction(code) });
    }
    expect(keyBinding('Enter', 'single')).toBeNull();
    expect(keyBinding('NumpadEnter', 'single')).toBeNull();
    expect(keyBinding('KeyQ', 'single')).toBeNull();
  });

  it('duo mode: W/A/S/D + Space are 1P, arrows + Enter / NumpadEnter are 2P', () => {
    expect(keyBinding('KeyW', 'duo')).toEqual({ player: 1, action: 'up' });
    expect(keyBinding('KeyA', 'duo')).toEqual({ player: 1, action: 'left' });
    expect(keyBinding('KeyS', 'duo')).toEqual({ player: 1, action: 'down' });
    expect(keyBinding('KeyD', 'duo')).toEqual({ player: 1, action: 'right' });
    expect(keyBinding('Space', 'duo')).toEqual({ player: 1, action: 'fire' });
    expect(keyBinding('ArrowUp', 'duo')).toEqual({ player: 2, action: 'up' });
    expect(keyBinding('ArrowLeft', 'duo')).toEqual({ player: 2, action: 'left' });
    expect(keyBinding('ArrowDown', 'duo')).toEqual({ player: 2, action: 'down' });
    expect(keyBinding('ArrowRight', 'duo')).toEqual({ player: 2, action: 'right' });
    expect(keyBinding('Enter', 'duo')).toEqual({ player: 2, action: 'fire' });
    expect(keyBinding('NumpadEnter', 'duo')).toEqual({ player: 2, action: 'fire' });
    expect(keyBinding('KeyQ', 'duo')).toBeNull();
  });

  it('keyToAction is unchanged', () => {
    expect(keyToAction('ArrowUp')).toBe('up');
    expect(keyToAction('KeyD')).toBe('right');
    expect(keyToAction('Space')).toBe('fire');
    expect(keyToAction('Enter')).toBeNull();
  });
});

type Listener = (e: never) => void;

/** Minimal window: keyboard / blur listeners and a document with visibilityState. */
function fakeWindow() {
  const listeners = new Map<string, Listener[]>();
  const docListeners = new Map<string, Listener[]>();
  const doc = {
    visibilityState: 'visible',
    addEventListener: (t: string, f: Listener) => docListeners.set(t, [...(docListeners.get(t) ?? []), f]),
    removeEventListener: () => undefined,
  };
  const win = {
    document: doc,
    addEventListener: (t: string, f: Listener) => listeners.set(t, [...(listeners.get(t) ?? []), f]),
    removeEventListener: () => undefined,
  };
  const key = (type: 'keydown' | 'keyup', code: string, repeat = false) => {
    const e = { code, repeat, timeStamp: 1, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    for (const f of listeners.get(type) ?? []) f(e as never);
    return e;
  };
  return {
    win: win as unknown as Window,
    key,
    blur: () => (listeners.get('blur') ?? []).forEach((f) => f({} as never)),
    hide: () => {
      doc.visibilityState = 'hidden';
      (docListeners.get('visibilitychange') ?? []).forEach((f) => f({} as never));
    },
  };
}

function setup(mode: GameMode) {
  const fw = fakeWindow();
  const p1 = new InputState();
  const p2 = new InputState();
  p1.setEnabled(true);
  p2.setEnabled(true);
  let m = mode;
  bindKeyboard(fw.win, { p1, p2 }, () => m);
  return { ...fw, p1, p2, setMode: (x: GameMode) => (m = x) };
}

describe('UT-D5: bindKeyboard routes keys to each player (FR-008)', () => {
  it('duo: each key goes only to its own player', () => {
    const t = setup('duo');
    t.key('keydown', 'KeyD');
    expect(t.p1.direction).toBe('right');
    expect(t.p2.direction).toBeNull();
    t.key('keydown', 'ArrowLeft');
    expect(t.p2.direction).toBe('left');
    expect(t.p1.direction).toBe('right');
    t.key('keydown', 'Space');
    expect(t.p1.fireHeld).toBe(true);
    expect(t.p2.fireHeld).toBe(false);
    const e = t.key('keydown', 'NumpadEnter');
    expect(e.defaultPrevented).toBe(true);
    expect(t.p2.fireHeld).toBe(true);
    t.key('keyup', 'KeyD');
    t.key('keyup', 'Space');
    expect(t.p1.direction).toBeNull();
    expect(t.p1.fireHeld).toBe(false);
    expect(t.p2.direction).toBe('left');
    expect(t.p2.fireHeld).toBe(true);
  });

  it('single: arrows and W/A/S/D both drive 1P; Enter is not mapped nor intercepted', () => {
    const t = setup('single');
    t.key('keydown', 'ArrowUp');
    expect(t.p1.direction).toBe('up');
    t.key('keydown', 'KeyA');
    expect(t.p1.direction).toBe('left');
    expect(t.p2.direction).toBeNull();
    const e = t.key('keydown', 'Enter');
    expect(e.defaultPrevented).toBe(false);
    expect(t.p2.fireHeld).toBe(false);
    expect(t.p1.fireHeld).toBe(false);
  });

  it('ignores auto-repeat but still prevents the default action', () => {
    const t = setup('duo');
    t.key('keydown', 'Enter');
    expect(t.p2.consumeFire()).toBe(true);
    t.key('keyup', 'Enter');
    expect(t.p2.consumeFire()).toBe(false);
    const e = t.key('keydown', 'Enter', true);
    expect(e.defaultPrevented).toBe(true);
    expect(t.p2.consumeFire()).toBe(false);
  });

  it("a player whose input is disabled does not take the key (the default action is kept)", () => {
    const t = setup('duo');
    t.p2.setEnabled(false);
    const e = t.key('keydown', 'ArrowUp');
    expect(e.defaultPrevented).toBe(false);
    expect(t.p2.direction).toBeNull();
    expect(t.key('keydown', 'KeyW').defaultPrevented).toBe(true);
  });

  it('blur and hiding the page clear both players', () => {
    const t = setup('duo');
    t.key('keydown', 'KeyW');
    t.key('keydown', 'ArrowUp');
    t.blur();
    expect(t.p1.direction).toBeNull();
    expect(t.p2.direction).toBeNull();
    t.key('keydown', 'Space');
    t.key('keydown', 'Enter');
    t.hide();
    expect(t.p1.fireHeld).toBe(false);
    expect(t.p2.fireHeld).toBe(false);
  });
});
