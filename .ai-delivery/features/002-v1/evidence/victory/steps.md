# 双人全部通关画面复现步骤（第 2 轮）

1. 新的 Chromium 浏览器上下文，视口 1440×900，`pointer: fine`。页面载入前预置 `localStorage`：`steel-defense.duoHighScore.v1 = 100`、`steel-defense.highScore.v1 = 777`（可测性约定允许的两个键）。
2. `page.clock.install()` 并暂停，打开 `$AIDH_SERVICE_WEB_URL/?seed=8`，点“双人游戏”。
3. 按 `input-log-seed8.json` 逐步输入：数组第 n 项是第 n 个 50ms（虚拟时钟）期间按住的键（1P：KeyW/KeyA/KeyS/KeyD/Space；2P：ArrowUp/Down/Left/Right/Enter），每步 `runFor(50)`。共 `victory.json` 中 `steps` 步。
4. 每个关卡开场（levelIntro）与过关（levelClear）截图：`L1-levelIntro.png` … `L5-levelClear.png`，各关当时两人得分、生命见 `victory.json` 的 `levels`。
5. 第 5 关过关后进入“全部通关”画面，放开所有键，再等 1.5 秒（真实时间，结束 CSS 渐入）后截图 `01-victory-1440.png`；读取页面文字与 `localStorage`（`victory.json` 的 `victoryDom`）；改视口 1024×768、390×844 截图 `02-victory-1024.png`、`02-victory-390.png`，并记录 `scrollWidth`。
6. 点“返回开始画面”，截图 `03-back-to-start.png`；关闭该页，在同一浏览器上下文新开页面打开首页，截图 `04-reopened.png`，读开始画面文字、`localStorage` 与快照（`victory.json` 的 `backToStart`、`reopened`）。
7. 原型对照：`prototype-duo-victory-1440.png` 为原型 `duo-victory.html` 的截图。

按键序列的来历：脚本按快照读局面自动按键（对齐敌人开火、躲子弹），一旦有人失去生命或指挥所被毁，就开新的上下文从头回放已记录的按键到出事前几秒，再换走法继续；游戏在同一种子与同一虚拟时钟下可完全复现（同样的输入两次得到相同快照）。最终证据是上面第 1～6 步在一个页面中一次回放得到的，没有修改任何游戏数据。
