# 奇点收割 · 末班渡

《奇点收割》独立游戏的收尾版本，封存于 2026 年 12 月 27 日。原作和渡船玩法都能离线玩。

**[下载游戏 · 6.5 MB](https://github.com/zhulongqihan/singularity-harvest-archive/releases/download/archive-2026-12-27/play-offline.zip)**　[看 68 秒实机短片](https://github.com/zhulongqihan/singularity-harvest-archive/releases/download/archive-2026-12-27/four-nights.mp4)　[完整项目 · 1.99 GB](https://github.com/zhulongqihan/singularity-harvest-archive/releases/download/archive-2026-12-27/singularity-harvest-full-20261227.zip)　[全部附件](https://github.com/zhulongqihan/singularity-harvest-archive/releases/tag/archive-2026-12-27)

解压游戏包，在浏览器中打开 index.html。从厂门按住船，划过两颗蓝星，拖到灯塔松手。想玩深空收割，在渡口选「经典版」。游戏不需要服务器或账号。

![第三夜，云姨操船的实机截图](game/experiments/lantern/evidence/第三夜云姨.png)

## 找回项目

- **要恢复整个本地项目，请下载上面的完整项目压缩包。** 包内有 3,688 个项目文件，含源码、未提交的实验、14 份原画、构建产物、研究、实机录像和完整验收证据。先看包内的「归档说明.txt」，解压到新的空目录。源文件和版本历史可分别取用。
- 这份仓库的 [game](game/) 方便浏览和快速下载，保留原作源码、末班渡的构建输入、两款游戏的成品、研究和实机演示。GitHub 自动生成的 Source code 压缩包对应这份精简目录。全部原画、历史实验、完整研究附件和测试输出在单独的 **singularity-harvest-full-20261227.zip** 中。
- 解压完整包后，双击 singularity-harvest/release/index.html 开始游戏。双击 singularity-harvest/experiments/lantern/实录.html 打开分段录像和截图合集。若只下载仓库，以上路径的首级文件夹改为 game。
- 可在 [归档说明](archive/归档说明.txt) 中查看 Git 还原步骤。[history.bundle](archive/history.bundle) 保存当时本地分支和标签。原作本地基线为 v1.0.1。后续已公开的提交、v1.1.0-rc.2 和线上试玩保留在[原仓库](https://github.com/zhulongqihan/singularity-harvest)。
- 不含玩家浏览器存档、工具依赖安装目录或测试浏览器缓存。公开版将 7 份旧测试脚本和 1 份工具记录中的本机信息改为环境变量。[逐项说明](archive/public-export.json)列出了这 8 处文件变更。游戏、原画、实机录像和历史包保持原样。

## 核验与资料

[下载校验值](SHA256SUMS.txt) · [完整项目文件清单](archive/files.sha256) · [仓库副本校验](mirror.sha256)

Windows 可用 PowerShell 运行 `Get-FileHash -Algorithm SHA256 文件名`，比较下载文件与清单中的校验值。

[游玩说明](game/experiments/lantern/游玩说明.md) · [实机验收](game/experiments/lantern/验收.md) · [最终版本源码](game/experiments/lantern/) · [独立审阅](game/experiments/2026-review/reports/) · [同类游戏调研](game/experiments/market-research/最终研究报告.md)

旧文档内的绝对路径和版本号保留归档时的记录。部分链接需在完整项目压缩包内打开。
