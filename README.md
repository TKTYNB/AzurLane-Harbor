# Harbor · 碧蓝航线本地编队助手

Harbor 根据你最近一次同步的船坞和装备库存，按关卡推荐阵容，显示装备从哪里调拨、哪些条件还没达到，也能把多支队伍一起存进 JSON。支持简体中文、English、日本語和日夜主题。当前只在 **Windows x64** 做过测试。

> [!WARNING]
> **账号同步有风险。** Harbor 是非官方工具。开始同步会重启游戏，并在本机临时记录所选 MuMu **整个实例**的流量，可能包含登录信息和其他应用通信。启停可能断线，异常退出可能留下敏感文件。分析通信可能违反所在区服条款，账号存在限制或封禁风险。项目不保证账号安全、数据完整或游戏兼容性。请先看[同步风险与免责声明](docs/SYNC_RISKS.md)。无法接受时请取消。

[下载 Windows 安装包](https://github.com/TKTYNB/AzurLane-Harbor/releases/latest) · [使用手册](docs/USER_GUIDE.md) · [功能与验证状态](docs/STATUS.md) · [维护指南](docs/MAINTENANCE.md) · [第三方项目与协议](THIRD_PARTY.md)

## 第一次使用

1. 在 Releases 的 Assets 下载文件名以 `win-x64-Setup.msi` 结尾的安装包。内含 Python，日常使用不需要安装 Git 或 Node.js。安装包没有数字签名，可用 PowerShell 的 `Get-FileHash -Algorithm SHA256 .\文件名.msi` 与同页 `.sha256` 文件核对。若系统阻止安装，先确认来源及本机安全策略。
2. 在开始菜单打开 **AzurLane Harbor**。界面优先使用 Chrome，另支持 Edge。服务默认仅监听 `127.0.0.1:18762`。首次选择自己的区服，点击**全量更新**。这一步联网构建公开资料，不会重启游戏或记录模拟器流量。
3. 需要船坞数据时，请先阅读[风险说明](docs/SYNC_RISKS.md)与[模拟器准备步骤](data/MUMU.md)。只使用本人有权操作的账号和实例。打开游戏，等资源下载结束，关闭无关应用。打开**同步账号**核对区服和实例，勾选本次确认后再点**开始同步**。90 秒包含游戏重启时间，标题画面出现后请立即手动点进母港。没有快照时，个人编队等功能暂不可用。
4. 在 **编队 → 双队 → 主线开荒** 选择目标关卡。首次预选普通 13-4，实际进度需自己选择。查看出击条件、攻略要点和装备调拨，确认后保存整套方案。按方案在游戏中手动配置，Harbor 不会替你出击。

安装版在 `%LOCALAPPDATA%\AzurLane-Harbor`。程序升级前请结束同步和资料更新，关闭窗口，等待旧服务空闲退出，再安装新版。**应用内更新只更新游戏资料**。源码版与安装版分开存放快照，同一浏览器和端口可能共用浏览器中的方案。切换版本、卸载或清理浏览器前先导出重要方案，另行保护本地档案。

## 能做什么

| 需求 | 从哪里开始 | 需要自己核对 |
| --- | --- | --- |
| 推主线普通或困难 | [自律开荒](data/CAMPAIGN_STRATEGY.md)按关卡调整防空、迎击、反潜、续航与前排承伤。适用关卡可带潜艇。 | [油耗](data/CAMPAIGN.md)按开荒最低水面接战数估算，不含潜艇。预检通过不能保证自律通关。 |
| 安排多个队伍 | [单队和双队](data/FLEET_MODES.md)、[活动困难](data/EVENT_RULES.md)、[大世界四队](data/SIREN.md)共用库存，支持导入、导出与撤销。 | 核对游戏内关卡、阵营与[跨队技能](data/CROSSFLEET.md)覆盖。 |
| 配装备和比较输出 | 默认按实际库存，勾选[理论配装](data/THEORY.md)可查缺件与[装备研发](data/GEAR_LAB.md)。 | [DPS](data/COMBAT.md)仅计算已支持的武器、属性和技能。 |
| 科研、经验和日常养成 | [科研目标](data/RESEARCH_PLAN.md)、[刷图估算](data/FARMING.md)、[指挥喵](data/CATS.md)、[后宅心情](data/DORM.md)和可选的 [AzurPilot](data/AZURPILOT.md) 配置预览。 | 写入外部配置前核对实例和改动。猫的去留建议需要本人确认。 |
| 补图鉴 | [舰船与装备来源](data/SOURCES.md)、[限时建造](data/BANNERS.md)、[每日建造](data/CONSTRUCTION.md)和[更新中心](data/UPDATES.md)。 | 社区数据可能延迟，活动、建造和掉落以本服为准。 |

## 测过什么

- **已初测**　日服有实际同步记录。三服公开资料各包含 64 个普通、56 个困难主线关卡。在一份日服船坞快照上，120 关的推荐阵容通过本地面板预检，其中 36 关推荐了常规潜艇队。
- **仍待验证**　未逐关实战验证自律。B 服和国际服同步、多账号识别、不同 Windows 与 MuMu 版本、安装升级和卸载都需要更多实测。其他操作系统没有测试。
- **未实现**　没有自动在游戏内编队、换装和出击，也没有立绘手动缩放。详见[功能状态与证据](docs/STATUS.md)和[开发清单](BACKLOG.md)。

## 从源码维护

```powershell
git clone https://github.com/TKTYNB/AzurLane-Harbor.git
cd AzurLane-Harbor
python -B tools/check.py
python -B tools/build_data.py JP
python -B tools/check.py --full
python -B server.py
```

推荐 Python 3.11+ 与 Node.js 18+。快速检查可离线运行。构建日服公开资料需要联网，已有资料时也可在界面按需更新。仓库不包含生成的游戏数据库、账号、抓包或游戏立绘。不要将快照和网络记录发到 Issues。

修改前先看[目录结构、测试与调试](docs/MAINTENANCE.md)。程序更新使用 Git 提交和版本标签，Windows 安装包按[发布流程](docs/RELEASE.md)生成。修改主线评分时请同时维护[策略依据](data/CAMPAIGN_STRATEGY.md)、[配装规则](data/CAMPAIGN_GEAR.md)和回归测试。

## 授权

Copyright © 2026 TKTYNB and contributors. Harbor 自有源码按 [GNU GPL 第 3 版](LICENSE)（`GPL-3.0-only`）发布，在适用法律允许的范围内不提供担保。游戏品牌、数据、立绘、图标和随安装包分发的运行时分别适用其权利和许可。请查阅[引用项目、授权范围和上游原文](THIRD_PARTY.md)，包括 Windows 运行时所带 Microsoft 可再分发代码的附加条件。Harbor 与游戏开发商、发行商及模拟器厂商没有官方关联。
