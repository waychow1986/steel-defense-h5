/* 原型脚本：页面导航 + 用写死的数据把战场画到画布上；部分页面可按键试操作（只为演示按键归属）。
   不连后端、不引用外部网址。 */
(function () {
  'use strict';

  // ---------- 页面清单（原型导航） ----------
  var PAGES = [
    { group: '电脑' },
    { href: 'index.html', title: '开始画面（选单人 / 双人）' },
    { href: 'single-playing.html', title: '单人游戏中（与现在相同）' },
    { group: '电脑 · 双人模式' },
    { href: 'duo-intro.html', title: '第 1 关开场：两辆坦克就位' },
    { href: 'duo-playing.html', title: '游戏中（可按键试操作）' },
    { href: 'duo-powerup.html', title: '道具谁拾取谁生效' },
    { href: 'duo-hit.html', title: '被击中：只扣自己生命、重生；队友不误伤' },
    { href: 'duo-one-out.html', title: '1P 生命用完，2P 继续' },
    { href: 'duo-next-level.html', title: '过关后下一关：出局者不再上场' },
    { href: 'duo-gameover.html', title: '失败画面' },
    { href: 'duo-victory.html', title: '全部通关画面（大分数）' },
    { group: '手机（只有单人）' },
    { href: 'mobile-start.html', title: '手机开始画面' },
    { href: 'mobile-playing.html', title: '手机单人游戏中' },
    { group: '原型记录' },
    { href: 'ROUNDS.md', title: '每轮修改与待定规则（ROUNDS.md）' },
  ];

  function renderNav() {
    var nav = document.getElementById('proto-nav');
    if (!nav) return;
    var here = location.pathname.split('/').pop() || 'index.html';
    var html = '<ul class="nav-list">';
    PAGES.forEach(function (p) {
      if (p.group) {
        html += '<li class="group">' + p.group + '</li>';
      } else {
        html +=
          '<li><a href="' + p.href + '"' + (p.href === here ? ' aria-current="page"' : '') + '>' + p.title + '</a></li>';
      }
    });
    nav.innerHTML = html + '</ul>';
  }

  // ---------- 地图（取自 src/game/levels.ts 第 1、2 关） ----------
  var LAYOUTS = {
    1: [
      '.............',
      '..BB.....BB..',
      '..BB.SSS.BB..',
      '.............',
      'B.WWW...WWW.B',
      'B...........B',
      '..B.BB.BB.B..',
      '..B.......B..',
      'S...B.S.B...S',
      '....B...B....',
      '.BB.......BB.',
      '.....BBB.....',
      '.....BHB.....',
    ],
    2: [
      '.............',
      '.SS..B.B..SS.',
      '.....B.B.....',
      '..BBBB.BBBB..',
      '..W.......W..',
      '..W.SS.SS.W..',
      '..W.......W..',
      'B...BB.BB...B',
      'B...B...B...B',
      '....B.S.B....',
      '.SB.......BS.',
      '.....BBB.....',
      '.B...BHB...B.',
    ],
  };

  var COLORS = {
    ground: '#20262b',
    grain: '#262d33',
    brick: '#a0522d',
    brickLight: '#c06a3c',
    mortar: '#5e3018',
    steel: '#8d99a6',
    steelLight: '#c4ced8',
    steelDark: '#56616c',
    water: '#1f5f8b',
    waterLight: '#3b86b8',
    base: '#d9b44a',
    baseDark: '#7a6020',
    outline: '#14181c',
    bullet: '#fff3c4',
    trail: '#ffd256',
    shield: 'rgba(124, 196, 255, 0.85)',
    shieldFill: 'rgba(124, 196, 255, 0.18)',
    carrier: '#ffd54a',
    note: '#ff7aa8',
  };
  var TANK = {
    p1: { main: '#e2b93b', light: '#f6d873', dark: '#8f6d12' },
    p2: { main: '#a57be8', light: '#cdb2f6', dark: '#5a3a94' }, // 待定 R1
    normal: { main: '#8a9a7b', light: '#b4c3a4', dark: '#4d5a42' },
    fast: { main: '#5fb7c9', light: '#9ae0ee', dark: '#2b6875' },
    heavy: { main: '#b04a4a', light: '#d98080', dark: '#5f2323' },
  };
  var SIZE = 0.875;

  var scene = window.SCENE || null;
  var canvas, ctx, cell, layout;

  function tileAt(c, r) {
    if (c < 0 || r < 0 || c > 12 || r > 12) return 'S';
    return layout[r][c];
  }

  function drawMap() {
    ctx.fillStyle = COLORS.ground;
    ctx.fillRect(0, 0, cell * 13, cell * 13);
    for (var r = 0; r < 13; r++) {
      for (var c = 0; c < 13; c++) {
        var t = layout[r][c];
        var x = c * cell,
          y = r * cell;
        if ((r + c) % 2 === 0) {
          ctx.fillStyle = COLORS.grain;
          ctx.fillRect(x + cell * 0.1, y + cell * 0.1, cell * 0.05, cell * 0.05);
        }
        if (t === 'B') {
          ctx.fillStyle = COLORS.mortar;
          ctx.fillRect(x, y, cell, cell);
          var bh = cell / 4;
          for (var i = 0; i < 4; i++) {
            var off = i % 2 ? cell / 4 : 0;
            for (var j = -1; j < 3; j++) {
              var bx = x + off + j * (cell / 2);
              var x0 = Math.max(bx + 1, x),
                x1 = Math.min(bx + cell / 2 - 1, x + cell);
              if (x1 <= x0) continue;
              ctx.fillStyle = COLORS.brick;
              ctx.fillRect(x0, y + i * bh + 1, x1 - x0, bh - 2);
              ctx.fillStyle = COLORS.brickLight;
              ctx.fillRect(x0, y + i * bh + 1, x1 - x0, 2);
            }
          }
        } else if (t === 'S') {
          for (var q = 0; q < 4; q++) {
            var sx = x + (q % 2) * (cell / 2),
              sy = y + Math.floor(q / 2) * (cell / 2);
            ctx.fillStyle = COLORS.steelDark;
            ctx.fillRect(sx, sy, cell / 2, cell / 2);
            ctx.fillStyle = COLORS.steel;
            ctx.fillRect(sx + 2, sy + 2, cell / 2 - 4, cell / 2 - 4);
            ctx.fillStyle = COLORS.steelLight;
            ctx.fillRect(sx + cell / 8, sy + cell / 8, cell / 4 - 2, cell / 4 - 2);
          }
        } else if (t === 'W') {
          ctx.fillStyle = COLORS.water;
          ctx.fillRect(x, y, cell, cell);
          ctx.strokeStyle = COLORS.waterLight;
          ctx.lineWidth = Math.max(1, cell / 24);
          for (var w = 0; w < 3; w++) {
            ctx.beginPath();
            var wy = y + cell * (0.25 + w * 0.25);
            ctx.moveTo(x + cell * 0.1 + (w % 2) * cell * 0.2, wy);
            ctx.lineTo(x + cell * 0.55 + (w % 2) * cell * 0.2, wy);
            ctx.stroke();
          }
        }
      }
    }
    drawBase();
  }

  function drawBase() {
    var x = 6 * cell,
      y = 12 * cell;
    var destroyed = scene.base === 'destroyed';
    ctx.fillStyle = destroyed ? '#4a4440' : COLORS.baseDark;
    ctx.fillRect(x + cell * 0.1, y + cell * 0.1, cell * 0.8, cell * 0.8);
    ctx.fillStyle = destroyed ? '#5e5753' : COLORS.base;
    ctx.beginPath();
    ctx.moveTo(x + cell * 0.5, y + cell * 0.18);
    ctx.lineTo(x + cell * 0.82, y + cell * 0.55);
    ctx.lineTo(x + cell * 0.62, y + cell * 0.55);
    ctx.lineTo(x + cell * 0.62, y + cell * 0.82);
    ctx.lineTo(x + cell * 0.38, y + cell * 0.82);
    ctx.lineTo(x + cell * 0.38, y + cell * 0.55);
    ctx.lineTo(x + cell * 0.18, y + cell * 0.55);
    ctx.closePath();
    ctx.fill();
  }

  var ANG = { up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 };

  function drawTank(t) {
    var col = TANK[t.kind];
    var s = SIZE * cell;
    var cx = (t.x + SIZE / 2) * cell,
      cy = (t.y + SIZE / 2) * cell;
    ctx.save();
    // 阴影
    ctx.fillStyle = 'rgba(6,8,8,0.6)';
    ctx.fillRect(cx - s / 2 + cell * 0.12, cy - s / 2 + cell * 0.12, s, s);
    ctx.translate(cx, cy);
    ctx.rotate(ANG[t.dir || 'up']);
    var isEnemy = t.kind !== 'p1' && t.kind !== 'p2';
    var tw = s * (t.kind === 'heavy' ? 0.26 : 0.22);
    // 履带
    ctx.fillStyle = '#2a2f33';
    ctx.fillRect(-s / 2, -s / 2, tw, s);
    ctx.fillRect(s / 2 - tw, -s / 2, tw, s);
    ctx.fillStyle = '#4a5055';
    for (var k = 0; k < 6; k++) {
      ctx.fillRect(-s / 2, -s / 2 + (k * s) / 6, tw, 1.5);
      ctx.fillRect(s / 2 - tw, -s / 2 + (k * s) / 6, tw, 1.5);
    }
    // 车体
    ctx.fillStyle = col.dark;
    ctx.fillRect(-s / 2 + tw - 1, -s * 0.4, s - 2 * tw + 2, s * 0.8);
    ctx.fillStyle = col.main;
    ctx.fillRect(-s / 2 + tw, -s * 0.38, s - 2 * tw, s * 0.74);
    ctx.fillStyle = col.light;
    ctx.fillRect(-s / 2 + tw, -s * 0.38, s - 2 * tw, s * 0.08);
    // 炮管
    ctx.fillStyle = col.dark;
    var bw = s * (t.upgraded ? 0.16 : 0.12);
    ctx.fillRect(-bw / 2, -s * 0.62, bw, s * 0.5);
    ctx.fillStyle = col.light;
    ctx.fillRect(-bw / 2 + 1, -s * 0.62, Math.max(1, bw / 3), s * 0.5);
    // 炮塔
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = col.main;
    ctx.fill();
    ctx.lineWidth = Math.max(1, cell / 24);
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
    ctx.fillStyle = col.light;
    ctx.beginPath();
    ctx.arc(-s * 0.06, -s * 0.06, s * 0.07, 0, Math.PI * 2);
    ctx.fill();
    if (!isEnemy) {
      // 玩家 chevron 顶部特征
      ctx.strokeStyle = col.dark;
      ctx.lineWidth = Math.max(1.5, cell / 18);
      ctx.beginPath();
      ctx.moveTo(-s * 0.14, s * 0.32);
      ctx.lineTo(0, s * 0.22);
      ctx.lineTo(s * 0.14, s * 0.32);
      ctx.stroke();
    }
    ctx.restore();

    if (t.carrier) {
      ctx.save();
      ctx.strokeStyle = COLORS.carrier;
      ctx.setLineDash([cell * 0.12, cell * 0.08]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.68, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (t.shield) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.72, 0, Math.PI * 2);
      ctx.fillStyle = COLORS.shieldFill;
      ctx.fill();
      ctx.strokeStyle = COLORS.shield;
      ctx.lineWidth = Math.max(2, cell / 14);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawBullet(b) {
    var x = b.x * cell,
      y = b.y * cell;
    var d = { up: [0, 1], down: [0, -1], left: [1, 0], right: [-1, 0] }[b.dir];
    ctx.strokeStyle = COLORS.trail;
    ctx.lineWidth = Math.max(2, cell / 14);
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + d[0] * cell * 0.6, y + d[1] * cell * 0.6);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = COLORS.bullet;
    ctx.beginPath();
    ctx.arc(x, y, cell * 0.1, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPowerUp(p) {
    var x = p.x * cell,
      y = p.y * cell;
    ctx.fillStyle = '#f4efe0';
    ctx.fillRect(x + cell * 0.12, y + cell * 0.12, cell * 0.76, cell * 0.76);
    ctx.fillStyle = p.type === 'shield' ? '#2f7fc1' : '#d2462e';
    ctx.font = 'bold ' + Math.round(cell * 0.42) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.type === 'shield' ? '盾' : '火', x + cell / 2, y + cell / 2 + 1);
  }

  function drawExplosion(e) {
    var cx = e.x * cell,
      cy = e.y * cell;
    var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, cell * 0.9);
    g.addColorStop(0, 'rgba(255,240,170,0.95)');
    g.addColorStop(0.5, 'rgba(255,150,40,0.8)');
    g.addColorStop(1, 'rgba(200,60,20,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, cell * 0.9, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSpawnMark(m) {
    // 出生点：虚线方框 + 标签
    var x = m.x * cell,
      y = m.y * cell;
    ctx.save();
    ctx.strokeStyle = m.color;
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 2, y + 2, cell - 4, cell - 4);
    ctx.restore();
  }

  function drawNote(n) {
    // 原型批注（粉色），不属于游戏画面
    var x = n.x * cell,
      y = n.y * cell;
    ctx.save();
    ctx.strokeStyle = COLORS.note;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(x, y, (n.r || 0.7) * cell, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = 'bold ' + Math.max(11, Math.round(cell * 0.3)) + 'px system-ui, sans-serif';
    var lines = n.text.split('\n');
    var tw = 0;
    lines.forEach(function (l) {
      tw = Math.max(tw, ctx.measureText(l).width);
    });
    var lh = Math.max(14, cell * 0.38);
    var lx = (n.lx != null ? n.lx : n.x + 0.9) * cell,
      ly = (n.ly != null ? n.ly : n.y - 0.9) * cell;
    lx = Math.min(Math.max(2, lx), cell * 13 - tw - 10);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(lx + 4, ly + 4);
    ctx.stroke();
    ctx.fillStyle = 'rgba(40,8,24,0.88)';
    ctx.fillRect(lx, ly, tw + 10, lh * lines.length + 6);
    ctx.fillStyle = '#ffd1e2';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    lines.forEach(function (l, i) {
      ctx.fillText(l, lx + 5, ly + 4 + i * lh);
    });
    ctx.restore();
  }

  function drawCurtain() {
    if (!scene.curtain) return;
    ctx.fillStyle = 'rgba(16,20,24,0.55)';
    ctx.fillRect(0, 0, cell * 13, cell * 13);
  }

  function draw() {
    if (!ctx) return;
    drawMap();
    (scene.spawnMarks || []).forEach(drawSpawnMark);
    (scene.powerUps || []).forEach(drawPowerUp);
    scene.tanks.forEach(function (t) {
      if (!t.hidden) drawTank(t);
    });
    (scene.explosions || []).forEach(drawExplosion);
    (scene.bullets || []).forEach(drawBullet);
    if (live) live.bullets.forEach(drawBullet);
    drawCurtain();
    (scene.notes || []).forEach(drawNote);
    if (live) live.floats.forEach(drawNote);
  }

  function resize() {
    var stage = document.getElementById('stage');
    if (!stage || !canvas) return;
    var w = stage.clientWidth - 12,
      h = stage.clientHeight - 12;
    var size = Math.max(130, Math.floor(Math.min(w, h)));
    cell = size / 13;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = size + 'px';
    canvas.style.height = size + 'px';
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  // ---------- 按键试操作（只演示按键归属，不是真实玩法） ----------
  var live = null;
  var KEYMAP = {
    duo: {
      KeyW: ['p1', 'up'], KeyS: ['p1', 'down'], KeyA: ['p1', 'left'], KeyD: ['p1', 'right'], Space: ['p1', 'fire'],
      ArrowUp: ['p2', 'up'], ArrowDown: ['p2', 'down'], ArrowLeft: ['p2', 'left'], ArrowRight: ['p2', 'right'],
      Enter: ['p2', 'fire'], NumpadEnter: ['p2', 'fire'], // NumpadEnter：待定 R7
    },
    single: {
      KeyW: ['p1', 'up'], KeyS: ['p1', 'down'], KeyA: ['p1', 'left'], KeyD: ['p1', 'right'],
      ArrowUp: ['p1', 'up'], ArrowDown: ['p1', 'down'], ArrowLeft: ['p1', 'left'], ArrowRight: ['p1', 'right'],
      Space: ['p1', 'fire'],
    },
  };

  function blockedAt(x, y, self) {
    if (x < 0 || y < 0 || x + SIZE > 13 || y + SIZE > 13) return true;
    var pts = [[x, y], [x + SIZE - 0.001, y], [x, y + SIZE - 0.001], [x + SIZE - 0.001, y + SIZE - 0.001]];
    for (var i = 0; i < pts.length; i++) {
      var t = tileAt(Math.floor(pts[i][0]), Math.floor(pts[i][1]));
      if (t === 'B' || t === 'S' || t === 'W' || t === 'H') return true;
    }
    for (var j = 0; j < scene.tanks.length; j++) {
      var o = scene.tanks[j];
      if (o === self || o.hidden) continue;
      if (x < o.x + SIZE && x + SIZE > o.x && y < o.y + SIZE && y + SIZE > o.y) return true;
    }
    return false;
  }

  function setupLive() {
    if (!scene.interactive) return;
    var map = KEYMAP[scene.interactive];
    live = { held: { p1: [], p2: [] }, fire: { p1: false, p2: false }, bullets: [], floats: [], last: 0 };
    window.addEventListener('keydown', function (e) {
      var m = map[e.code];
      if (!m) return;
      e.preventDefault();
      if (e.repeat) return;
      if (m[1] === 'fire') live.fire[m[0]] = true;
      else {
        var h = live.held[m[0]];
        if (h.indexOf(m[1]) < 0) h.push(m[1]);
      }
    });
    window.addEventListener('keyup', function (e) {
      var m = map[e.code];
      if (!m) return;
      if (m[1] === 'fire') live.fire[m[0]] = false;
      else {
        var h = live.held[m[0]];
        var i = h.indexOf(m[1]);
        if (i >= 0) h.splice(i, 1);
      }
    });
    window.addEventListener('blur', function () {
      live.held = { p1: [], p2: [] };
      live.fire = { p1: false, p2: false };
    });
    requestAnimationFrame(tick);
  }

  function tank(kind) {
    for (var i = 0; i < scene.tanks.length; i++) if (scene.tanks[i].kind === kind && !scene.tanks[i].hidden) return scene.tanks[i];
    return null;
  }

  function tick(ts) {
    var dt = live.last ? Math.min(0.05, (ts - live.last) / 1000) : 0;
    live.last = ts;
    ['p1', 'p2'].forEach(function (k) {
      var t = tank(k);
      if (!t) return;
      var h = live.held[k];
      if (h.length) {
        var dir = h[h.length - 1];
        if (dir !== t.dir) {
          t.dir = dir;
          if (dir === 'up' || dir === 'down') t.x = Math.round(t.x * 2) / 2;
          else t.y = Math.round(t.y * 2) / 2;
        }
        var v = 3 * dt;
        var nx = t.x + (dir === 'left' ? -v : dir === 'right' ? v : 0);
        var ny = t.y + (dir === 'up' ? -v : dir === 'down' ? v : 0);
        if (!blockedAt(nx, ny, t)) {
          t.x = nx;
          t.y = ny;
        }
      }
      var mine = live.bullets.filter(function (b) {
        return b.owner === k;
      }).length;
      if (live.fire[k] && mine < (t.upgraded ? 2 : 1)) {
        var c = { x: t.x + SIZE / 2, y: t.y + SIZE / 2 };
        var d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[t.dir];
        live.bullets.push({ x: c.x + d[0] * 0.55, y: c.y + d[1] * 0.55, dir: t.dir, owner: k, v: t.upgraded ? 13 : 9 });
      }
    });
    live.bullets = live.bullets.filter(function (b) {
      var d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[b.dir];
      b.x += d[0] * b.v * dt;
      b.y += d[1] * b.v * dt;
      var t = tileAt(Math.floor(b.x), Math.floor(b.y));
      if (t === 'B' || t === 'S' || t === 'H') return false;
      for (var i = 0; i < scene.tanks.length; i++) {
        var o = scene.tanks[i];
        if (o.hidden || o.kind === b.owner) continue;
        if (b.x > o.x && b.x < o.x + SIZE && b.y > o.y && b.y < o.y + SIZE) {
          if (o.kind === 'p1' || o.kind === 'p2') {
            live.floats.push({ x: b.x, y: b.y, r: 0.5, text: '打中队友：子弹消失，不误伤', until: ts + 1500 });
          }
          return false;
        }
      }
      return true;
    });
    live.floats = live.floats.filter(function (f) {
      return f.until > ts;
    });
    draw();
    requestAnimationFrame(tick);
  }

  function init() {
    renderNav();
    var mute = document.getElementById('mute-btn');
    if (mute)
      mute.addEventListener('click', function () {
        mute.setAttribute('aria-pressed', mute.getAttribute('aria-pressed') === 'true' ? 'false' : 'true');
      });
    canvas = document.getElementById('battlefield');
    if (canvas && scene) {
      layout = LAYOUTS[scene.level || 1];
      resize();
      window.addEventListener('resize', resize);
      setupLive();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
