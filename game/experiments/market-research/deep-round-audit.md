# 《奇点收割》机制证据矩阵与第二轮反方审计

研究日期 2026-12-27  
审计范围 `experiments/market-research` 全部现有报告（含 `deep-round-a.md`、`deep-round-b.md`、`deep-round-c.md`）、`experiments/market-v2/方案对照.md`、`experiments/market-v2/深度审查.md`、`experiments/market-v2/prototype-v2/README.md`、`qa-v3-result.json` 和 `prototype-v2/test-result.json`。本文件只写研究和隔离原型审计，不修改正式工程。

## 审计结论

现有六款样本和新增七款样本都能支持若干局部机制描述，却不能支持“成功游戏都靠三晚教学、预演和长期回报”这个总命题。样本之间在入口结构、信息给法、失败处理和重玩来源上差异很大。

可以由一手资料较稳地支持的事实包括以下几类。玩家需要尽早知道自己正在做的动作和局部目标。规则可以通过直接反馈、可见题面、环境线索或角色任务进入。结果是否需要预测，取决于不确定性是否会让玩家无法解释自己的决定。持续回报可以是数值、关系、世界状态、解锁内容，也可以只是玩家自己掌握的知识和技巧。

“三晚”是《奇点收割》当前隔离原型采用的节奏包装，属于设计选项。预演是确定性航线原型中的可行工具，属于交互判断层。长期回报可以使用跨夜世界变化，但没有证据要求项目必须做货币、属性或 roguelite 元成长。

## 证据等级与使用规则

- **A1 一手设计资料**。开发者官网、官方 Press Kit、官方设计复盘、开发者本人访谈。可支持玩法描述、设计意图和公开约束。
- **A2 一手产品资料**。官方 Steam、PlayStation 或发行方页面。可支持商店文案、核心循环、功能列表和作者公开定位。
- **B 市场快照**。Steam 评价数量与比例、官方奖项或销售表述。只能证明某个时间点的市场反响或开发者公开声称，不能证明某个机制造成成功。
- **C 内部工程证据**。本项目隔离原型的脚本、真实输入、截图和差异检查。只能证明当前代码在给定场景下的行为。
- **D 设计假设**。把外部作品结构迁移到《奇点收割》的建议。必须保留“待验证”标签，不能写成市场规律。

Steam 评价数字是 2026-12-27 的动态快照。不同语言、平台、版本和时间窗口会改变数字。公开页面也没有提供能把某个机制与留存或销量隔离出来的因果实验。

## 机制证据矩阵

