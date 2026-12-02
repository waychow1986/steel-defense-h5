import { expect, test } from '@playwright/test';
import { PHONE, touchHold } from '../e2e/helpers';
import { dsnap, harness, HARNESS, hud, openPaused, startMode } from './duo-helpers';

test.describe('IT-D1 desktop start screen and how-to (AC-1, AC-13, AC-14)', () => {
  test('two mode buttons, two separate high scores, no single 开始游戏 button', async ({ page }) => {
    await openPaused(page);
    const start = page.getByRole('dialog', { name: '开始画面' });
    const group = start.getByRole('group', { name: '选择模式' });
    await expect(group.getByRole('button', { name: '单人游戏' })).toBeVisible();
    await expect(group.getByRole('button', { name: '双人游戏' })).toBeVisible();
    await expect(start.getByRole('button', { name: '开始游戏' })).toHaveCount(0);
    await expect(start.getByRole('status', { name: '单人历史最高分', exact: true })).toHaveText('0');
    await expect(start.getByRole('status', { name: '双人历史最高分', exact: true })).toHaveText('0');
    await expect(start.getByRole('status', { name: '历史最高分', exact: true })).toHaveCount(0);
    expect(await page.locator('#app').getAttribute('data-mode')).toBe('single');
  });

  test('how-to lists single keys, both duo players keys and the duo rules; the wide side panel shows the same', async ({ page }) => {
    await openPaused(page);
    const check = async (region: ReturnType<typeof page.getByRole>) => {
      const items = region.getByRole('listitem');
      await expect(items.filter({ hasText: '电脑单人：方向键 或 W / A / S / D 移动，空格开火' })).toHaveCount(1);
      const duo = items.filter({ hasText: '电脑双人（两人共用一个键盘）' }).first();
      await expect(duo).toBeVisible();
      const inner = duo.getByRole('list').getByRole('listitem');
      await expect(inner.nth(0)).toHaveText(/^1P\s*WASD 移动，空格 开火$/);
      await expect(inner.nth(1)).toHaveText(/^2P\s*↑←↓→ 方向键移动，回车 开火$/);
      await expect(duo).toContainText('两人各有 3 条生命；队友的子弹不会伤到自己；道具谁拾取谁生效；两人生命都用完或指挥所被击中即失败');
      await expect(items.filter({ hasText: /^电脑：/ })).toHaveCount(0);
      for (const t of ['手机：按住屏幕下方的方向键移动', '目标：消灭本关全部敌方坦克', '砖墙可以打碎', '声音：右上角“静音”按钮']) {
        await expect(items.filter({ hasText: t })).toHaveCount(1);
      }
    };
    await check(page.getByRole('dialog', { name: '开始画面' }).getByRole('region', { name: '怎么玩' }));
    await startMode(page, '双人游戏');
    const side = page.locator('#side-panel').getByRole('region', { name: '怎么玩' });
    await expect(side).toBeVisible();
    await check(side);
  });

  test('the mode buttons work from the keyboard (Tab focus + Enter)', async ({ page }) => {
    await openPaused(page);
    await page.getByRole('button', { name: '双人游戏' }).focus();
    await page.keyboard.press('Enter');
    await page.clock.runFor(100);
    const s = await dsnap(page);
    expect(s.screen).toBe('levelIntro');
    expect(s.mode).toBe('duo');
  });
});

test.describe('IT-D1 phone start screen (AC-3)', () => {
  test.use(PHONE);

  test('no duo choice, one 开始游戏 and one 历史最高分; how-to unchanged; touch controls drive a single game', async ({ page }) => {
    await openPaused(page);
    const start = page.getByRole('dialog', { name: '开始画面' });
    await expect(start.getByRole('button', { name: '开始游戏' })).toBeVisible();
    await expect(start.getByRole('button', { name: '双人游戏' })).toHaveCount(0);
    await expect(start.getByRole('button', { name: '单人游戏' })).toHaveCount(0);
    await expect(start.getByRole('status', { name: '历史最高分', exact: true })).toBeVisible();
    await expect(start.getByRole('status', { name: '双人历史最高分' })).toHaveCount(0);
    await expect(start.getByRole('status', { name: '单人历史最高分' })).toHaveCount(0);
    const howTo = start.getByRole('region', { name: '怎么玩' });
    const text = await howTo.innerText();
    expect(text).toContain('电脑：方向键 或 W / A / S / D 移动，空格开火');
    for (const no of ['双人', '1P', '2P', '回车', '电脑单人']) expect(text).not.toContain(no);
    await page.getByRole('button', { name: '开始游戏' }).tap();
    await page.clock.runFor(2100);
    const s0 = await dsnap(page);
    expect(s0.screen).toBe('playing');
    expect(s0.mode).toBe('single');
    expect(s0.players).toHaveLength(1);
    await expect(hud(page).getByRole('group', { name: '1P' })).toHaveCount(0);
    await touchHold(page, page.getByRole('button', { name: '向上' }), 300);
    const s1 = await dsnap(page);
    expect(s1.player!.y).toBeLessThan(s0.player!.y);
  });
});

