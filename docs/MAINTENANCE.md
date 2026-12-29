# Harbor 维护指南

所有命令都从仓库根目录运行，示例使用 Windows PowerShell。安装和使用请看 [README](../README.md)，当前覆盖范围请看[功能与验证状态](STATUS.md)。

[首次运行](#第一次从源码运行) · [目录职责](#目录与数据流) · [资料更新](#维护资料构建与更新) · [主线策略](#修改一条主线策略) · [新增玩法](#增加一项玩法) · [测试](#测试如何收录) · [排查故障](#常见故障) · [发布检查](#发布前检查)

## 第一次从源码运行

准备一个有写入权限的工作目录。建议使用 Python 3.11 或更高版本和 Node.js 18 或更高版本。Python 服务和构建器使用标准库，前端是浏览器直接加载的脚本。Node.js 用于离线测试，无需安装 npm 包。Python 测试用到了 `unittest.TestCase.enterContext`。

```powershell
python --version
node --version
python -B tools/check.py
python -B tools/build_data.py JP
python -B tools/check.py --full
python -B server.py
```

- 源码检查可在没有公开资料、没有账号和没有模拟器时运行。完整检查使用已构建的公开资料。不要把私人快照放入仓库来补测试数据。
- 第一次构建需要联网。也可以先运行 `python -B server.py`，在界面选定区服后执行「全量更新」。使用 `python -B tools/build_data.py JP CN EN` 可依次构建三服。各服独立校验和发布，后一个区服构建失败时，先前已完成的区服仍然可用。
- `Start Harbor.cmd` 优先使用本机默认安装位置的 Python 3.14 窗口启动器和 `Harbor.pyw`，找不到时回退到命令行的 `python`。排查启动失败时直接运行 `python -B server.py`，可看到错误信息。
- 公开资料构建、源码检查和算法测试均不需要启动模拟器。没有本地快照时进入首次使用引导。自有代码以 [GPL-3.0-only](../LICENSE) 授权，[第三方资料与素材](../THIRD_PARTY.md)按各自条款处理。

### 在本机检查服务

在一个终端运行 `python -B server.py --serve`，再从另一个终端用下面的命令检查。`--serve` 只省略自动打开窗口这一步，仍会启动正常服务。

```powershell
$base = 'http://127.0.0.1:18762'
Invoke-RestMethod -Uri "$base/api/health"
$maps = Invoke-RestMethod -Uri "$base/api/campaign" -Headers @{'X-Harbor-Profile' = 'new-JP'}
$maps | Select-Object region, versionName, checkedAt
$maps.stages | Group-Object hard | Select-Object Name, Count
```

`/api/health` 中的 `version` 是服务版本，`/api/campaign` 中的 `versionName` 是该服公开资料的版本。`new-JP` 是空白区服选择，换成 `new-CN` 或 `new-EN` 可核对另外两份表。当前基线每服普通 64 关、困难 56 关。游戏新增章节时一并复核这些数量。

只想预览时，可在单独的终端中运行下列命令。`HARBOR_TEST` 的非空值会禁止 POST 和远程版本检查，仍可读取该目录可见的本地资料。要演示空白状态，请使用不含私人数据的副本。

```powershell
$env:HARBOR_TEST = '1'
$env:HARBOR_PORT = '18763'
python -B server.py --serve
```

在浏览器中打开 `http://127.0.0.1:18763/`。用 Ctrl+C 停止前台服务后关闭该终端。浏览器按来源隔离存储，更换端口后看不到原端口保存的编队。默认服务在没有进行中的任务且约十分钟无请求后退出。

## 目录与数据流

| 位置 | 职责 | 修改时一起检查 |
| --- | --- | --- |
| `server.py`、`Harbor.pyw`、`Start Harbor.cmd` | 本机服务、窗口、静态文件白名单、接口和任务互斥 | `server_test.py`、前端 `api()`、新旧版本兼容 |
| `update_static.py`、`data/build_*.py`、`research_build.py` | 公开资料下载、解析、校验、分区发布 | `JOBS`、`PARTS`、`_plan()`、`_validate()` 和相关专项校验 |
| `profiles.py`、`static/profiles.js` | 选择档案、区服路径、旧档兼容、浏览器存储键 | [区服与账号](../data/PROFILES.md)、跨服导入及空档 |
| `mumu_discovery.py`、`mumu_local.py`、`sync.py` | 本地实例识别、确认后执行同步、结果提交 | [MuMu 支持范围](../data/MUMU.md)、选择冲突和失败回滚 |
| `sync_data.py`、`ships_jp.py`、`research.py` | 将已支持的养成记录整理为快照 | 资料版本、字段缺失、快照时间一致性 |
| `static/index.html`、`static/ui.js`、`static/strings.js`、`static/style.css` | 脚本顺序、会话与页面状态、弹窗、翻译、主题 | 服务白名单、三语显示、明暗主题及窄屏 |
| `static/engine.js`、`combat.js`、`planner.js`、`event_teams.js`、`fleet_mode.js` | 舰船候选、装具分配、输出估算、推荐及方案保存 | 同队限制、跨队库存、方案导入与撤销 |
| `static/campaign.js`、`static/campaign_view.js` | 章节威胁与推荐加分、关卡选择、支援和潜艇显示 | [主线数据](../data/CAMPAIGN.md)、[策略](../data/CAMPAIGN_STRATEGY.md)、[配装](../data/CAMPAIGN_GEAR.md) |
| `enemy_cache.py`、`data/build_enemies.py`、`data/build_enemy_weapons.py` | 按关卡解析敌舰、武器和波次，按区服与版本缓存 | [敌舰样本](../data/ENEMIES.md)、[武器资料](../data/ENEMY_WEAPONS.md)、`enemy_cache_test.py` |
| `static/campaign_run.js`、`static/incoming.js`、`static/heals.js` | 准备出战顺序和环境，生成双方射击、受击与治疗事件 | [伤害归因](../data/CONTRIBUTION.md)、敌人阶段、波次与目标面板 |
| `trials.py`、`BattleTrials.cs` | 在本机按固定种子运行多场随机推演 | [输入输出与假设](../data/TRIALS.md)、`tools/test_trials.py`、安装包内置程序 |
| `pilot_bridge.py`、`static/pilot*.js` | 可选的外部配置读取、差异预览及确认写入 | [AzurPilot 联动](../data/AZURPILOT.md)、并发冲突和白名单 |
| `tools/`、根目录 `*_test.*`、`data/test_*` | 维护命令、独立测试、资料验证 | 新增测试是否被检查入口收录 |

启动、构建和养成解析使用仓库内的模块。`ships_jp.py` 与 `research_build.py` 必须随源码保留，不依赖仓库上级目录中的 Python 脚本。`pilot_bridge.py` 是服务端模块，也要随源码保留。外部的 AzurPilot 安装可选。联动时优先读取 `HARBOR_AZURPILOT_DIR` 指定的插件目录，未指定时只在恰好找到一个匹配目录时自动选用。修改环境变量后重新启动 Harbor。程序不导入对方的代码。

**三类文件需要分开管理。**

1. **源码和人工资料**包括脚本、样式、文档及共用的 `data/economy.json`。后者维护预设、标签和评分参数，全量构建无法补回。修改评分时先查[省油规则](../data/ECONOMY.md)。
2. **公开构建产物**按 `update_static.OUTPUTS` 管理。日服直接写入 `data/`，国服和国际服写入 `data/regions/CN/`、`data/regions/EN/`。构建器可重新生成这些文件，修正应落在生成逻辑或人工来源中。
3. **私人数据**包括旧版 `account/`、新档 `profiles/`、浏览器中的编队、导出方案、同步临时文件和故障备份。它们不进入仓库、测试夹具或发布包。资料表 `data/research.json` 与档案中的同名快照用途不同。浏览器计划通过 `Profiles.key('harborPlans')` 分档保存，备份程序目录不能替代导出方案。

## 维护资料构建与更新

正常使用统一入口，避免在工作目录逐个运行 `data/build_*.py`。许多构建器直接向脚本所在目录写入，单独设置 `HARBOR_REGION` 后执行可能覆盖日服文件。`update_static.run()` 按所选区服准备独立临时目录，为子进程设置区服，并在校验后将选定文件逐一原子替换。不要同时运行命令行构建和界面更新。

| 目标 | 更新范围 | 关键依赖 |
| --- | --- | --- |
| 首次初始化或资料不全 | `update` | 按 `JOBS` 顺序构建，先生成字典、物品和图鉴，再生成依赖表 |
| 舰船、主线、科研 | `ships` | 保留装备部分和活动时段，补齐或重建 `campaign.json` |
| 装备与研发路线 | `equipment` | 按 `PARTS` 合并共享表，保持舰船和主线资料不变 |
| 活动海域及限油 | `events` | `build_events.py` 仅更新 `event_rules.json` 和 `fuel.json` 的关卡内容，需已有面板与油耗基础表 |
| 限时建造 | `banners` | `build_banners.py` 单独刷新本服 `banners.json` |

第一次生成需要可访问公开的 GitHub API、原始配置、相关 Wiki 等来源。部分构建器可复用本服旧索引，空目录没有这层回退。关卡信息取自对应服的公开配置，攻略权重、装备白名单和手工标注的技能需要另外维护。更多细节见[更新中心](../data/UPDATES.md)。

### 主线敌方资料按关卡单独更新

敌方缓存与常规 `update_static.OUTPUTS` 分开管理。以日服普通 15-4 为例，先确认 `data/campaign.json` 中存在关卡 1504，再在界面更新这关的敌方资料。前端通过带会话校验的 `GET /api/enemies/1504` 读取，通过 `POST /api/enemies/1504` 发起后台构建。缺少缓存或版本不符时读取接口返回空对象。国服、国际服使用各自的 `data/regions/<区服>/`。

1. `enemy_cache.campaign()` 从该服主线表读取 40 位提交号，先校验区服和关卡编号。主线表切换到新提交后，原缓存需要按需重建。
2. `refresh()` 只将 `enemy_cache.SCRIPTS` 中的构建器复制到临时目录。新增 Python 导入时记得补齐这张清单。子进程使用固定提交号，从 `build/enemy-samples/<区服>/<提交号>/` 复用公开 Lua 文本，缺失时才下载。更改构建规则后需要重新生成对应关卡。
3. 构建器输出临时的 `data/enemies.json`。服务校验结果、原文件状态和主线提交号后才替换正式的 `enemies_1504.json`。直接运行构建器写出的 `enemies.json` 可用于离线审阅，服务读取的是分关文件。失败时保留先前的分关文件，若版本已过期则不会继续展示。

以下测试在临时目录构造三服样本，经过实际构建子进程，检查跨服隔离、临时依赖、错误保留与并发修改。无需联网或生成正式关卡数据。

```powershell
python -B data/test_enemies.py
python -B data/test_enemy_weapons.py
python -B enemy_cache_test.py
```

### 运行和修改 C# 推演

Windows 源码版首次推演由 `trials.py` 调用 `%SystemRoot%\Microsoft.NET\Framework64\v4.0.30319\csc.exe`，引用 `System.Web.Extensions.dll`。源码哈希前 16 位决定 `build/trials/<哈希>/BattleTrials.exe` 的路径，修改源码后下次调用会重新编译。安装版直接使用 `runtime/BattleTrials.exe`，修改 C# 后要重新打包。不要把编译产物手动放进源码树的 `runtime/`，它会优先于源码版本被调用。

前端只向本机 `POST /api/trials` 发送本场所需数值。Python 使用标准输入输出传递 JSON，不把推演请求保存成文件。修改 [事件结构](../data/TRIALS.md) 时，同时检查前端、C# 字段和异常值处理。固定种子对比时排除耗时字段。模型测试只能核对实现和假设，不能代替游戏内实战验证。

```powershell
python -B tools/test_trials.py
node campaign_run_test.js
node incoming_test.js
node heals_test.js
```

首条命令将 C# 源码编译到临时目录，检查连续作战、治疗、胜负边界、固定种子和一万次合成单场耗时。非 Windows 环境会跳过该组。若服务返回 `busy`，先等待正在运行的推演。若返回 `engine`，检查编译器、运行时、可写目录和子进程是否超时。推演测试与同步账号互相独立。

## 修改一条主线策略

以“提高 15 章先锋防空舰的优先级”为例。先写明希望改变的场景，以及 13 章、16 章和其他玩法应保持的行为。

1. 在 `campaign_test.js` 构造相同等级和面板的两名候选，只有一名带防空角色标签。分别对比 15-4 和 13-4 的先锋中位加分，并覆盖单队与双队。先运行 `node campaign_test.js`，确认测试能指出预期差异。
2. 在 `static/campaign.js` 查看 `describe()`。15 章对应 `raid`，13 章对应 `command`。`bonus()` 中的 `aaScale` 同时影响航母、防空面板和防空专长。若需求仅涉及 15 章先锋专长，应在 `aaSpecialist()` 对应加分处限定 `profile.key === 'raid'` 与目标槽位，避免顺带改变航母排名。记录分值依据。
3. 在 `static/event_teams.js` 核对调用 `Campaign.bonus()` 的位置。推荐偏好应服从舰种限制、属性门槛、锁船与库存。若还要调整装备，检查 `static/engine.js` 的 `campaignRules()`、`campaignFit()`、`campaignOpening()` 和 `optimizeMany()`。独立调用引擎也有一份无界面回退逻辑。
4. 说明文案放在 `tactics`、`advice()` 或 `static/campaign_view.js`。同步修改三种语言、依据链接和 [CAMPAIGN_STRATEGY.md](../data/CAMPAIGN_STRATEGY.md)。游戏硬条件由 `data/build_campaign.py` 提取，策略分数不应写入关卡表。
5. 运行下列回归，确认目标关有变化、对照关保持原行为、跨队没有重复消耗同一件装备。若修改了关卡提取，还要从公开来源重建相关区服后验证。

```powershell
node campaign_test.js
node campaign_gear_test.js
node campaign_view_test.js
node event_teams_test.js
node fleet_mode_test.js
```

## 增加一项玩法

1. **先明确输入和输出。** 列出必需公开字段、可选字段、玩家已持有数据、缺资料时的显示和保存格式。现有表能提供的内容直接复用。首次测试用最小合成船坞和仓库，包含库存不足、重复舰船和旧方案。
2. **需要新公开表时先打通构建。** 在 `data/` 新增构建器，通过 `build_region.REGION` 选择区服。记录来源、版本与检查时间，将下载内容按文本或 JSON 解析。向 `update_static.JOBS` 注册产物，在 `_plan()` 中核对临时目录是否包含所有导入模块，补充校验和更新范围。只有缺失会阻止整个区服运行的基础表才考虑加入 `profiles.PUBLIC_CORE`。
3. **接入接口与页面。** 在 `server.py` 的 `files` 中登记公开表，在静态白名单加入新增脚本和样式。同步修改 `static/index.html`，保证依赖先加载，`ui.js` 最后加载。通过 `ui.js` 的 `api()`、`load()` 引入资料，缺失可选表时只禁用对应入口。新页面或弹窗复用既有事件分派、`tr()` 和 `esc()`。保持本机地址限制、请求来源校验和现有写入确认。
4. **保存与隔离。** 若新增编队模式，检查 `static/fleet_mode.js` 的规范化、序列化、切换和导入逻辑。使用 `Profiles.key()` 隔离每个档案的偏好。关卡引用同时保存区服和关卡 ID，跨服或过期时要求重选。新增功能可以先做只读预览，确认后再保存。
5. **补测试与说明。** 在根目录新增 `*_test.js` 或 `*_test.py`，覆盖无账号、旧数据、跨区、未知字段、空候选、库存紧张和取消操作。写一份 `data/` 下的专题文档，说明数据来源、估算边界和例外。

## 测试如何收录

| 命令 | 用途 |
| --- | --- |
| `python -B tools/check.py` | 先编译检查 Python 源码，调用 `node --check` 检查脚本语法，再执行 `QUICK` 中的独立用例。新测试若无需游戏资料，可在此登记文件或具体测试方法。 |
| `python -B tools/check.py --full` | 要求日服的 `update_static.OUTPUTS` 齐全。自动查找文件名以 `test_` 开头或以 `_test` 结尾的公开测试，排除 `LOCAL` 中的私人用例。 |

留意输出中的 `SKIP`。只生成日服资料时，主线和活动测试会跳过缺少资料的其他区服。涉及多服兼容的改动应先生成三服资料，再执行完整检查。

`source_files()` 只扫描仓库根目录、`static/`、`data/` 和 `tools/` 的直接子文件。移动到更深的子目录时应更新扫描范围并核对输出的测试清单。需要私人快照的旧用例与公开回归分开，公共 CI 不使用 `--local`。新增测试尽量用合成数据复现问题。

## 常见故障

| 现象 | 排查方式 |
| --- | --- |
| 双击后窗口一闪而过 | 在仓库根目录运行 `python -B server.py`，检查解释器版本、当前目录和缺少的模块。不要直接打开 `static/index.html`。 |
| 修改服务代码后仍看到旧版本 | 查询 `/api/health`。同端口已有 Harbor 时启动器会复用旧服务。停止自己启动的前台进程或等待空闲退出，重新启动并刷新页面。 |
| 新增 JS、CSS 或接口返回 404 | 同时检查文件路径、`server.py` 白名单与 `index.html` 引用。资料接口还需确认所选服文件存在，每个区服单独构建。 |
| 请求返回 403 或 409 | 使用服务显示的回环地址和端口，刷新页面重新取得会话。检查是否开启 `HARBOR_TEST`。遇到 409 先检查任务占用，外部配置写入冲突则重新读取差异再确认。 |
| 构建报下载失败、找不到旧索引、表长或映射异常 | 记录区服、失败脚本及最后一行错误。检查来源可达性、限流和表结构变化。在空白副本复现，核对地区版本及字段后修正解析器，保留校验。 |
| 替换失败或提示 `Restore from` | 关闭占用文件的程序，保留提示指定的恢复目录。核对原区服和该次受影响的文件，备份现状后再恢复。不要把临时目录作为发布内容。 |
| 有资料但没有舰船或旧编队 | 先区分公开图鉴与账号快照，再核对所选账号、浏览器和端口。不要用别人的快照填充空档。同步故障见 [MuMu](../data/MUMU.md)。 |

## 发布前检查

Windows MSI、校验值与 Git 标签的操作顺序见[发布流程](RELEASE.md)。同步说明有改动时必须同步复核[风险与免责声明](SYNC_RISKS.md)和按钮确认行为。

- 在干净的源码副本中先执行 `python -B tools/check.py`，再构建公开资料并运行 `python -B tools/check.py --full`。把未覆盖的区服和跳过的项目记入发布记录。用自建测试数据验证老方案导入、三语、明暗主题、窄屏布局和取消保存。
- 更新 `server.py` 的 `VERSION`。核对 `static/ui.js` 的标题、旧服务兼容判断及升级提示，同时更新 README、[验证状态](STATUS.md)和受影响的专题说明。游戏资料版本与软件版本分别记录。
- 审阅 `git status --short`、`git diff --cached --stat` 和 `git diff --cached --check`。核对实际归档清单，确保包含构建脚本、`data/economy.json`、许可与第三方声明。排除本地档案、浏览器导出、抓包、日志、临时更新目录与按仓库约定可重建的资料。
- 从源码归档另解压一份，重复空目录初始化与健康检查。若同时发布 Windows 安装包，注意 `tools/windows_setup.py` 从 Git 暂存区读取项目文件和服务版本，核对归档与安装包是否来自同一版本。公开资料构建通过只能证明该服表可用，客户端实机兼容性应单独标注。
