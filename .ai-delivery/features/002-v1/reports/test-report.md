# 独立测试报告：双人同屏合作（002-v1）

> 第 2 轮（recheck，basis=affected）只重验 AC-13、LF-009，结论见文末“第 2 轮重验”；其余条目沿用第 1 轮结论，下文第 1 轮记录原样保留。

- 测试环境：`AIDH_SERVICE_WEB_URL`（https://cand-bdc7f15da0f4.eastus2.cloudapp.azure.com），候选提交 `53480dbc2045b153aae3b1543eae6624b93d1f14`。
- 本轮：第 1 轮（recheck 无指定条目），判定全部 14 条验收标准（AC-1～AC-14）与 10 个观感检查点（LF-001～LF-010）。
- 方式：Playwright 1.65.1 驱动 Chromium，临时脚本放在仓库外（`/tmp/vt`）。电脑用普通上下文（`pointer: fine`），桌面宽度 1440×900；手机用 390×844、`isMobile`、`hasTouch`（`pointer: coarse`）。
- 可测性约定（编码计划 TD-208、5.1）：测试环境没有写入型造数入口，只有 `?seed=`、Playwright `page.clock` 与只读快照 `window.steelDefense.snapshot()`，另可在自己的上下文预置 `localStorage` 的两个最高分键。所以“被击中、出局、拾取道具、过关、两人都出局”等局面是**实际用键盘玩出来的**：脚本每 50ms（虚拟时钟）读一次快照，按简单策略按下 1P（W/A/S/D、空格）与 2P（方向键、回车）的键，并把每个事件前后的快照、状态栏文字与截图存为证据。
- 每个使用浏览器的条目都用独立的浏览器上下文（游戏没有账号，“独立测试账号”对应独立上下文与独立的 `localStorage`）。

## 要判定的条目与预期结果

| 编号 | 考什么 | 风险 | 预期结果（依据） |
|---|---|---|---|
| AC-1 | 电脑开始画面有“单人”“双人”选择 | 中 | 电脑开始画面有“单人游戏”“双人游戏”两个按钮，点哪个直接开始哪种模式，可用键盘选中确认（FR-001、FR-002） |
| AC-2 | 电脑单人与交付前相同 | 高 | 一辆金黄坦克；方向键与 W/A/S/D 都能移动，空格开火，回车不起作用；状态栏“关卡/分数/生命/剩余敌人”；道具提示“护盾”“火力升级”；失败/通关画面“本局分数 + 历史最高分”；只写单人最高分（FR-005） |
| AC-3 | 手机只有单人，虚拟按键可用 | 中 | 手机开始画面只有“开始游戏”和“历史最高分”，无双人；开始后单人，方向键与开火按钮可用（FR-003、FR-031） |
| AC-4 | 双人两辆坦克、各自按键、互不干扰 | 高 | 两辆坦克朝上在 (12,4)、(12,8)；W/A/S/D/空格只动 1P，方向键/回车（含小键盘回车）只动 2P；同时按住时两车都移动开火（FR-006～FR-011） |
| AC-5 | 两车主色明显不同、可与敌方区分 | 中 | 1P 金黄、2P 紫色，与灰绿/青蓝/暗红敌方可区分（FR-009） |
| AC-6 | 被击中只扣自己的生命并在自己出生点重生 | 高 | 无护盾被敌弹击中：该玩家生命 −1、另一人不变；在自己出生点朝上、基础火力重现（FR-013、FR-019） |
| AC-7 | 一人生命用完不判失败 | 高 | 生命 0 的玩家坦克消失、按键无效，游戏继续，另一人可操作（FR-015、FR-022） |
| AC-8 | 两人都出局或指挥所被击中即失败 | 高 | 两人都出局 → 失败画面；指挥所被子弹击中 → 立即失败（FR-016） |
| AC-9 | 道具谁拾取谁生效 | 高 | 护盾只给拾取者（只有其有护盾圈、被击中不掉命，另一人照常掉命）；火力升级只增强拾取者（子弹更快、2 发）（FR-017～FR-019） |
| AC-10 | 状态栏同时显示两人生命与得分并立即更新 | 高 | 状态栏：关卡｜1P 生命 得分｜2P 生命 得分｜剩余敌人；击毁者得分 +100/200/300，另一人不变；失去生命只减自己；显示与状态一致（FR-020～FR-022） |
| AC-11 | 过关带入；出局者下一关不上场 | 高 | 两人得分、生命、火力升级带入；护盾不带入；出局者下一关无坦克、不能操作（FR-023～FR-026） |
| AC-12 | 队友不误伤 | 高 | 子弹打中队友后消失，队友生命、护盾、火力、位置不变，仍可移动开火（FR-014） |
| AC-13 | 结束画面分数与双人历史最高分 | 高 | 失败/通关画面：双人模式、1P 得分、2P 得分、两人合计（=1P+2P）、双人历史最高分；合计更高时更新并在重开页面后保留；单人最高分不变；开始画面分开显示（FR-027～FR-029） |
| AC-14 | “怎么玩”写明双人按键 | 低 | 电脑说明含 1P W/A/S/D 移动空格开火、2P 方向键移动回车开火（FR-030） |
| LF-001 | 电脑开始画面观感 | 中 | 原“开始游戏”位置并列两个按钮，下方并排两个最高分（原型 index） |
| LF-002 | 手机开始画面观感 | 中 | 与现在相同，一个“开始游戏”、一个“历史最高分”，无双人内容（原型 mobile-start） |
| LF-003 | 双人开场两辆坦克观感 | 中 | 指挥所左右各一辆朝上坦克，左金黄右紫（原型 duo-intro） |
| LF-004 | 双人状态栏观感 | 中 | 关卡｜1P｜2P｜剩余敌人，标签用坦克颜色；窄窗口完整显示（原型 duo-intro、duo-playing） |
| LF-005 | 出局一栏观感 | 中 | 一栏原位、生命 0、“出局”、变暗、得分保留（原型 duo-one-out） |
| LF-006 | 双人道具提示观感 | 中 | 提示“1P 护盾”/“2P 火力升级”；只有拾取护盾的坦克有护盾圈（原型 duo-powerup） |
| LF-007 | 下一关开场出局提示观感 | 中 | 卡片多一行“1P 生命已用完，本关由 2P 继续”，出局者出生点空着（原型 duo-next-level） |
| LF-008 | 电脑单人游戏观感 | 中 | 状态栏“关卡/分数/生命/剩余敌人”，只有一辆金黄坦克（原型 single-playing） |
| LF-009 | 双人失败/通关画面观感 | 中 | 标题“失败”/“全部通关”，下有“双人模式”，逐行 1P 得分、2P 得分、两人合计、双人历史最高分，最下“返回开始画面”；大数对齐（原型 duo-gameover、duo-victory） |
| LF-010 | “怎么玩”双人段观感 | 低 | 有“电脑双人（两人共用一个键盘）”段：1P 行 W A S D 移动空格开火，2P 行 ↑←↓→ 方向键移动回车开火，后跟规则（原型 index） |

