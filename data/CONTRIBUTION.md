# rDPS 归因和开火时间轴

[使用手册](../docs/USER_GUIDE.md) · [武器 DPS](COMBAT.md) · [同队阵营效果](FACTIONS.md) · [跨队支援](CROSSFLEET.md) · [指挥喵](CATS.md)

在编队的 DPS 窗口切换「rDPS 贡献」或「战斗模拟」。两页共用目标、装备分配和已建模增益。要比较二者，请设成相同的时长。原来的「武器 DPS」仍沿用原先的技能范围，因此总数可能不同。

## 先看一场 60 秒的模拟

1. 选择目标等级、护甲、机动、防空、命中接触率等条件，将时长设为 60 秒。需要比较两个方案时，保持同一目标和时长。多支队伍共同出击时，接战次数指当前是第几次战斗，供跨队技能判断生效条件。
2. 切到战斗模拟。每次开火都会让全队累计期望伤害增加。预装填记在第 0 秒，之后按各自首轮时间和周期排列。每条记录对应一个武器槽的一次完整发射，同时出动的多个机槽分开显示。截止时刻发射的齐射也计入。
3. 有海伦娜雷达扫描时，观察高伤害齐射有没有落进判定窗口。黄色窗口代表**有概率触发**。以满级技能为例，若普通齐射期望为 1,000，触发易伤后的期望为 1,400，窗口内这轮计入 `1,000 × 0.4 + 1,400 × 0.6 = 1,240`。两条分支各自按武器公式逐发取整后再加权。
4. 切到 rDPS 页，展开来源和受益舰船。若调装填让一艘舰在限时内多发一轮，或把原本在雷达窗口内的射击提前到窗口外，增益贡献会跳变，甚至可能为负。可用时间轴复核。

目标耐久线标记的是全队累计**期望值**首次达到输入值的发射时刻。没有统计实际击沉的概率或平均击沉时间。播放速度只影响回放。

## 如何算贡献

在选中的一支舰队内，每艘船按以下口径分摊。

```text
rDPS = 直接输出 − 获得的同队增伤 + 提供给同队的增伤
全队 rDPS 合计 = 全队直接输出合计
```

- **直接输出**包含已建模的自身、队友、跨队与指挥喵效果。每艘船的自身效果留在自己的基础输出中。手动填入的目标易伤、特殊增幅等属于所有方案共用的条件，避免再次填入模型已经覆盖的效果。
- 比较时只开关某项效果。舰船始终在原位置，阵营人数、装备实物、出击位置与目标都不变。支援舰即便没有可计入的武器，也可能提供贡献。没有可计武器的整队会显示缺少可计算输出。
- **跨队和指挥喵**单列在表尾，增伤仍在受益舰的数值内。这两项已经包含在总量中。单队报告不能重复加上跨队界面独立估算的支援弹幕。
- 同一提供者的同一技能对同一目标的多个加成作为一个整体，例如长门的两项增益。指挥类同属性、空域辅助和空袭引导等不叠加效果先按目标选出最强项。同级时优先自身，再按编队顺序决定归属。被覆盖的同类效果不参与后续分摊。跨队空域辅助沿用 [CrossFleet 的去重规则](CROSSFLEET.md)，存在本队同类效果时不叠加跨队效果。
- 对每位受益者，在只保留自身效果的基准上，计算每项增益在各种加入顺序下带来的平均增量，即 Shapley 值。例子中若单独开启 A、B 分别提高 10 与 20，同时开启提高 36，A 分得 `(10 + 36 − 20) / 2 = 13`，B 分得 23。这样可以分摊属性、暴击、装填、限时时间窗之间的交互。
- 单舰外部来源不超过 9 项时，计算全部子集。对 n 项中的某一项，其余来源组成的每个 k 元子集权重为 `1 / (n × C(n−1, k))`。超过 9 项时使用正反两个方向的所有循环排列近似，每项在各位置各出现两次。每条路径从相同基准走到全开状态，因此总量仍守恒。界面小数舍入可能造成末位差异。

## 已核对的技能和资料

系数、舰种、触发位置来自日服公开配置。资料由社区维护，适用性受版本和区服影响。普通资料更新不会自动加入新技能，需要通过 Git 更新以下规则和测试。

