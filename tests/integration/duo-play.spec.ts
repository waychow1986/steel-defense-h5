import { expect, test, type Page } from '@playwright/test';
import { dsnap, harness, hud, startDuo } from './duo-helpers';

const M = (1 - 0.875) / 2;

test.describe('IT-D3 duo keys on one keyboard (AC-4)', () => {
  test('both tanks start at their spawns; each key set drives only its own tank', async ({ page }) => {
    await startDuo(page);
    const s0 = await dsnap(page);
    expect(s0.mode).toBe('duo');
    expect(s0.players.map((p) => [p.tank!.x, p.tank!.y, p.tank!.dir])).toEqual([
      [4 + M, 12 + M, 'up'],
      [8 + M, 12 + M, 'up'],
    ]);

    await page.keyboard.down('KeyW');
    await page.clock.runFor(200);
    await page.keyboard.up('KeyW');
    let s = await dsnap(page);
    expect(s.players[0].tank!.y).toBeLessThan(12 + M);
    expect(s.players[1].tank).toMatchObject({ x: 8 + M, y: 12 + M });

    const y1 = s.players[0].tank!.y;
    await page.keyboard.down('ArrowUp');
    await page.clock.runFor(200);
    await page.keyboard.up('ArrowUp');
    s = await dsnap(page);
    expect(s.players[1].tank!.y).toBeLessThan(12 + M);
    expect(s.players[0].tank!.y).toBe(y1);

    await page.keyboard.press('Space');
    await page.clock.runFor(50);
    s = await dsnap(page);
    expect(s.bullets.map((b) => b.ownerSlot)).toEqual([1]);
    await page.clock.runFor(1500);
    await page.keyboard.press('Enter');
    await page.clock.runFor(50);
    s = await dsnap(page);
    expect(s.bullets.filter((b) => b.owner === 'player').map((b) => b.ownerSlot)).toEqual([2]);
  });

  test('numpad Enter also fires for 2P', async ({ page }) => {
    await startDuo(page);
    await page.keyboard.down('NumpadEnter');
    await page.clock.runFor(50);
    await page.keyboard.up('NumpadEnter');
    const s = await dsnap(page);
    expect(s.bullets.filter((b) => b.owner === 'player').map((b) => b.ownerSlot)).toEqual([2]);
  });

  test('both players holding direction and fire at once: both tanks move and fire', async ({ page }) => {
    await startDuo(page);
    for (const k of ['KeyW', 'ArrowUp', 'Space', 'Enter']) await page.keyboard.down(k);
    await page.clock.runFor(100);
    const s = await dsnap(page);
    expect(s.players.map((p) => p.input.direction)).toEqual(['up', 'up']);
    expect(s.players.map((p) => p.input.fire)).toEqual([true, true]);
    expect(s.players.every((p) => p.tank!.moving && p.tank!.y < 12 + M)).toBe(true);
    expect(s.bullets.filter((b) => b.owner === 'player').map((b) => b.ownerSlot).sort()).toEqual([1, 2]);
    for (const k of ['KeyW', 'ArrowUp', 'Space', 'Enter']) await page.keyboard.up(k);
  });

  test('losing window focus clears both players keys', async ({ page }) => {
    await startDuo(page);
    await page.keyboard.down('KeyW');
    await page.keyboard.down('ArrowUp');
    await page.clock.runFor(50);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await page.clock.runFor(50);
    const s = await dsnap(page);
    expect(s.players.map((p) => p.input.direction)).toEqual([null, null]);
    expect(s.players.every((p) => !p.tank!.moving)).toBe(true);
    await page.keyboard.up('KeyW');
    await page.keyboard.up('ArrowUp');
  });
});

/** Hue (0..360) of the canvas pixel at a tank's turret centre. */
async function turretHue(page: Page, slot: 1 | 2): Promise<number> {
  return page.evaluate((slot) => {
    const snap = (window as unknown as { steelDefense: { snapshot(): { players: Array<{ tank: { x: number; y: number } }> } } }).steelDefense.snapshot();
    const t = snap.players[slot - 1].tank;
    const canvas = document.querySelector('canvas')!;
    const k = canvas.width / 13;
    const cx = Math.round((t.x + 0.875 / 2) * k);
    const cy = Math.round((t.y + 0.875 / 2 + 0.04 * 0.875) * k);
    const [r, g, b] = canvas.getContext('2d')!.getImageData(cx, cy, 1, 1).data;
    const max = Math.max(r, g, b);
    const d = max - Math.min(r, g, b);
    if (d === 0) return 0;
    const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return (h * 60 + 360) % 360;
  }, slot);
}

test('IT-D4 1P is gold and 2P purple on the canvas (AC-5)', async ({ page }) => {
  await startDuo(page);
  await page.clock.runFor(50);
  const h1 = await turretHue(page, 1);
  const h2 = await turretHue(page, 2);
  expect(h1).toBeGreaterThan(30);
  expect(h1).toBeLessThan(60);
  expect(h2).toBeGreaterThan(240);
  expect(h2).toBeLessThan(290);
});