## 逐条结论

### AC-1 电脑开始画面提供单人、双人选择 —— 达标
- 步骤：1440×900 电脑上下文（`pointer: fine`）打开首页，按角色与名称查找按钮；分别点“单人游戏”“双人游戏”，并用 Tab 选中“双人游戏”后分别按回车、空格。
- 看到：开始画面有“单人游戏”（副文字“1 名玩家”）“双人游戏”（副文字“2 名玩家 · 同一键盘”）两个按钮，“开始游戏”按钮不显示；点“单人游戏”→ 第 1 关开场，`mode=single`、只有 1 名玩家；点“双人游戏”→ 第 1 关开场，`mode=duo`、2 名玩家；Tab 顺序 静音 → 单人游戏 → 双人游戏，按回车或空格都直接进入双人游戏。窄窗口电脑（390 宽，`pointer: fine`）同样有两个按钮，无横向滚动。
- 证据：`evidence/start/desktop-1440.png`、`evidence/start/desktop-390.png`、`evidence/start/kbd-focus-duo-Enter.png`、`evidence/start/click-单人游戏-intro.png`、`evidence/start/click-双人游戏-intro.png`、`evidence/start/start-screens.json`

### AC-3 手机只有单人，虚拟按键可用 —— 达标
- 步骤：390×844 手机上下文（`isMobile`、`hasTouch`，`pointer: coarse` 成立）打开首页；点“开始游戏”；按住虚拟“↑”600ms 后松开；按“开火”。
- 看到：开始画面只有“开始游戏”和“历史最高分 4200”（预置单人 4200、双人 5600，双人分数不显示），没有“单人游戏/双人游戏”；“怎么玩”只有原来的“电脑：方向键 或 W / A / S / D 移动，空格开火”，没有双人内容。开始后 `mode=single`、1 名玩家，状态栏“关卡 1 / 分数 0 / 生命 3 / 剩余敌人 10”；按住 ↑ 时坦克 y 从 12.06 移到 10.26（`moving: true`），松开后停止；按开火出现 1 发玩家子弹。页面宽 390、无横向滚动。
- 证据：`evidence/start/phone-390.png`、`evidence/phone/phone-playing-start.png`、`evidence/phone/phone-holding-up.png`、`evidence/phone/phone-fire.png`、`evidence/phone/phone-play.json`、`evidence/start/start-screens.json`

