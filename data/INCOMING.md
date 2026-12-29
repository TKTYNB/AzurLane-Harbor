# 主线承伤、治疗与急救

在[承伤模型](../static/incoming.js)中，单次试算只选一个敌方模板和一艘我方舰船。结果表示在给定接触率下，这艘船承受已解析攻击的期望伤害。它没有还原双方的位置、瞄准、移速、弹道、拦截和护盾。把同一敌人的六份单舰结果直接相加会重复计算来袭火力。

## 复查一场试算

调用 `Incoming.estimate(enemy, weapons, slot, copies, options)`。前两项来自同一版 `enemies.json`，结构见[武器表说明](ENEMY_WEAPONS.md)。后两项是选中舰船和对应的实际装备分配。`options` 的主要字段如下。

|字段|单位和含义|
|---|---|
|`panel`|配装后面板，读 `level`、`durability`、`dodge`、`antiaircraft`、`luck`。缺幸运时尝试从战斗面板补齐，仍缺时按 0 并标记 `assumedLuck`。|
|`armor`|可手动指定 `light`、`medium`、`heavy`。缺省按当前舰船模板的 `armor` 取值。旧版 `combat.json` 需更新舰船数据才能自动识别。无法识别时按中甲并标记 `assumedArmor`。|
|`duration`|1 至 600 秒，默认 60 秒。|
|`phase`|0 为常驻武器。正整数 N 按表顺序应用前 N 次挂载变化，新增武器只计一轮。`auto` 按定时切换。|
|`contact`|0 至 100 的百分数，默认 40。表示弹道与该船接触的假设概率。|
|`arcingContact`、`torpedoContact`、`airContact`|分别覆盖投射炮弹、鱼雷和航空载荷的接触率。省略时沿用 `contact`。设为 100 仍需游戏命中判定。|
|`safe`、`mitigation`|前者是敌方有效等级扣减数，后者是海域减伤百分数。取值由地图状态提供。|
|`defense`、`enemyAirPercent`、`dodgePercent`|分别是我方直接减伤、敌方航空伤害修正、我方机动面板修正，均为百分数。后两项允许负值。|