| 作品 | 核心循环 | 首局教学或入口 | 预演与电报 | 长期回报与重玩来源 | 一手资料与市场快照 | 证据强度 | 对《奇点收割》的可迁移边界 |
|---|---|---|---|---|---|---|---|
| Mini Metro | 画线连接车站，开车运行，再依据城市增长重画网络。有限资源和新站点逐步增加压力。 | 直接画线并看到列车运行。复杂度来自同一张图的增长，不依赖“三晚”分段。 | 线路和车辆给出当前系统状态，主要是可见反馈，不是完整未来结果预演。 | 城市图、Classic、Endless、Expert、Creative、每日挑战和创意工坊提供持续内容与挑战。 | [Mini Metro 官方 Press Kit](https://dinopoloclub.com/press/mini-metro/)，[Steam 页面](https://store.steampowered.com/app/287980/Mini_Metro/) | A1+A2+B。玩法描述强，因果结论弱。 | 可借鉴“首个动作直接改变系统”和单图累积后果。不要把城市网络的开放增长直接等同于三晚教程。 |
| Into the Breach | 每回合查看敌方攻击，移动机甲并寻找反制，完成局部目标。 | 敌方攻击方向和结果在玩家回合前显示，确定性规则让玩家能解释失误。 | 官方复盘明确写出所有敌方攻击都显示且没有命中率，属于强预演或强电报。 | 机甲、飞行员、岛屿和随机挑战带来重开变化。核心重玩也依赖可解释的局部谜题。 | [Into the Breach 官方页面](https://subsetgames.com/itb.html)，[GDC 设计复盘](https://media.gdcvault.com/gdc2019/presentations/Into%20the%20Breach%20Postmortem%20Final.pdf)，[Steam 页面](https://store.steampowered.com/app/590380/Into_the_Breach/) | A1+A2+B。预演事实强，留存因果仍弱。 | 可借鉴“先让后果可见，再要求决定”。只在航线结果确实可计算时使用同等强度预演。 |
| Hades | 反复逃离地下世界，战斗中获得神力，死亡后带回故事、关系和永久成长。 | 第一次逃亡就进入核心战斗。失败后叙事和成长继续，不依赖固定三晚教学。 | 敌人攻击有战斗电报，神力说明给出局部效果，但没有整局结果预测。 | 永久升级、人物关系、故事推进、难度修正和不同神力组合共同构成回访理由。 | [Hades 官方 FAQ](https://www.supergiantgames.com/blog/hades-faq/)，[Hades 官方页面](https://www.supergiantgames.com/games/hades/) | A1+B。开发者意图和系统清单强，机制因果未被隔离证明。 | 可借鉴“失败后世界继续变化”。不必复制货币和永久属性，先让一处跨夜变化可见。 |
| Balatro | 以熟悉的扑克手牌为底层规则，通过 Joker、牌组和商店选择构筑组合，完成一局局挑战。 | 手牌和计分是熟悉入口，Joker 效果被设计成可快速理解的局部改造。 | 计分和牌面提供局部反馈，Joker 说明是效果电报，没有整局结果预演。 | Joker、牌组、挑战、难度和种子局带来组合重玩。 | [Balatro Steam 页面](https://store.steampowered.com/app/2379780/Balatro/)，[开发者访谈](https://gameinformer.com/interview/2024/03/21/balatro-was-almost-called-joker-poker-and-other-details-from-its-creator) | A1+A2+B。效果设计描述强，成功因果弱。 | 可借鉴“基础动作先熟悉，改造件一次改变一件事”。避免在首屏同时引入多个新名词。 |
| Slay the Spire | 选牌组成牌组，沿动态地图选择路径，战斗和资源结果反过来影响后续路线。 | 牌面、地图和敌人构成局内教程，风险与收益通过路径选择逐步显现。 | 地图和卡牌文本提供局部信息，玩家通常不能预知整局结果。 | 牌组组合、遗物、地图路径和不同敌人支持短循环实验。 | [开发者访谈](https://www.gamedeveloper.com/game-platforms/road-to-the-igf-mega-crit-games-i-slay-the-spire-i-)，[Steam 页面](https://store.steampowered.com/app/646570/Slay_the_Spire/) | A1+A2+B。重玩结构描述强，留存因果弱。 | 可借鉴“策略层只增加一个明确选择”。不要把动态地图直接翻译成必须做长线随机系统。 |
| Vampire Survivors | 只用移动和升级选择在时间限制内生存，局内强化形成滚雪球。 | 操作极少，目标用时间和生存状态表达，玩家很快看到成长反馈。 | 敌群、计时和升级选项是实时状态，不提供完整结果预演。 | 金币、角色解锁和升级把局内行动接到下一局。 | [poncle 官方页面](https://poncle.games/vampire-survivors)，[Steam 页面](https://store.steampowered.com/app/1794680/Vampire_Survivors/) | A1+A2+B。极简入口事实强，具体留存原因未隔离。 | 可借鉴“少量操作也要有高频可见反馈”。不应据此推出项目必须做货币或刷局。 |
| Outer Wilds | 在一个会重置的太阳系中自主探索，观察环境变化，拼接线索并用知识解开谜团。 | 以简单身份和一个可见世界进入探索，方向由玩家选择，不采用固定三晚教学。 | 环境灾变、时间变化和线索构成电报，玩家不会得到“松手后必然发生什么”的完整预演。 | 主要携带知识而非属性。下一次回到同一地点时，玩家知道更多。 | [Mobius Digital 官方页面](https://www.mobiusdigitalgames.com/outer-wilds.html)，[PlayStation Blog](https://blog.playstation.com/archive/2019/10/08/explore-a-solar-system-that-resets-every-22-minutes-in-the-outer-wilds-out-this-month)，[Steam 页面](https://store.steampowered.com/app/753640/Outer_Wilds/) | A1+A2+B。知识型进展有一手描述，成功机制仍是综合判断。 | 反驳“长期回报必须是数值”。《奇点收割》可以让玩家携带对航线和人物的理解，但需要保证前次发现能在画面中被再次验证。 |
| The Witness | 在岛屿上探索并解决线条谜题，题面逐步引入新规则，玩家靠观察和推理组合知识。 | 官方商店页强调岛屿、500 多个谜题和每个谜题带来新想法。规则由题面序列和环境学习，不靠三晚脚本。 | 没有结果预测层。玩家通过提交线路获得即时对错反馈，环境也可成为线索。 | 没有传统数值养成。重玩来源是掌握规则、发现新区域和产生解题顿悟。 | [The Witness Steam 页面](https://store.steampowered.com/app/210970/The_Witness/) | A2+B。规则教学的具体解释含设计推断，市场快照为 B。 | 反驳“成功游戏都需要预演”。可借鉴让题面本身教会玩家规则，避免把所有变量塞进说明框。 |
| Papers, Please | 按工作日检查证件，决定放行、拒绝或逮捕，收入和家庭状态随判断变化，故事按日期推进。 | 先给出边检员身份和文件任务，再通过手册与每日新规增加判定压力。 | 文件差异、规则和审查工具提供局部证据，不预测一天或故事的完整后果。 | 工资、家庭、生存压力、故事分支和多结局形成持续推动，属于日程型而非三晚型。 | [官方 Press Kit](https://papersplea.se/presskit/)，[Steam 页面](https://store.steampowered.com/app/239030/Papers_Please/) | A1+A2+B。核心任务和多结局有资料支持，情感因果仍属解释。 | 可借鉴“规则附着在具体工作对象上”。项目可以把航线目标附着到一个乘客或灯，而不必先展示完整系统。 |
| FTL: Faster Than Light | 管理船员、武器、能源和航线，在随机星区事件中做取舍，战斗可暂停并下达命令。 | 官方页面把每次遭遇描述为有多种解决方案。入口是船和局部事件，失败与随机结果是核心风格。 | 船体状态、武器和事件选项给出局部电报，但随机事件不提供完整结果预演。 | 随机星系、船员、船只和资源状态支持重开。部分解锁存在，但不是唯一回访来源。 | [Subset Games 官方 FTL 页面](https://new.subsetgames.com/ftl.html)，[Steam 页面](https://store.steampowered.com/app/212680/FTL_Faster_Than_Light/) | A1+A2+B。随机遭遇和多解事实强，成功因果弱。 | 反驳“必须确定性预演”。《奇点收割》若保留确定性物理，预演要解释可控变量，不应额外引入 FTL 式随机。 |
| Celeste | 在手工制作的平台房间中移动、跳跃和冲刺，失败后立即重试，章节逐步增加动作组合。 | 房间序列直接教会移动和时机。没有数值养成也没有三晚框架，Assist Mode 是可选适配。 | 不预测通关结果，房间布局和动作反馈让玩家自己判断，失败成本短。 | 章节进度、隐藏收集、技巧掌握和故事体验提供回报，传统元成长很少。 | [Celeste 官方页面](https://www.celestegame.com/)，[Steam 页面](https://store.steampowered.com/app/504230/Celeste/) | A1+A2+B。手工关卡和 Assist Mode 有一手页面支持。 | 反驳“长期回报必须存在”。可借鉴把首个动作放进一个可立即重试的清楚场景。 |
| Stardew Valley | 按日耕作、采集、钓鱼、探索和经营农场，与村民建立关系，季节和社区状态长期变化。 | 官方 Press 页面从“旧工具和少量硬币”开始，玩家自己把荒地变成家。它是开放日程，不是三晚教学。 | 作物季节、村民日程和任务给出局部时间信息，没有路线结果预演。 | 农场、技能、季节、建筑、社区和关系是强持续状态。 | [Stardew Valley 官方 Press 页面](https://www.stardewvalley.net/press/)，[Steam 页面](https://store.steampowered.com/app/413150/StardewValley/) | A1+A2+B。持续系统事实强，成功原因仍是多因素。 | 可借鉴“长期变化附着在具体地点和人物”。不必因此加入大规模农场式养成。 |
| Journey | 在沙漠和遗迹中行走、滑翔、探索，朝山峰前进，可能与陌生旅伴共同完成一段旅程。 | 官方页面用一个可见山峰、简单移动和环境探索建立方向。它是单段体验，不靠三晚教学或复杂规则。 | 方向、地形、音乐和同伴行为是环境电报，没有结果预演。 | 没有传统货币或属性元成长。回报来自完成一段作者化旅程、隐藏发现和共同经历。 | [PlayStation 官方页面](https://www.playstation.com/en-us/games/journey/)，[官方发布文章](https://blog.playstation.com/archive/2012/02/16/your-journey-begins-on-14-march/)，[Steam 页面](https://store.steampowered.com/app/638230/Journey/) | A1+A2+B。简单控制和单段结构有一手描述，情绪效果不是因果证明。 | 反驳“重玩必须靠长期系统”。可借鉴用目标景物和环境变化引导首个行动，不要把早班界面当成唯一回报。 |

### 补充样本说明

`experiments/market-research/deep-round-c.md` 已独立审计 Spiritfarer。它补充了关系照料和不可逆告别的长线结构，但不计入本次“六款既有样本加七款新增样本”的 13 行主矩阵。它支持一个额外反例。持续回报也可以是人物关系和世界状态，而不必是分数或属性。其官方来源是 [Thunder Lotus Spiritfarer 页面](https://thunderlotusgames.com/games/spiritfarer/) 与 [Press Kit](https://thunderlotusgames.com/press-kits/spiritfarer-press-kit/)。

## 并行研究报告中的新增七款

`deep-round-a.md` 和 `deep-round-b.md` 是本轮共享目录里的并行研究。它们新增的七款与上面的七款反例样本不同。为避免把两组样本混在一起，下面单列并行报告的七款。它们仍然遵循同一套证据等级。每行只写能由现有报告和其来源直接支撑的机制，迁移栏继续属于设计假设。

| 并行报告样本 | 核心循环 | 首局入口 | 预演、电报与失败 | 持续回报 | 证据状态与对《奇点收割》的用法 |
|---|---|---|---|---|---|
| Mini Motorways | 逐条画路连接住宅和目的地，车辆自动运行，需求增长后重画网络。 | 先画一条路，再看车辆和拥堵状态。官方资料没有公开完整教程脚本。 | 道路和交通状态是实时反馈，不是完整未来结果预演。压力模式、Creative 和 Endless 分开服务不同压力。 | 城市增长、地图、每日和每周挑战、不同模式。 | `deep-round-a.md` 以官方 Press Kit、开发者 About、Game Developer 访谈和 Steam 为证。可迁移的是可见网络和立即反馈，不能推出需要三晚。 |
| Dorfromantik | 放置六角地块，匹配地形和任务，扩展平静景观。 | 放置动作直接改变景观，任务和地块池逐步增加。 | 地块形状、邻接和任务给出局部信息，核心体验允许无失败压力。 | 地块池、程序生成地图、任务、景观构建和长期解锁。 | `deep-round-a.md` 以官方 Press Kit、开发者访谈和 Steam 为证。可迁移景观变化与低惩罚预演，不能直接搬程序生成河面。 |
| Unpacking | 把物件从箱子取出并放到房间合适位置，物件和空间变化叙述人物生活。 | 直接拖动物件，空间容纳和摆放反馈先于规则解释。 | 主要通过位置反馈与物件组合提示，不以失败和结果预演为核心。 | 房间、物件和人物生活阶段构成一次性叙事回报，传统数值成长很少。 | `deep-round-a.md` 以 Unpacking 官方页、Witch Beam 页面、设计支柱访谈和制作访谈为证。可迁移环境叙事，不能直接复制完全无失败节奏。 |
| A Short Hike | 在小型开放空间中走路、攀爬、滑翔，朝山顶前进并选择支线发现。 | 可见地标给出主方向，玩家随时偏离探索。 | 地形、角色和收集物是环境电报，没有航线结果预演。失误成本低，可随时继续。 | 地标、支线、收集物和个人探索记忆。 | `deep-round-a.md` 以官方页面、PlayStation Blog 和 Steam 为证。可迁移一个大目标加偏离路线，不能复制其自由探索尺度。 |
| Papers, Please | 每日检查证件，放行、拒绝或逮捕，收入、家庭和故事日期推进。 | 先给出工作身份，再按公报和手册增加一条规则。 | 文件差异和检查工具是可核对证据，不预测整天或完整故事后果。错误有工资、家庭和结局代价。 | 工资、家庭压力、规则、事件和多结局。 | `deep-round-b.md` 以官方 Press Kit、Lucas Pope 访谈、开发日志和 Steam 为证。可迁移把航线目标附着在具体对象上，不能搬高压文书量。 |
| Return of the Obra Dinn | 探索商船，回放死亡瞬间，观察人物和因果，向书中填写身份、命运与原因。 | 通过移动、怀表和书本结构逐步形成调查循环。 | 怀表回放提供高度确定的局部事件，书把证据外化，但不会自动给完整答案。 | 已确认的知识、书本完成度和新场景线索。 | `deep-round-b.md` 以开发者 Demo、Lucas Pope 访谈和 Steam 为证。可迁移“航行证据卡”和可检验假设，不能把项目变成大规模侦探填空。 |
| The Case of the Golden Idol | 在静态场景搜集动作、道具和文字，拾取词语并填入谁、做什么、为什么。 | 场景先给证据，填空界面把开放观察压缩成有限字段。 | 局部填空反馈与完整结案分开，玩家可以回场景补证据。 | 新场景、新假设和结案关联。 | `deep-round-b.md` 以官网、Game Developer 设计与测试访谈和 Steam 为证。可迁移“局部证据加可验证字段”，不能在首晚引入完整推理表。 |

这七款与上面七款反例样本共同反驳单一路径结论。它们同时包含效率压力、平静放置、无失败摆放、自由探索、日程管理、知识推理和场景填空。并行报告与本审计的共同边界是，公开资料不能把某个机制单独归因到留存或商业成功。
## 机制结论的证据分层

### 一手资料真正支持的内容

1. 这些作品各自的核心操作、题材和公开系统。官方页面明确写出了画线、确定性攻击、神力组合、Joker、牌组路径、极简移动、时间循环、谜题岛、证件审查、船员管理、平台房间、农场关系和沙漠探索。
2. 部分开发者明确表达了设计意图。Into the Breach 的设计复盘支持攻击可见和无命中率。Balatro 访谈支持 Joker 效果要易懂。Slay the Spire 访谈支持组合与路径风险的设计目标。Outer Wilds 的官方文章支持知识跨循环保留。
3. 公开市场反响的快照。Steam 评价和官方奖项页面可以说明作品有较高评价或受到认可。它们没有把某个机制单独标为成功原因。

### 只能作为设计判断的内容

1. “首屏一句话目标会提高留存”。这是合理的可用性假设，不是上述页面提供的因果结论。
2. “预演能减少挫败”。只有在玩家面对确定性且可解释的结果时才可能成立。FTL、Journey、Celeste 等作品没有完整结果预演也能运行自己的体验目标。
3. “三晚是最佳教学长度”。矩阵里没有任何一手资料把三晚列为通用结构。三晚只是当前项目把一个动作、一个后果和一个下一晚选择压缩在短切片里的工程安排。
4. “长期货币会推动重玩”。Hades、Vampire Survivors 和 Stardew 有持续系统，但 The Witness、Celeste、Journey 主要靠知识、技巧、作者化体验或环境记忆。不能把货币当成必要条件。
5. “成功游戏都依赖随机性、路线优化或角色差异”。样本覆盖随机、确定性、开放日程、线性章节和单段旅程，说明这是可选的表达方式。

## 对“三晚教学、预演和长期回报”总命题的反驳

### 三晚教学不是市场规律

Mini Metro 从一个动作开始，让城市需求在同一张图上自然增长。Celeste 用房间序列教移动。The Witness 让题面本身逐步提出规则。Journey 用山峰、地形和简单移动组成一段完整旅程。Outer Wilds 把方向交给玩家探索。Papers, Please 以工作日和新规推进。Stardew Valley 以开放日程和地点关系展开。它们都没有使用与当前原型完全相同的三晚教学合同。

三晚可以保留，因为它适合验证《奇点收割》的三个关键观察点。首晚是动作与目标，第二晚是航线取舍，第三晚是同一输入的角色差异。这个结构的证据来自项目自身的可测性，不来自市场普遍性。若正式入口需要更短或更开放的节奏，应把三晚视为前三个场景，而不是写死为全局教程。

### 预演不是所有成功游戏的必要组件

Into the Breach 是预演的强正例。它把敌方攻击完全暴露，玩家可以把决定解释为反制题。Mini Metro 和 Balatro 更多依赖实时状态、组合说明和分数反馈。Outer Wilds 依赖观察时间变化，The Witness 依赖题面反馈，Papers, Please 依赖文件证据，FTL 让随机事件保留不确定性，Celeste 和 Journey 则用房间与环境直接引导。

因此，预演适合《奇点收割》的条件是结果由同一套计算可稳定预测，而且玩家需要在松手前理解“接几颗星、抵达哪座码头、哪项世界状态会变”。这是一条局部交互原则。它不能扩写成“成功游戏都应该预演”。

### 长期回报可以是知识、关系或空间变化

Hades、Vampire Survivors 和 Stardew Valley 说明数值、升级和关系系统可以形成持续回访。Outer Wilds 说明只有知识也能构成进展。The Witness 和 Celeste 主要靠掌握规则与技巧，Journey 主要靠一段作者化旅程和共同经历。Spiritfarer 进一步说明人物照料和告别可以承担长期情绪回报。

《奇点收割》可以先把灯、乘客、星蛾或旧浪中的一个变化做成早班第一眼能看到的结果。是否加入长期货币，应该由项目主题和后续验证决定，不能从“成功游戏都有长期回报”推导出来。

## 《奇点收割》当前证据边界

### 已经由隔离原型和 QA 证实的行为

`prototype-v2` 是独立文件夹，使用独立存档键 `singularity:market-v2:prototype-v2:1`，没有接入正式内核。`qa-v3-result.json` 的最新状态是 `PASS`，并记录了真实 Playwright `page.mouse` 输入覆盖。当前可复核的行为包括以下内容。

- 第一晚成功路径预演为 2 颗星，实际结算为 2 颗星，抵达灯塔。
- 第一晚失败路径不会提前推进状态。
- 第一晚早班显示“灯塔熄灭→灯塔亮起”，第二晚显示旧浪亮在灯塔旁。
- 第二晚稳定线为 2 颗星、低风险。冒险线为 3 颗星、高风险。两条路径都由真实鼠标拖动提交。
- 第二早班会保存所选路线。
- 第三晚对陆师傅和云姨使用同一拖线。陆师傅预演并提交到戏台 2 颗星，云姨预演并提交到菜场 3 颗星。
- 390×844 版面检查中，目标点未被遮挡，提示条与图例不重叠。
- 无页面错误、无外网请求、正式工程差异为空。

这些结果是工程行为证据。它们不能证明首次玩家一定理解目标，也不能证明三晚结构会提高留存、情绪投入或销量。当前没有真人试玩样本，也没有留存数据。

### 仍未被验证的问题

- 没有真人首次进入时的目标复述或完成时间。
- 没有证据表明玩家会主动比较陆师傅和云姨，而不是只按默认角色继续。
- 没有证据表明“低风险”和“高风险”对玩家有清楚且有吸引力的意义。
- 没有证据表明第一早班的灯塔变化足以形成情绪回报。
- 没有证据表明完成三晚后会主动重开或尝试另一条路线。

## 决策矩阵

| 机制候选 | 外部证据 | 原型证据 | 当前决策 |
|---|---|---|---|
| 首次只给一个明确目标 | 多款作品都用直接动作、具体对象或局部任务进入。因果留存未证实。 | 第一晚目标、2 星和灯塔可自动核对。 | 保留，作为入口门禁，不把它写成市场定律。 |
| 结果在操作中可见 | Into the Breach 是强正例，其他作品多用局部反馈或环境线索。 | 第一晚、第二晚和第三晚预演与提交一致。 | 保留在确定性航线中，继续检查视觉层是否遮挡目标。 |
| 预演必须存在 | 反例包括 The Witness、Celeste、Journey、FTL。 | 当前原型中预演能解释星数、路线和角色差异。 | 作为项目工具继续试验，不作为所有场景硬规则。 |
| 第一早班出现一个可见后果 | Hades、Mini Metro、Outer Wilds、Stardew 和 Spiritfarer 都有跨行动的世界或关系变化，但形式不同。 | 灯塔变化和旧浪变化已被记录。 | 保留，下一步评估变化是否足够醒目和有情绪。 |
| 第二晚稳定与冒险取舍 | Slay the Spire、FTL、Papers, Please 等支持局部取舍存在，但不要求相同风险标签。 | 真实两条路径为 2/低与 3/高。 | 保留，之后检查风险文案是否对应真实后果。 |
| 同一输入比较不同角色 | Balatro 的改造件和 Hades 的神力提供组合类先例。不是所有作品都有角色同线比较。 | 陆师傅与云姨同一路径得到不同目的地和星数。 | 作为本项目独有卖点继续验证，不声称是市场共性。 |
| 固定三晚教程 | 七款新增样本没有形成统一支持，反例很多。 | 三晚垂直切片可运行。 | 仅作为隔离原型包装。正式入口保留替换为两晚、单场景或开放探索的可能。 |
| 长期货币或数值养成 | Hades、Vampire Survivors、Stardew 有强正例。Outer Wilds、The Witness、Celeste、Journey 有强反例。 | 当前原型只有跨夜世界变化和路线存档。 | 暂不新增货币。先验证跨夜对象是否足够产生回访动机。 |
| 大量随机事件 | FTL、Slay the Spire、Hades 支持随机重玩。Celeste、The Witness、Journey 说明固定内容也能成立。 | 当前原型是确定性路径。 | 不为证明“重玩”而强行加随机。 |

## 反方建议

1. 保留 `prototype-v2` 作为“一个动作、一个后果、一个下一晚选择”的工程验证切片。
2. 不把“三晚教学”写成最终产品结构。下一轮可以把它当作三种首局场景的顺序，也可以测试两晚或单场景入口。
3. 继续使用预演，但仅展示玩家当下需要判断的变量。若某个结果本来就带有叙事不确定性，应让环境或角色反应承担提示，不要把所有未来状态塞进预演条。
4. 把第一早班的主变化固定为一个具体对象。灯塔、乘客、星蛾和旧浪可以轮换测试，但首局不要同时解释四种变化。
5. 暂不加长期货币、每日任务和大型随机池。现有证据只支持它们是可选系统，不能支持它们是解决“不明所以”的必要手段。
6. 正式工程整合前，需要一次面向首次玩家的理解检查，至少记录首屏目标复述、第一次松手后的因果复述和第二晚路线选择理由。该检查可以由项目方自主进行，不依赖外部招募，但当前尚未发生。

## 来源索引

### 现有六款

- [Mini Metro 官方 Press Kit](https://dinopoloclub.com/press/mini-metro/)
- [Mini Metro Steam](https://store.steampowered.com/app/287980/Mini_Metro/)
- [Into the Breach 官方页面](https://subsetgames.com/itb.html)
- [Into the Breach GDC Design Postmortem](https://media.gdcvault.com/gdc2019/presentations/Into%20the%20Breach%20Postmortem%20Final.pdf)
- [Into the Breach Steam](https://store.steampowered.com/app/590380/Into_the_Breach/)
- [Hades 官方 FAQ](https://www.supergiantgames.com/blog/hades-faq/)
- [Hades 官方游戏页](https://www.supergiantgames.com/games/hades/)
- [Balatro Steam](https://store.steampowered.com/app/2379780/Balatro/)
- [Balatro 开发者访谈](https://gameinformer.com/interview/2024/03/21/balatro-was-almost-called-joker-poker-and-other-details-from-its-creator)
- [Slay the Spire 开发者访谈](https://www.gamedeveloper.com/game-platforms/road-to-the-igf-mega-crit-games-i-slay-the-spire-i-)
- [Slay the Spire Steam](https://store.steampowered.com/app/646570/Slay_the_Spire/)
- [Vampire Survivors 官方页面](https://poncle.games/vampire-survivors)
- [Vampire Survivors Steam](https://store.steampowered.com/app/1794680/Vampire_Survivors/)

### 新增七款

- [Outer Wilds Mobius Digital](https://www.mobiusdigitalgames.com/outer-wilds.html)
- [Outer Wilds PlayStation Blog](https://blog.playstation.com/archive/2019/10/08/explore-a-solar-system-that-resets-every-22-minutes-in-the-outer-wilds-out-this-month)
- [Outer Wilds Steam](https://store.steampowered.com/app/753640/Outer_Wilds/)
- [The Witness Steam](https://store.steampowered.com/app/210970/The_Witness/)
- [Papers, Please 官方 Press Kit](https://papersplea.se/presskit/)
- [Papers, Please Steam](https://store.steampowered.com/app/239030/Papers_Please/)
- [FTL Subset Games 官方页面](https://new.subsetgames.com/ftl.html)
- [FTL Steam](https://store.steampowered.com/app/212680/FTL_Faster_Than_Light/)
- [Celeste 官方页面](https://www.celestegame.com/)
- [Celeste Steam](https://store.steampowered.com/app/504230/Celeste/)
- [Stardew Valley 官方 Press](https://www.stardewvalley.net/press/)
- [Stardew Valley Steam](https://store.steampowered.com/app/413150/StardewValley/)
- [Journey PlayStation 官方页面](https://www.playstation.com/en-us/games/journey/)
- [Journey 官方发布文章](https://blog.playstation.com/archive/2012/02/16/your-journey-begins-on-14-march/)
- [Journey Steam](https://store.steampowered.com/app/638230/Journey/)

### 本项目内部材料

- [成功游戏玩法调研-2026-12.md](./成功游戏玩法调研-2026-12.md)
- [research_state.md](./research_state.md)
- [方案对照.md](../market-v2/方案对照.md)
- [深度审查.md](../market-v2/深度审查.md)
- [prototype-v2 README](../market-v2/prototype-v2/README.md)
- [qa-v3-result.json](../market-v2/qa/qa-v3-result.json)
- [prototype-v2 test-result.json](../market-v2/prototype-v2/test-result.json)
- [并行第二轮 A 审计](./deep-round-a.md)\n- [并行第二轮 B 审计](./deep-round-b.md)\n- [Spiritfarer 第二轮 C 审计](./deep-round-c.md)

## 最终边界

本审计没有修改正式源码、`experiments/last-ferry` 或任何正式存档。报告中的外部事实来自公开页面，市场数字是动态快照，跨作品迁移属于设计判断。当前原型的 PASS 只说明隔离代码满足已写门禁，不代表真实玩家理解、情绪投入、重玩或商业成功已经得到验证。