| 效果 | 当前处理与核对依据 |
| --- | --- |
| 阵营 | 复用 [factions.js](../static/factions.js) 的实际技能等级、旗舰和阵营人数条件。仅有数值字段的输出分支参与。详细清单和原始脚本见[阵营效果](FACTIONS.md)。 |
| 指挥 | 炮术 1001–1006、雷击 1011–1013、航空 1021、装填 1031–1037。按[炮术](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_1000.lua)、[雷击](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_1010.lua)、[航空](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_1020.lua)、[装填](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_1030.lua)的等级值和各技能目标选择器判断。巡洋舰目标对比 [1002](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/skill/skill_1002.lua) 和 [1012](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/skill/skill_1012.lua)。原有的 1034 装填光环在本视图中只计算一次。 |
| 航空支援 | [1081 空袭引导](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_1081.lua)与[伤害加成](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_1080.lua)。4161、14630、16510 的[同队航空与装填](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_4160.lua)及[提供者首轮准备时间](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_4162.lua)。 |
| 雷达扫描 | 海伦娜 10070、13400 的[概率](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_10071.lua)及[易伤率与时长](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_10072.lua)。首次在 20 秒判定，改造技能且实际分配到 SG 雷达时改为 [16 秒](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_13406.lua)，随后每 [20 秒](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_13401.lua)判定。窗口含开始、不含结束，持续 10 秒。SG 标签见[装备配置](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/sharecfgdata/equip_data_statistics.lua)中 1500、1520、1540。 |
| 跨队与指挥喵 | 从[跨队规则](CROSSFLEET.md)取生效的数值型增益，单独核对大世界和普通战斗。只在有多队上下文时计入。指挥喵使用[原有匹配和静态面板规则](CATS.md)，同一对猫合并为一项。 |

面板属性按同类百分比相加后乘到对应面板。暴击率与暴击伤害分别加算。增伤与易伤按独立乘区处理，对应[日服伤害公式](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/mod/battle/data/battleformulas.lua)中的 `damageRatioBullet` 和 `injureRatio`。持续模式按雷达窗口占时一半近似平均收益，忽略首轮与相位。要看调速效果请用正数限时。

### 阵营技能的额外输出效果

以下效果只用于 rDPS 和战斗模拟，不改变选舰评分。只统计当前队可核对的实舰。同一个技能给同一艘船的不同加成合并计算，归因时只记一笔。自身效果保留在本舰的基础输出里。

| 技能 | 额外计入的分支 |
| --- | --- |
| 俾斯麦 12140 | 在铁血暴击率、装填之外，给提尔比茨增加 20%～40% 伤害。按[技能目标](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_12140.lua)对应舰船组 40502，取[伤害系数](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_12142.lua)。 |
| 信浓 13600 | 不限阵营和重樱人数，给[舰种 1、20、21](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/skill/skill_13600.lua)增加 [5%～15% 炮击](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_13601.lua)。重樱航母加成仍需满足三艘重樱的条件。 |
| 新泽西 14530 | [自身增加 5%～15% 炮击和 1%～10% 装填](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_14531.lua)。另有白鹰舰时，再叠加阵营规则中的[白鹰战列、战巡炮击](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/skill/skill_14531.lua)。技能满级且满足条件时，自身炮击共加 25%，装填加 10%。 |
| 苏维埃同盟 17600 | 按[主力舰种数量](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_17600.lua)分别判断。航母、轻航合计至少两艘时，[主力命中和航母、轻航伤害](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_17603.lua)各加 1%～10%。战巡、战列、航战合计至少两艘（含自身）时，[自身暴击率、装填和伤害](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/gamecfg/buff/buff_17605.lua)各加 1%～10%。两项均不限阵营。 |

维托里奥·维内托 14320 的撒丁阵营面板加成已计入。其首轮主炮缩时与火控等效果的叠加规则尚未核实，暂不模拟这项缩时。用她比较限时输出时，首轮时间和总轮数可能有偏差。

## 局限与复查

模拟只处理单个水面目标和已覆盖的武器、增益。按开火时结算整轮，假设舰船存活、目标持续存在。未处理走位、弹道、飞行时间、开火排队、多目标、换波、受击沉没、回血、技能弹幕、持续伤害和绝大部分随机技能。跨队弹幕、特殊弹种、触发条件未知等在可识别时列为未计入。榜单不能推断实际通关率或舰船完整强度。

- [combat.js](../static/combat.js) 负责按相同目标与装备重算面板和武器。原武器视图继续按默认规则运行。
- [contribution.js](../static/contribution.js) 收集技能、处理非叠加和归因，再生成时间轴。`Contribution.estimate(slots, options)` 接收原武器估算参数，多队时传 `groupSlots`、`offset`、`crossMode`（`world` 或 `event`）和 `battle`（默认第 1 战）。`transfers` 使用当前队的槽位编号 0–5。跨队提供者的 `from` 使用完整编队的绝对槽位，猫的 `from` 为 `null`。
- 在已有日服公开数据的 Harbor 目录运行 `node contribution_test.js`。测试用模拟舰队核对同类覆盖、多辅助分摊、指挥喵、跨队、装备冲突、预装填、雷达窗口、限时多打一轮、累计伤害和总量守恒。同步检查 `node combat_test.js`、`node factions_test.js`、`node crossfleet_test.js`。
