# 同队阵营增益

编队页按当前六个位置核对舰船实例、已解锁的技能及其等级。只展示开战时可以从阵容确定的阵营效果。阵营规划分用于比较练度接近的候选舰，独立于 DPS 估算。

## 使用与评分

- `HarborFactions.evaluate(list)` 接受持有实舰或 `Engine.make` 的方案，可以包含空位。0 为旗舰，1、2 为其余主力，3、4、5 为先锋先头、中位、尾舰。实舰的技能等级和改造后舰种优先从 `byId` 的实例与舰船模板读取。缺失实例、未持有模拟舰、临时舰、同组重复实例不参与。
- 返回 `{score, effects}`。每个效果含位置 `provider`、实际覆盖位置数组 `targets`、布尔值 `active` 与本地化短文 `text`。同一技能不同覆盖范围分别列出。未满足条件或没有对应舰种时，目标为空。`HarborFactions.summary(list)` 输出中英日三语详情，未识别到技能时返回空字符串。
- 目标列表按日服实际作用范围列出自身。对队友的规划分按 `1 + (技能等级 − 1) / 9` 计算，即 1 级 1 分、10 级 2 分。对同一提供者和同一受益队友，多个有效效果只取最高一项。提供者本人不贡献自己的规划分。最后合计保留一位小数，上限 10 分。该权重是工具的组队偏好。
- 例如 10 级新泽西与三名白鹰先锋同队，四舰均享受防空与承伤加成。额外炮击加成只有白鹰战列、战巡可得。三名受益队友合计 6 分。若没有其他白鹰舰，这两项阵营效果都未触发。
- 技能系数取自[日服技能等级配置](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/sharecfg/skill_data_template.lua)里的 `desc_add`，阵营、舰种和位置条件来自下列日服脚本。含舰数门槛时计入提供者。航空母舰与轻型航空母舰按舰种 7 和 6，战列与战巡按 5 和 4。

## 选舰时的权重

常规推荐和过渡替补先按基础分选人，再加上 1.5 × 阵营分，最多 15 分。大世界四队初选后每队另加 0.5 × 阵营分，最多 5 分。逐位检查可用替补和换位，从旗舰开始。候选必须同时提高涉及队伍的阵营分合计和含权重的总分，保留锁定成员及已匹配的岗位。此方法不保证全局最优。科研和活动省油只展示效果，避免打乱任务或油耗排序。新技能、改动和跨队条件需要核实后随软件版本更新。

## 已覆盖的日服技能

| 提供者 | 编队条件及目标 | 核对依据 |
| --- | --- | --- |
| 伊丽莎白女王 | 同队皇家六项属性，不要求旗舰 | [10300](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/skill/skill_10300.lua) |
| 长门 | 须任旗舰。重樱获得炮击、装填、命中，重樱航母和轻航另有伤害加成 | [11310 触发](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_11310.lua) · [目标](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/skill/skill_11310.lua) |
| 俾斯麦 | 铁血暴击与装填不要求旗舰。对铁血航母和轻航的额外增伤要求旗舰 | [12140](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_12140.lua) · [12130](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_12130.lua) · [12135](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/skill/skill_12135.lua) |
| 俾斯麦 Zwei | 同队铁血炮击、雷击、防空 | [16770](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/skill/skill_16770.lua) |
| 新泽西 | 至少两艘白鹰。白鹰防空与减伤，白鹰战列和战巡另有炮击 | [14530](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_14530.lua) · [14531](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/skill/skill_14531.lua) |
| 信浓 | 至少三艘重樱。自身炮击、航空减伤，重樱航母和轻航航空、命中提升 | [13600](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_13600.lua) · [13601](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/skill/skill_13601.lua) |
| 黎塞留 | 须任旗舰。自由鸢尾和维希教廷均增加四项属性，自由鸢尾另增伤，维希教廷另减伤 | [13240 触发](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_13240.lua) · [目标](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/skill/skill_13240.lua) |
| 维托里奥·维内托 | 撒丁主力、先锋的属性加成分别计算 | [14320](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/skill/skill_14320.lua) |
| 苏维埃同盟 | 同队北方联合炮击、雷击、航空 | [17600](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/skill/skill_17600.lua) |
| 特拉法尔加 | 同队皇家炮击、雷击、航空 | [151270](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/skill/skill_151270.lua) |
| 前卫 | 至少两艘皇家时，皇家受到的航空伤害降低 | [15700](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_15700.lua) · [15701](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/skill/skill_15701.lua) |
| 海伦娜改 | 先锋满三人，海伦娜在先头或中位，白鹰尾舰提高机动 | [13380](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_13380.lua) · [13384](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_13384.lua) · [尾舰](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/skill/skill_13381.lua) · [白鹰](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_13382.lua) |
| 齐柏林伯爵 | 同队铁血受到的伤害减少 | [10680](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/skill/skill_10680.lua) |
| 纽伦堡 | 同队铁血防空 | [13980](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/skill/skill_13980.lua) |
| 巴尔的摩 | 有白鹰航母或轻航时，全队防空增加，白鹰航母与轻航另有航空加成 | [12490 触发](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_12490.lua) · [目标](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/skill/skill_12490.lua) |
| 逸仙改 | 至少两艘东煌时，东煌增伤 | [16430 触发](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_16430.lua) · [目标](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/skill/skill_16430.lua) |
| 马赛曲 | 自身可战斗时，自由鸢尾和维希教廷四项属性提升并定期恢复耐久 | [16880](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_16880.lua) · [16881](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/skill/skill_16881.lua) |

## 边界与测试

按开战时舰船可战斗的条件展示。仅覆盖上表列出的同队分支，同名指定僚舰、装备触发、跨队支援、随机弹幕、需要开战后累计击落或命中次数的分支均未计分。例如新泽西的跨队航空支援、俾斯麦 Zwei 的跨队支援、武藏的重樱装备条件、拉菲 II 的战中击落条件均不参与。

在 Harbor 目录运行 `node factions_test.js`。测试只使用公开图鉴与合成舰队，核对全部 17 位提供者、18 个技能及其位置与舰种条件，覆盖空位、等级、目标去重、三语与得分上限。
