# 奇点收割 · 末班渡

[打开离线游戏](../../release/index.html)　[带走压缩包](../../release/奇点收割-末班渡-离线版.zip)　[游玩说明](游玩说明.md)　[实机短片与截图](实录.html)　[验收记录](验收.md)

新档从厂门出发。按住船，划过蓝星，拖到灯塔松手。到第四夜，把手移到蓝星上，按住收拢、松手发船。渡口下方有人等船，看看他想去哪儿。

## 一次能复现的选择

第二夜绕到夜校，第三夜让陆师傅直航。两趟都在灯塔靠岸，一趟经夜校，一趟经澡堂。到了第四夜，守灯人要去戏台。右下换成菜场出发，在菜场到戏台之间按住星群，等乘客下方出现「松手可换船」，放开，再收班。

船只能留两班。停夜校线，老师去不了厂门，菜贩也赶不上课。停澡堂线，厂长和周师傅没船。无论选哪班，守灯人都能在菜场换船。按住「看明早」看一次，再决定留下谁的路。点「排这班」后，航图、乘客故事、下一夜的出发地和旧浪会一同变化。关窗后再回来，仍可撤回一次。

## 制作决定

保留 20 秒吸积、松手释放、短时间多次尝试的操作。把第一夜压缩成一次发船，在水面上直接教会起点、航迹和终点。第二夜在保住原路与接一位新乘客之间选，第三夜让同一笔在两位船工手里显出差别。第四夜以后，玩家自己选要接的人，排班时还能看见代价。

两岸和人物等 14 张 WebP 来自项目里已经绘好的大模型原画。夜航的船、船工、码头、浅滩和乘客都使用其中的图。程序负责计算和绘制黑洞、星光、尾流与轨迹，同时控制船只沿航道转向与起伏。船工与船身是同一张插画，乘客上下船用分镜。游戏声音沿用本项目的音效与环境声。

六人直达时可以收灯。还有乘客绕远的话，乘客名下会显示实际乘船时间。换掉一条长线能让他更早到，但也可能让别人失去直达船。时间取自早班回放的乘船段，步行、等船、上下船都不计入。

## 边界与文件

- 主入口 [release/index.html](../../release/index.html) 内嵌两条河、前三夜、经典版和所有图。原作的 [dist/index.html](../../dist/index.html) 继续单独运行。线上版本保持原状。
- [原有完整航行代码](../last-ferry/src/) 提供物理、路径、排班、乘客、票根和结局。构建仅在打包过程中为这份离线游戏设定独立存档。作品初始河道为临江。
- [航道与星位](sailing.mjs) 和 [操船](passage.mjs) 共同处理输入、船工、浅滩、手势回放和错误恢复。船靠岸才记账。预演、回看、开始重画都不写入结果。
- [江面](river.mjs)、[清晨与提示](passage-ui.mjs) 负责前三夜的演出。[存档](trip.mjs) 冷启动时按完整手势复算，拒绝伪造命中数和不可恢复的轨迹。
- [主菜单和交接](main.mjs) 将最后两晚的航线送进正式的排班规则。[乘客与停班](requests.mjs) 根据可用航线、出发点和实际乘客关系给出提示。最终影响在选定班次后计算。
- 浏览器键名分别为 `singularity:lantern:crossings:1`、`singularity:lantern:harbours:1`、`singularity:lantern:classic:1`。与原作和早期实验的键分开。禁写、格式损坏或检测到并发改档时，渡口保留原件，当前窗口仍可玩。
- 原型和研究保留各自的历史记录。[上一次三晚试验](../market-v2/统筹验收-v2.md) 只覆盖旧原型。它的结果没有用来替代本次的证据。

## 复建与核验

从项目根目录执行。使用项目已有 Node.js、npm 依赖、Python 和 Playwright 浏览器。当前环境的临时目录置于 F 盘，浏览器和 npm 缓存均复用已有目录。构建代码会核对源插图散列与上游替换点，遇到本地改过的交付文件会停止覆盖。

```powershell
$env:TEMP = "$PWD\output\tmp"
$env:TMP = $env:TEMP
$env:TMPDIR = $env:TEMP
$env:npm_config_cache = "$PWD\output\npm-cache"
$env:SCREENSHOT_DIR = "output/lantern/classic-screens"
npm run build
node experiments/lantern/build.mjs --install
python -B experiments/lantern/pack.py
npm run route-playtest
node experiments/last-ferry/tools/verify.mjs
$portable = Get-Content -Raw -Encoding UTF8 output/lantern/portable.json | ConvertFrom-Json
$env:LANTERN_ENGINES = "chromium"
node experiments/lantern/test/offline.mjs $portable.unpacked
Remove-Item Env:LANTERN_ENGINES
node experiments/lantern/film.mjs render
node experiments/lantern/test/delivery.mjs
node experiments/lantern/test/gallery.mjs
```

不带 `--install` 的构建只写入 `output/lantern/candidate`。回归命令先对照新构建和实际交付文件的散列，再运行真实输入、跨浏览器、冷启动和性能检查。测试证据位于 [output/lantern](../../output/lantern/)。浏览器可通过 `FERRY_CHROME` 和 `PLAYWRIGHT_BROWSERS_PATH` 指定。

短片复建使用已安装的 PyAV，录制的是页面本身的操作与音效，游戏逻辑每秒步进 60 帧，每两帧采一张画面。帧率测量在另外的真实时钟测试中进行。游戏本身不需要安装这些工具。

## 已有研究和探索

[独立审阅与原型合集](../2026-review/阅读报告.html)　[制作人简报](../2026-review/制作人简报.md)　[方向比较](../2026-review/reports/06-comparison.md)　[开发路线](../2026-review/reports/08-roadmap.md)　[20 款作品的调研与来源](../market-research/最终研究报告.md)

研究给出可尝试的选择。游戏本身能检验玩家动作是否改变结果。玩家是否愿意下周继续回来，目前没有真人留存数据。
