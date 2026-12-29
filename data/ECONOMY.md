# 日服编队油耗与周回示例

## 如何读数

编队油耗按舰船当前等级和实际模板计算。默认显示完成一次水面战斗的基础消耗。未进入周回模式、未确认关卡或关卡没有油耗上限时，请将上限留空。

在「周回油耗估算」中，道中和 Boss 可以分别选择本地方案中的具体队伍。双队和活动困难方案默认一队道中、二队 Boss。开启一队全清后，两类战斗都使用第一队的基础油耗，各自套用对应上限，第二队只提供支援。手动选择的队伍在切换关卡后保留。大世界四队可以分别选来模拟普通海域，结果不代表大型作战消耗。执行 `node planner_oil_test.js` 可用模拟船坞复验。

开启周回模式后，按这一战的敌人类型选择道中或 Boss 上限。若舰队基础值已经低于上限，增加舰船仍会增加耗油，直到达到上限。想带练时，可以先看现有编队和上限相差多少，再决定添加几艘船。[日服公告对上限的说明](https://www.azurlane.jp/news/589)与[日服 Chapter.GetLimitOilCost](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/model/vo/chapter.lua#L1002-L1010)给出了这一规则和节点分类。

**单场示例**　满破 Lv.125 突击者和卡辛分别为 9 和 7，合计 16。设置道中上限 35 后仍为 16。若换成一支基础值 56 的舰队，在相同条件下为 35。

**整图示例**　2026 年 12 月日服《致我的主角》D3 的入场费为 10，常规最短路线为 6 场道中和 1 场 Boss。若每战都达到周回上限，则共耗油 `10 + 6 × 35 + 47 = 267`。普通 12-4 的同类示例为 `10 + 6 × 42 + 55 = 317`。实际路线、不同舰队出战、额外战斗、退场、潜艇支援和道具倍率都会影响总量。单场接口不计这些项目，也不预测胜率。

## 活动关卡与练级图

数据来自[日服 chapter_template](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/sharecfgdata/chapter_template.lua)的 `use_oil_limit`、`oil` 与 `boss_refresh`。第一、第二项分别对应道中和中枢战，第三项属于潜艇，此处不使用。日服客户端按 `loopFlag == 1` 判断周回模式。

| 关卡 | 配置 ID | 道中 | Boss | 最少战数 | 每战均达到上限时的全程油耗 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 《致我的主角》D1 | 2080024 | 29 | 39 | 6 | 194 |
| D2 | 2080025 | 32 | 43 | 7 | 245 |
| D3 | 2080026 | 35 | 47 | 7 | 267 |
| 主线普通 12-4 | 1204 | 42 | 55 | 7 | 317 |

活动记录取自[日服公告 777](https://www.azurlane.jp/news/777)对应的《私の主人公へ》。[活动攻略](https://pasokau.com/event_20261216)说明 D 图可利用周回上限满编练级，[日服 Wiki 关卡表](https://azurlane.wikiru.jp/?イベント555_私の主人公へ)列出周回总量。这里的 D1、D2、D3 仅代表该期活动，同名新关卡请核对游戏内数值。收录样例不代表当前仍可进入。主线样例覆盖第九至十三章普通难度，另见[第十二章](https://azurlane.wikiru.jp/?第十二章)。

## 阵容适用条件

以下为日服玩家和攻略作者发表过的组合。阵容只列出特定任务所需的舰船，跨队支援、装备、指挥喵、舰队科技和其他出击要求需另行核对。历史实例沿用当时的关卡名。

| 例子 | 适用情形与调整 | 依据 |
| --- | --- | --- |
| 高练度突击者、卡辛 | 《共鸣的Passion》μSP 无上限，卡辛优先生存设备。打不稳时另设 Boss 队。 | [ロイヤルおじさん的 SP 攻略](https://pasokau.com/event-kyoumeinopaxtusyon) |
| 零破突击者、唐斯 | 同一活动的 SP3。SP4 需要更强支援，可再加零破卡辛。零破等级变化也会影响轻航的油耗。 | [同文周回效率部分](https://pasokau.com/event-kyoumeinopaxtusyon) |
| 独角兽、抚顺改或鞍山改 | 普通 T 图使用抚顺改，困难道中另有鞍山改实例。导驱需处于前卫模式。部分困难关需增加舰船满足出击要求。 | [エンリコ神父的活动周回记录](https://note.com/enrico_pucci/n/nf832374987d6) |
| 零破弗莱彻队 | 早期主线道中。弗莱彻带两艘同级普通驱逐，主力从突击者和博格中选择。仅沿用组队思路，油耗按当前模板计算。 | [GameWith 的弗莱彻队搭配](https://gamewith.jp/azurlane/article/show/77343) |
| 零破科本斯、抚顺改 | 日服九周年 D3 旧例，使用强化防空炮。不同期活动的舰种、等级和属性门槛可能不同。 | [九周年低耗实测](https://note.com/enrico_pucci/n/n9496d4f29a63) |
| 独角兽改、柴郡 | 普通 12-4 的带练核心。其余四格补练级舰，原例带赤城和加贺。若弹尽后 Boss 过慢，可拆分出战舰队。 | [12-4 练级记录](https://note.com/enrico_pucci/n/n5be7d1cb2aef) |

## 本地计算依据

1. [Ship 初始化](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/model/vo/ship.lua#L325)读取实际 `template_id`。按该 ID 查询[舰船模板](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/sharecfgdata/ship_data_template.lua)，按等级查询[油耗系数](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/sharecfg/ship_level.lua)。[等级配置读取](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/model/vo/ship.lua#L1511-L1525)中的特殊稀有度处理只改变经验字段。
2. [Ship 战斗消耗](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/model/vo/ship.lua#L1683-L1697)为 `oil_at_start + floor(oil_at_end × fight_oil_ratio / 10000)`。先逐舰向下取整，再按 [Fleet.GetCostSum](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/model/vo/fleet.lua#L566-L609)求和。开启适用上限时才取单场合计与对应上限中的较小值。
3. 零破卡辛 101031 在 Lv.70 时为 1，满破 101034 在 Lv.125 时为 7。当前图鉴 47 个科研舰组各自不同星级的两项油耗参数一致。改造可能切换到其他模板，例如独角兽满破 206034 与改造后 206134 在 Lv.125 均为 11。脚本不按星级、科研开发等级或改造标记加减油耗。
4. [日服舰种划分](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/model/const/shiptype.lua)中的潜艇、潜母和水下帆船不进入水面表。NPC、缺模板、缺等级、分组冲突或超过数据表等级范围时返回未知。

## 更新与数据接口

在 Harbor 目录运行 `python -B data/build_fuel.py`。更新图鉴后再运行一次。脚本只读取本地公开图鉴和公开日服文本表，校验后整体替换 `fuel.json`。脚本自动匹配近期的活动海域和周回油耗上限。阵容文件 `economy.json` 由人工维护。

- `HarborFuel.init(fuelJson, dock)` 接受舰船数组或含 `ships` 的对象。`HarborFuel.ship(shipOrSlot)` 接收实际舰船或已关联本地舰船 ID 的槽位，返回单场基础消耗或 `null`。
- `HarborFuel.fleet(slots, cap)` 返回 `base`、`cost`、`known`、`missing`、`count`、`cap`。不传上限时使用完整基础消耗。空队或存在未知成员时前两项为 `null`，已知成员的小计单列在 `known`。
- `fuel.json.stages` 的 `mob` 和 `boss` 为单场上限，`entry` 为单次入场费，`battles` 为最少交战数，含最后一场中枢战。
- `economy.json.presets` 按主力三格、前卫三格排列。每格为可选的日服舰船分组 ID 数组。`zeroBreak` 和 `retrofit` 仅约束实际选入的候选舰。三语字段依次为中文、英文、日文。

## 日服活动海域的时间范围

生成时从[日服活动配置](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/sharecfg/activity_template.lua)选取[类型 12](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/model/const/activityconst.lua#L20)中有明确起止时刻的 `timer`。只接收配置窗口内和未来 30 天内开启的活动。活动的 `config_data` 须列出关卡 ID，且[日服关卡配置](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/sharecfgdata/chapter_template.lua)中 `act_id` 须反向匹配。未提供道中和中枢两项正数上限的关卡不收录。[已停止或需个人激活的活动](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/model/vo/activity.lua#L1157-L1173)无法仅据公开数据判断开放状态。

每个活动项提供数字 `id`、`act_id`、关卡编号 `stage`、日文关卡名 `name_jp`。起止时刻 `start`、`end` 均采用含 +09:00 的 ISO 8601。生成时 `status` 为 `active`（含开始，不含结束）、`upcoming`（即将开始）或 `example`（固定历史样例）。离线跨期使用应对照当前时间和公告。更新后的实时记录优先使用当期配置，同一关卡 ID 不重复列出。固定样例只保留 [JP 9.3.535 的 D1 至 D3](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/sharecfgdata/chapter_template.lua)。

活动 51212 的[配置窗口](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/sharecfg/activity_template.lua)为 2026-12-16 00:00 至 2027-01-07 16:00 JST。[日服公告](https://azurlane.jp/news/777)规定实际开放期为 12 月 16 日维护后至 1 月 7 日维护前。游戏内还需满足关卡条件并开启周回模式。
