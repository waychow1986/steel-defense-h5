# 编码计划：双人同屏合作（002-v1）

本计划只写本次改什么。项目现状（技术栈、命令、模块职责、页面元素、诊断快照、持久化、画面流程、约定）见 `.ai-delivery/system-current.md`（下称“现状 x.y”），沿用不重写。规格见 `spec.md`（FR-xxx、LF-xxx、A-xxx），验收标准为已确认意图的 AC-1～AC-14，画面以已批准原型第 2 轮（`prototype/`）为准。

## 1. 总体做法与关键技术决定

纯前端改动：不加服务、不加依赖、不改构建与部署脚本（`Dockerfile`、`deploy/nginx.conf`、`docs/deployment.json`、`docs/dependencies.json` 都不改）。

| 编号 | 决定 | 理由（指回需求） | 放弃的做法 |
|---|---|---|---|
| TD-201 | **1P 沿用 `GameState` 现有字段，2P 另放一个槽**：1P 仍是 `player`/`score`/`lives`；新增 `mode` 与 `p2`（单人时为 `null`）。新增 `src/game/players.ts`，用 `playerSlots(state)` 把两名玩家统一成 `{slot, tank, score, lives}` 视图（1P 视图读写的是 `state.player/score/lives`）。模拟中所有“对每名玩家”的逻辑都循环这个视图 | AC-2 要求单人与交付前相同：单人路径的数据与代码分支保持原样，现有单元测试一行不改照常通过，作为单人回归证据 | 把三个字段改成 `players[]` 数组（要改写几十处现有测试的取值写法，单人回归证据变弱） |
| TD-202 | **玩家坦克加 `slot: 1 \| 2`；子弹加可选 `ownerSlot`**。得分按 `ownerSlot` 记（重生后坦克 id 会变，子弹还在飞时也能记对人）；队友不误伤也按 `ownerSlot` 判断 | FR-014、FR-020、A-004 | 按 `ownerId` 反查坦克（坦克被毁后查不到） |
| TD-203 | **2P 外观只换颜色**：`TankType` 不变，两辆玩家坦克的 `type` 都是 `'player'`。精灵用“绘制种类” `SpriteKind = TankType \| 'player2'`，`player2` 的造型 = `player` 的造型 + 紫色三色（`PALETTE.player2*`） | FR-009、R1：只要求颜色明显不同，原型中两辆坦克造型相同；现有 UT-art 要求 `TANK_TYPES` 四种轮廓两两不同，`player2` 不进 `TANK_TYPES`，不与该规则冲突 | 新增 `TankType 'player2'`（会让 `art.test` 的“轮廓两两不同”失败，或者逼着给 2P 换造型，超出规格） |
| TD-204 | **设备判断只用现有的 CSS `(pointer: coarse)`**：电脑用的元素加 `only-desktop`，手机用的加 `only-touch`，由媒体查询 `display: none` 隐藏（隐藏后不在无障碍树里，不能获得焦点） | A-005：“手机”就是现在显示虚拟按键的设备，现有虚拟按键正是按 `(pointer: coarse)` 显示（现状 9.6），判断一致 | JS 判断 UA 或 `ontouchstart`（会和虚拟按键的显示条件不一致） |
| TD-205 | **模式只在 DOM 上用 `#app[data-mode]` 切换样式**：取值 `single`/`duo`，开局时设置，回到开始画面时设回 `single`。单人、双人各自的状态栏项与结束画面行加 `only-single`/`only-duo`，按 `data-mode` 隐藏 | FR-021、FR-027；与现有 `data-screen` 的做法一致（现状 9.1） | 动态生成或删除 DOM（无障碍契约不稳定，测试要等节点出现） |
| TD-206 | **两套输入状态**：`InputState` 原样复用，建两个实例 `input`（1P，同时接触摸）和 `input2`（2P）。`keyboard.ts` 新增按模式分配按键的 `keyBinding(code, mode)`；保留 `keyToAction(code)`，行为不变（单人映射） | FR-007、FR-008：两名玩家各有独立的“后按优先、松开回退、点按开火、按住连发、忽略自动重复、失焦清空”，直接复用已验证的实现；FR-005：单人时回车不映射 | 一个 `InputState` 内部再分 1P、2P（要改写已测的类） |
| TD-207 | **双人历史最高分用新的 localStorage 键** `steel-defense.duoHighScore.v1`；`readHighScore`/`saveHighScore` 加一个可选参数 `key`，缺省为现有键，校验与写入规则不变 | FR-028、FR-029、A-009、A-010；单人键与已有记录不动 | 把两个分数放进一个 JSON 值（要迁移现有记录，违反 FR-029“已有记录继续有效”） |
| TD-208 | **不新增写入型的可测性入口**：沿用现状的只读快照 `window.steelDefense.snapshot()`（加双人字段）与 `?seed=`。双人少见的局面（一人出局、两人出局、某人拾取道具、过关带入）用单元测试与开发服务器测试页 `tests/integration/harness/` 新增的测试页方法覆盖（不进产物，由 `scripts/check-dist.mjs` 检查） | 宪章“优先最简单架构”；现状 7.2 的约定是“生产入口不接受其他参数”，上一交付 OD-3 也没有采纳测试环境专用入口；静态镜像没有区分测试环境与生产环境的机制，加入口就等于给玩家开放作弊入口 | 测试环境专用造数入口（见第 9 节 D-1，交技术负责人批准时决定） |

## 2. 改哪些文件，按什么顺序

按下列顺序实现。每一步先写会失败的测试再实现（`tdd.md`），每完成一条验收标准就在本地 `git commit` 一次。

