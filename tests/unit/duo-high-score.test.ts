import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/game/config';
import { readHighScore, saveHighScore } from '../../src/storage/high-score';

const DUO = CONFIG.duoHighScoreKey;

function memStorage(init: Record<string, string> = {}): Pick<Storage, 'getItem' | 'setItem'> & { data: Map<string, string> } {
  const data = new Map(Object.entries(init));
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

describe('UT-D8: duo high score storage (AC-13, FR-028, FR-029)', () => {
  it('uses its own key, separate from the single-player key', () => {
    expect(DUO).toBe('steel-defense.duoHighScore.v1');
    expect(DUO).not.toBe(CONFIG.highScoreKey);
  });

  it('reads 0 when missing, invalid or unavailable', () => {
    expect(readHighScore(memStorage(), DUO)).toBe(0);
    expect(readHighScore(null, DUO)).toBe(0);
    for (const raw of ['abc', '-1', '1.5', '', '10000000']) expect(readHighScore(memStorage({ [DUO]: raw }), DUO)).toBe(0);
    const throwing = { getItem: (): string => { throw new Error('blocked'); } };
    expect(readHighScore(throwing, DUO)).toBe(0);
    expect(readHighScore(memStorage({ [DUO]: '9999999' }), DUO)).toBe(9_999_999);
  });

  it('writes only a higher total and keeps the in-memory value when writing fails', () => {
    const s = memStorage({ [DUO]: '500' });
    expect(saveHighScore(s, 400, DUO)).toBe(500);
    expect(s.data.get(DUO)).toBe('500');
    expect(saveHighScore(s, 800, DUO)).toBe(800);
    expect(s.data.get(DUO)).toBe('800');
    const failing = { getItem: (): null => null, setItem: (): void => { throw new Error('full'); } };
    expect(saveHighScore(failing, 300, DUO)).toBe(300);
  });

  it('the two records never touch each other', () => {
    const s = memStorage({ [CONFIG.highScoreKey]: '12345', [DUO]: '100' });
    saveHighScore(s, 99999, DUO);
    expect(s.data.get(CONFIG.highScoreKey)).toBe('12345');
    expect(readHighScore(s)).toBe(12345);
    saveHighScore(s, 200000);
    expect(s.data.get(DUO)).toBe('99999');
    expect(readHighScore(s, DUO)).toBe(99999);
  });
});
