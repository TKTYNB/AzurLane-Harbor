# 主线普通与困难关卡

`/api/campaign` 返回当前档案所在区服的主线资料。日服使用 `data/campaign.json`，国服和国际服分别使用 `data/regions/CN/campaign.json` 和 `data/regions/EN/campaign.json`。缺文件时返回 404，避免用其他区服的条件代替。选择「更新舰船」或「全量更新」可生成当前区服的关卡表。独立更新活动、卡池或装备会保留此表。

本次核对的 [日服 9.3.535](https://github.com/AzurLaneTools/AzurLaneLuaScripts/tree/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP)、[国服 9.8.174](https://github.com/AzurLaneTools/AzurLaneLuaScripts/tree/0fecbdbd80e3aaed1da920df8dfaeeba0858158d/CN) 和 [国际服 9.4.88](https://github.com/AzurLaneTools/AzurLaneLuaScripts/tree/86426dae522bdbad641dc022390250fabff402f7/EN) 均有普通 1 至 16 章、困难 1 至 14 章，每章四关。`versionName` 指资料版本，`checkedAt` 是本次构建时间，`revision` 与 `sources` 指向该服同一提交的公开资料。`build_campaign.py` 仅解析文本，无需账号或游戏连接。

## 关卡与入场条件

- `id` 区分普通和困难。两种难度的 `stage` 均采用 `13-4` 这样的编号，`hard` 标识是否困难，`chapter` 是章节数字。按 [chapter_template](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/sharecfgdata/chapter_template.lua) 的活动标志、类型、地图、关卡编号和标题交叉核对，排除活动与补给图。`name` 保留本服关卡名。
- `unlockLevel` 取 `unlocklevel`，表示表中的指挥官等级条件。玩家实际开放进度还取决于前置通关、剧情等情况。`fleets` 是最多可带的水面队数，两种难度的第 1 章均为一队。`submarines` 与 `support` 分别是潜艇队、支援队上限。
- `supportKind` 在 16-1 和 16-2 为 `submarine`，在第 15 章及 16-3、16-4 为 `carrier`，无支援时为 `null`。`supportTypes` 是 [shiptype.lua](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/model/const/shiptype.lua) 对应舰种组。`fog` 标出带有雾区配置的关卡。
- `limits` 使用与活动编队相同的十二槽结构，每队先主力后三前卫。每项列出可选舰种，空数组代表该槽无舰种要求。单队关卡后六个空数组仅用于保持字段布局，不能额外编队。困难关卡可空出整队，出战的水面队至少一队有效。参见 [chapter.lua 中的舰队与属性判定](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/model/vo/chapter.lua)。
- `props` 每项依次为属性、比较符、阈值。当前各关比较符 `1` 代表严格大于，见 [EliteConditionCompare](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/model/const/attributetype.lua)。`level` 对有效水面队的出战舰船取平均并向上取整，其余条件汇总相关舰船面板。`air` 属性指航空值，与关卡制空参考值分开。

## 战斗、油耗和制空

- `mobs` 是触发首领所需的道中战斗数，`bossCount` 是首领战数，`battles` 是两者合计。`bossWaves` 记录每段首领前的道中战数。普通 15-3 与 15-4 依 [chapter_model_multistageboss](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/sharecfg/chapter_model_multistageboss.lua) 分别读取 `[3,2]` 和 `[3,2,1]`。战斗数用于开荒规划，额外清敌、伏击和周回跳过会改变实际次数。
- `entry` 是入场油耗，`ammo` 是关卡初始弹药配置。`caps` 依次为周回道中、首领、潜艇的限油，0 表示该项没有正数上限。开荒阶段请按实际编队计算消耗。困难关卡只设首领上限时，道中值仍为 0。
- `mobLevels`、`bossLevels` 是 [expedition_data_template](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/sharecfgdata/expedition_data_template.lua) 中的等级范围。道中取正权重的普通敌舰队，首领取对应各段首领，避开精英、支援、伏击等其他配置。`mobLevel`、`bossLevel` 取各自上界。对应关系缺失时保留空范围和 `null` 上界。
- `air` 和 `bestAir` 分别取原始关卡的 `air_dominance` 与 `best_air_dominance`。这是开荒时参考的敌方和推荐制空值。实际空域状态还与我方防空等条件有关，周回可能另有修正。见 [chapterleveldata.lua](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/model/vo/chapterleveldata.lua)。
