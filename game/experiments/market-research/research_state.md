# Research state

更新时间 2026-12-27

## 当前问题

《奇点收割》内核已经能运行，但第一次接触时规则入口过多。研究目标是找出成熟作品如何建立首轮理解、形成可解释的行动反馈、留下跨行动变化并产生重玩理由，同时保留证据边界。

## 研究范围

本轮共分析 20 款独立作品。主证据矩阵覆盖 13 款，深度附录补充 Mini Motorways、Dorfromantik、Unpacking、A Short Hike、Return of the Obra Dinn、The Case of the Golden Idol 和 Spiritfarer。

### 第一轮六款

Mini Metro、Into the Breach、Hades、Balatro、Slay the Spire、Vampire Survivors。

### 第二轮七款主矩阵

Outer Wilds、The Witness、Papers, Please、FTL、Celeste、Stardew Valley、Journey。

### 第二轮补充样本

Spiritfarer。

研究资料包括开发者官网、官方 Press Kit、GDC 设计复盘、开发者本人访谈和 Steam 官方页面。Steam 评价、奖项和销售表述都是 2026-12-27 的动态市场快照，不能证明某个机制直接造成成功。

## 已形成的稳健判断

- 首个动作需要和一个具体对象或局部目标绑定。
- 结果反馈可以是预演、电报、题面、环境反应、角色状态或局部计分，取决于玩法是否需要确定性解释。
- 跨行动回报可以是数值、关系、世界状态、空间变化、知识或技巧，不要求长期货币。
- 预演适合《奇点收割》的确定性航线，但不能被写成所有成功游戏的通则。
- 三晚适合当前隔离切片的工程验证，不应提前写死为正式产品结构。
- 旧浪、灯、乘客和星蛾已经是有效的跨夜回报，优先让其中一项在早班第一眼可见。
- 角色差异可以用同一条拖线的对照呈现，但它是本项目的设计卖点，不是市场普遍规律。
- 当前没有证据支持先加入第三条河、长期货币、每日任务或大型随机池。

## 研究文件

- `成功游戏玩法调研-2026-12.md` 第一轮六款综合研究
- `deep-round-a.md` Mini Motorways、Dorfromantik、Unpacking、A Short Hike
- `deep-round-b.md` Papers, Please、Return of the Obra Dinn、The Case of the Golden Idol
- `deep-round-c.md` Spiritfarer
- `deep-round-audit.md` 13 款主矩阵样本的证据矩阵与反方审计，另含补充样本边界

## 项目原型证据

- `experiments/market-v2/prototype-v2` 是三晚隔离垂直切片
- `experiments/market-v2/qa/qa-v3-result.json` 记录六类真实鼠标路径
- 当前原型通过的内容包括第一晚成败、第二晚稳定/冒险、第二早班保存路线、第三晚同线双船工、移动端版面和离线隔离
- 原型独立存档键是 `singularity:market-v2:prototype-v2:1`

## 未验证

- 没有真人首次进入时的目标复述或完成时间。
- 没有真实留存、情绪偏好或商业表现数据。
- 没有证明玩家会主动比较陆师傅和云姨。
- 没有证明三晚节奏比两晚、单场景或开放探索更好。
- 没有把预演层接到正式路径计算函数做只读对照。

## 下一步

先保留 market-v2 作为隔离候选，增加一轮正式路径计算的只读对照。对照通过后，再决定正式入口采用三场景顺序、两晚短弧线或单场景开放入口。任何正式移植前都要重新跑原工程保全门禁。


