import { expect, test, type Locator, type Page } from '@playwright/test';
import { harness, HARNESS, hud, openPaused, startMode } from './duo-helpers';

type Box = { x: number; y: number; width: number; height: number };
const overlap = (a: Box, b: Box): boolean => a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5;

async function inViewport(page: Page, l: Locator, what: string): Promise<Box> {
  await expect(l, what).toBeVisible();
  const b = (await l.boundingBox())!;
  const vp = page.viewportSize()!;
  expect(b.x, what).toBeGreaterThanOrEqual(0);
  expect(b.y, what).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width, what).toBeLessThanOrEqual(vp.width + 0.5);
  expect(b.y + b.height, what).toBeLessThanOrEqual(vp.height + 0.5);
  return b;
}

async function noHorizontalScroll(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
}

const SIZES = [
  [1280, 800],
  [1024, 768],
  [800, 600],
  [480, 800],
] as const;

for (const [w, h] of SIZES) {
  test.describe(`IT-D12 duo layout at ${w}×${h} (desktop pointer)`, () => {
    test.use({ viewport: { width: w, height: h } });

    test('start screen, duo HUD, out slot and end screen stay whole and inside the window', async ({ page }) => {
      await openPaused(page, `${HARNESS}?seed=1&startLevel=5`);
      const start = page.getByRole('dialog', { name: '开始画面' });
      const b1 = await inViewport(page, start.getByRole('button', { name: '单人游戏' }), '单人游戏');
      const b2 = await inViewport(page, start.getByRole('button', { name: '双人游戏' }), '双人游戏');
      expect(overlap(b1, b2)).toBe(false);
      await start.getByRole('button', { name: '双人游戏' }).scrollIntoViewIfNeeded();
      const hs1 = await inViewport(page, start.getByRole('status', { name: '单人历史最高分', exact: true }), '单人历史最高分');
      const hs2 = await inViewport(page, start.getByRole('status', { name: '双人历史最高分', exact: true }), '双人历史最高分');
      expect(overlap(hs1, hs2)).toBe(false);
      await noHorizontalScroll(page);
      await page.screenshot({ path: `test-results/duo-layout/${w}x${h}-start.png` });

      await startMode(page, '双人游戏');
      const bar = hud(page);
      const parts = [
        bar.getByRole('status', { name: '关卡', exact: true }),
        bar.getByRole('group', { name: '1P' }),
        bar.getByRole('group', { name: '2P' }),
        bar.getByRole('status', { name: '剩余敌人' }),
      ];
      const boxes: Box[] = [];
      for (const [i, p] of parts.entries()) boxes.push(await inViewport(page, p, `hud part ${i}`));
      for (let i = 0; i < boxes.length; i += 1) for (let j = i + 1; j < boxes.length; j += 1) expect(overlap(boxes[i], boxes[j]), `${i}/${j}`).toBe(false);
      for (const name of ['1P 生命', '1P 得分', '2P 生命', '2P 得分']) await inViewport(page, bar.getByRole('status', { name }), name);
      // The map stays below the HUD.
      const hudBox = (await bar.boundingBox())!;
      const canvas = (await page.locator('canvas').boundingBox())!;
      expect(canvas.y).toBeGreaterThanOrEqual(hudBox.y + hudBox.height - 0.5);
      await noHorizontalScroll(page);

      await harness(page, (hh) => {
        hh.setLives(1, 1);
        hh.shootPlayer(1);
      });
      await page.clock.runFor(50);
      await inViewport(page, bar.getByRole('group', { name: '1P' }).getByText('出局'), '出局');
      await page.screenshot({ path: `test-results/duo-layout/${w}x${h}-hud-out.png` });

      await harness(page, (hh) => hh.destroyAllEnemies(2));
      await page.clock.runFor(1300 + 2100);
      const dialog = page.getByRole('dialog', { name: '全部通关' });
      await expect(dialog).toBeVisible();
      // Five full levels: seven-digit figures must stay on one line and right-aligned.
      await page.evaluate(() => {
        for (const id of ['victory-p1', 'victory-p2', 'victory-total', 'victory-high-duo']) document.getElementById(id)!.textContent = '9999999';
      });
      const cells = ['1P 得分', '2P 得分', '两人合计'].map((n) => dialog.getByRole('status', { name: n }));
      const rights: number[] = [];
      for (const c of cells) {
        const b = await inViewport(page, c, 'score cell');
        rights.push(b.x + b.width);
        expect(b.height, 'one line').toBeLessThan(30);
      }
      expect(Math.max(...rights) - Math.min(...rights)).toBeLessThan(1);
      await inViewport(page, dialog.getByRole('status', { name: '双人历史最高分' }), '双人历史最高分');
      await inViewport(page, dialog.getByRole('button', { name: '返回开始画面' }), '返回开始画面');
      await page.screenshot({ path: `test-results/duo-layout/${w}x${h}-victory.png` });
    });
  });
}

test('H-3: the single-player HUD is still one 40px row on desktop', async ({ page }) => {
  await openPaused(page);
  await startMode(page, '单人游戏');
  const b = (await hud(page).boundingBox())!;
  expect(b.height).toBe(40);
});

test('duo HUD on a wide desktop is a single 40px-high row', async ({ page }) => {
  await openPaused(page);
  await startMode(page, '双人游戏');
  const b = (await hud(page).boundingBox())!;
  expect(b.height).toBeGreaterThanOrEqual(40);
  expect(b.height).toBeLessThan(48);
});
