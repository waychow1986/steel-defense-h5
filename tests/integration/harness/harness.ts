import '../../../src/styles/main.css';
import appHtml from '../../../index.html?raw';
import { boot } from '../../../src/app/boot';
import { CONFIG } from '../../../src/game/config';
import { levelDef } from '../../../src/game/levels';
import { slotView } from '../../../src/game/players';
import { parseSeed } from '../../../src/game/rng';
import { tankCenter } from '../../../src/game/tanks';
import type { EnemyType, GameState, PlayerSlotId, PowerUpType } from '../../../src/game/types';

const params = new URLSearchParams(window.location.search);
const parsed = new DOMParser().parseFromString(appHtml, 'text/html');
const app = parsed.getElementById('app');
if (!app) throw new Error('index.html has no #app');
document.body.prepend(document.importNode(app, true));
boot(document.body, {
  seed: parseSeed(params.get('seed')) ?? 1,
  startLevel: Number(params.get('startLevel') ?? '1') || 1,
  onTestAccess: ({ world }) => {
    const game = (): GameState => {
      const s = world();
      if (!s) throw new Error('no game in progress');
      return s;
    };
    const tankOf = (s: GameState, slot: PlayerSlotId) => {
      const t = slotView(s, slot).tank;
      if (!t) throw new Error(`${slot}P has no tank on the field`);
      return t;
    };
    // Test-page-only shortcuts (never built into dist). They set up rare situations; the game rules then run as usual.
    (window as unknown as { harness: unknown }).harness = {
      /**
       * Destroys every enemy of the current level (on the field and still to come) with normal scoring, credited to
       * `slot`, so the next simulation step detects the clear.
       */
      destroyAllEnemies(slot: PlayerSlotId = 1): void {
        const s = game();
        const def = levelDef(s.level);
        const pending = [...s.enemies.map((e) => e.type as EnemyType), ...def.order.slice(s.enemiesSpawned)];
        slotView(s, slot).score += pending.reduce((sum, t) => sum + CONFIG.enemyScore[t], 0);
        s.enemies = [];
        s.enemiesSpawned = def.order.length;
        s.enemiesRemaining = 0;
      },
      /** Sets a player's remaining lives (the tank stays on the field). */
      setLives(slot: PlayerSlotId, n: number): void {
        slotView(game(), slot).lives = n;
      },
      /** Puts an enemy bullet in the middle of the player's tank: the next step hits it under the normal rules. */
      shootPlayer(slot: PlayerSlotId): void {
        const s = game();
        const c = tankCenter(tankOf(s, slot));
        s.bullets.push({ id: s.nextId++, owner: 'enemy', ownerId: -1, x: c.x, y: c.y, dir: 'down', speed: 0.001 });
      },
      /** Drops a power-up on the tile under the player's tank: the next step picks it up under the normal rules. */
      placePowerUp(type: PowerUpType, slot: PlayerSlotId): void {
        const s = game();
        const c = tankCenter(tankOf(s, slot));
        s.powerUps.push({ id: s.nextId++, type, x: Math.floor(c.x), y: Math.floor(c.y) });
      },
    };
  },
});
