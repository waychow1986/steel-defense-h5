import { expect, test, type Page } from '@playwright/test';
import { dsnap, harness, HARNESS, openPaused, startMode } from './duo-helpers';

const SINGLE_KEY = 'steel-defense.highScore.v1';
const DUO_KEY = 'steel-defense.duoHighScore.v1';

/** Stores both records in this test's own browser context, then reloads onto the start screen. */
async function presetRecords(page: Page, query: string, single: number, duo: number): Promise<void> {
  await openPaused(page, `${HARNESS}?${query}`);
  await page.evaluate(([a, b, s, d]) => {
    localStorage.setItem(a as string, String(s));
    localStorage.setItem(b as string, String(d));
  }, [SINGLE_KEY, DUO_KEY, single, duo]);
  await page.reload();
  await page.clock.runFor(100);
}

const stored = (page: Page) => page.evaluate(([a, b]) => [localStorage.getItem(a), localStorage.getItem(b)], [SINGLE_KEY, DUO_KEY]);

test.describe('IT-D11 duo end screens and the duo record (AC-13)', () => {
  test('victory: 双人模式, 1P / 2P / total and a new duo record that survives a reload; the single record is untouched', async ({ page }) => {
    await presetRecords(page, 'seed=3&startLevel=5', 12345, 100);
    const start = page.getByRole('dialog', { name: '开始画面' });
    await expect(start.getByRole('status', { name: '单人历史最高分', exact: true })).toHaveText('12345');
    await expect(start.getByRole('status', { name: '双人历史最高分', exact: true })).toHaveText('100');
    await startMode(page, '双人游戏');
    await harness(page, (h) => h.destroyAllEnemies(2));
    await page.clock.runFor(1300 + 2100);
    const s = await dsnap(page);
    expect(s.screen).toBe('victory');
    const [p1, p2] = s.players.map((p) => p.score);
    expect(p1).toBe(0);
    expect(p2).toBeGreaterThan(100);
    const total = p1 + p2;
    const dialog = page.getByRole('dialog', { name: '全部通关' });
    await expect(dialog.getByText('双人模式')).toBeVisible();
    const table = dialog.getByRole('table', { name: '本局得分' });
    await expect(table.getByRole('status', { name: '1P 得分' })).toHaveText(String(p1));
    await expect(table.getByRole('status', { name: '2P 得分' })).toHaveText(String(p2));
    await expect(table.getByRole('status', { name: '两人合计' })).toHaveText(String(total));
    await expect(dialog.getByRole('status', { name: '双人历史最高分' })).toHaveText(String(total));
    await expect(dialog.getByRole('status', { name: '本局分数' })).toBeHidden();
    await expect(dialog.getByRole('button', { name: '返回开始画面' })).toBeVisible();
    expect(await stored(page)).toEqual(['12345', String(total)]);

    await page.reload();
    await page.clock.runFor(100);
    await expect(start.getByRole('status', { name: '双人历史最高分', exact: true })).toHaveText(String(total));
    await expect(start.getByRole('status', { name: '单人历史最高分', exact: true })).toHaveText('12345');
  });

  test('failure: the four duo figures; a total below the record keeps the record', async ({ page }) => {
    await presetRecords(page, 'seed=1', 0, 99999);
    await startMode(page, '双人游戏');
    await harness(page, (h) => {
      h.setLives(1, 1);
      h.setLives(2, 1);
      h.shootPlayer(1);
      h.shootPlayer(2);
    });
    await page.clock.runFor(1400);
    const dialog = page.getByRole('dialog', { name: '失败' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('双人模式')).toBeVisible();
    await expect(dialog.getByRole('status', { name: '1P 得分' })).toHaveText('0');
    await expect(dialog.getByRole('status', { name: '2P 得分' })).toHaveText('0');
    await expect(dialog.getByRole('status', { name: '两人合计' })).toHaveText('0');
    await expect(dialog.getByRole('status', { name: '双人历史最高分' })).toHaveText('99999');
    expect(await stored(page)).toEqual(['0', '99999']);
  });

  test('a single game never changes the duo record', async ({ page }) => {
    await presetRecords(page, 'seed=3&startLevel=5', 0, 100);
    await startMode(page, '单人游戏');
    await harness(page, (h) => h.destroyAllEnemies(1));
    await page.clock.runFor(1300 + 2100);
    const s = await dsnap(page);
    expect(s.screen).toBe('victory');
    const dialog = page.getByRole('dialog', { name: '全部通关' });
    await expect(dialog.getByRole('status', { name: '本局分数' })).toHaveText(String(s.score));
    await expect(dialog.getByRole('status', { name: '历史最高分', exact: true })).toHaveText(String(s.score));
    await expect(dialog.getByRole('status', { name: '双人历史最高分' })).toBeHidden();
    expect(await stored(page)).toEqual([String(s.score), '100']);
    expect(s.duoHighScore).toBe(100);
  });
});