### 步骤 1：模拟层（`src/game/`）——AC-4、AC-6、AC-7、AC-8、AC-9、AC-11、AC-12

1. `src/game/config.ts`：新增
   - `player2Spawn: { col: 8, row: 12 }`（FR-006、A-002；5 关地图第 12 行第 8 列都是空地，已核对 `src/game/levels.ts`）；
   - `duoHighScoreKey: 'steel-defense.duoHighScore.v1'`（TD-207）。

   不改任何现有数值。
2. `src/game/types.ts`：
   - `PlayerTank` 加 `slot: 1 | 2`；
   - `Bullet` 加 `ownerSlot?: 1 | 2`（玩家子弹必填；敌方子弹不填；缺省按 1 处理，兼容现有测试里手写的子弹）；
   - 新增 `GameMode = 'single' | 'duo'`；
   - 新增 `PlayerSlotState { slot: 2; tank: PlayerTank | null; score: number; lives: number }`；
   - `GameState` 加 `mode: GameMode` 与 `p2: PlayerSlotState | null`；
   - `GameEvent` 的 `pickup`、`lifeLost`、`scoreChanged` 加可选 `slot?: 1 | 2`（模拟层只在双人模式填写，单人模式的事件与交付前逐字相同，现有单元测试按值比较事件；`scoreChanged.score` 是这名玩家的得分）。（实现时调整，见实现报告）
3. 新增 `src/game/players.ts`：
   - `playerSlots(state)`：单人返回 `[1P]`，双人返回 `[1P, 2P]`；1P 视图用 getter/setter 读写 `state.player/score/lives`，2P 视图就是 `state.p2`；
   - `slotView(state, slot)`；
   - `playerTanks(state)`：场上的玩家坦克，按 1P、2P 顺序；
   - `allOut(state)`：每个槽的 `lives === 0`；
   - `spawnOf(slot)`。
4. `src/game/tanks.ts`：
   - `createPlayer(id, slot = 1)`，出生点按槽取；
   - `tankBlocked` 的“其他坦克”改为全部玩家坦克加全部敌方坦克（FR-010）。

   单人时结果与现在相同。
5. `src/game/sim.ts`：
   - `WorldOptions` 加 `mode?`（缺省 `single`）与 `p2?: { score: number; lives: number; firepower?: 0 | 1 }`；
   - `createWorld`：双人时建 `p2`；双人模式下生命为 0 的槽不建坦克（AC-11）；单人建法不变；
   - `StepInput` 加可选 `p2?: { direction; fire }`；`StepResult` 加 `responded2?`；
   - `stepWorld`：玩家部分改为按 `playerSlots` 顺序（1P 在前）逐个处理：计时递减、移动、拾取、开火。开火时子弹带 `ownerSlot`；
   - `respawnPlayer` 改为逐槽处理：在自己的出生点、朝上、基础火力；出生点被占时等待；生命为 0 的槽不再出现（FR-013、FR-015、FR-019）；
   - `advanceLevel`：两槽各自带入得分、生命和火力升级；护盾、道具和子弹不带入（FR-024）。

   其余步骤顺序（敌人 → 出场 → 子弹 → 重生 → 拾取 → 过关判定）不变。
6. `src/game/bullets.ts`：
   - `fireBullet` 给玩家子弹写 `ownerSlot`；
   - `hitTank`：
     - 玩家子弹先查敌方坦克；没打中时再查**另一名**玩家的坦克，打中就让子弹消失，不产生伤害事件、不改动队友的任何状态（FR-014）；
     - 敌方子弹按 1P、2P 顺序查玩家坦克；
   - `damageEnemy`：得分加到 `ownerSlot` 对应的槽，事件 `scoreChanged{slot, score}`（FR-020）；
   - `damagePlayer`：只扣被击中的那一槽（`lifeLost{slot, lives}`），把那一槽的 `tank` 设为 `null`；`allOut(state)` 时调用 `loseGame`（FR-013、FR-016）。

   单人时 `allOut` 等于 `lives === 0`，行为不变。
7. `src/game/powerups.ts`：`collectPowerUps` 按 1P、2P 顺序检查每辆玩家坦克，只给拾取者生效，事件 `pickup{slot}`。同一步两人同时碰到时，1P 先检查，道具归 1P（FR-017、A-008）。

### 步骤 2：最高分存储——AC-13

8. `src/storage/high-score.ts`：`readHighScore(storage, key = CONFIG.highScoreKey)`、`saveHighScore(storage, score, key = CONFIG.highScoreKey)`，校验与写入规则不变（TD-207）。

### 步骤 3：输入——AC-2、AC-4

9. `src/input/keyboard.ts`：
   - 新增 `keyBinding(code, mode): { player: 1 | 2; action: KeyAction } | null`：
     - 单人：现有映射，全部给 1P；`Enter`/`NumpadEnter` 返回 `null`（FR-005）；
     - 双人：`KeyW/A/S/D`、`Space` → 1P；`ArrowUp/Down/Left/Right`、`Enter`、`NumpadEnter` → 2P（FR-007、R7）；
   - `bindKeyboard(target, inputs: { p1: InputState; p2: InputState }, mode: () => GameMode)`：按映射分发到对应的 `InputState`；某名玩家的输入未启用时不拦截这个键；失焦或页面隐藏时清空两个输入（FR-008）；
   - `keyToAction(code)` 保留，行为不变。
10. `src/input/input-state.ts`、`src/input/touch.ts`：不改。触摸只绑 1P 的 `input`。

