# 奇点收割 · 入口玩法隔离原型

这个目录只验证第一晚到第二夜的入口层，不替换正式游戏。

## 玩法目标

- 第一晚只做一件事，把两颗蓝星送到灯塔。
- 按住和拖动时显示预演金线、预计接星数和是否能抵达。
- 成功后只展示一个早班变化，灯塔亮起。
- 第二夜只增加一条规则，旧浪亮在灯塔旁。

## 启动

直接双击 `index.html`，或在项目目录运行一个静态文件服务器后打开该文件。原型只依赖 `assets` 下的五张 WebP，不访问网络。

## 自动化契约

页面暴露以下元素

- `#objective` 或 `data-testid="objective"`
- `#preview` 或 `data-testid="preview"`
- `#morning-consequence` 或 `data-testid="morning-consequence"`
- `#night-two` 或 `data-testid="night-two"`

页面暴露 `window.__marketV2Test.snapshot()`，返回

```json
{
  "objectiveStars": 2,
  "previewStars": 0,
  "arrival": false,
  "morningChange": "",
  "nightTwoChange": ""
}
```

额外提供 `completeDemo()`、`reset()` 和 `points()`，便于隔离冒烟测试。

`runCanonical()` 会按固定的两颗星路径分别返回预演、实际提交、早班前后变化和第二夜新规则，格式如下

```json
{
  "preview": {"stars": 2, "destination": "灯塔"},
  "actual": {"stars": 2, "destination": "灯塔"},
  "morning": {"id": "lighthouse", "before": "灯塔熄灭", "after": "灯塔亮起"},
  "nextNight": {"visible": true, "cause": "旧浪亮在灯塔旁"}
}
```

## 证据

- `test-result.json` 是离线 Chromium 的真实拖动冒烟结果。
- `success.png` 是成功结算的视觉检查截图。

## 当前边界

原型没有接入正式存档、完整排班、音效和正式游戏的多河逻辑。它用于判断入口层是否更容易理解，物理内核仍保留在正式原型中。
