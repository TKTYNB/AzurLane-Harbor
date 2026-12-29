# 2.2 水面武器 DPS 估算

同一窗口的编队共享目标参数。默认是自定义的 125 级中甲单体，机动 50、防空 150、幸运 0，物理接触率 100%。这些数值可改，未绑定到任何关卡。切到「全命中基准」可关闭闪避、暴击、防空减免和接触损失。两种模式都按实际库存分配、按单发取整。

## 面板与库存

- 六项属性依次是炮击、雷击、航空、装填、命中和幸运。基础成长为 `((等级−1)×常规成长 + max(等级−100,0)×觉醒成长)/1000`。普通强化先限制在模板上限，科研加上未满 30 级时当前一级的经验比例，天运按已完成节点增加幸运。META 修复节点及阶段收益在好感前相加。改造使用已完成层数。
- 好感 61、81、100 分别加 1%、3%、6%，誓约加 9%，誓约满 200 加 12%。幸运不受好感影响。先将舰体强化、好感、改造合计取整，乘指挥喵比例加成后再次取整，再加固定天赋、装备和兵装属性。见[日服舰船属性](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/model/vo/ship.lua)、[科研强化](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/model/vo/shipblueprint.lua)和[指挥喵规则](CATS.md)。
- 普通装备使用实际强化等级，特殊兵装按所分配实例的两条已生效洗练值计算，缺少实例时仅算固定值。实物只分配一次。没有任何装备的空槽不会虚构默认装备。机槽缺失会使全舰空袭周期无法确定。
- 计入舰炮、对海鱼雷、轻航与正航的对海载荷。副炮选项默认排除主力近距副炮的直接伤害，保留其属性。防空炮、反潜、导弹、航战特殊放飞、变形弹或弹数不能核实的武器未计。模拟舰和缺货槽位不贡献伤害。
- 大世界四队预览共享实物分配。单独打开已保存的编队时，会重新匹配同型号装备的强化等级。

## 期望计算

1. 每组弹体按各自的属性与护甲修正独立处理。单发武器值为 `基础伤害 × 修正百分比 / 100 × (1 + 属性值 × 属性效率百分比 / 10000) × 槽效率`。炮击、雷击与航空分别取对应属性。弹数由两类重复次数各加一后相乘，再乘底座、飞机数或主炮轮次。储存次数不重复计入。堪萨斯不同突破模板的主炮按 2、3、3、4 轮算。
2. 若手动输入安全海域降级，敌方有效等级先减去该值。令 `D = 己方等级 − 敌方有效等级`，`X = D + 己方幸运 − 敌方幸运`。伤害等级倍率为 `1 + 0.02 × clamp(D,−25,25)`。航空伤害另乘 `150/(150+敌防空)`。不把玩家在安全海域获得的受伤减免套给敌人。
3. 物理接触后命中概率为 `clamp(0.1 + 命中/(命中+敌机动+2) + X/1000, 0.1, 1)`，暴击概率为 `clamp(0.05 + 命中/(命中+敌机动+2000) + X/5000 + 主炮加成, 0, 1)`。按连续概率近似，未模拟万分位掷骰边界。见[命中闪避与暴击](https://wiki.biligame.com/blhx/幸运及命中闪避公式)。
4. 按 0、1、2 的等概率加值，分别计算普通与暴击两条分支。每次以武器值加随机值，乘装甲、等级、航空抗性、独立减伤及易伤，暴击分支再乘暴伤倍率。向下取整且至少为 1，乘手动特殊增幅后再次向下取整。每条分支独立求均值，再按暴击率混合，乘命中率、物理接触率和弹数。逐发明细显示命中后的普通与暴击均值。见[常规伤害详述](https://wiki.biligame.com/blhx/常规伤害详述)和[日服战斗公式](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/mod/battle/data/battleformulas.lua)。
5. 单武器装填为 `reload_max/(6 × sqrt(3.14 × (100+装填)))` 秒。空袭周期取各机槽按飞机数加权的装填均值乘 2.2。舰炮可加自定义动作间隔，默认 0。持续输出以期望齐射除以周期。限时模式按截止时已发射的完整轮数结算，首轮预装填单独计入。见[公式合集](https://wiki.biligame.com/blhx/公式合集)。
6. 已覆盖模板预装填、独角兽改开幕、装填指挥·先锋最高等级效果、归航信标、适用的高性能火控雷达首轮效果、超重弹和一式或九一式穿甲弹。参见日服公开效果表中的[归航信标](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/gamecfg/buff/buff_6311.lua)、[超重弹](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/gamecfg/buff/buff_6211.lua)、[独角兽改](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/gamecfg/skill/skill_15670.lua)。

未自动模拟其他技能、全弹发射、点燃与进水、科技、阵型、制空、特殊弹体随机乘区、开火排队、飞行时间、弹着范围、走位或多目标伤害。此处仅估算水面目标常规武器输出，不能预测实战总伤害、通关时间或胜率。可用 `node combat_test.js` 检查单发取整、齐射、空袭、库存及命中边界。

## 数据与刷新

在 Harbor 目录执行 `python -X utf8 -B data/build_combat.py`。先更新 catalog.json。构建只读取目录索引和 [AzurLaneTools 日服静态资料](https://github.com/AzurLaneTools/AzurLaneLuaScripts/tree/main/JP)，不读取账号、连接游戏或执行下载的 Lua。该资料是社区维护的公开表，可能与当前游戏版本不同步。

- [sharecfgdata](https://github.com/AzurLaneTools/AzurLaneLuaScripts/tree/main/JP/sharecfgdata) 提供舰船、装备、特殊兵装、飞机、武器、弹体和弹幕。武器、弹体与弹幕合并分表 1 和 2，逐级处理 base 继承。
- [sharecfg](https://github.com/AzurLaneTools/AzurLaneLuaScripts/tree/main/JP/sharecfg) 提供强化、科研、改造和 META 修复节点。
- 本次生成 3,685 个模板、927 个装备型号和 273 个兵装型号。上述武器范围内共 5,198 个型号与强化级别组合。其中 4,857 个有可计算的对海载荷，246 个为对海零伤害，95 个因配置不明或无法校验而排除。覆盖率仅衡量数据完整度。
- combat.json 的 stats、base、gain 均按炮击、雷击、航空、装填、命中、幸运排列。shots 每行依次记录单弹伤害、弹数、伤害修正百分数、属性效率百分数与轻、中、重甲倍率。空数组表示确定无对海载荷，null 表示无法验证。