test.describe('IT-D8 duo HUD (AC-10)', () => {
  test('order 关卡 | 1P | 2P | 剩余敌人 with six outputs; only the right player changes, in the same frame', async ({ page }) => {
    await startDuo(page);
    const h = hud(page);
    const p1 = h.getByRole('group', { name: '1P' });
    const p2 = h.getByRole('group', { name: '2P' });
    await expect(h.getByRole('status', { name: '关卡', exact: true })).toHaveText('1');
    await expect(p1.getByRole('status', { name: '1P 生命' })).toHaveText('3');
    await expect(p1.getByRole('status', { name: '1P 得分' })).toHaveText('0');
    await expect(p2.getByRole('status', { name: '2P 生命' })).toHaveText('3');
    await expect(p2.getByRole('status', { name: '2P 得分' })).toHaveText('0');
    await expect(h.getByRole('status', { name: '剩余敌人' })).toHaveText('10');
    await expect(h.getByRole('status', { name: '分数', exact: true })).toHaveCount(0);
    await expect(h.getByRole('status', { name: '生命', exact: true })).toHaveCount(0);
    const xs = [];
    for (const l of [h.getByRole('status', { name: '关卡', exact: true }), p1, p2, h.getByRole('status', { name: '剩余敌人' })]) xs.push((await l.boundingBox())!.x);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);

    await harness(page, (hh) => hh.shootPlayer(2));
    await page.clock.runFor(20);
    await expect(p2.getByRole('status', { name: '2P 生命' })).toHaveText('2');
    await expect(p1.getByRole('status', { name: '1P 生命' })).toHaveText('3');

    await harness(page, (hh) => hh.shootPlayer(1));
    await page.clock.runFor(20);
    await expect(p1.getByRole('status', { name: '1P 生命' })).toHaveText('2');
    await expect(p2.getByRole('status', { name: '2P 生命' })).toHaveText('2');

    // The clear itself freezes the level; scores move before the clear screen appears.
    await harness(page, (hh) => hh.destroyAllEnemies(2));
    await page.clock.runFor(20);
    const s = await dsnap(page);
    await expect(p2.getByRole('status', { name: '2P 得分' })).toHaveText(String(s.players[1].score));
    expect(s.players[1].score).toBeGreaterThan(0);
    await expect(p1.getByRole('status', { name: '1P 得分' })).toHaveText('0');
  });
});

test.describe('IT-D10 no friendly fire with real keys (AC-12)', () => {
  test("1P shoots into 2P: the bullet vanishes at 2P, 2P keeps its lives and still moves and fires", async ({ page }) => {
    await startDuo(page);
    // Both drive up two tiles to row 10, which is open from column 3 to 9 on level 1.
    await page.keyboard.down('KeyW');
    await page.keyboard.down('ArrowUp');
    await page.clock.runFor(667);
    await page.keyboard.up('KeyW');
    await page.keyboard.up('ArrowUp');
    let s = await dsnap(page);
    expect(s.players[0].tank!.y).toBeCloseTo(s.players[1].tank!.y, 5);
    const id2 = s.players[1].tank!.id;
    // 1P turns right (holding D for a moment turns it and moves it a little), then fires at 2P.
    await page.keyboard.down('KeyD');
    await page.clock.runFor(50);
    await page.keyboard.up('KeyD');
    expect((await dsnap(page)).players[0].tank!.dir).toBe('right');
    await page.keyboard.down('Space');
    await page.clock.runFor(34);
    await page.keyboard.up('Space');
    s = await dsnap(page);
    let lastX = s.bullets.find((x) => x.ownerSlot === 1)?.x ?? -1;
    expect(lastX).toBeGreaterThan(4);
    for (let i = 0; i < 60; i += 1) {
      await page.clock.runFor(17);
      s = await dsnap(page);
      const b = s.bullets.find((x) => x.ownerSlot === 1);
      if (!b) break;
      lastX = b.x;
    }
    expect(s.bullets.filter((x) => x.ownerSlot === 1)).toEqual([]);
    // Vanished at 2P's tank (x 8.06..8.94), not at the map edge.
    expect(lastX).toBeLessThan(8.5);
    expect(s.players[1]).toMatchObject({ lives: 3, out: false });
    expect(s.players[1].tank!.id).toBe(id2);
    await expect(hud(page).getByRole('status', { name: '2P 生命' })).toHaveText('3');
    const y2 = s.players[1].tank!.y;
    await page.keyboard.down('ArrowUp');
    await page.keyboard.down('Enter');
    await page.clock.runFor(100);
    await page.keyboard.up('ArrowUp');
    await page.keyboard.up('Enter');
    s = await dsnap(page);
    expect(s.players[1].tank!.y).toBeLessThan(y2);
    expect(s.bullets.some((x) => x.ownerSlot === 2)).toBe(true);
  });
});