### AC-4 双人两辆坦克、各自按键、互不干扰 —— 达标
- 预期：开场 1P 在 (行 12, 列 4)、2P 在 (行 12, 列 8)，都朝上；W/A/S/D/空格只作用于 1P；方向键/回车/小键盘回车只作用于 2P。
- 步骤：`?seed=5`，点“双人游戏”，等开场结束（敌人尚未出现）。①同时按住 W、空格、↑、回车；②逐个按住 A、D、S、W、→、←、↓、↑ 各 200ms；③分别点按 空格、回车、小键盘回车。每步前后读快照。
- 看到：开场 1P (x 4.06, y 12.06) 朝上、2P (x 8.06, y 12.06) 朝上。①100ms 后两车都在移动（y 都变为 11.76）、场上各有一发子弹（`ownerSlot` 1 与 2），两人输入都是 `direction: up, fire: true`。②W/A/S/D 每次只有 1P 位置或朝向改变、2P 不变；方向键每次只有 2P 改变、1P 不变。③空格只新增 1P 子弹；回车、小键盘回车只新增 2P 子弹。
- 证据：`evidence/keys/duo-00-start.png`、`evidence/keys/duo-01-both-hold.png`、`evidence/keys/duo-02-after-key-tests.png`、`evidence/keys/keys.json`

### AC-12 队友不误伤 —— 达标
- 步骤：`?seed=5` 双人开局、敌人出现之前：1P、2P 都上移到第 10 行，2P 左移到 1P 右侧约 2 格处，1P 朝右开火；逐帧（17ms）跟踪子弹。之后 2P 开火并移动；再让 2P 朝左向 1P 开火，1P 随后移动。
- 看到：1P 子弹飞到 x 6.69 后下一帧消失（2P 车身左缘 x 6.91）；前后 2P 生命 3、护盾 0、火力 0、位置 (6.913, 10.063)、朝向都不变，没有爆炸（`explosions: 0`）。之后 2P 能开火（新增 1 发）并移动到 x 7.56。反向：2P 子弹在 1P 处消失，1P 生命 3、位置不变，之后 1P 能移动。
- 证据：`evidence/friendly-fire/01-lined-up.png`、`evidence/friendly-fire/02-bullet-near-2P.png`、`evidence/friendly-fire/03-after-hit.png`、`evidence/friendly-fire/04-after-reverse.png`、`evidence/friendly-fire/friendly-fire.json`

### AC-14 “怎么玩”写明双人按键 —— 达标
- 看到：电脑开始画面和宽屏游戏侧栏的“怎么玩”都有“电脑双人（两人共用一个键盘）：1P W A S D 移动，空格 开火；2P ↑ ← ↓ → 方向键移动，回车 开火”，后面是双人规则“两人各有 3 条生命；队友的子弹不会伤到自己；道具谁拾取谁生效；两人生命都用完或指挥所被击中即失败”。单人说明、手机、目标、地形、声音几条照旧。
- 证据：`evidence/start/desktop-1440.png`、`evidence/keys/duo-01-both-hold.png`（侧栏）、`evidence/start/start-screens.json`（`howto`）

### LF-001 电脑开始画面 —— 达标
- 对照原型 `index.html`：卡片底部原“开始游戏”位置并列“单人游戏”（金黄实心）“双人游戏”（描边）两个按钮，下方并排“单人历史最高分 4200”“双人历史最高分 5600”，与原型一致。390 宽电脑窗口中两个按钮与两项最高分改为上下排列，内容完整，可纵向滚动看到，无横向滚动。
- 证据：`evidence/start/desktop-1440.png`、`evidence/start/desktop-390.png`、`evidence/start/desktop-390-scrolled.png`

### LF-002 手机开始画面 —— 达标
- 对照原型 `mobile-start.html`：只有一个“开始游戏”按钮和一个“历史最高分”，“怎么玩”里没有双人内容，与交付前说明一致。
- 证据：`evidence/start/phone-390.png`、`evidence/start/phone-390-full.png`

### LF-010 “怎么玩”双人段 —— 达标
- 对照原型 `index.html`：“电脑双人（两人共用一个键盘）”段下，1P 行（金黄标签）为 W A S D 键帽 + “移动，空格 开火”，2P 行（紫色标签）为 ↑ ← ↓ → 键帽 + “方向键移动，回车 开火”，后跟一行规则说明；游戏中宽屏侧栏相同。
- 证据：`evidence/start/desktop-1440.png`、`evidence/keys/duo-01-both-hold.png`


### AC-2 电脑单人与交付前相同 —— 达标
- 预期（FR-005、现状 7.3、8.3、9）：一辆金黄坦克；方向键与 W/A/S/D 都能移动，空格开火，回车不起作用；状态栏“关卡/分数/生命/剩余敌人”；道具提示“护盾”“火力升级”；过关带入分数、生命；失败画面“本局分数 + 历史最高分”；只写单人最高分。
- 步骤与看到：
  - 按键（`?seed=5` 点“单人游戏”）：↑、W 上移；S 下移；←、A 左移；D、→ 右移；空格新增 1 发子弹；回车、小键盘回车既不移动也不开火；只有 1 名玩家（`evidence/keys/keys.json` 的 `single`）。
  - 实际游玩（`?seed=8`，预置单人最高分 300、双人 5000）：状态栏“关卡 1 / 分数 / 生命 / 剩余敌人”，没有 1P/2P 栏；拾取护盾提示“护盾”、火力升级提示“火力升级”（不带 1P）；第 1 关过关后第 2 关分数 1400、生命 1 带入；失败画面“失败 本局分数 1500 历史最高分 1500 返回开始画面”；`localStorage` 单人键变为 1500，双人键仍 5000；返回开始画面显示单人 1500、双人 5000。每 50ms 比对状态栏与快照，0 处不一致。
  - 低于纪录（`?seed=5`）：本局 200，历史最高分仍显示 300 且不写入。