### 步骤 4：绘制——AC-5、AC-9

11. `src/render/palette.ts`：
    - 新增 `player2: '#a57be8'`、`player2Light: '#cdb2f6'`、`player2Dark: '#5a3a94'`，取值来自原型 `prototype/proto.js` 与 `proto.css` 的 `--c-p2`；
    - `CSS_VARS` 新增 `--c-p1`（`player`）与 `--c-p2`（`player2`），供状态栏和结束画面的 1P、2P 标签上色。
12. `src/render/sprites/tank.ts`：
    - 新增 `SpriteKind`、`PLAYER2_STYLE` 与 `styleFor(kind)`；
    - 绘制函数接受 `SpriteKind`（TD-203）。
13. `src/render/sprites/index.ts`：
    - 新增 `SPRITE_KINDS = [...TANK_TYPES, 'player2']`；
    - `allRecipes` 加入 `player2` 的配方，让 UT-art 的统一画法检查同样覆盖 2P；
    - `TANK_TYPES` 不变。
14. `src/render/sprites/cache.ts`：预绘循环改为 `SPRITE_KINDS`；`hull/barrel/turret` 的参数改为 `SpriteKind`。
15. `src/render/renderer.ts`：
    - 玩家坦克改为对 `playerTanks(state)` 逐辆绘制，护盾也逐辆画（LF-006）；
    - 坦克的绘制种类：`side === 'player' && slot === 2` 时用 `'player2'`，其余用 `tank.type`。

### 步骤 5：页面、样式与装配——AC-1、AC-3、AC-10、AC-13、AC-14

16. `index.html`（契约见第 3.1 节）：
    - 开始画面：模式按钮、两类最高分、“开始游戏”按钮（只在手机显示）；
    - “怎么玩”中电脑用的两条与手机用的一条；
    - 状态栏的双人项；
    - 开场卡片的出局提示行；
    - 失败与全部通关画面的双人区域；
    - `#app` 初始 `data-mode="single"`。
17. `src/styles/main.css`：
    - 设备切换：`.only-touch` 默认隐藏，`@media (pointer: coarse)` 中显示；`.only-desktop` 在 `@media (pointer: coarse)` 中隐藏；
    - 模式切换：`.app:not([data-mode='duo']) .only-duo`、`.app[data-mode='duo'] .only-single` 都设 `display: none`；
    - 双人状态栏的样式照原型 `proto.css` 的 `.hud.duo`、`.hud-player`、`.p-chip`、`.is-out`、`.out-tag`；
    - 状态栏行高由 `40px` 改为 `minmax(40px, auto)`，窄窗口时允许换行，不截断（FR-021、LF-004）；单人内容一行就能放下，高度仍为 40px；
    - 结束画面的分数表 `.score-table` 照原型，数字列右对齐、`tabular-nums`、`white-space: nowrap`（LF-009）；
    - 模式按钮并列，窄屏时上下排。
18. `src/app/hud.ts`：`HudElements` 加双人元素。`updateHud` 在双人时写 1P、2P 的生命和得分，出局的一栏加 `is-out` 类并显示“出局”字样（FR-022）；值不变时不写 DOM（沿用现有做法）。
19. `src/app/layout.ts`：`HowToPlacement` 的开始画面锚点由 `#start-btn` 改为按钮区容器 `#start-actions`（“怎么玩”仍放在按钮区前面）。
20. `src/app/diagnostics.ts`：快照加双人字段（契约见第 3.2 节）。
21. `src/app/boot.ts`：
    - `startGame(mode)`：两个模式按钮与 `#start-btn`（单人）各自绑定；
    - `mode` 变量与 `#app[data-mode]`；
    - `input2` 跟着画面启用或停用；`stepWorld` 传入 `p2` 输入；分别按 `responded` 和 `responded2` 记录各自的响应时延；
    - `recordScore`：单人不变；双人按两人合计比较并保存 `duoHighScore`（A-009）；
    - 最高分文字：单人的写到 `#start-high`、`#start-high-single`、`#gameover-high`、`#victory-high`，双人的写到 `#start-high-duo`、`#gameover-high-duo`、`#victory-high-duo`；
    - 道具提示：双人时写成带拾取者的形式（`<span class="p-chip p1">1P</span> 护盾`，FR-018）；单人不变；
    - `showIntro`：双人且有人出局时写入 `#intro-note`，否则清空并隐藏（FR-025）；
    - `showGameOver`/`afterClear`：双人时写入 1P 得分、2P 得分、两人合计（FR-027）；
    - `toStart`：把 `data-mode` 设回 `single`（FR-004、A-006）；
    - `VERSION` 不改。

### 步骤 6：测试页与测试（见第 5 节）

22. `tests/integration/harness/harness.ts`：只给测试页新增几个方法（不进产物）：
    - `destroyAllEnemies(slot = 1)`：得分记给指定槽；
    - `setLives(slot, n)`；
    - `shootPlayer(slot)`：在该槽坦克中心放一颗敌方子弹，下一步命中；
    - `placePowerUp(type, slot)`：在该槽坦克所在格放一个道具。
23. 第 5.4 节列出的现有测试：只把电脑开始画面上的“开始游戏”和开始画面的“历史最高分”换成新名称，其余断言不动。
24. 新增单元、集成和端到端测试（第 5 节）。
25. `.ai-delivery/features/002-v1/runtime/deployment.json`：开发者命令（本次计划一并写出，第 6 节）。

## 3. 接口契约（本次新增与修改）

