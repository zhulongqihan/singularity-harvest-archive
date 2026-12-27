# 奇点收割 · 三晚玩法垂直切片

这是独立于正式游戏的玩法验证原型。它把研究方案压成一条可点击、可拖动、可保存的三晚流程。

## 可玩流程

### 第一晚

目标只有一个，把两颗蓝星拖到灯塔。按住期间会显示预演星数和预计抵达点。成功后进入第一早班，显示具体变化“灯塔熄灭→灯塔亮起”。

### 第二晚

青色旧浪是一条稳定线。沿旧浪拖动能稳到灯塔，预演为 2 颗星、低风险。切开暗水会被标记为冒险线，预演为 3 颗星、高风险。第二早班要求只保留一条路线，可以保留稳定线或冒险线。

### 第三晚

同一条拖线可以在按住期间按 `Q` 切换陆师傅和云姨。陆师傅的预演结果是直达戏台、预计 2 颗星。云姨的预演结果是绕到菜场、预计 3 颗星。两人使用同一条输入，预演结果随船工变化。

## 启动

直接双击 `index.html`。页面只读取 `assets` 下的 AI WebP，不访问网络。状态使用独立键 `singularity:market-v2:prototype-v2:1`，不会覆盖正式游戏存档。

## 自动化契约

页面暴露以下元素

- `#objective` 或 `data-testid="objective"`
- `#preview` 或 `data-testid="preview"`
- `#morning-consequence` 或 `data-testid="morning-consequence"`
- `#night-two` 或 `data-testid="night-two"`
- `#morning-two` 或 `data-testid="morning-two"`
- `#final-result` 或 `data-testid="final-result"`

页面暴露 `window.__marketV2Test.snapshot()`、`runCanonical()`、`reset()` 和 `points()`。

`runCanonical()` 返回第一晚、第二晚、第二早班、第三晚同输入双船工结果和独立存档键。它用于回归门禁，真实交互仍由鼠标或触摸拖动完成。

## 证据

- `node smoke.mjs` 会在离线 Chromium 中重跑 canonical 流程和真实鼠标拖动。
- `test-result.json` 包含离线 Chromium 的 canonical 验收、真实拖动和第三晚按 `Q` 切换船工时的两条预演文本。
- `success.png` 是第三晚结算画面截图。
- `mobile-initial.png` 是 390×844 首晚截图。底部提示条与图例已分层，冒烟结果记录 `overlap: false`。

## 当前边界

本切片没有接入正式游戏的完整排班、音效、星蛾迁移和多河存档。它用于验证“一个动作、一个后果、一个下一晚选择”的入口节奏。正式内核没有修改。