test.describe('IT-D2 desktop single game is as before (AC-2)', () => {
  test('single HUD, one gold tank, Enter does nothing, single end screen; return resets the mode', async ({ page }) => {
    await openPaused(page);
    await startMode(page, '单人游戏');
    const s = await dsnap(page);
    expect(s.mode).toBe('single');
    expect(s.players).toHaveLength(1);
    expect(s.players[0]).toMatchObject({ slot: 1, lives: 3, score: 0, out: false });
    expect(await page.locator('#app').getAttribute('data-mode')).toBe('single');
    const h = hud(page);
    for (const [name, value] of [['关卡', '1'], ['分数', '0'], ['生命', '3'], ['剩余敌人', '10']]) {
      await expect(h.getByRole('status', { name, exact: true })).toHaveText(value);
    }
    await expect(h.getByRole('group', { name: '1P' })).toHaveCount(0);
    await expect(h.getByRole('group', { name: '2P' })).toHaveCount(0);
    await page.keyboard.down('Enter');
    await page.clock.runFor(200);
    await page.keyboard.up('Enter');
    expect((await dsnap(page)).bullets).toHaveLength(0);
    await page.keyboard.down('ArrowUp');
    await page.keyboard.down('Space');
    await page.clock.runFor(200);
    await page.keyboard.up('ArrowUp');
    await page.keyboard.up('Space');
    const s2 = await dsnap(page);
    expect(s2.player!.y).toBeLessThan(s.player!.y);
    expect(s2.bullets.filter((b) => b.ownerSlot === 1).length).toBeGreaterThan(0);

    await harness(page, (hh) => {
      hh.setLives(1, 1);
      hh.shootPlayer(1);
    });
    await page.clock.runFor(1400);
    const over = page.getByRole('dialog', { name: '失败' });
    await expect(over).toBeVisible();
    await expect(over.getByRole('status', { name: '本局分数' })).toBeVisible();
    await expect(over.getByRole('status', { name: '历史最高分', exact: true })).toBeVisible();
    await expect(over.getByText('双人模式')).toBeHidden();
    await expect(over.getByRole('status', { name: '两人合计' })).toHaveCount(0);
    await over.getByRole('button', { name: '返回开始画面' }).click();
    await expect(page.getByRole('button', { name: '双人游戏' })).toBeVisible();
    expect((await dsnap(page)).players).toEqual([]);
  });

  test('returning from a duo game shows both buttons again and does not keep the mode (FR-004)', async ({ page }) => {
    await openPaused(page, `${HARNESS}?seed=1`);
    await startMode(page, '双人游戏');
    await harness(page, (hh) => {
      hh.setLives(1, 1);
      hh.setLives(2, 1);
      hh.shootPlayer(1);
      hh.shootPlayer(2);
    });
    await page.clock.runFor(1400);
    await page.getByRole('dialog', { name: '失败' }).getByRole('button', { name: '返回开始画面' }).click();
    await expect(page.getByRole('button', { name: '单人游戏' })).toBeVisible();
    await expect(page.getByRole('button', { name: '双人游戏' })).toBeVisible();
    expect(await page.locator('#app').getAttribute('data-mode')).toBe('single');
    expect((await dsnap(page)).mode).toBe('single');
    await startMode(page, '双人游戏');
    const s = await dsnap(page);
    expect(s.players.map((p) => [p.lives, p.score])).toEqual([
      [3, 0],
      [3, 0],
    ]);
    expect(s.level).toBe(1);
  });
});