没有 HTTP 接口变化：仍然只有静态文件与 `GET /healthz`（现状 7.1）。本次的契约是页面元素、键盘、诊断快照和本地存储。契约写在这些文件里：DOM 在 `index.html`；快照类型 `SteelDefenseSnapshot` 在 `src/app/diagnostics.ts`；按键在 `src/input/keyboard.ts`；数值在 `src/game/config.ts`。测试只按“角色 + 可见名称”定位 DOM，只按快照字段判断画布里的状态。

### 3.1 页面元素（无障碍角色与可见名称）

“电脑”指 `(pointer: coarse)` 不成立，“手机”指它成立（TD-204）。“单人/双人”指 `#app[data-mode]` 的取值。下表之外的现有元素与名称不变（现状 7.4）。

| 位置 | 元素 | 角色与名称 | 何时可见 | 出处 |
|---|---|---|---|---|
| 开始画面 | `#start-actions`（容器） | — | 一直 | — |
| 开始画面 | `.mode-select` | `group`“选择模式” | 电脑 | LF-001 |
| 开始画面 | `#start-single-btn` | `button`“单人游戏”（`aria-label="单人游戏"`，按钮内的副文字“1 名玩家”只是视觉说明） | 电脑 | FR-001、R5 |
| 开始画面 | `#start-duo-btn` | `button`“双人游戏”（`aria-label="双人游戏"`，副文字“2 名玩家 · 同一键盘”） | 电脑 | FR-001、R5 |
| 开始画面 | `#start-btn` | `button`“开始游戏”（与现在相同） | 手机 | FR-003 |
| 开始画面 | `#start-high-single` | `status`“单人历史最高分” | 电脑 | FR-002、R6 |
| 开始画面 | `#start-high-duo` | `status`“双人历史最高分” | 电脑 | FR-002、R6 |
| 开始画面 | `#start-high` | `status`“历史最高分”（与现在相同，单人分数） | 手机 | FR-003 |
| 怎么玩 | 列表项“电脑单人：方向键 或 W / A / S / D 移动，空格开火” | `listitem` | 电脑 | FR-030 |
| 怎么玩 | 列表项“电脑双人（两人共用一个键盘）：”，内嵌两项“1P W A S D 移动，空格 开火”“2P ↑ ← ↓ → 方向键移动，回车 开火”，后跟规则“两人各有 3 条生命；队友的子弹不会伤到自己；道具谁拾取谁生效；两人生命都用完或指挥所被击中即失败” | `listitem`（内嵌 `list`） | 电脑 | FR-030、LF-010 |
| 怎么玩 | 列表项“电脑：方向键 或 W / A / S / D 移动，空格开火”（现有原文） | `listitem` | 手机 | FR-031 |
| 状态栏 | 现有 `#hud-score`“分数”、`#hud-lives`“生命” | 不变 | 单人 | FR-005、LF-008 |
| 状态栏 | `.hud-player.p1` | `group`“1P”，内含 `#hud-p1-lives` `status`“1P 生命”、`#hud-p1-score` `status`“1P 得分”、出局字样“出局”（出局时显示） | 双人 | FR-021、FR-022 |
| 状态栏 | `.hud-player.p2` | `group`“2P”，内含 `#hud-p2-lives` `status`“2P 生命”、`#hud-p2-score` `status`“2P 得分”、“出局” | 双人 | 同上 |
| 状态栏 | `#hud-level`“关卡”、`#hud-enemies`“剩余敌人” | 不变 | 都可见 | FR-021 |
| 状态栏顺序（双人） | 关卡 ｜ 1P ｜ 2P ｜ 剩余敌人 | — | — | LF-004 |
| 关卡开场 | `#intro-note`：“1P 生命已用完，本关由 2P 继续”（或 2P/1P 对调） | 段落文字，在“关卡开场”对话框内 | 双人且有人出局；否则 `hidden` | FR-025、LF-007 |
| 道具提示 | `#powerup-hint`（名称仍是“道具提示”） | 文字：单人“护盾”/“火力升级”；双人“1P 护盾”“2P 火力升级”等 | — | FR-018、LF-006 |
| 失败 / 全部通关 | 单人区域：现有“本局分数”“历史最高分” | 不变 | 单人 | FR-005 |
| 失败 / 全部通关 | 双人区域：文字“双人模式”；`table`“本局得分”内含 `status`“1P 得分”（`#gameover-p1` / `#victory-p1`）、`status`“2P 得分”（`#gameover-p2` / `#victory-p2`）、`status`“两人合计”（`#gameover-total` / `#victory-total`）；`status`“双人历史最高分”（`#gameover-high-duo` / `#victory-high-duo`） | — | 双人 | FR-027、LF-009 |
| 页面根 | `#app[data-mode]` | `single` / `duo` | — | 公开观察点 |

注：

- 双人时对话框内的“1P 得分”与状态栏的“1P 得分”同名，测试按所在的对话框或 `group“战况”` 限定范围。
- Playwright 的名称默认按子串匹配，“单人历史最高分”包含“历史最高分”。所以新测试在电脑开始画面上用 `exact: true`。

### 3.2 键盘（`event.code`）

| 模式 | 1P | 2P | 其他 |
|---|---|---|---|
| 单人 | `ArrowUp`/`KeyW` 上，`ArrowDown`/`KeyS` 下，`ArrowLeft`/`KeyA` 左，`ArrowRight`/`KeyD` 右，`Space` 开火（不变） | — | `Enter`、`NumpadEnter` 不映射、不拦截 |
| 双人 | `KeyW` 上、`KeyS` 下、`KeyA` 左、`KeyD` 右，`Space` 开火 | `ArrowUp` 上、`ArrowDown` 下、`ArrowLeft` 左、`ArrowRight` 右，`Enter`/`NumpadEnter` 开火 | — |

