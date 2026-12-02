import { expect, test, type Page } from '@playwright/test';
import { openGame, passIntro, snap } from './helpers';

const M = (1 - 0.875) / 2;

async function startDuo(page: Page): Promise<void> {
  await openGame(page);
  await page.getByRole('button', { name: '双人游戏' }).click();
  await passIntro(page);
}

/** Hue of the canvas pixel at a player's turret centre. */
function turretHue(page: Page, slot: 1 | 2): Promise<number> {
  return page.evaluate((slot) => {
    const s = (window as unknown as { steelDefense: { snapshot(): { players: Array<{ tank: { x: number; y: number } }> } } }).steelDefense.snapshot();
    const t = s.players[slot - 1].tank;
    const canvas = document.querySelector('canvas')!;
    const k = canvas.width / 13;
    const [r, g, b] = canvas.getContext('2d')!.getImageData(Math.round((t.x + 0.4375) * k), Math.round((t.y + 0.4375 + 0.035) * k), 1, 1).data;
    const max = Math.max(r, g, b);
    const d = max - Math.min(r, g, b);
    if (d === 0) return 0;
    const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return (h * 60 + 360) % 360;
  }, slot);
}

test.describe('E2E-D2 two players on one keyboard (AC-4, AC-5, AC-10, AC-12)', () => {
  test('spawns, colours, HUD, own keys, keys at once', async ({ page }) => {
    await startDuo(page);
    let s = await snap(page);
    expect(s.players.map((p) => [p.tank!.x, p.tank!.y, p.tank!.dir])).toEqual([
      [4 + M, 12 + M, 'up'],
      [8 + M, 12 + M, 'up'],
    ]);
    const h1 = await turretHue(page, 1);
    const h2 = await turretHue(page, 2);
    expect(h1).toBeGreaterThan(30);
    expect(h1).toBeLessThan(60);
    expect(h2).toBeGreaterThan(240);
    expect(h2).toBeLessThan(290);

    const bar = page.getByRole('group', { name: '战况' });
    await expect(bar.getByRole('status', { name: '关卡', exact: true })).toHaveText('1');
    await expect(bar.getByRole('status', { name: '1P 生命' })).toHaveText('3');
    await expect(bar.getByRole('status', { name: '1P 得分' })).toHaveText('0');
    await expect(bar.getByRole('status', { name: '2P 生命' })).toHaveText('3');
    await expect(bar.getByRole('status', { name: '2P 得分' })).toHaveText('0');
    await expect(bar.getByRole('status', { name: '剩余敌人' })).toHaveText('10');

    await page.keyboard.down('KeyW');
    await page.clock.runFor(150);
    await page.keyboard.up('KeyW');
    s = await snap(page);
    expect(s.players[0].tank!.y).toBeLessThan(12 + M);
    expect(s.players[1].tank!.y).toBe(12 + M);
    const y1 = s.players[0].tank!.y;
    await page.keyboard.down('ArrowUp');
    await page.clock.runFor(150);
    await page.keyboard.up('ArrowUp');
    s = await snap(page);
    expect(s.players[1].tank!.y).toBeLessThan(12 + M);
    expect(s.players[0].tank!.y).toBe(y1);

    for (const k of ['KeyW', 'ArrowUp', 'Space', 'Enter']) await page.keyboard.down(k);
    await page.clock.runFor(100);
    s = await snap(page);
    expect(s.players.every((p) => p.tank!.moving)).toBe(true);
    expect(s.bullets.filter((b) => b.owner === 'player').map((b) => b.ownerSlot).sort()).toEqual([1, 2]);
    for (const k of ['KeyW', 'ArrowUp', 'Space', 'Enter']) await page.keyboard.up(k);
  });

  // Route: both drive up two tiles to row 10 (open between columns 3 and 9 on level 1), 1P turns right and fires at 2P.
  test("1P's bullet hitting 2P vanishes; 2P keeps 3 lives and plays on", async ({ page }) => {
    await startDuo(page);
    await page.keyboard.down('KeyW');
    await page.keyboard.down('ArrowUp');
    await page.clock.runFor(667);
    await page.keyboard.up('KeyW');
    await page.keyboard.up('ArrowUp');
    await page.keyboard.down('KeyD');
    await page.clock.runFor(50);
    await page.keyboard.up('KeyD');
    let s = await snap(page);
    expect(s.players[0].tank!.dir).toBe('right');
    const id2 = s.players[1].tank!.id;
    await page.keyboard.down('Space');
    await page.clock.runFor(34);
    await page.keyboard.up('Space');
    s = await snap(page);
    let lastX = s.bullets.find((b) => b.ownerSlot === 1)?.x ?? -1;
    expect(lastX).toBeGreaterThan(4);
    for (let i = 0; i < 60; i += 1) {
      await page.clock.runFor(17);
      s = await snap(page);
      const b = s.bullets.find((x) => x.ownerSlot === 1);
      if (!b) break;
      lastX = b.x;
    }
    expect(s.bullets.filter((b) => b.ownerSlot === 1)).toEqual([]);
    expect(lastX).toBeLessThan(8.5);
    expect(s.players[1]).toMatchObject({ lives: 3, out: false });
    expect(s.players[1].tank!.id).toBe(id2);
    await expect(page.getByRole('status', { name: '2P 生命' })).toHaveText('3');
    const y2 = s.players[1].tank!.y;
    await page.keyboard.down('ArrowUp');
    await page.keyboard.down('Enter');
    await page.clock.runFor(100);
    await page.keyboard.up('ArrowUp');
    await page.keyboard.up('Enter');
    s = await snap(page);
    expect(s.players[1].tank!.y).toBeLessThan(y2);
    expect(s.bullets.some((b) => b.ownerSlot === 2)).toBe(true);
  });
});