- 说明：“与交付前相同”只能按系统现状与原型 `single-playing.html` 描述的行为对照，测试环境上没有交付前版本可并排比较。
- 证据：`evidence/keys/keys.json`、`evidence/keys/single-after-key-tests.png`、`evidence/single-run-8/`（`004-hint.png`、`005-hint.png`、`009-intro-L2.png`、`013-end-gameOver.png`、`014-back-to-start.png`、`log.json`）、`evidence/single-run-5/log.json`

### AC-5 两辆玩家坦克主色明显不同、可与敌方区分 —— 达标
- 看到：1P 金黄、2P 紫色，一眼可分；同屏的普通敌人（灰绿）、快速敌人（青蓝）、重甲敌人（暗红）与两辆玩家坦克颜色都不同。状态栏 1P/2P 标签底色分别为金黄 rgb(226,185,59)、紫色 rgb(165,123,232)。
- 证据：`evidence/layout/1440-duo-intro.png`、`evidence/colors/fast-normal-carrier-enemies-with-1P-2P.png`、`evidence/run-s2/007-P1-shield+hint.png`（暗红重甲、灰绿普通）、`evidence/duo-run-17/047-P1-hitbyEnemy.png`、`evidence/layout/layout.json`

### AC-6 被敌弹击中只扣自己的生命，在自己出生点重生 —— 达标
- 步骤：双人实际游玩（脚本每 50ms 读快照并记录事件），检查每次失去生命前后两人的生命和坦克位置。
- 看到：`duo-oneout-run` 第 503 步 1P 被敌弹击中，1P 生命 3→2，2P 生命 3 不变；4 步后 1P 在 (4.063, 12.063) 朝上、火力 0 重现。第 779 步 2P 被击中，2P 3→2，1P 不变，2P 在 (8.063, 12.063) 朝上重现。`duo-run-17` 中 1P 带火力升级（火力 1、2 发）被击中后在出生点以火力 0 重现。三次完整对局共 13 次失去生命，每次只有一人的生命减少。被击中的玩家重生期间另一人照常移动、开火、得分。
- 证据：`evidence/duo-oneout-run/006-P1-life+P1-hitbyEnemy.png`、`evidence/duo-oneout-run/007-P1-spawn.png`、`evidence/duo-oneout-run/011-P2-life.png`、`evidence/duo-oneout-run/log.json`、`evidence/duo-run-17/log.json`、`evidence/score-life-check.txt`

### AC-7 一人生命用完不判失败，另一人继续 —— 达标
- 看到（`duo-oneout-run`，`?seed=43`，1P 不开火、只往前冲）：第 985 步 1P 最后一条生命被击毁，1P 坦克从快照消失（`tank: null`、`out: true`），画面仍是 `playing`；随后按住 1P 的 W + 空格 300ms，1P 仍无坦克、没有 1P 子弹；2P 继续得分（1200→1400）并打完第 1 关。状态栏 1P 一栏“生命 0 得分 0 出局”。
- 证据：`evidence/duo-oneout-run/015-P1-out-probe.png`、`evidence/duo-oneout-run/016-P1-life+P1-out+P1-hitbyEnemy.png`、`evidence/duo-oneout-run/017-screen.png`、`evidence/duo-oneout-run/log.json`（`probe`）

### AC-8 两人都出局或指挥所被击中即失败 —— 达标
- 两人都出局：`duo-oneout-run` 第 2 关中 2P 最后一条生命被击毁（1P 已出局），此时指挥所未被摧毁（`base.destroyed: false`），随后进入失败画面“失败 双人模式 1P 得分 0 2P 得分 2800 两人合计 2800 …”。
- 指挥所被击中：`?seed=8` 双人开局、敌人出现前，1P 在出生点朝右连续开火，两发打掉砖墙，第三发击中指挥所，`base.destroyed` 立即为 true，两人生命仍是 3/3；此后按 ↑ 2P 不再移动（停止输入），约 1.2 秒后进入失败画面“失败 双人模式 1P 得分 0 2P 得分 0 两人合计 0 双人历史最高分 0”。
- 证据：`evidence/duo-oneout-run/023-P2-life+P2-out+P2-hitbyEnemy.png`、`evidence/duo-oneout-run/025-end-gameOver.png`、`evidence/duo-oneout-run/log.json`、`evidence/base-hit/01-base-destroyed.png`、`evidence/base-hit/02-gameover.png`、`evidence/base-hit/base-hit.json`

