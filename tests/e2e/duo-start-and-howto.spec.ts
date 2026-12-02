import { expect, test } from '@playwright/test';
import { openGame, passIntro, PHONE, snap } from './helpers';

test.describe('E2E-D1 mode choice and how-to (AC-1, AC-3, AC-14)', () => {
  test('desktop: 单人游戏 / 双人游戏, two separate records, duo keys in the how-to; 双人游戏 enters level 1 in duo mode', async ({ page }) => {
    await openGame(page);
    const start = page.getByRole('dialog', { name: '开始画面' });
    const modes = start.getByRole('group', { name: '选择模式' });
    await expect(modes.getByRole('button', { name: '单人游戏' })).toBeVisible();
    await expect(modes.getByRole('button', { name: '双人游戏' })).toBeVisible();
    await expect(start.getByRole('button', { name: '开始游戏' })).toHaveCount(0);
    await expect(start.getByRole('status', { name: '单人历史最高分', exact: true })).toHaveText(/^\d+$/);
    await expect(start.getByRole('status', { name: '双人历史最高分', exact: true })).toHaveText(/^\d+$/);
    const howTo = start.getByRole('region', { name: '怎么玩' });
    const text = (await howTo.innerText()).replace(/\s+/g, '');
    for (const part of ['电脑单人：方向键或W/A/S/D移动，空格开火', '电脑双人（两人共用一个键盘）', '1PWASD移动，空格开火', '2P↑←↓→方向键移动，回车开火', '队友的子弹不会伤到自己', '道具谁拾取谁生效']) {
      expect(text).toContain(part);
    }
    await page.getByRole('button', { name: '双人游戏' }).click();
    await passIntro(page);
    const s = await snap(page);
    expect(s.mode).toBe('duo');
    expect(s.level).toBe(1);
    expect(s.players).toHaveLength(2);
    await expect(page.locator('#app')).toHaveAttribute('data-mode', 'duo');
  });

  test.describe('phone', () => {
    test.use(PHONE);

    test('phone: no duo choice, one 开始游戏 and one 历史最高分; tapping starts a single game', async ({ page }) => {
      await openGame(page);
      const start = page.getByRole('dialog', { name: '开始画面' });
      await expect(start.getByRole('button', { name: '开始游戏' })).toBeVisible();
      await expect(start.getByRole('button', { name: '双人游戏' })).toHaveCount(0);
      await expect(start.getByRole('status', { name: '历史最高分', exact: true })).toBeVisible();
      await expect(start.getByRole('status', { name: '双人历史最高分' })).toHaveCount(0);
      const text = await start.getByRole('region', { name: '怎么玩' }).innerText();
      expect(text).not.toContain('双人');
      await page.getByRole('button', { name: '开始游戏' }).tap();
      await passIntro(page);
      const s = await snap(page);
      expect(s.mode).toBe('single');
      expect(s.players).toHaveLength(1);
    });
  });
});
