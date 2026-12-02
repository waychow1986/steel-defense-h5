import { describe, expect, it } from 'vitest';
import { PALETTE, applyCssPalette } from '../../src/render/palette';
import { allRecipes, SPRITE_KINDS, TANK_TYPES } from '../../src/render/sprites';
import { styleFor, TANK_STYLES, tankShading } from '../../src/render/sprites/tank';

function hue(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

const hueGap = (a: number, b: number): number => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

describe('UT-D6: 2P colours (AC-5, FR-009)', () => {
  it('2P main colour is purple and at least 60° of hue away from 1P and every enemy type', () => {
    expect(PALETTE.player2).toBe('#a57be8');
    const h2 = hue(PALETTE.player2);
    for (const t of TANK_TYPES) expect(hueGap(h2, hue(PALETTE[TANK_STYLES[t].body])), t).toBeGreaterThanOrEqual(60);
  });

  it('2P is a colour variant of the 1P tank: same shape, own three-tone shading', () => {
    const p1 = styleFor('player');
    const p2 = styleFor('player2');
    expect({ ...p2, body: '', light: '', dark: '' }).toEqual({ ...p1, body: '', light: '', dark: '' });
    expect(tankShading('player2', false)).toEqual({ body: PALETTE.player2, light: PALETTE.player2Light, dark: PALETTE.player2Dark });
    expect(tankShading('player2', true)).toEqual(tankShading('player', true));
  });

  it('player2 is a sprite kind of its own, drawn through the shared recipes; TANK_TYPES is unchanged', () => {
    expect(TANK_TYPES).toEqual(['player', 'normal', 'fast', 'heavy']);
    expect(SPRITE_KINDS).toEqual([...TANK_TYPES, 'player2']);
    const names = allRecipes().map((r) => r.name);
    for (const part of ['tank', 'barrel', 'turret']) expect(names.some((n) => n.startsWith(`${part}:player2:`)), part).toBe(true);
  });

  it('exposes --c-p1 and --c-p2 to the page for the 1P / 2P labels', () => {
    const vars = new Map<string, string>();
    applyCssPalette({ style: { setProperty: (k: string, v: string) => vars.set(k, v) } } as unknown as HTMLElement);
    expect(vars.get('--c-p1')).toBe(PALETTE.player);
    expect(vars.get('--c-p2')).toBe(PALETTE.player2);
  });
});