### AC-9 道具谁拾取谁生效 —— 达标
- 看到（`duo-run-17`）：第 275 步 1P 拾取护盾，1P 护盾 10000ms、2P 护盾 0，提示“1P 护盾”，只有 1P 外围有蓝色护盾圈；第 379 步 1P 护盾仍有 4800ms 时 2P 被敌弹击中，2P 生命 3→2；第 1717 步 1P 带护盾（3650ms）被敌弹击中，1P 生命保持 3，画面显示受击闪白与护盾圈。第 1858 步 1P 拾取火力升级，1P 火力 1、可同时 2 发，2P 仍为火力 0、1 发，提示“1P 火力升级”。另一局（`run-s2`）2P 带护盾时 1P 被击中，1P 生命 3→2。
- 证据：`evidence/duo-run-17/006-P1-shield+hint.png`、`evidence/duo-run-17/016-P2-life+P2-hitbyEnemy.png`、`evidence/duo-run-17/047-P1-hitbyEnemy.png`、`evidence/duo-run-17/053-P1-firepower+hint.png`、`evidence/duo-run-17/log.json`、`evidence/run-s2/025-P1-life.png`、`evidence/run-s2/log.json`
- 子弹速度（快照 `bullets[].speed`）：`duo-run-65` 第 846 步 2P 拾取火力升级（提示“2P 火力升级”），之后 2P 子弹速度 13、可同时 2 发；第 1831 步同屏 1P 子弹速度 9、2P 子弹速度 13，1P 火力 0。
- 证据（补）：`evidence/duo-run-65/012-P2-firepower+hint.png`、`evidence/duo-run-65/024-hint.png`、`evidence/duo-run-65/log.json`

### AC-10 状态栏同时显示两人生命与得分并立即更新 —— 达标
- 看到：双人游戏中状态栏从左到右为“关卡 1 ｜ 1P 生命 3 得分 0 ｜ 2P 生命 3 得分 0 ｜ 剩余敌人 10”。三次完整对局中，每 50ms 在同一次页面求值里同时读快照与状态栏文字，共 0 处不一致（显示与状态始终相同，事件发生后的下一次读取已更新）；67 次得分事件每次只有一人得分增加，增量为 100/200/300；13 次失去生命每次只有一人减少。1P 不开火的对局中 1P 得分始终为 0，全部得分记在开火的 2P 名下。
- 证据：`evidence/score-life-check.txt`、`evidence/duo-run-17/log.json`（`mism: []`）、`evidence/duo-oneout-run/log.json`、`evidence/run-s2/003-P2-score.png`、`evidence/run-s2/005-P1-score.png`、`evidence/layout/1440-duo-playing.png`
- 注：本测试最早一批对局的脚本把快照与状态栏分两次读取，中间画面已推进，出现过“状态栏比快照新一帧”的记录；那是脚本读数时差，不是产品现象。改为同一次求值读取后没有再出现，那批记录不作证据。

### AC-11 过关带入；出局者下一关不上场 —— 达标
- 看到：
  - 两人都在（`duo-run-17`）：第 2 关过关时 1P 得分 1500、生命 3、火力升级（火力 1、2 发），2P 1800、生命 1、火力 0；第 3 关开场两人数值完全相同，1P 仍是火力 1、2 发，两人回到各自出生点。`run-s2` 第 1 关→第 2 关：600/3、800/2 原样带入。
  - 有人出局（`duo-oneout-run`）：第 1 关过关时 1P 已出局；第 2 关开场卡片多一行“1P 生命已用完，本关由 2P 继续”，第 2 关全程 1P 无坦克、生命 0，2P 带着 1400 分、2 条生命、火力升级出现在第 12 行第 8 列。
  - 两人都还有生命时开场卡片没有这一行（`run-s2` 第 2、3 关 `#intro-note` 为 hidden）。
- 证据：`evidence/duo-run-17/073-screen.png`、`evidence/duo-run-17/076-screen.png`、`evidence/duo-run-17/log.json`、`evidence/duo-oneout-run/019-intro-L2.png`、`evidence/duo-oneout-run/020-screen.png`、`evidence/duo-oneout-run/log.json`、`evidence/run-s2/log.json`、`evidence/run-s2/012-intro-L2.png`

### AC-12 队友不误伤 —— 补充
- 实际对局中另有大量“队友子弹在对方车身处消失、对方生命不变”的记录（如 `duo-run-17` 第 330～338 步），与上面的定点测试一致。

### LF-003 双人第 1 关开场 —— 达标
- 对照原型 `duo-intro.html`：开场卡片“第 1 关 / 敌人 10 辆”，画布底部指挥所左侧金黄坦克、右侧紫色坦克，都朝上，与原型一致。
- 证据：`evidence/layout/1440-duo-intro.png`、`evidence/layout/1024-duo-intro.png`

### LF-004 双人状态栏 —— 达标
- 对照原型 `duo-intro.html`、`duo-playing.html`：1440、1024 宽为一行“关卡 ｜ 1P 生命 得分 ｜ 2P 生命 得分 ｜ 剩余敌人”，1P、2P 标签为金黄与紫色底，一栏有同色边框。390 宽电脑窗口自动换成两行（第一行“关卡 1”“1P 生命 3 得分 0”，第二行“2P 生命 3 得分 0”“剩余敌人 10”），文字完整、全部在视口内、无横向滚动。原型在窄窗口隐藏部分文字标签，实现改为换行完整显示，实现报告“偏离原型之处”与编码计划 RK-2 已写明理由，不判不达标。
- 证据：`evidence/layout/1440-duo-playing.png`、`evidence/layout/1024-duo-playing.png`、`evidence/layout/390-duo-playing.png`、`evidence/layout/layout.json`