- 只在 `playing` 画面生效，生效时 `preventDefault`。
- 忽略自动重复；失焦或页面隐藏时清空两名玩家的按键（现状 7.3、FR-008）。
- 已出局玩家的按键没有效果（模拟中没有这名玩家的坦克）。

### 3.3 诊断快照 `window.steelDefense.snapshot()`（只读，新增字段）

现有字段的含义不变：`score`、`lives`、`player`、`input` 始终是 1P 的；`highScore` 始终是单人历史最高分。新增：

| 字段 | 类型与取值 | 说明 |
|---|---|---|
| `mode` | `'single' \| 'duo'` | 当前这局的模式；开始画面为 `'single'` |
| `duoHighScore` | `number` | 双人历史最高分（内存中的值，与开始画面显示一致） |
| `players` | `Array<PlayerSnap>`：没有进行中的游戏时为 `[]`，单人长度 1，双人长度 2，按 1P、2P 排列 | 每名玩家的状态 |
| `PlayerSnap.slot` | `1 \| 2` | — |
| `PlayerSnap.score` / `lives` | `number` | 这名玩家的得分、剩余生命 |
| `PlayerSnap.out` | `boolean` | `lives === 0`（出局） |
| `PlayerSnap.tank` | 与现有 `player` 字段同形（`x`、`y`、`dir`、`moving`、`shieldMs`、`firepower`、`maxBullets`、`speed`、`recoilMs`、`treadPhase`），另加 `id`；不在场（出局或等待重生）时为 `null` | — |
| `PlayerSnap.input` | `{ direction, fire, lastResponseMs }` | 这名玩家的输入状态 |
| `bullets[].ownerSlot` | `1 \| 2 \| null` | 玩家子弹的发射者；敌方子弹为 `null` |

公开观察点（产品有意改变的行为）：

- `mode`、`players[].out`；
- `#app[data-mode]`；
- 状态栏 `.hud-player` 的 `is-out` 类与“出局”文字；
- `#intro-note`。

### 3.4 数据模型

内存中（`src/game/types.ts`）：

- `GameState.mode: 'single' | 'duo'`；
- `GameState.p2: { slot: 2; tank: PlayerTank | null; score: number; lives: number } | null`：单人为 `null`；
- `PlayerTank.slot: 1 | 2`；
- `Bullet.ownerSlot?: 1 | 2`。

1P 仍使用 `GameState.player`、`score`、`lives`（TD-201）。

本地存储（`localStorage`）：

| 键 | 值 | 规则 |
|---|---|---|
| `steel-defense.highScore.v1`（现有） | 十进制整数字符串 | 只有单人游戏会写；规则不变（现状 8.3） |
| `steel-defense.duoHighScore.v1`（新增） | 十进制整数字符串，两人合计 | 只有双人游戏会写。缺失、不是纯数字、大于 9,999,999 或存储不可用时按 0；合计超过已存值才写；写入失败时保留内存中的值；游戏中超过就保存，过关与结束时再检查一次（FR-028、FR-029、A-009、A-010） |

模式、两人的得分与生命都不保存。

## 4. 风险

| 编号 | 风险 | 证据 | 应对 |
|---|---|---|---|
| RK-1 | 产品有意改了电脑开始画面（FR-001、FR-002）：“开始游戏”按钮在电脑上不再显示，开始画面的“历史最高分”改为“单人历史最高分”。现有测试中在电脑上点“开始游戏”、或在电脑开始画面读“历史最高分”的，会因为找不到元素而失败 | 第 5.4 节逐个列出的文件与行 | 只把这些定位换成新名称（“开始游戏”→“单人游戏”，开始画面“历史最高分”→`exact` 的“单人历史最高分”），断言的行为不变；手机上的“开始游戏”用例一行不改。实现报告逐条列出，供评审核对。这是按规格改测试，不是为了让测试通过而放宽测试（编码规则 2） |
| RK-2 | 窄窗口时双人状态栏放不下 | 双人状态栏有 6 个数值加 2 个标签，比单人多一倍；状态栏行高固定为 40px（现状 9.6） | 行高改为 `minmax(40px, auto)` 并允许换行。窄宽度时隐藏“得分”“生命”文字标签的做法不采用，因为输出的无障碍名称仍要带上“1P 生命”等。集成测试在 1024×768、800×600、480×800（电脑，`pointer: fine`）下检查所有输出可见、完整在视口内、没有横向滚动。单人与手机的状态栏只有一行，仍是 40px，现有 IT-03 布局检查不受影响 |
| RK-3 | 有些键盘同时按住多个键时，部分按键收不到（键盘硬件的无冲突键数限制） | 硬件特性，浏览器和代码都改不了 | AC-4 要求的是两人各按一个方向键加一个开火键，共 4 个键，常见键盘都支持。实现报告写明这是硬件条件；不改按键方案（Q2 已决定） |
| RK-4 | 双人模式下，回车或空格可能触发仍有焦点的按钮 | 开局时点的是按钮 | 开局时保持现有的 `blur()`（现状：`startGame`）；`playing` 中对映射到的键 `preventDefault` |
| RK-5 | 两个模式按钮的可见文字里有副文字，可见名称会变成“单人游戏1 名玩家” | 原型 `index.html` 的按钮内有 `<small>` | 给按钮设 `aria-label`“单人游戏”“双人游戏”。标签以可见文字开头，符合“可见文字包含在名称中”的要求 |
| RK-6 | 独立核验只能用公开入口，难以在测试环境里造出“一人出局”“某人拾取道具”“过关带入”等局面 | 生产页面没有写入型的入口（TD-208） | 这些局面用单元测试与开发服务器测试页上的集成测试证明（第 5 节）；独立核验可以用固定种子实际游玩，验不了的标为 `test-gap`。是否另加测试环境专用入口见 D-1 |

