import type { GameState } from '../game/types';

/** One player's group in the duo HUD (FR-021, FR-022). */
export interface HudPlayerElements {
  group: HTMLElement;
  lives: HTMLElement;
  score: HTMLElement;
  outTag: HTMLElement;
}

export interface HudElements {
  level: HTMLElement;
  score: HTMLElement;
  lives: HTMLElement;
  enemies: HTMLElement;
  p1?: HudPlayerElements;
  p2?: HudPlayerElements;
}

function setText(el: HTMLElement, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}

function updatePlayer(el: HudPlayerElements, score: number, lives: number): void {
  setText(el.lives, String(lives));
  setText(el.score, String(score));
  const out = lives <= 0;
  if (el.group.classList.contains('is-out') !== out) el.group.classList.toggle('is-out', out);
  if (el.outTag.hidden === out) el.outTag.hidden = !out;
}

export function updateHud(hud: HudElements, state: GameState | null): void {
  if (!state) return;
  setText(hud.level, String(state.level));
  setText(hud.score, String(state.score));
  setText(hud.lives, String(state.lives));
  setText(hud.enemies, String(state.enemiesRemaining));
  if (state.p2 && hud.p1 && hud.p2) {
    updatePlayer(hud.p1, state.score, state.lives);
    updatePlayer(hud.p2, state.p2.score, state.p2.lives);
  }
}
