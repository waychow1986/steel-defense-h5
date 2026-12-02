import { expect, type Page } from '@playwright/test';
import type { SteelDefenseSnapshot } from '../../src/app/diagnostics';
import type { PlayerSlotId, PowerUpType } from '../../src/game/types';

export const HARNESS = '/tests/integration/harness/index.html';

export const dsnap = (page: Page): Promise<SteelDefenseSnapshot> =>
  page.evaluate(() => (window as unknown as { steelDefense: { snapshot(): SteelDefenseSnapshot } }).steelDefense.snapshot());

type Harness = {
  destroyAllEnemies(slot?: PlayerSlotId): void;
  setLives(slot: PlayerSlotId, n: number): void;
  shootPlayer(slot: PlayerSlotId): void;
  placePowerUp(type: PowerUpType, slot: PlayerSlotId): void;
};

/** Calls the dev-server test page's helpers (tests/integration/harness). */
export async function harness(page: Page, fn: (h: Harness) => void): Promise<void> {
  await page.evaluate(`(${fn.toString()})(window.harness)`);
}

/** Opens a page with a paused fake clock on the start screen. */
export async function openPaused(page: Page, path = `${HARNESS}?seed=1`): Promise<void> {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.goto(path);
  await page.clock.pauseAt(new Date('2026-01-01T00:00:10Z'));
  await expect(page.getByRole('dialog', { name: '开始画面' })).toBeVisible();
}

/** Clicks a mode button and runs through the level intro into `playing`. */
export async function startMode(page: Page, button: '单人游戏' | '双人游戏'): Promise<void> {
  await page.getByRole('button', { name: button }).click();
  await page.clock.runFor(100);
  expect((await dsnap(page)).screen).toBe('levelIntro');
  await page.clock.runFor(2000);
  expect((await dsnap(page)).screen).toBe('playing');
}

/** Opens the test page and starts a duo game at `playing`. */
export async function startDuo(page: Page, query = 'seed=1'): Promise<void> {
  await openPaused(page, `${HARNESS}?${query}`);
  await startMode(page, '双人游戏');
}

export const hud = (page: Page) => page.getByRole('group', { name: '战况' });