规格检查：没有发现规格与意图矛盾、缺少必要规则或做不到的地方。

## 5. 怎么证明做对（可测性约定与测试）

### 5.1 可测性约定（本次新增；其余沿用现状与上一交付）

- **接口契约的位置**：见第 3 节。
- **关键控件的角色与名称**：见第 3.1 节。
- **造数与清理**：
  - 唯一的持久数据是两项历史最高分。测试在自己的浏览器上下文中，可以预置 `localStorage` 键 `steel-defense.duoHighScore.v1` 或 `steel-defense.highScore.v1`，值只能是合法的十进制非负整数（用来验证显示、比较与“不互相影响”）；
  - 用完丢弃上下文即清理。没有其他造数入口。
- **少见与耗时的局面**：
  - 不在产品中开放造数入口（TD-208）；
  - 开发服务器测试页新增 `harness.setLives`、`harness.shootPlayer`、`harness.placePowerUp`、`harness.destroyAllEnemies(slot)`，只供集成测试使用，不进产物（`scripts/check-dist.mjs` 已在检查）。
- **时间与随机**：沿用 `?seed=` 与 Playwright `page.clock`（现状 10）。
- **公开观察点**：见第 3.3 节。
- **测试身份**：不需要。没有账号，也没有机密；部署声明不加 `testIdentities`。
- **电脑与手机的模拟**：
  - 电脑：普通上下文，`pointer: fine`；
  - 手机：`{ viewport: 390×844, isMobile: true, hasTouch: true }`，此时 `(pointer: coarse)` 成立（沿用 `tests/e2e/helpers.ts` 的 `PHONE`）。
- **端到端用例怎么运行**：

  ```
  npm ci --no-audit --no-fund && E2E_BASE_URL="$AIDH_SERVICE_WEB_URL" npx playwright test -c playwright.e2e.config.ts
  ```

  本地运行时不设 `E2E_BASE_URL`，先 `npm run build`，会自动启动 `vite preview`。用例只经过公开入口，自己准备并清理数据（独立上下文），互不依赖，可以重复执行。Pod 预装的 Playwright 1.65.1 与浏览器 `/ms-playwright` 与锁定版本一致，已核对。

### 5.2 验收标准与测试对照

单元测试（UT，Vitest）、集成测试（IT，开发服务器测试页，Playwright）、端到端测试（E2E，测试环境公开入口）。

| AC | 单元 | 集成 | 端到端 |
|---|---|---|---|
| AC-1 | — | IT-D1 电脑开始画面有“单人游戏”“双人游戏”、两项最高分 | E2E-D1 |
| AC-2 | 现有全部单元测试不改动、照常通过（单人模拟回归）；UT-D5 单人按键映射不变，回车不映射 | 现有集成测试（仅按 RK-1 换名称）照常通过；IT-D2 单人时状态栏是“关卡/分数/生命/剩余敌人”、画布上只有一辆玩家坦克、`players.length === 1`、单人失败画面只显示单人区域 | 现有 E2E（desktop-level-flow、fail-and-return、mute 等，仅换名称） |
| AC-3 | — | IT-D1 手机：没有双人按钮，只有“开始游戏”和“历史最高分”；“怎么玩”里没有双人内容；开局后 `mode === 'single'`，虚拟方向键能移动 | E2E-D1 手机部分；现有 mobile-level-flow |
| AC-4 | UT-D1 双人建局：两辆坦克在 (4,12)、(8,12)，都朝上；UT-D2 两名玩家的输入互不影响，同一步都移动并开火；子弹名额分别计算（FR-011）；两辆坦克互相阻挡（FR-010）；UT-D5 双人按键映射 | IT-D3 真实按键：只按 W/D 时只有 1P 移动，只按方向键时只有 2P 移动，空格、回车各自开火，小键盘回车也能开火；两人同时按住时两辆都在移动并开火；失焦后两人的按键都清空 | E2E-D2 |
| AC-5 | UT-D6 `player2` 主色与 `player`、三种敌人的主色色相相差都不小于 60°；`allRecipes` 含 `player2`，并通过统一画法检查 | IT-D4 在画布上取 1P、2P 炮塔中心的像素颜色，与调色板一致且两者不同 | E2E-D2 截图取色（同 IT-D4 的方法） |
| AC-6 | UT-D3 2P 被敌方子弹击中：只有 2P 的生命减 1；之后在 (8,12) 重生，朝上、基础火力、没有护盾；1P 不受影响；出生点被占时等待 | IT-D5 `harness.shootPlayer(2)` 之后，状态栏“2P 生命”变 2、“1P 生命”仍为 3，2P 坦克在出生点 | — |
| AC-7 | UT-D3 2P 的最后一条生命用完：坦克为 `null`，不重生，`lost === false`，1P 继续移动 | IT-D5 状态栏 2P 一栏有 `is-out` 类和“出局”字样，生命显示 0，得分保留；按方向键后 2P 不出现 | — |
| AC-8 | UT-D3 两人先后出局时判失败；双人时任意子弹打中指挥所立即判失败 | IT-D6 两人都出局后约 1200ms 出现失败画面 | E2E-D3 1P 打掉指挥所 → 双人失败画面 |
| AC-9 | UT-D4 拾取护盾和火力升级都只对拾取者生效；同一步两人同时碰到时归 1P；重生后失去自己的道具效果，另一人的不受影响 | IT-D7 `harness.placePowerUp('shield', 1)`：提示显示“1P 护盾”，只有 1P 有 `shieldMs`；随后 `shootPlayer(2)` 让 2P 掉生命。`placePowerUp('firepower', 2)`：提示显示“2P 火力升级”，只有 2P 的 `maxBullets` 为 2 | — |
| AC-10 | UT-D3 得分记给打出最后一击的玩家（重甲坦克：1P 打两下、2P 打最后一下，分数记给 2P） | IT-D8 双人状态栏的顺序与六个输出；击毁敌人或失去生命后，状态栏在同一帧内更新，且只改对应的那名玩家 | E2E-D2 双人状态栏六项都可见，初值 3/0、3/0 |
| AC-11 | UT-D7 `advanceLevel`：两人的得分、生命和火力升级都带入下一关，护盾、子弹不带入；已出局的一方在下一关没有坦克，生命仍为 0 | IT-D9 2P 出局后 `harness.destroyAllEnemies()`：过关后第 2 关开场卡片有“2P 生命已用完，本关由 1P 继续”；画布上只有 1P；两人都有生命时没有这一行 | — |
| AC-12 | UT-D2 1P 的子弹打中 2P：子弹消失，2P 的生命、护盾、火力、位置都不变，也没有事件；2P 打 1P 同理 | IT-D10 用真实按键让 2P 朝 1P 开火：`bullets` 中这颗子弹消失，“1P 生命”仍为 3，1P 之后照常移动开火 | E2E-D2 同一操作 |
| AC-13 | UT-D8 双人最高分键的读写：非法值按 0，存储抛异常时不影响，`saveHighScore` 只在更高时写；两个键互不影响 | IT-D11 双人失败或通关画面：“1P 得分”“2P 得分”“两人合计”“双人历史最高分”；预置双人最高分为较小值，合计超过后重新加载页面，开始画面显示新值，“单人历史最高分”不变；单人游戏不改变双人最高分；`harness` 第 5 关开局后通关画面同样显示 | E2E-D3 失败画面四项，加重新加载后的持久化 |
| AC-14 | — | IT-D1 电脑“怎么玩”含“电脑单人”“电脑双人（两人共用一个键盘）”、1P 和 2P 的按键、双人规则；宽屏游戏中侧栏的内容相同 | E2E-D1 |

