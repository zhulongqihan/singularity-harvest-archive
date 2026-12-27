# market-v2 原型验收契约

这套检查只覆盖当时的隔离原型。三晚与完整航图的衔接由[新版本验收](../../lantern/README.md)单独验证。

## 原型位置

默认入口是 `F:\singularity-harvest\experiments\market-v2\prototype\index.html`。运行时工作目录和缓存必须继续留在 F 盘。

## 必须可见的界面契约

原型入口必须提供以下元素，可以使用 `data-testid` 或同名 `id`。

| 语义 | 选择器 | 门禁要求 |
|---|---|---|
| 首晚目标 | `objective` | 首屏有一条不超过 40 个汉字的可执行目标，包含对象和结果 |
| 操作预演 | `preview` | 按住或进入首晚后可见，能读到预计接星数和预计抵达点 |
| 首早班后果 | `morning-consequence` | 首晚结算后能看到一个具体世界变化 |
| 第二晚入口 | `night-two` | 首早班结束后可以进入第二晚，且入口文字不是“继续”这种空泛词 |

## 必须提供的测试接口

原型可以用任何内部实现，但 `window.__marketV2Test` 要提供异步方法 `runCanonical()`。该方法在隔离状态下执行一条固定的首晚路径，返回下面的 JSON 形状。

```json
{
  "preview": {"stars": 2, "destination": "灯塔"},
  "actual": {"stars": 2, "destination": "灯塔"},
  "morning": {"id": "lantern-moth", "before": "灯旁", "after": "夜校"},
  "nextNight": {"visible": true, "cause": "lantern-moth"}
}
```

`preview` 和 `actual` 的接星数、抵达点必须相同。`morning` 必须记录一个前后不同的具体对象。`nextNight.visible` 必须为 `true`，且 `cause` 必须能指向同一个对象或同一条航线变化。

## 自动门禁

从 `qa` 目录运行：

```powershell
node .\run.mjs
```

通过条件如下。

1. 原型入口在 `experiments/market-v2`。正式版的 `src` 与 `public` 无改动，保留原有 `experiments/last-ferry`。
2. 页面无 `pageerror`，无外网 HTTP 请求。
3. 首屏目标、预演、早班后果、第二晚入口四类元素存在。
4. `runCanonical()` 可调用，预演和实际结果一致。
5. 首早班确实出现可见变化，第二晚能读取这个变化。
6. 结果写入 `qa-v3-result.json`，便于统筹代理复核。

## 证据边界

这套门禁只能证明原型的因果链、页面可用性和隔离边界。它不能证明真实玩家第一次就能理解，也不能证明长期留存、情绪偏好或商业表现。
