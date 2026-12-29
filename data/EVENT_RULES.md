# 活动配队

在图鉴构建之后运行 `python -B data/build_event_rules.py`。环境变量 `HARBOR_REGION` 选择 JP、CN、EN 中的一服，默认 JP。每次只生成当前区服的 `event_rules.json`，前端按区服匹配，禁止回退到其他区服。脚本只读公开数据和本地图鉴，按文本提取数值和列表，不执行 Lua。测试使用 `python -B data/test_event_rules.py` 和 `node event_teams_test.js`，后者以 2026 年 12 月日服 D3 图鉴和合成舰船为样本。

## 关卡与校验

2026-12-30 逐服核对 JP、CN、EN 的 13 个双水面队关卡，含 A1–D3 及 SP。活动 51211、51212 由活动 ID 与关卡 ID 双重匹配。仅取固定起止时间、类型 12 且允许两队的关卡，排除单队 EXTRA。保留过去 45 天和未来 30 天的记录，界面单独注明已过期或尚未开放。配置日期不能代替服务器开放公告，也不能判断个人通关进度。

- [日服活动时间](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/sharecfg/activity_template.lua)和[关卡表](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/sharecfgdata/chapter_template.lua)提供关卡、建队槽、属性、道中战数与油耗上限。另两服使用同仓库 CN 和 EN 目录。
- [舰种组合](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/model/const/shiptype.lua#L165-L228)中，zhan 对应战巡和战列，hang 对应轻航和航母，qianpaiquzhu 对应前排驱逐和前排导驱。数字 3 只允许重巡。推荐界面采用关卡原始格序，限定位置只提供允许的舰种。游戏实际按舰种匹配，允许部分空位，故此处保留限制位次便于检查。
- [出击校验](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/model/vo/chapter.lua#L463-L523)统计两个有效水面队，包括不接战的第二队，不含潜艇。平均等级向上取整。[比较符号](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/model/const/attributetype.lua#L68-L82)中 1 表示严格大于，2 表示大于等于。未支持的属性返回未知，禁止判为通过。
- [面板属性](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/model/vo/ship.lua#L1322-L1357)中，炮击、雷击、装填与航空复用 COMBAT.md 的本舰属性，不加战斗增益或指挥喵。机动、防空、耐久、反潜取模板成长、好感、改造、实际分配的装备与特殊兵装。舰队科技、特殊附加属性及部分科研与 META 强化未覆盖。结论为估算，特别是临界缺口需在游戏中确认。
- [周回限油](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/model/vo/chapter.lua#L948-L955)分别对应道中、Boss 和潜艇。以最短触发战数加一次 Boss 估算。D3 为入场 10 + 6 × min(道中, 35) + min(Boss, 47)，周回整轮最多 267 油。普通出击不套上限。全清分工两项都取第一队，不计支援队、不计潜艇和额外接战。实际战力、弹药、经验分成和潜艇调动成本由玩家核对。

## 选舰与配装

先过滤排除舰与不兼容舰种，给锁定实舰、限定位置、旗舰和前卫首位优先级。按两队十二个位置和舰船组做最大权匹配，再联合分配装备，按缺口追加属性权重并复核最多五轮。出击条件或库存校验失败时显示缺口并停用保存。手动换舰时其余十一槽的配装备选保持不变。两队合并保存，重新打开时按整套库存匹配实物。

输出目标增加现装中甲参考 DPS 权重。自律目标看承伤、回复与面板。带练优先有科研模板且等级低于目标、未到当前等级上限的已造舰，保留旗舰与前卫首位承伤权重。「顺带刷任务经验」使用科研中心目标指定的阵营、舰种和前后排。每个合规出战位在道中或全清队加 100 分，在 Boss 队加 60 分。预排的任务不会实际增加经验。如果优先刷经验的方案不能满足关卡限制，则尝试原有权重。未接战支援队只评估跨队技能，不计任务经验。省油目标按舰船耗油与等级分配，再尝试删减非锁定非首位舰，以实际减少的整轮油耗择优。均为启发式策略，不承诺全局最优或自动通关。
