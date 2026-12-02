import { expect, test } from '@playwright/test';
import { openGame, passIntro, snap } from './helpers';

const SINGLE_KEY = 'steel-defense.highScore.v1';
const DUO_KEY = 'steel-defense.duoHighScore.v1';

test.describe('E2E-D3 duo failure screen and the two records (AC-8, AC-13)', () => {
  // Each test has its own browser context, so the records set here are cleaned up with it.
  test('1P shoots the command post: duo failure screen with 1P, 2P, total and duo record; single record untouched after reload', async ({ page }) => {
    await openGame(page);
    await page.evaluate(([a, b]) => {
      localStorage.setItem(a, '12345');
      localStorage.setItem(b, '0');
    }, [SINGLE_KEY, DUO_KEY]);
    await page.reload();
    await page.clock.runFor(100);
    const start = page.getByRole('dialog', { name: '开始画面' });
    await expect(start.getByRole('status', { name: '单人历史最高分', exact: true })).toHaveText('12345');
    await expect(start.getByRole('status', { name: '双人历史最高分', exact: true })).toHaveText('0');
    await page.getByRole('button', { name: '双人游戏' }).click();
    await passIntro(page);
    // 1P at row 12 column 4 turns right: brick (column 5), then the command post (column 6).
    await page.keyboard.down('KeyD');
    await page.clock.runFor(50);
    await page.keyboard.up('KeyD');
    for (let i = 0; i < 6 && !(await snap(page)).base.destroyed; i += 1) {
      await page.keyboard.down('Space');
      await page.clock.runFor(34);
      await page.keyboard.up('Space');
      await page.clock.runFor(300);
    }
    expect((await snap(page)).base.destroyed).toBe(true);
    await page.clock.runFor(1300);
    const s = await snap(page);
    expect(s.screen).toBe('gameOver');
    const dialog = page.getByRole('dialog', { name: '失败' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('双人模式')).toBeVisible();
    const [p1, p2] = s.players.map((p) => p.score);
    await expect(dialog.getByRole('status', { name: '1P 得分' })).toHaveText(String(p1));
    await expect(dialog.getByRole('status', { name: '2P 得分' })).toHaveText(String(p2));
    await expect(dialog.getByRole('status', { name: '两人合计' })).toHaveText(String(p1 + p2));
    await expect(dialog.getByRole('status', { name: '双人历史最高分' })).toHaveText(String(Math.max(0, p1 + p2)));

    await page.reload();
    await page.clock.runFor(100);
    await expect(start.getByRole('status', { name: '双人历史最高分', exact: true })).toHaveText(String(p1 + p2));
    await expect(start.getByRole('status', { name: '单人历史最高分', exact: true })).toHaveText('12345');
    expect(await page.evaluate((k) => localStorage.getItem(k), SINGLE_KEY)).toBe('12345');
  });
});
