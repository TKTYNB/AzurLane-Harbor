# 主线开荒配装

主线推荐调用 `Engine.optimizeMany(slots, modes, keep, campaign)`。第四个参数为关卡对象，通常包含 `stage`、`chapter` 和 `hard`。只在传入有效关卡时使用开荒策略。常规单队、活动、日常和大世界继续用原有配装。以下分值是 Harbor 对自律稳定性的偏好，不能据此计算空袭伤害、制空值、通关率或硬性门槛。

## 分章策略

| 关卡 | 配装重点 | 参考 |
| --- | --- | --- |
| 1–9 | 先锋耐久、道中续航、主力输出。有困难标记时适当提高先锋舵机优先级。 | [第九章](https://gamewith.jp/azurlane/article/show/80219) |
| 10–11 | 炮舰副炮拦截近身来敌，旗舰防火，保留主炮输出。 | [第十章自律](https://jpneet.com/game/azur-ep10/) · [第十一章](https://www.inoino-subcal.com/entry/2018/04/20/070000) |
| 12–13 | 两队都优先分配可自动迎击的飞机和高质量防空炮。优先保证先锋存活，兼顾舰载机的对海能力。 | [第十二章](https://gamewith.jp/azurlane/article/show/109652) · [第十三章](https://pasokau.com/stage13_normal) · [困难十三章](https://pasokau.com/stage13_hard) |
| 14 | 夜战近身拦截和防火。14-3、14-4 起道中侦察战优先反潜，普通和困难均适用。 | [第十四章](https://pasokau.com/stage14_normal) · [困难十四章](https://pasokau.com/stage14_hard) |
| 15 | 全章高防空压力。15-3、15-4 先预留道中反潜，再给两队分配迎击机和防空装备。 | [第十五章](https://pasokau.com/mainstory15_normal) |
| 16 | 全章道中反潜。前两关重视夜战近身自卫与防火，后两关提升迎击、防空与航空装备优先级。 | [第十六章](https://pasokau.com/stage16_normal) |

关卡特征优先读取 `Campaign.describe(stage)`。未加载界面模块的独立调用使用同一套章号规则。未知关卡保留常规配装。困难关卡的限定舰种和合计属性由配队页另行复核。

## 实物分配顺序

1. 按 `keep` 预留整舰装备。仓库和船上实物共同组成一份库存，每个强化等级按实际件数分配，两队共用。既有锁定方案如已缺货，不替用户拆锁，仍需查缺装提示。
2. 有反潜威胁时，为道中队尽量安排两艘不同的反潜舰，每舰至多预留一个设备位。优先驱逐或轻巡的刺猬弹、改良深弹，其次是其他深弹。可用前排或深弹不足时，再尝试轻航反潜机。锁定的反潜装备计入现有覆盖。纯 Boss 队不为此腾出设备位。声呐不计为反潜攻击装备。
3. 中高航空压力下，两队轮流获取紫色及以上可自动拦截的战斗机、鱼雷机、水上机和近程防空炮。专用槽优先，按可用的舰船模板槽效率 × 底座数（飞机数）排序。混合槽在之后按适配度分配。高压关卡优先 Mk37、113mm Mark 7、57mm Mle1951，以及射程至少 32 的部分紫金防空炮。高压关卡还会为各队争取一件紫色及以上对空雷达，先找没有占用反潜设备位的先锋，避免挤掉反潜刚需。
4. 其余槽位沿用原有舰种限制、同舰互斥组、强化等级、稀有度和原舰持有偏好。提高维修工具、先锋高性能舵机、航母液压弹射装置、炮舰火控与弹药的价值。关卡有近身压力时提高炮舰轻巡副炮和部分驱逐副炮优先级。旗舰需要防火且空袭压力较低时优先考虑灭火器。没有合适实物时允许空槽。

## 自动拦截判定

`Engine.intercepts(id)` 在引擎初始化后接受基础或强化装备 ID。先转成基础 ID，再查已核实的自动拦截名单。按 [JP 装备表](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/sharecfgdata/equip_data_statistics.lua) 的 `weapon_id` 逐项关联 [武器表 1](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/sharecfgdata/weapon_property_1.lua) 和 [武器表 2](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/sharecfgdata/weapon_property_2.lua)，只收录装备类别 7、8、9、12 中含 `type=11` 自动迎击武器的记录。同一来源的装备等级 +10 数据用于核对防空炮射程。

当前名单包含 69 种战斗机、飞龙与 BR.810 两种鱼雷机及 3 种水上机。XF5U 飞碟具备自动拦截能力，La-9、HVAR 地狱猫和 BF-109G 不计为自动拦截。仅识别本队实际出战槽位的能力，不能推断支援舰队规则。例如第十五章的支援迎击另有限制。名单为已核对的静态子集，新装备和其他区服差异需另行核对。

该策略不模拟烟幕、走位、技能追加武器、实际防空圈、制空状态、反潜索敌范围或支援舰队。用 `node campaign_gear_test.js` 运行公开图鉴与合成库存测试，无需登录游戏。
