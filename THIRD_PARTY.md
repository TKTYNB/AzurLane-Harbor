# 第三方项目、资料与许可

Harbor 是《碧蓝航线 / アズールレーン / Azur Lane》的非官方社区工具。Harbor 自有源码按 [GNU GPL 第 3 版](LICENSE) 发布，SPDX 标识为 [GPL-3.0-only](https://spdx.org/licenses/GPL-3.0-only.html)。第三方代码、资料、商标和美术作品各自保留原有权利及许可。本文中的“未确认”表示在所查上游未找到可据以重新分发相关内容的明确授权。

本清单分别说明源码版和 Windows x64 安装版的内容。链接到特定提交是为了便于核对许可。在线资料更新可能会读取更新的修订版。

## 随源码发布

| 文件 | 来源与使用方式 | 许可及声明 |
| --- | --- | --- |
| [static/icons.js](static/icons.js) | 将 [Lucide](https://github.com/lucide-icons/lucide) 的部分 SVG 图标路径内嵌为本地字形。文件也含独立的 `Paw` 路径。 | Lucide Icons and Contributors，ISC。Lucide 列出的 [Feather](https://github.com/feathericons/feather) 衍生图标另适用 Cole Bemis 的 MIT 条款。见 [Lucide 原始 LICENSE](https://github.com/lucide-icons/lucide/blob/2be8263e72a5ec3b8ca07b4b64ed5385a5a545b5/LICENSE) 与 [Feather LICENSE](https://github.com/feathericons/feather/blob/3dc050d97405062eba78aa57115c0a15c63abdaa/LICENSE)。分发图标时请保留完整的 [static/lucide-license.txt](static/lucide-license.txt)，包括两套版权、许可及免责文字。 |
| [static/logo.svg](static/logo.svg)、[日景](static/harbor-day.png)、[夜景](static/harbor-night.png) | 项目自制帆船标识，日夜港湾背景由 OpenAI 图像生成工具创作。见[图源说明](data/SOURCES.md)。 | 项目随附的界面资源。游戏舰船立绘、头像和游戏内装备图标另见下文。 |

Harbor 的 Python 程序和构建脚本使用标准库及仓库内模块。网页直接运行本地 JavaScript 与 CSS。图标已内嵌，前端无须从 CDN 加载 Lucide 程序。[主线随机推演引擎](BattleTrials.cs)和[本机调用程序](trials.py)由 Harbor 编写，按项目的 GPL-3.0-only 发布。系统提供的 .NET Framework 见下文。

## Windows x64 安装版

从 v3.3.0 起，安装包包含由上述 C# 源码编译的 `runtime/BattleTrials.exe`。可从同版本 Git 标签取得对应源码，构建入口见 [tools/windows_setup.py](tools/windows_setup.py)。安装包不附带 .NET Framework、其程序集或 C# 编译器。

MSI 另附 Python Software Foundation 发布的 [CPython 3.14.11](https://www.python.org/downloads/release/python-31411/) [Windows amd64 嵌入式发行包](https://www.python.org/ftp/python/3.14.11/python-3.14.11-embed-amd64.zip)，安装至 `runtime/`。Harbor 仅在 `runtime/python314._pth` 末尾添加一行 `..`，让解释器能加载上一级目录的项目模块。解释器、标准库和随包动态库均沿用原版。

**许可文件随安装版保留。** `runtime/LICENSE.txt` 包含 PSF License Version 2、历史许可和 Windows 构建附加条款。该文件还包含 bzip2、libffi、Zstandard、OpenSSL 3 的 Apache-2.0 及 Tcl/Tk 声明。可对照 CPython 的 [Windows 许可合并清单](https://github.com/python/cpython/blob/v3.14.11/PCbuild/regen.targets)、[依赖版本](https://github.com/python/cpython/blob/v3.14.11/PCbuild/get_externals.bat)、[OpenSSL 原文](https://github.com/python/cpython-bin-deps/blob/openssl-bin-3.5.10/amd64/LICENSE.txt)及 [libffi 原文](https://github.com/python/cpython-bin-deps/blob/libffi-3.4.4/LICENSE)。

**Microsoft Distributable Code** 包括随附的 `vcruntime140.dll`、`vcruntime140_1.dll` 以及链接到相关二进制文件的 Microsoft 代码。使用或再次分发这部分代码时，请遵守 `runtime/LICENSE.txt` 中的 [Additional Conditions for this Windows binary build](https://github.com/python/cpython/blob/v3.14.11/PC/crtlicense.txt)，并向后续分发者和最终用户传递相应条件。它们只适用于 Microsoft 可再分发代码。Harbor 的 GPL 授权范围不包含这些代码。

补充声明随源码和 MSI 放在 `docs/runtime-licenses/`。CPython 官方汇编覆盖多个平台，收录一项许可并不代表本 Windows 构建启用了该组件。

| 随包保留的声明 | 上游原文与范围 |
| --- | --- |
| [CPython 官方许可汇编](docs/runtime-licenses/CPython-3.14.11-licenses.rst) | [CPython v3.14.11 Doc/license.rst](https://github.com/python/cpython/blob/v3.14.11/Doc/license.rst)，含标准库、mimalloc、Unicode 数据及其他组件声明。另有[在线阅读版](https://docs.python.org/3.14/license.html)。 |
| [Expat](docs/runtime-licenses/expat-2.11.0.txt) · [HACL*](docs/runtime-licenses/HACL-MIT.txt) | [CPython 的 Expat COPYING](https://github.com/python/cpython/blob/v3.14.11/Modules/expat/COPYING) 和 [CPython 收录的 HACL* 源文件许可头](https://github.com/python/cpython/blob/v3.14.11/Modules/_hacl/Hacl_Hash_SHA2.h#L1-L23)，均为 MIT 条款。 |
| [libmpdec](docs/runtime-licenses/libmpdec-4.0.0.txt) · [zlib-ng](docs/runtime-licenses/zlib-ng-2.2.5.txt) · [liblzma](docs/runtime-licenses/liblzma-5.2.5.txt) | Python Windows 构建使用的 [mpdecimal 4.0.0](https://github.com/python/cpython-source-deps/blob/mpdecimal-4.0.0/COPYRIGHT.txt)、[zlib-ng 2.2.5](https://github.com/python/cpython-source-deps/blob/zlib-ng-2.2.5/LICENSE.md) 和 [XZ Utils 5.2.5](https://github.com/python/cpython-source-deps/blob/xz-5.2.5/COPYING)。XZ 声明中此处对应 liblzma 库。 |
| [LibTomMath](docs/runtime-licenses/libtommath.txt) · [Tomli](docs/runtime-licenses/tomli.txt) | [Tcl 9.0.5 的 LibTomMath 声明](https://github.com/tcltk/tcl/blob/core-9-0-5/libtommath/LICENSE)对应 `libtommath.dll`。[Tomli 的 MIT 原文](https://github.com/hukkin/tomli/blob/2.0.1/LICENSE)补充 [tomllib 的署名](https://github.com/python/cpython/blob/v3.14.11/Lib/tomllib/__init__.py#L1-L3)。 |

SQLite 核心的公有领域声明见 [SQLite 官方说明](https://sqlite.org/copyright.html)。安装版不附带 CPython 源码仓库或 Windows 构建工具。

## 构建和查询时访问的资料

两个版本都提供本地构建脚本。可重新生成的图鉴、译名、装备、关卡、科研等数据库不随包分发。程序、测试和 `data/economy.json` 保留用于匹配的 ID、名称、规则参数及手工整理的[省油样例](data/ECONOMY.md)。重新发布生成的数据前，请按具体来源另行核对许可。

| 来源 | Harbor 的用途 | 授权情况 |
| --- | --- | --- |
| [AzurLaneTools/AzurLaneLuaScripts](https://github.com/AzurLaneTools/AzurLaneLuaScripts) | `data/build_*.py`、`research_build.py` 按区服读取公开表，提取本地查询数据。舰种、装备、技能、战斗和任务规则以及同步字段的依据也来自这些资料。通过 GitHub API 查询修订号，按文本解析 Lua，不运行下载的脚本。 | [仓库及 README](https://github.com/AzurLaneTools/AzurLaneLuaScripts/tree/e62622e5ca176bdc96be806fc3c02224c26c61a2) 说明来源为游戏提取脚本。所查根目录未见 LICENSE，数据及脚本的再分发许可未确认。 |
| [AzurLaneTools/AzurLaneData](https://github.com/AzurLaneTools/AzurLaneData) | `data/build_dict.py --legacy` 的旧格式 JSON 数据源，也是同步字段的参考。 | [仓库及 README](https://github.com/AzurLaneTools/AzurLaneData/tree/4cca5c2437007b62d30a6235fcfc0c0203231378) 说明来源为游戏提取数据。所查根目录未见 LICENSE，再分发许可未确认。 |
| [碧蓝海事局 BWiki](https://wiki.biligame.com/blhx/)及各条目贡献者 | 从[舰娘数据](https://wiki.biligame.com/blhx/模块:舰娘数据)、[装备数据](https://wiki.biligame.com/blhx/模块:装备数据)和[装备研发](https://wiki.biligame.com/blhx/装备研发)匹配页面、T 级与图标地址。查看装备详情时，本地服务按需查询原条目并整理获取途径。 | [站点声明](https://wiki.biligame.com/blhx/碧蓝航线WIKI免责声明)列明 [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) 并提示个别文章有单独限制。使用受该协议覆盖的内容时需保留署名与来源、注明改动、按相同方式共享。图片、游戏素材及另有署名的内容需单独核对。 |
| [日服攻略 Wiki](https://azurlane.wikiru.jp/)及页面贡献者 | `data/build_sources.py` 等读取[建造时间](https://azurlane.wikiru.jp/?建造時間早見表)、[掉落](https://azurlane.wikiru.jp/?ドロップ一覧)、[活动](https://azurlane.wikiru.jp/?イベント一覧)与单舰入手信息，整理为检索字段及来源链接。 | 未确认允许批量转载的统一许可。原条目及个别补充记录见[来源说明](data/SOURCES.md)。 |

### 主线推演与伤害计算的资料来源

v3.3.0 沿用上表的 AzurLaneTools/AzurLaneLuaScripts，按本服关卡表的修订号读取敌方资料。以下日服链接固定到一个可复查的版本。上游游戏脚本与生成的敌舰表不随源码或安装包分发。上表所列的授权限制同样适用。

- [敌舰样本](data/ENEMIES.md)从[关卡表](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/sharecfgdata/chapter_template.lua)追到[战斗脚本](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/gamecfg/dungeon/154015.lua)，结合敌舰属性提取波次与标记目标。[敌方武器资料](data/ENEMY_WEAPONS.md)还使用武器、弹幕、弹体和飞机配置。首次载入本关时联网获取，按版本缓存在本机。
- [武器 DPS](data/COMBAT.md)、[rDPS 与时间轴](data/CONTRIBUTION.md)、[承伤与治疗](data/INCOMING.md)依据[战斗公式](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/mod/battle/data/battleformulas.lua)、[战斗属性](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/mod/battle/data/battleattr.lua)及逐项列出的技能、增益配置。Harbor 自行设定[整队权重](data/SQUAD.md)、辅助增伤的分摊方式和[随机推演](data/TRIALS.md)中的走位、接触与目标选择假设。

## 浏览器按需加载的远程图片

下列资源在需要显示时由浏览器请求。`data/build_catalog.py` 还会查阅公开图片目录。源码保留 URL 和必要的文件名映射，未打包下列图片。远程请求会让对应站点接收到请求地址、IP 等常规网络信息。

| 来源 | 内容 | 权利说明 |
| --- | --- | --- |
| [iujab/azurlane-images](https://github.com/iujab/azurlane-images) | 舰船头像、立绘和部分人物图层。 | 上游[权利声明](https://github.com/iujab/azurlane-images/blob/880042506084439dff37a67194a75e099da362c3/README.md#rights-and-license)注明非官方、非商业、粉丝用途，并声明画作权利属于 Manjuu、Yongshi、Yostar 等权利人。未确认一般性再分发授权。 |
| [xyz-alpha/AzurLaneFleet](https://github.com/xyz-alpha/AzurLaneFleet) 与 [twocanoftuna/AzurLaneFleet](https://github.com/twocanoftuna/AzurLaneFleet) | 通过两者的 GitHub Pages 获取装备、特殊兵装等图标，分别用作主图源和备用图源。 | 两个工程分别有 [xyz-alpha 的 MIT LICENSE](https://github.com/xyz-alpha/AzurLaneFleet/blob/ae8fe63be2437e3bfa13e12d74a1d7bf2d575b8f/LICENSE) 和 [TwoCanOfTuna 的 MIT LICENSE](https://github.com/twocanoftuna/AzurLaneFleet/blob/4add01b45308b7d081f95c21c71496e83ac133a8/LICENSE)。未确认 MIT 授权覆盖第三方游戏美术。 |
| [BWiki 图片服务](https://wiki.biligame.com/blhx/装备研发) | `patchwiki.biligame.com` 上的研发材料、部分装备图标和立绘补图，见[立绘修正](data/DOCK_PLUS.md)及[研发配方](data/GEAR_LAB.md)。 | 按各页面与原图的权利声明核对，未确认统一图片再分发授权。 |
| [电视动画《アズールレーン》明石角色页](https://azurlane-anime.jp/character/29.html) | `static/banners.js` 在卡池名单已齐时引用该页的明石配图。 | 页面署名 © Manjuu Co.,Ltd., Yongshi Co.,Ltd. & Yostar, Inc.／アニメ「アズールレーン」製作委員会。图片再分发授权未确认。 |

游戏名称、角色、美术、文本及联动内容归各自权利人所有。可查阅[日服官方二次创作指引](https://www.azurlane.jp/guide)，其适用地区和用途有限，其他地区及第三方联动内容需单独核对。

## 外部工具和可选联动

下表说明使用者另行安装或构建时调用的工具。Windows 版附带的 Python 运行时见上节。Harbor 源码包不附带这些工具的可执行文件、安装包、第三方工程源码或用户配置。

| 工具 | 使用方式与许可来源 |
| --- | --- |
| [Python / CPython](https://github.com/python/cpython) | 本地服务、构建与部分测试使用 Python。解释器及标准库见 [Python 许可说明](https://docs.python.org/3/license.html) 与 [CPython LICENSE](https://github.com/python/cpython/blob/main/LICENSE)，其中包含 PSF 以及部分组件的独立条款。 |
| [Node.js](https://github.com/nodejs/node) | 用于本地 JavaScript 测试。Node.js 自身采用 MIT 条款，所含组件的各自声明见[原始 LICENSE](https://github.com/nodejs/node/blob/main/LICENSE)。 |
| [Microsoft .NET Framework](https://learn.microsoft.com/en-us/dotnet/framework/install/) | 主线随机推演调用 Windows 本机的 .NET Framework，包括 `System.Web.Extensions.dll` 的 [JavaScriptSerializer](https://learn.microsoft.com/en-us/dotnet/api/system.web.script.serialization.javascriptserializer?view=netframework-4.8)。源码版首次推演和 MSI 构建时使用本机 `csc.exe`。运行时与编译器适用所安装产品的 Microsoft 许可条款，可在[微软许可条款页](https://www.microsoft.com/en-us/useterms)按产品查询。 |
| [Git](https://git-scm.com/) 和 [WiX Toolset 3.14.1](https://github.com/wixtoolset/wix3/releases/tag/wix3141rtm) | `tools/windows_setup.py` 从 Git 索引导出文件，用 `candle.exe` 和 `light.exe` 生成标准 MSI。Git 见 [COPYING](https://github.com/git/git/blob/master/COPYING)，WiX 3.14.1 见 [MS-RL 原文](https://github.com/wixtoolset/wix3/blob/wix3141rtm/LICENSE.TXT)。安装包不内嵌 Burn、WiX 扩展、WiX 构建工具或 Git。 |
| [Google Chrome](https://www.google.com/chrome/) 与 [Microsoft Edge](https://www.microsoft.com/edge) | 桌面入口借助本机浏览器打开本地界面。浏览器及系统字体由现有安装提供，适用对应产品条款。 |
| [网易 MuMu 模拟器](https://www.mumuplayer.com/) 与 [Android Debug Bridge](https://developer.android.com/tools/adb) | 同步时调用本机安装提供的管理器、`adb.exe` 和配套虚拟机管理工具。见[开发者手册](https://www.mumuplayer.com/help/win/developers-essentials-manual.html)与[实例识别说明](data/MUMU.md)。AOSP 的 [ADB NOTICE](https://android.googlesource.com/platform/packages/modules/adb/+/refs/heads/main/NOTICE) 列有 Apache-2.0。MuMu 所附具体版本及其他管理工具的再分发许可未确认。 |
| [wess09/AzurPilot](https://github.com/wess09/AzurPilot) | 可选本机互操作。`pilot_bridge.py` 识别现有配置字段及锁定约定，`static/pilot_export.js` 生成兼容的船坞清单。Harbor 不导入或启动 AzurPilot。所核对版本为 [d98f4cf](https://github.com/wess09/AzurPilot/tree/d98f4cf7035a4b6d0460e82a0ff66a550c91b824)，上游采用 [GPL 第 3 版](https://github.com/wess09/AzurPilot/blob/d98f4cf7035a4b6d0460e82a0ff66a550c91b824/LICENSE)，另有[依赖许可目录](https://github.com/wess09/AzurPilot/tree/d98f4cf7035a4b6d0460e82a0ff66a550c91b824/licenses)。详见[联动说明](data/AZURPILOT.md)。 |

## 公告、攻略及外部链接

下列资料用于核对规则、编写推荐或提供原文入口。Harbor 的评分和选择权重由项目自行设定。未确认相关公告、攻略全文或配图有统一的转载许可。

- **官方资讯**包括[日服公告](https://azurlane.jp/news/)、[国服官网](https://game.bilibili.com/blhx/)、[国际服公告](https://azurlane.yo-star.com/news/)和 [Google Play](https://play.google.com/) 的客户端信息。区服差异、活动时间和卡池依据见[区服说明](data/PROFILES.md)与[限时建造](data/BANNERS.md)。
- **查阅与检索**使用上文所列 BWiki、日服攻略 Wiki 以及[英文 Azur Lane Wiki](https://azurlane.koumakan.jp/)。特定掉落另参考 [WikiWiki 海域攻略](https://wikiwiki.jp/onjazurlane/海域攻略)和 [Ameba 玩家记录](https://ameblo.jp/hitasurarakushite/entry-12811056618.html)。
- **战斗、组队与周回**参考 [ロイヤルおじさん](https://pasokau.com/)、[GameWith](https://gamewith.jp/azurlane/)、[エンリコ神父](https://note.com/enrico_pucci)、[jpneet](https://jpneet.com/game/azur-ep10/)、[ino-ino](https://www.inoino-subcal.com/entry/2018/04/20/070000) 和 [miyabby](https://www.miyabby.com/leveling-method/)。逐条来源见[主线攻略](data/CAMPAIGN_STRATEGY.md)、[开荒配装](data/CAMPAIGN_GEAR.md)、[省油样例](data/ECONOMY.md)、[带练](data/FARMING.md)、[大世界](data/SIREN.md)和[跨队支援](data/CROSSFLEET.md)。

发布源码或制作衍生包时，请保留项目的 [LICENSE](LICENSE)、本清单和 [Lucide 声明](static/lucide-license.txt)。分发嵌入式运行时还需保留 `runtime/LICENSE.txt` 和 `docs/runtime-licenses/`。请勿将个人账号快照、网络记录、浏览器档案、本机工具设置、下载缓存或未核实授权的游戏资源一同打包。
