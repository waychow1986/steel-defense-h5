import { AudioEngine } from '../audio/audio-engine';
import { cueForEvent } from '../audio/cues';
import { CONFIG } from '../game/config';
import { LEVELS, levelCounts, levelDef } from '../game/levels';
import { advanceLevel, createWorld, stepWorld } from '../game/sim';
import type { GameMode, GameState, PlayerSlotId, PowerUpType, Screen } from '../game/types';
import { InputState } from '../input/input-state';
import { bindKeyboard } from '../input/keyboard';
import { bindTouch } from '../input/touch';
import { Effects } from '../render/effects';
import { AdaptiveQuality } from '../render/quality';
import { applyCssPalette } from '../render/palette';
import { Renderer } from '../render/renderer';
import { readHighScore, safeLocalStorage, saveHighScore } from '../storage/high-score';
import { buildSnapshot, type SteelDefenseSnapshot } from './diagnostics';
import { updateHud, type HudPlayerElements } from './hud';
import { HowToPlacement, watchStage } from './layout';
import { FixedLoop } from './loop';
import { curtainCover, OverlayManager } from './screens';

export interface BootOptions {
  seed: number;
  /** Test-only: first level of a new game (only the integration harness passes this). */
  startLevel?: number;
  /** Test-only: hands the live world to the integration harness. The production entry never passes it. */
  onTestAccess?: (access: { world(): GameState | null }) => void;
}

export interface SteelDefenseApi {
  readonly version: string;
  snapshot(): SteelDefenseSnapshot;
}

declare global {
  interface Window {
    steelDefense?: SteelDefenseApi;
  }
}

export const VERSION = '0.1.0';

function req<T extends HTMLElement>(root: ParentNode, selector: string): T {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`missing element ${selector}`);
  return el;
}

const POWER_UP_NAME: Record<PowerUpType, string> = { shield: '护盾', firepower: '火力升级' };

/** The coloured “1P” / “2P” label used in the HUD, hints, intro note and end screens. */
function playerChip(doc: Document, slot: PlayerSlotId): HTMLElement {
  const chip = doc.createElement('span');
  chip.className = `p-chip p${slot}`;
  chip.textContent = `${slot}P`;
  return chip;
}

function hudPlayer(root: ParentNode, slot: PlayerSlotId): HudPlayerElements {
  const group = req<HTMLElement>(root, `#hud-p${slot}`);
  return {
    group,
    lives: req<HTMLElement>(root, `#hud-p${slot}-lives`),
    score: req<HTMLElement>(root, `#hud-p${slot}-score`),
    outTag: req<HTMLElement>(group, '.out-tag'),
  };
}

