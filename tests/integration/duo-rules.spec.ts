import { expect, test } from '@playwright/test';
import { dsnap, harness, hud, startDuo } from './duo-helpers';

const M = (1 - 0.875) / 2;

test.describe('IT-D5 hits, respawn and one player out (AC-6, AC-7)', () => {
  test('a hit on 2P costs only 2P a life and 2P reappears at its own spawn', async ({ page }) => {
    await startDuo(page);
    await page.keyboard.down('ArrowUp');
    await page.clock.runFor(300);
    await page.keyboard.up('ArrowUp');
    const before = await dsnap(page);
    await harness(page, (h) => h.shootPlayer(2));
    await page.clock.runFor(50);
    const s = await dsnap(page);
    await expect(hud(page).getByRole('status', { name: '2P 生命' })).toHaveText('2');
    await expect(hud(page).getByRole('status', { name: '1P 生命' })).toHaveText('3');
    expect(s.players[0].tank).toMatchObject({ x: before.players[0].tank!.x, y: before.players[0].tank!.y });
    expect(s.players[1].tank).toMatchObject({ x: 8 + M, y: 12 + M, dir: 'up', firepower: 0, shieldMs: 0 });
    expect(s.players[1].tank!.id).not.toBe(before.players[1].tank!.id);
  });

  test('2P loses the last life: the slot stays, shows 0 and 出局, the game goes on, 2P keys do nothing', async ({ page }) => {
    await startDuo(page);
    await harness(page, (h) => {
      h.setLives(2, 1);
      h.shootPlayer(2);
    });
    await page.clock.runFor(50);
    const group = hud(page).getByRole('group', { name: '2P' });
    await expect(group).toHaveClass(/is-out/);
    await expect(group.getByText('出局')).toBeVisible();
    await expect(group.getByRole('status', { name: '2P 生命' })).toHaveText('0');
    await expect(group.getByRole('status', { name: '2P 得分' })).toHaveText('0');
    await expect(hud(page).getByRole('group', { name: '1P' })).not.toHaveClass(/is-out/);
    await expect(hud(page).getByRole('group', { name: '1P' }).getByText('出局')).toBeHidden();
    await page.keyboard.down('ArrowUp');
    await page.keyboard.down('Enter');
    await page.keyboard.down('KeyW');
    await page.clock.runFor(1500);
    await page.keyboard.up('ArrowUp');
    await page.keyboard.up('Enter');
    await page.keyboard.up('KeyW');
    const s = await dsnap(page);
    expect(s.screen).toBe('playing');
    expect(s.players[1]).toMatchObject({ out: true, lives: 0, tank: null });
    expect(s.bullets.filter((b) => b.ownerSlot === 2)).toEqual([]);
    expect(s.players[0].tank!.y).toBeLessThan(12 + M);
  });
});

test('IT-D6 both players out: failure screen after the usual delay (AC-8)', async ({ page }) => {
  await startDuo(page);
  await harness(page, (h) => {
    h.setLives(1, 1);
    h.shootPlayer(1);
  });
  await page.clock.runFor(1500);
  expect((await dsnap(page)).screen).toBe('playing');
  await harness(page, (h) => {
    h.setLives(2, 1);
    h.shootPlayer(2);
  });
  await page.clock.runFor(1000);
  expect((await dsnap(page)).screen).toBe('playing');
  await page.clock.runFor(400);
  expect((await dsnap(page)).screen).toBe('gameOver');
  await expect(page.getByRole('dialog', { name: '失败' })).toBeVisible();
});

test.describe('IT-D7 power-ups belong to the picker (AC-9)', () => {
  test('1P takes a shield: only 1P is shielded, 2P still loses a life when hit', async ({ page }) => {
    await startDuo(page);
    await harness(page, (h) => h.placePowerUp('shield', 1));
    await page.clock.runFor(50);
    await expect(page.getByRole('status', { name: '道具提示' })).toHaveText('1P 护盾');
    let s = await dsnap(page);
    expect(s.players[0].tank!.shieldMs).toBeGreaterThan(0);
    expect(s.players[1].tank!.shieldMs).toBe(0);
    await harness(page, (h) => h.shootPlayer(1));
    await page.clock.runFor(50);
    await harness(page, (h) => h.shootPlayer(2));
    await page.clock.runFor(50);
    s = await dsnap(page);
    expect(s.players.map((p) => p.lives)).toEqual([3, 2]);
  });

  test('2P takes firepower: only 2P fires two faster bullets', async ({ page }) => {
    await startDuo(page);
    await harness(page, (h) => h.placePowerUp('firepower', 2));
    await page.clock.runFor(50);
    await expect(page.getByRole('status', { name: '道具提示' })).toHaveText('2P 火力升级');
    const s = await dsnap(page);
    expect(s.players[1].tank).toMatchObject({ firepower: 1, maxBullets: 2 });
    expect(s.players[0].tank).toMatchObject({ firepower: 0, maxBullets: 1 });
    await page.clock.runFor(1600);
    await expect(page.getByRole('status', { name: '道具提示' })).toHaveText('');
  });
});

test.describe('IT-D9 next level (AC-11)', () => {
  test('2P out at the clear: level 2 intro names it, only 1P plays, scores and lives carry over', async ({ page }) => {
    await startDuo(page);
    await harness(page, (h) => {
      h.setLives(2, 1);
      h.shootPlayer(2);
    });
    await page.clock.runFor(50);
    await harness(page, (h) => h.destroyAllEnemies(1));
    await page.clock.runFor(1300 + 2000 + 100);
    const s = await dsnap(page);
    expect(s.level).toBe(2);
    expect(s.screen).toBe('levelIntro');
    const intro = page.getByRole('dialog', { name: '关卡开场' });
    await expect(intro).toContainText('第 2 关');
    await expect(intro.locator('#intro-note')).toHaveText('2P 生命已用完，本关由 1P 继续');
    expect(s.players[1]).toMatchObject({ out: true, lives: 0, tank: null });
    expect(s.players[0]).toMatchObject({ lives: 3, out: false });
    expect(s.players[0].score).toBeGreaterThan(0);
    expect(s.players[0].tank).toMatchObject({ x: 4 + M, y: 12 + M });
    await page.clock.runFor(2000);
    expect((await dsnap(page)).players[1].tank).toBeNull();
  });

  test('both players alive at the clear: no out note, both tanks on level 2', async ({ page }) => {
    await startDuo(page);
    await harness(page, (h) => h.destroyAllEnemies(2));
    await page.clock.runFor(1300 + 2000 + 100);
    const s = await dsnap(page);
    expect(s.level).toBe(2);
    await expect(page.getByRole('dialog', { name: '关卡开场' }).locator('#intro-note')).toBeHidden();
    expect(s.players.map((p) => p.tank && [p.tank.x, p.tank.y])).toEqual([
      [4 + M, 12 + M],
      [8 + M, 12 + M],
    ]);
  });
});