LF-001～LF-010 的观感检查：IT-D12 在 1280×800 与 480×800（电脑）下截出开始画面、双人状态栏（正常与出局）、开场提示、道具提示、双人失败与通关画面，保存到 `test-results/`；实现时打开截图与原型对照（编码的视觉循环）。自动断言只覆盖可量化的部分：元素可见，各元素矩形在视口内且互不重叠；分数表各行的数值列右边界对齐，五关打满时（预置 7 位数）不换行。

### 5.3 新增的测试文件

| 文件 | 内容 |
|---|---|
| `tests/unit/duo-rules.test.ts` | UT-D1～UT-D4、UT-D7：建局、输入互不影响、队友不误伤、受击与出局、失败、道具归属、得分归属、过关带入（直接调用 `createWorld`/`stepWorld`/`advanceLevel`，用自定义地图布局造出确定的局面） |
| `tests/unit/duo-input.test.ts` | UT-D5：`keyBinding` 在两种模式下的映射；`bindKeyboard` 把按键分发到两个 `InputState`、忽略自动重复、失焦时清空两人（用最小的假 `Window`，沿用 `input.test.ts` 的写法） |
| `tests/unit/duo-art.test.ts` | UT-D6：2P 主色的色相差；`player2` 配方只引用调色板、投影与描边一致 |
| `tests/unit/duo-high-score.test.ts` | UT-D8：双人最高分键的读写与互不影响 |
| `tests/unit/duo-levels.test.ts` | 5 关地图第 12 行第 8 列都是空地，且从这里有通路到指挥所附近（与现有 UT-levels 中 1P 出生点的检查相同） |
| `tests/integration/duo-start.spec.ts` | IT-D1、IT-D2 |
| `tests/integration/duo-play.spec.ts` | IT-D3、IT-D4、IT-D8、IT-D10 |
| `tests/integration/duo-rules.spec.ts` | IT-D5、IT-D6、IT-D7、IT-D9 |
| `tests/integration/duo-end.spec.ts` | IT-D11 |
| `tests/integration/duo-layout.spec.ts` | IT-D12，以及 RK-2 的窄窗口检查 |
| `tests/e2e/duo-start-and-howto.spec.ts` | E2E-D1：电脑开始画面的两个按钮与两项最高分、“怎么玩”中的双人按键；手机没有双人入口；点“双人游戏”后进入第 1 关，`mode === 'duo'` |
| `tests/e2e/duo-play.spec.ts` | E2E-D2：两辆坦克的出生点与颜色；各自按键、同时按键；状态栏六项；队友不误伤（真实按键路线由实现确定，写在用例注释中） |
| `tests/e2e/duo-end-and-record.spec.ts` | E2E-D3：1P 打掉指挥所后出现双人失败画面的四项；重新加载后显示双人历史最高分，单人历史最高分不变（预置双人最高分为 0，单人为 12345） |

### 5.4 因产品有意改动而调整的现有测试（只换定位名称）