### LF-005 已出局玩家一栏 —— 达标
- 对照原型 `duo-one-out.html`：1P 一栏仍在原位，“生命 0 得分 0”后带红色小字“出局”，虚线边框、整栏明显变暗；2P 一栏正常亮度。
- 证据：`evidence/duo-oneout-run/016-P1-life+P1-out+P1-hitbyEnemy.png`、`evidence/duo-oneout-run/019-intro-L2.png`

### LF-006 双人道具提示与护盾圈 —— 达标
- 对照原型 `duo-powerup.html`：画布上方中央的提示为“1P 护盾”“1P 火力升级”“2P 护盾”“2P 火力升级”（标签带颜色）；只有拾取护盾的那辆坦克外围有蓝色护盾圈，另一辆没有。
- 证据：`evidence/duo-run-17/006-P1-shield+hint.png`、`evidence/duo-run-17/053-P1-firepower+hint.png`、`evidence/run-s2/023-P2-shield+hint.png`、`evidence/duo-oneout-run/012-P2-firepower+hint.png`

### LF-007 下一关开场出局提示 —— 达标
- 对照原型 `duo-next-level.html`：第 2 关开场卡片“第 2 关 / 敌人 12 辆”下方多一行“1P 生命已用完，本关由 2P 继续”（1P、2P 为彩色标签）；画布底部 1P 出生点空着，只有紫色 2P 坦克。
- 证据：`evidence/duo-oneout-run/019-intro-L2.png`

### LF-008 电脑单人游戏 —— 达标
- 对照原型 `single-playing.html`：状态栏“关卡 1 / 分数 300 / 生命 2 / 剩余敌人 8”，画布上只有一辆金黄色玩家坦克，右侧“怎么玩”与开始画面一致（含双人按键说明，符合规格 A-011）。
- 证据：`evidence/single-run-8/004-hint.png`、`evidence/keys/single-after-key-tests.png`

### AC-13 结束画面分数、双人历史最高分保存且与单人分开 —— 第 1 轮：无法验证（测试缺口：只差“全部通关”画面）；第 2 轮已改判达标，见文末
- 预期：失败或全部通关画面显示“双人模式”、1P 得分、2P 得分、两人合计（=1P+2P）、双人历史最高分；合计超过纪录时更新并在重开页面后保留；单人历史最高分不变；开始画面分开显示。
- 已验并符合（失败画面一侧全部符合）：
  - 新纪录（预置双人 100、单人 777，`?seed=31`）：失败画面“失败 双人模式 1P 得分 100 2P 得分 300 两人合计 400 双人历史最高分 400”；`localStorage` 双人键 400、单人键仍 777；点“返回开始画面”后两个按钮都在，显示单人 777、双人 400；关闭页面、在同一浏览器上下文重新打开，开始画面仍为单人 777、双人 400；再点“双人游戏”，两人得分 0、生命 3、第 1 关（不记住上一局）。
  - 低于纪录（预置双人 999999）：失败画面合计 400，双人历史最高分仍 999999，重开后不变。
  - 记录无效（预置双人 “abc”）：开始画面双人历史最高分显示 0；本局合计 400 后更新为 400。
  - 实际对局的失败画面合计都等于两人得分之和（如 0 + 2800 = 2800、2500 + 1200 = 3700）。
  - 单人游戏只改单人最高分、不改双人最高分（见 AC-2，双人键保持 5000）。
- 无法验证的部分：**双人“全部通关”画面**。测试环境没有造数入口（编码计划 TD-208，D-1 按推荐不加），要看到全部通关画面只能实际打完 5 关。本次用脚本实际游玩74 局双人（多种策略、多种种子），最好到第 4 关，没有一局通关，因此没看到双人全部通关画面上的四项与双人历史最高分。编码计划 RK-6、D-1 已预见这种情况并约定“验不了的标为 test-gap”，开发者集成测试 IT-D11 覆盖“双人失败或通关画面”。请产品负责人在验收时确认是否接受。
- 证据：`evidence/endgame/A-new-record-0-start-before.png`、`evidence/endgame/A-new-record-1-gameover.png`、`evidence/endgame/A-new-record-2-back-to-start.png`、`evidence/endgame/A-new-record-3-reopened.png`、`evidence/endgame/B-below-record-1-gameover.png`、`evidence/endgame/B-below-record-3-reopened.png`、`evidence/endgame/C-invalid-0-start-before.png`、`evidence/endgame/endgame.json`、`evidence/duo-oneout-run/025-end-gameOver.png`、`evidence/run-s2/027-end-gameOver.png`、`evidence/victory-attempts.txt`