护甲来源为日服[舰船属性表](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/sharecfgdata/ship_data_statistics.lua)的 `armor_type`。危险度按[章节状态](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/model/vo/chapter.lua#L106-L148)区分逐次降低的海域伤害与完成压制后的[有效等级扣减](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/mod/battle/data/battleattr.lua#L471-L474)。红海不能直接套用安全海域的减伤值。

## 伤害与时间轴

1. [装填秒数](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/mod/battle/data/battleformulas.lua#L312-L315)按 `reload_max / (6 × √(3.14 × (100 + 装填)))` 换算。预装填跳过首轮等待，后续周期为装填秒数加发射器时长。用 `emit` 展开每组发射，只统计截止时刻前已发出的部分，忽略弹道与飞行时间。航空按每架一轮载荷估计。
2. 自动模式从阶段 0 开始，仅沿[定时切换](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/mod/battle/data/vo/battleunitphaseswitcher.lua#L17-L49)的 `switchTo` 前进。移除武器会截断连射，未变动的挂载保留冷却。遇到血线、随机等条件时停在当前阶段，最多处理 2000 次切换。重复挂载按多个发射器分别计算。
3. [命中、暴击和直接伤害](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/mod/battle/data/battleformulas.lua#L101-L206)复用 [Combat.rates 和 Combat.projectile](../static/combat.js)。令 D 为敌我有效等级差与幸运差之和。命中率按 `0.1 + 命中 / (命中 + 机动 + 2) + D / 1000` 限制在 10% 到 100%。暴击率按 `0.05 + 命中 / (命中 + 机动 + 2000) + D / 5000` 限制在 0 到 100%。
4. 单发底数为 `基础伤害 × 补正 / 100 × 效率 × (1 + 对应属性 × 倍率 / 10000)`。未提供独立效率时按 1，缩放属性取武器的 `attr`。枚举加算 0、1、2，再乘对甲、等级、直接减伤等系数。常规等级差每级 2%，限正负 25 级。航空额外乘 `150 / (150 + 防空) × (1 + enemyAirPercent / 100)`。
5. 普通与 1.5 倍暴击分别向下取整，基础伤害至少为 1。再乘海域减伤系数和子弹额外随机系数后向下取整。额外随机幅度非零时用九个等距区间的中点近似。最后按暴击、游戏命中与弹道接触概率求期望。

`events` 按秒排序，`hit` 是本次接触率与命中率的乘积，`damage` 为该批期望值，`total` 为累计值。`weapons` 逐挂载给出首发、周期、已开火轮次、整轮理论值和窗口内实际计入值。`skipped` 列出无法计算的武器 ID。没有可计算的挂载时 `total` 和 `dps` 返回 `null`。有可计算挂载但尚未发射时才可得到零。

### 独立参考项

- `burn` 只估计首次触发[标准点燃 311](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/gamecfg/buff/buff_311.lua#L1-L26)。单发概率为接触率 × 命中率 × [点燃万分比](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/mod/battle/data/battleformulas.lua#L336-L356)。按独立事件算首次触发时间，之后每 3 秒最多 5 跳，限于当前窗口。每跳按 `(补正后武器伤害 × (1 + 炮击 / 100) × 0.6 + 5) × 海域系数` 取整。忽略点燃抗性、刷新、覆盖、叠加和其他持续伤害。
- `crash` 给出假设一架满血飞机触底时的[神风伤害](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/mod/battle/data/battleformulas.lua#L265-L270)。以敌舰属性代替飞机继承属性，底数为 `crash_DMG × (1 + 航空 / 100) + 有效等级 × 0.5`，等级差每级 0.5% 且不套用常规上限。再计直接减伤、防空、制空与海域修正。`count` 是完整发射轮的架数，不能据此断定有几架漏过防空。

这两项均与直接伤害分开，未加进 `total`。

## 治疗和急救

[Heals.plan(team, copies, events, duration)](../static/heals.js) 读取六槽实船、实际分配的装备和我方空袭事件。空袭按来源舰和时间归并多个飞机槽，同一槽同秒出现两轮时保留两轮。输出的 `heals` 是计划事件，`ships` 存储触发式急救条件。由 [BattleTrials.cs](../BattleTrials.cs) 依存活情况、当前血量和剩余可恢复量结算。比例默认按受疗者耐久上限，`sourceHp` 为真时按施术者耐久上限。

|已识别项|推演采用的效果|
|---|---|
|支援空母 3031、独角兽改 15670|每轮空袭先锋恢复 3.5% 至 8%。改造技能[首次额外恢复](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/gamecfg/skill/skill_15672.lua)主力 1% 至 5%，另给主力最低血量比例者 1.2% 至 3%。|
|英仙座 13410、13430|[每轮空袭](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/gamecfg/skill/skill_13410.lua)给先锋 1.5% 至 7%，主力 1% 至 3.5%。另每 40 至 20 秒全队恢复 1%。|
|伏尔加 15330|[每 20 秒](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/gamecfg/skill/skill_15330.lua)给血量比例最低者恢复自身耐久上限的 1% 至 5%，1 秒后随机再给两份。|
|4031、10220|前者每 25 秒自疗 5% 至 15%。[后者](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/gamecfg/buff/buff_10220.lua)给受击后血量低于 20% 的存活友舰恢复 10% 至 20%，企业乘 1.5。每个急救来源全队共享一次，同一目标只保留较强的来源。|
|维修工具 2400、2420、2440|每 15 秒自疗 0.3%、0.6%、1%，仅取最高档。|
|白鹰损管 840、珍珠之泪 520|白鹰舰装备损管后致命伤锁 1 点耐久，8 秒后沉没。珍珠携带者沉没后其他存活舰恢复 10%。同舰两者皆有且满足损管条件时优先损管，跳过珍珠。|

技能仅按账号中能识别的 1 至 10 级计算，装备按[基础装备编号](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/sharecfgdata/equip_data_statistics.lua)判断。缺货的理论装备不触发效果。`unknown` 只报告已识别的空袭治疗技能缺少发射事件或上述装备互斥特例。未列技能、治疗增减益与其他保命机制均未建模。

## 回归检查

在项目根目录执行以下命令。测试使用合成数据，覆盖分支取整、接触率、阶段切换、长弹幕截断、点燃、触底、护甲字段、治疗去重和急救条件。未用实战逐帧校准命中与生存结果。

```powershell
node incoming_test.js
node heals_test.js
python -B incoming_test.py
```