规则：电脑上下文中的“开始游戏”→“单人游戏”。电脑开始画面上的 `status`“历史最高分”→`{ name: '单人历史最高分', exact: true }`。电脑与手机共用的辅助函数改为 `getByRole('button', { name: /^(单人游戏|开始游戏)$/ })`，两种设备上都只有一个可见。断言的行为一律不动。

- `tests/integration/helpers.ts:29`
- `tests/integration/basics.spec.ts:11、20、150、180`
- `tests/integration/audio-mute.spec.ts:61、132`（92、166 是手机，不改）
- `tests/integration/frame-pacing.spec.ts:12`
- `tests/integration/transitions.spec.ts:52、64`
- `tests/integration/high-score.spec.ts:18、28`
- `tests/integration/victory.spec.ts:15、51`
- `tests/integration/input-latency.spec.ts:16`（电脑与手机共用）
- `tests/integration/rules.spec.ts:43`
- `tests/e2e/fail-and-return.spec.ts:7、31`
- `tests/e2e/start-and-howto.spec.ts:7、29`：第 7 行的 `checkStartScreen` 由电脑和手机共用。电脑断言“单人游戏”“双人游戏”，手机断言“开始游戏”且没有“双人游戏”，即按设备分别断言，比原来更严
- `tests/e2e/mute.spec.ts:12`
- `tests/e2e/desktop-level-flow.spec.ts:7`

## 6. 开发者命令

写入 `.ai-delivery/features/002-v1/runtime/deployment.json`（本次一并写出）：

| 类别 | 命令 | 全量运行一次的大致用时（估计） |
|---|---|---|
| `developerSetupCommands` | `npm ci --no-audit --no-fund` | 约 40 秒 |
| `staticAnalysis` | `npm run lint`、`npm run typecheck` | 约 25 秒 |
| `build` | `npm run build`（含 `check-dist`，产物中不得有测试页） | 约 15 秒 |
| `developerTests` | `npm run test:unit` | 约 25 秒，现有约 150 个用例加新增约 45 个 |
| `integrationTests` | `npm run test:integration` | 约 5 分钟，现有 16 个文件约 3 分钟，新增 5 个文件约 2 分钟 |
| `functionalTests` | `npm ci --no-audit --no-fund && E2E_BASE_URL="$AIDH_SERVICE_WEB_URL" npx playwright test -c playwright.e2e.config.ts` | 约 5 分钟，含安装约 40 秒；现有 6 个文件加新增 3 个，单个用例 15～40 秒 |

`functionalTests` 在全新检出上运行，由命令自己安装依赖；浏览器用镜像预装的 `/ms-playwright`。

## 7. 依赖与部署声明

- **外部依赖**：没有。`docs/dependencies.json` 不变（`dependencies: []`、`secrets: []`），没有探测脚本。
- **部署声明** `docs/deployment.json`：沿用现有声明，不改。
  - 单个服务 `web`，端口 8080，`/healthz`，对外暴露；
  - 错误日志规则 `nginx-error`、`nginx-server-5xx`。本次没有新增服务端日志：前端不写服务端日志，nginx 的日志写法不变，所以不加规则；
  - 不加 `testIdentities`（没有测试身份）。
- **构建与镜像**：`Dockerfile`、`.dockerignore`、`deploy/nginx.conf` 不改。CSP 不受影响，没有新的资源类型或网络请求。

## 8. 拆分建议

不拆分。改动集中在前端的十几个源文件，加上测试；模拟层、输入、绘制、页面之间按第 2 节的顺序推进，可以在一次实现中完成。

## 9. 需要决定的事项与待验证假设

### 需要技术负责人在批准时决定（不阻塞，计划按推荐做法写）

- **D-1 测试环境专用造数入口**：是否为独立核验提供写入型入口，例如 `?duoState=...` 直接造出“1P 已出局”。
  - **推荐**：不加，即 TD-208。理由：
    - 静态镜像在测试环境与生产环境完全相同，入口会同时开放给玩家，等于改变产品行为；
    - 现状约定“生产入口不接受其他参数”；
    - 这些局面已有单元测试与集成测试证明。
  - **影响**：独立核验对 AC-6、AC-7、AC-9、AC-11 可能只能靠固定种子实际游玩，或标为 `test-gap`，在验收时由产品负责人确认。
  - **备选**：另加一个只部署到测试环境、提供测试页构建的服务。需要改部署声明，平台是否只在测试环境部署它也不确定，不推荐。

### 待验证假设（实现中验证；验证失败时的后备做法）

- **H-1**：Playwright 的 `keyboard.down('NumpadEnter')` 产生的事件 `code === 'NumpadEnter'`。
  - 失败时：IT-D3 改为在页面中派发 `new KeyboardEvent('keydown', { code: 'NumpadEnter', key: 'Enter' })`。产品代码不变。
- **H-2**：无头 Chromium 中，多个键同时 `keyboard.down` 时每个键都单独产生 `keydown`，可以验证“两人同时按住”。
  - 失败时：同 H-1，改为派发事件。
- **H-3**：状态栏行高改为 `minmax(40px, auto)` 后，单人与手机的布局像素不变。
  - 验证：现有 IT-03 布局测试与截图对比。
  - 失败时：只在 `#app[data-mode='duo']` 下把行高改为 `auto`。

### 实现报告中要写明的事项（FR-032 惯例辅助显示，以及本计划之外的自定事项）

- 模式按钮的副文字；
- 1P、2P 标签上色；
- 出局一栏的虚线边框；
- 分数表的对齐方式；
- 冒烟用例更新：项目目前还没有冒烟集（`.ai-delivery/smoke/` 不存在），本次没有要更新的冒烟用例。