### LF-009 双人失败 / 全部通关画面 —— 第 1 轮：无法验证（测试缺口：只差“全部通关”画面）；第 2 轮已改判达标，见文末
- 已验并符合（失败画面）：对照原型 `duo-gameover.html`，标题“失败”，下方“双人模式”，逐行“1P 得分”“2P 得分”“两人合计”（强调色）及数值、“双人历史最高分 N”，最下方“返回开始画面”按钮；数值列右对齐。双人历史最高分为 7 位数（9999999）时在 1440、1024、390 宽度下各行仍对齐、不换行，无横向滚动。
- 无法验证的部分：全部通关画面（标题“全部通关”）。原因同 AC-13：没有造数入口，实际游玩 74 局未能通关。
- 证据：`evidence/endgame/A-new-record-1-gameover.png`、`evidence/layout/1440-duo-gameover.png`、`evidence/layout/1024-duo-gameover.png`、`evidence/layout/390-duo-gameover.png`、`evidence/layout/layout.json`、`evidence/victory-attempts.txt`

## 未申报的自定事项

未发现。看到的界面细节（模式按钮副文字、1P/2P 标签与边框配色、出局一栏虚线框与变暗、结束画面分数表对齐、键帽样式、窄窗口状态栏换行）都已在实现报告“实现中自定的事项”中列出；数值与规则（出生点、生命 3、分值 100/200/300、护盾 10000ms、火力升级子弹速度 13 与 2 发）与规格、系统现状一致。

## 观察（不判达标与否）

- 道具提示显示在画布顶部中央，正好是敌人出生点（第 6 列）上方，提示出现时可能与刚出现的敌人重叠约 1.5 秒（如 `evidence/run-s2/007-P1-shield+hint.png`）。原型 `duo-powerup.html` 的提示位置相同，没有出处要求，只作记录。

## 冒烟的挑选与确认

- 候选（从本次端到端用例 `functionalTests[0]` 中挑，文件名取自编码计划 5.3 节）：
  - E2E-D2 双人对局主路径（两辆坦克、各自按键与同时按键、状态栏、队友不误伤）：`npm ci --no-audit --no-fund && E2E_BASE_URL="$AIDH_SERVICE_WEB_URL" npx playwright test -c playwright.e2e.config.ts tests/e2e/duo-play.spec.ts`
  - E2E-D3 双人结束与纪录（1P 打掉指挥所 → 双人失败画面四项，重开后双人最高分保留、单人不变）：`npm ci --no-audit --no-fund && E2E_BASE_URL="$AIDH_SERVICE_WEB_URL" npx playwright test -c playwright.e2e.config.ts tests/e2e/duo-end-and-record.spec.ts`
- 冒烟用例更新：实现报告写明项目还没有冒烟集，本次没有更新，也没有要去掉的用例。

## 汇总（第 1 轮）

| 结论 | 条目 |
|---|---|
| 达标（22） | AC-1、AC-2、AC-3、AC-4、AC-5、AC-6、AC-7、AC-8、AC-9、AC-10、AC-11、AC-12、AC-14、LF-001、LF-002、LF-003、LF-004、LF-005、LF-006、LF-007、LF-008、LF-010 |
| 不达标（0） | — |
| 无法验证（2，测试缺口） | AC-13、LF-009：只差双人“全部通关”画面，失败画面与最高分规则都已验证符合 |

没有发现产品缺陷。

## 复现方式（通用）

- 驱动：Playwright 1.65.1 + Chromium（无头），桌面 1440×900（另有 1024×768、390×844 电脑窗口）；手机 390×844、`isMobile`、`hasTouch`。
- 时间：`page.clock.install()` 后 `pauseAt`，每步 `runFor(50)`（定点测试用 17ms）推进；随机种子用 `?seed=`。
- 1P 按键：`KeyW/KeyA/KeyS/KeyD`、`Space`；2P：`ArrowUp/Down/Left/Right`、`Enter`、`NumpadEnter`。
- 实际对局：每 50ms 在同一次页面求值中读取 `window.steelDefense.snapshot()` 与状态栏文字，按简单策略（追击并对齐敌人开火、拾取道具；或某一名玩家不开火、只往前冲以造出出局）按键；每个事件（得分、失去生命、出局、拾取、换画面、提示变化）记入 `log.json` 并截图（截图文件名以事件命名，编号为发生顺序）。各对局目录下的 `console.txt` 是逐事件的运行输出。
- 预置数据只用约定允许的两个 `localStorage` 键，每个场景使用独立浏览器上下文，结束后丢弃。



## 第 2 轮重验（recheck basis=affected）

