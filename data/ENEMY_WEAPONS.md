# 主线敌舰武器表

[build_enemies.py](build_enemies.py) 从本服主线样本收集常驻与阶段武器 ID，调用 [build_enemy_weapons.py](build_enemy_weapons.py) 的 `build_weapons(weapon_ids, revision, region, cache_dir)`。结果写在同一个 `enemies.json` 的 `weapons` 字典。使用完整提交号，七张公开表均与关卡同服同版。可选的 `cache_dir` 按区服和提交号隔离。只读取 Lua 文本中的数据，不执行脚本。

## 字段和计算

- `type` 是武器类别，`attr` 是实际缩放属性。两者独立，鱼雷外观也可能按炮击计算。属性 1、2、4 分别代表炮击、雷击、航空。见[战斗常量](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/mod/battle/data/battleconst.lua)。
- `reload` 保留原始 `reload_max`，由承伤模型结合敌舰装填换算。若 `initial_over_heat` 为 0，则 `preload` 为真，表示不先等装填。仍要等预警和发射器前摇。见[武器冷却](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/mod/battle/data/weapon/battleweaponunit.lua)与[伤害和装填公式](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/mod/battle/data/battleformulas.lua)。
- `first` 是本轮最早发射秒数，`delay` 是最晚发射秒数。两者都从武器开始动作算起，不含装填、瞄准或飞行。预警投射武器取 `alertTime`，普通武器取 `time`。固定间隔按[发射器循环](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/mod/battle/data/weapon/battlebulletemitter.lua)估计，未实测客户端的帧边界。
- `shots[j]` 依次为基础伤害、完整一轮的理论数量、武器补正、属性倍率、轻甲/中甲/重甲系数。属性项为 `1 + 属性 × 倍率 / 10000`，武器补正除以 100，对甲系数直接乘。弹数为两层重复数各加 1 后相乘。命中、接触和暴击由[承伤模型](../static/incoming.js)另算。
- `bullets[j]` 与 `shots[j]` 一一对应，记录子弹与弹幕 ID、类型、弹药、随机浮动系数。只有明确附带[标准点燃 311](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/gamecfg/buff/buff_311.lua)的常规命中弹才写 `ignite`，保留万分比，未计算抗性。不能只靠弹种推断起火。
- `emit` 依次为首发秒数、组内间隔、每组发数、相邻组首发间隔、组数。例如日服武器 364304 的配置为 `[0,0,21,3,100]`，每 3 秒 21 发，最后一组在第 297 秒。短窗口只能统计窗口内的组。
- `planes` 是各航空发射器的飞机 ID、完整一轮架数、`crash_DMG` 与起飞节奏。[机库](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/mod/battle/data/weapon/battlehiveunit.lua)按武器 ID 查[飞机载荷](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/sharecfgdata/aircraft_template.lua)。每架只估一轮对海攻击，跳过对空机枪。此时 `shots` 数量已乘飞机架数，`bullets[j].emit` 是起飞节奏。没有模拟制空、拦截、航程、漏机率或机载武器再次开火。

## 覆盖和复查

本轮按[三服主线版本](CAMPAIGN.md)各 120 关的样本核对。每服去重后引用 933 个武器 ID，859 个可生成对海条目，其中 138 个为航空武器，67 个有明确的 311 点燃。其余 ID 含对空武器、分裂弹及其他未覆盖形式。这一数量不能换算成伤害覆盖率。

缺少必需的弹幕、护甲补正、非固定间隔、弹幕变换、无限重复或不支持的子弹时，整件武器不进入计算，避免把不完整载荷当成完整齐射。状态机、技能追加攻击、走位、穿透、命中多目标、实际战斗持续时间等仍会改变结果。可在项目根目录运行 `python -B data/test_enemy_weapons.py -v` 离线检查字段继承、延迟、重复、载荷、点燃与版本隔离。