export function boot(root: HTMLElement, opts: BootOptions): SteelDefenseApi {
  const win = root.ownerDocument.defaultView ?? window;
  const doc = root.ownerDocument;
  applyCssPalette(doc.documentElement);

  const app = req<HTMLElement>(root, '#app');
  const stage = req<HTMLElement>(root, '#stage');
  const canvas = req<HTMLCanvasElement>(root, '#battlefield');
  const overlayStart = req<HTMLElement>(root, '#overlay-start');
  const overlayIntro = req<HTMLElement>(root, '#overlay-intro');
  const overlayClear = req<HTMLElement>(root, '#overlay-clear');
  const overlayGameOver = req<HTMLElement>(root, '#overlay-gameover');
  const overlayVictory = req<HTMLElement>(root, '#overlay-victory');
  const startBtn = req<HTMLButtonElement>(root, '#start-btn');
  const startSingleBtn = req<HTMLButtonElement>(root, '#start-single-btn');
  const startDuoBtn = req<HTMLButtonElement>(root, '#start-duo-btn');
  const introNote = req<HTMLElement>(root, '#intro-note');
  const muteBtn = req<HTMLButtonElement>(root, '#mute-btn');
  const howTo = req<HTMLElement>(root, '#how-to');
  const gameOverScore = req<HTMLElement>(root, '#gameover-score');
  const victoryScore = req<HTMLElement>(root, '#victory-score');
  const clearText = req<HTMLElement>(root, '#clear-text');
  const powerUpHint = req<HTMLElement>(root, '#powerup-hint');
  const hud = {
    level: req<HTMLElement>(root, '#hud-level'),
    score: req<HTMLElement>(root, '#hud-score'),
    lives: req<HTMLElement>(root, '#hud-lives'),
    enemies: req<HTMLElement>(root, '#hud-enemies'),
    p1: hudPlayer(root, 1),
    p2: hudPlayer(root, 2),
  };

  const startLevel = Math.min(5, Math.max(1, Math.floor(opts.startLevel ?? 1)));
  const storage = safeLocalStorage();
  let highScore = readHighScore(storage);
  let duoHighScore = readHighScore(storage, CONFIG.duoHighScoreKey);
  let screen: Screen = 'start';
  let state: GameState | null = null;
  let screenMs = 0;
  /** Time left before the failure screen after the base fell or the last life was lost; null when not pending. */
  let gameOverInMs: number | null = null;
  /** Time left before the clear screen after the last enemy fell; null when not pending. */
  let clearInMs: number | null = null;
  let hintMs = 0;
  let muted = false;

  /** Mode of the game in progress; the start screen counts as single (FR-004). */
  let mode: GameMode = 'single';
  const input = new InputState();
  const input2 = new InputState();
  const overlays = new OverlayManager();
  const renderer = new Renderer(canvas);
  const effects = new Effects(opts.seed || 1);
  const quality = new AdaptiveQuality();
  const audio = new AudioEngine(() => win.performance.now());
  const howToPlacement = new HowToPlacement(
    win,
    app,
    howTo,
    howTo.parentElement as HTMLElement,
    req<HTMLElement>(root, '#start-actions'),
    req<HTMLElement>(root, '#side-panel'),
  );

  const setHighScoreText = (): void => {
    for (const el of root.querySelectorAll<HTMLElement>('#start-high, #start-high-single, #gameover-high, #victory-high')) el.textContent = String(highScore);
    for (const el of root.querySelectorAll<HTMLElement>('#start-high-duo, #gameover-high-duo, #victory-high-duo')) el.textContent = String(duoHighScore);
  };
  setHighScoreText();

  const duoTotal = (s: GameState): number => s.score + (s.p2?.score ?? 0);

  /**
   * FR-030: a score above the record is saved at once, also mid-game. Single games update only the single record;
   * duo games compare the two-player total with the duo record only (FR-028).
   */
  const recordScore = (): void => {
    if (!state) return;
    if (state.mode === 'duo') {
      const total = duoTotal(state);
      if (total <= duoHighScore) return;
      duoHighScore = saveHighScore(storage, total, CONFIG.duoHighScoreKey);
    } else {
      if (state.score <= highScore) return;
      highScore = saveHighScore(storage, state.score);
    }
    setHighScoreText();
  };

  /** Text, or in duo mode “1P 护盾”-style content naming the picker (FR-018). */
  const setHint = (text: string, ms: number, slot?: PlayerSlotId): void => {
    if (slot === undefined) powerUpHint.textContent = text;
    else powerUpHint.replaceChildren(playerChip(doc, slot), ` ${text}`);
    hintMs = ms;
  };

  const showIntro = (level: number): void => {
    const counts = levelCounts(levelDef(level));
    req<HTMLElement>(root, '#intro-level').textContent = `第 ${level} 关`;
    req<HTMLElement>(root, '#intro-enemies').textContent = `敌人 ${counts.total} 辆`;
    // FR-025: a duo player already out is named on the next level's intro card.
    const out = state?.p2 ? (state.lives <= 0 ? 1 : state.p2.lives <= 0 ? 2 : null) : null;
    if (out === null) {
      introNote.replaceChildren();
      introNote.hidden = true;
    } else {
      const other: PlayerSlotId = out === 1 ? 2 : 1;
      introNote.replaceChildren(playerChip(doc, out), ' 生命已用完，本关由 ', playerChip(doc, other), ' 继续');
      introNote.hidden = false;
    }
    overlays.show(overlayIntro);
    setScreen('levelIntro');
  };

  const setScreen = (next: Screen): void => {
    screen = next;
    screenMs = 0;
    if (state) state.screen = next;
    app.dataset.screen = next;
    input.setEnabled(next === 'playing');
    input2.setEnabled(next === 'playing' && mode === 'duo');
    audio.setMusic(next === 'levelIntro' || next === 'playing' || next === 'levelClear');
    howToPlacement.update(next === 'start');
  };

  /** FR-001: each mode button starts its mode right away; the phone's “开始游戏” starts single. */
  const startGame = (chosen: GameMode): void => {
    if (screen !== 'start') return;
    // FR-043: the start tap/click is the gesture that enables sound on phones.
    audio.unlock();
    effects.reset();
    mode = chosen;
    app.dataset.mode = chosen;
    state = createWorld({ seed: opts.seed, level: startLevel, screen: 'levelIntro', mode: chosen });
    gameOverInMs = null;
    clearInMs = null;
    setHint('', 0);
    renderer.terrainChanged();
    if (doc.activeElement instanceof HTMLElement) doc.activeElement.blur();
    overlays.hide(overlayStart);
    showIntro(startLevel);
  };

  const toStart = (): void => {
    if (screen !== 'gameOver' && screen !== 'victory') return;
    state = null;
    // FR-004: the start screen does not remember the last mode.
    mode = 'single';
    app.dataset.mode = 'single';
    effects.reset();
    for (const el of [overlayIntro, overlayClear, overlayGameOver, overlayVictory]) overlays.hide(el);
    overlays.show(overlayStart);
    setScreen('start');
  };

  startBtn.addEventListener('click', () => startGame('single'));
  startSingleBtn.addEventListener('click', () => startGame('single'));
  startDuoBtn.addEventListener('click', () => startGame('duo'));
  for (const b of root.querySelectorAll<HTMLButtonElement>('[data-action="to-start"]')) b.addEventListener('click', toStart);
  muteBtn.addEventListener('click', () => {
    // TD-007: the mute button is also a gesture that creates/resumes audio.
    audio.unlock();
    muted = !muted;
    muteBtn.setAttribute('aria-pressed', String(muted));
    audio.setMuted(muted);
  });
  // TD-007: any key press creates/resumes audio; any touch or click resumes a context the system
  // suspended or interrupted mid-game. Captured on the window so it also runs for the pad and fire button.
  win.addEventListener('keydown', () => audio.unlock(), true);
  for (const type of ['pointerdown', 'pointerup', 'touchend', 'click'] as const) win.addEventListener(type, () => audio.resumeOnGesture(), true);
  bindKeyboard(win, { p1: input, p2: input2 }, () => mode);
  bindTouch(win, req<HTMLElement>(root, '.dpad'), req<HTMLElement>(root, '#fire-btn'), input);

  const step = (dtMs: number): void => {
    screenMs += dtMs;
    effects.update(dtMs);
    if (hintMs > 0) {
      hintMs -= dtMs;
      if (hintMs <= 0) setHint('', 0);
    }
    if (screen === 'levelIntro' && screenMs >= CONFIG.screenMs.levelIntro) {
      overlays.hide(overlayIntro);
      setScreen('playing');
      return;
    }
    if (screen === 'levelClear' && screenMs >= CONFIG.screenMs.levelClear) {
      afterClear();
      return;
    }
    if (screen !== 'playing' || !state) return;
    if (gameOverInMs !== null) {
      gameOverInMs -= dtMs;
      if (gameOverInMs <= 0) showGameOver();
      return;
    }
    if (clearInMs !== null) {
      clearInMs -= dtMs;
      if (clearInMs <= 0) showClear();
      return;
    }
    const p2 = mode === 'duo' ? { direction: input2.direction, fire: input2.consumeFire() } : undefined;
    const events = stepWorld(state, { direction: input.direction, fire: input.consumeFire(), p2 }, dtMs);
    if (events.responded) input.markResponded(win.performance.now());
    if (events.responded2) input2.markResponded(win.performance.now());
    effects.trackBullets(state.bullets);
    recordScore();
    if (events.some((e) => e.type === 'brickHit')) renderer.terrainChanged();
    effects.handle(events);
    for (const e of events) {
      const cue = cueForEvent(e);
      if (cue) audio.play(cue);
    }
    for (const e of events) {
      if (e.type === 'pickup') setHint(POWER_UP_NAME[e.powerUp], CONFIG.powerUpHintMs, e.slot);
    }
    if (events.some((e) => e.type === 'gameOver')) {
      // A-9: no more input once the game is lost; the explosion plays before the failure screen.
      input.setEnabled(false);
      input2.setEnabled(false);
      gameOverInMs = CONFIG.screenMs.gameOverDelay;
    } else if (events.some((e) => e.type === 'levelClear')) {
      // The last explosion plays before the clear screen.
      input.setEnabled(false);
      input2.setEnabled(false);
      clearInMs = CONFIG.screenMs.clearDelay;
    }
  };

  const showClear = (): void => {
    clearInMs = null;
    clearText.textContent = `第 ${state?.level ?? 1} 关 过关`;
    overlays.show(overlayClear);
    setScreen('levelClear');
  };

  /** After the clear screen: the next level's intro, or the victory screen after the last level (FR-023). */
  const afterClear = (): void => {
    overlays.hide(overlayClear);
    if (!state) return;
    recordScore();
    if (state.level >= LEVELS.length) {
      victoryScore.textContent = String(state.score);
      writeDuoScores('victory', state);
      setHighScoreText();
      overlays.show(overlayVictory);
      setScreen('victory');
      return;
    }
    state = advanceLevel(state);
    effects.reset();
    renderer.terrainChanged();
    showIntro(state.level);
  };

  const showGameOver = (): void => {
    gameOverInMs = null;
    gameOverScore.textContent = String(state?.score ?? 0);
    if (state) writeDuoScores('gameover', state);
    recordScore();
    setHighScoreText();
    overlays.show(overlayGameOver);
    setScreen('gameOver');
  };

  /** FR-027: 1P, 2P and the two-player total on the duo end screens. */
  const writeDuoScores = (screenId: 'gameover' | 'victory', s: GameState): void => {
    if (!s.p2) return;
    req<HTMLElement>(root, `#${screenId}-p1`).textContent = String(s.score);
    req<HTMLElement>(root, `#${screenId}-p2`).textContent = String(s.p2.score);
    req<HTMLElement>(root, `#${screenId}-total`).textContent = String(duoTotal(s));
  };

  const curtain = (): number => (screen === 'levelIntro' ? curtainCover(screenMs) : 0);

  const loop = new FixedLoop(step);
  const frame = (now: number): void => {
    loop.frame(now);
    if (quality.frame(now)) {
      const q = quality.settings();
      renderer.setQuality(q);
      effects.setParticleCap(q.particleCap);
    }
    overlays.update(now);
    updateHud(hud, state);
    renderer.render(state, curtain(), effects);
    win.requestAnimationFrame(frame);
  };

  doc.addEventListener('visibilitychange', () => {
    if (doc.visibilityState === 'visible') {
      loop.resetClock();
      quality.resetClock();
    }
    audio.resumeIfVisible(doc.visibilityState === 'visible');
  });
  watchStage(win, stage, renderer);
  overlays.showNow(overlayStart);
  setScreen('start');
  win.requestAnimationFrame(frame);

  const api: SteelDefenseApi = Object.freeze({
    version: VERSION,
    snapshot: (): SteelDefenseSnapshot =>
      buildSnapshot({
        mode,
        screen,
        transitioning: overlays.transitioning || (screen === 'levelIntro' && screenMs < CONFIG.curtainMs),
        seed: opts.seed,
        level: state?.level ?? startLevel,
        state,
        highScore,
        duoHighScore,
        effects: effects.counts(),
        audio: audio.status(),
        perf: loop.stats(),
        quality: quality.level,
        input: { direction: input.direction, fire: input.fireHeld, lastResponseMs: input.lastResponseMs },
        input2: { direction: input2.direction, fire: input2.fireHeld, lastResponseMs: input2.lastResponseMs },
      }),
  });
  win.steelDefense = api;
  opts.onTestAccess?.({ world: () => state });
  return api;
}