- 测试环境：同一地址，候选提交 `d88746894633fa997d17aa5939c01dcfb201a548`，镜像 `web@sha256:30327ff3…`。
- 触发：AI 评审 finding 指出实现报告缺“双人全部通关画面”截图（LF-009，AC-13 的通关一侧）。实现报告“评审补充”写明本次只补截图与报告，代码与测试没动。
- 重验范围与理由：只有 AC-13、LF-009 涉及双人结束（通关）画面，受这条 finding 影响；第 1 轮这两条正好因为看不到通关画面判为无法验证。所以本轮只重验 AC-13、LF-009。其余 22 条与通关画面无关、代码也没改，沿用第 1 轮结论。
- 做法：测试环境仍然没有造数入口，继续实际游玩。改用“确定性回放”：同一种子、同一虚拟时钟下游戏可完全复现（同样的输入两次得到相同快照）。脚本每 50ms 记录按键，有人失去生命或指挥所被毁时，就开新的上下文从头回放到出事前几秒，换走法继续。`?seed=8` 打通 5 关后，在一个新页面中按记录的按键一次回放到底，取得下面的证据。没有改任何游戏数据，只用了可测性约定允许的 `?seed=`、`page.clock`、只读快照与预置两个最高分键。复现步骤见 `evidence/victory/steps.md`。

### AC-13 结束画面分数、双人历史最高分保存且与单人分开 —— 达标（第 2 轮）
- 预期：预置双人最高分 100、单人 777；全部通关时两人得分 a、b，画面显示“全部通关”“双人模式”、1P 得分 a、2P 得分 b、两人合计 a+b、双人历史最高分 max(100, a+b)；`localStorage` 双人键变为 a+b、单人键仍 777；返回开始画面并重新打开页面后，开始画面分开显示单人 777、双人 a+b。
- 看到：第 5 关过关时 1P 5300、2P 6700（`victory.json` 的 `levels`，第 1～4 关过关时两人得分与生命原样带入下一关）。全部通关画面文字为“全部通关 双人模式 1P 得分 5300 2P 得分 6700 两人合计 12000 双人历史最高分 12000 返回开始画面”，5300 + 6700 = 12000，与预期一致。`localStorage` 双人键 12000、单人键 777。点“返回开始画面”后显示“单人历史最高分 777 双人历史最高分 12000”。关闭页面、同一浏览器上下文重新打开首页，仍显示单人 777、双人 12000（快照 `highScore 777`、`duoHighScore 12000`）。
- 失败画面一侧（第 1 轮已验并符合：新纪录、低于纪录、记录无效、单人不动双人键）本轮未改动，结合本轮通关一侧，本条全部内容都已在测试环境上亲手验过。
- 证据：`evidence/victory/01-victory-1440.png`、`evidence/victory/03-back-to-start.png`、`evidence/victory/04-reopened.png`、`evidence/victory/victory.json`、`evidence/victory/steps.md`、`evidence/victory/input-log-seed8.json`、`evidence/victory/L5-levelClear.png`；失败一侧沿用 `evidence/endgame/endgame.json`、`evidence/endgame/A-new-record-1-gameover.png`、`evidence/endgame/A-new-record-3-reopened.png`

### LF-009 双人失败 / 全部通关画面 —— 达标（第 2 轮）
- 对照原型 `duo-victory.html`（`evidence/victory/prototype-duo-victory-1440.png`）：实际画面与原型结构相同，居中卡片标题为金色“全部通关”，下方小字“双人模式”；逐行“1P 得分 5300”“2P 得分 6700”（1P 金黄标签、2P 紫色标签，行间有分隔线）；“两人合计 12000”用强调色；下面一行“双人历史最高分 12000”；最下方金色“返回开始画面”按钮。数值列右对齐。
- 宽度：1440、1024、390 三种宽度下卡片内容完整、各行对齐，没有横向滚动（`scrollWidth` 等于视口宽：1024/1024、390/390）。
- 说明：1440 截图第一次是在全部通关后只推进虚拟时钟就截的，卡片还处在 CSS 渐入的半透明状态；等 1.5 秒真实时间后重截，卡片已不透明，证据用重截的图。这是截图时机造成的，不是产品现象。
- 失败画面一侧沿用第 1 轮结论（已对照原型 `duo-gameover.html` 符合）。
- 证据：`evidence/victory/01-victory-1440.png`、`evidence/victory/02-victory-1024.png`、`evidence/victory/02-victory-390.png`、`evidence/victory/prototype-duo-victory-1440.png`、`evidence/victory/victory.json`；失败一侧沿用 `evidence/layout/1440-duo-gameover.png`、`evidence/layout/390-duo-gameover.png`

### 第 2 轮未申报的自定事项与观察
- 未申报的自定事项：未发现。全部通关画面的内容与原型一致。
- 观察：无新增。

### 第 2 轮冒烟
- 候选与第 1 轮相同（E2E-D2 `tests/e2e/duo-play.spec.ts`、E2E-D3 `tests/e2e/duo-end-and-record.spec.ts`）。实现报告本次没有“冒烟用例更新”。

### 第 2 轮汇总

| 结论 | 条目 |
|---|---|
| 达标（2） | AC-13、LF-009 |
| 不达标（0） | — |
| 无法验证（0） | — |

加上沿用的第 1 轮结论：24 条全部达标，没有发现产品缺陷。

## 进度

- 本轮要验：AC-13、LF-009
- 已验：AC-13（达标）、LF-009（达标）
- 剩余：无
- 下一步：提交结果信封
