# 日服装备研发与仓库合成

在 Harbor 目录运行 `python -B data/build_gear_lab.py`，再运行 `node data/test_gear_lab.js`。构建使用现有 `catalog.json` 的装备 ID 和 `items.json` 的道具 ID。公开表读取失败、配方成环、缺少装备或材料、记录数量异常减少时保留上一份 JSON。研发材料图标按中文道具名匹配 [BWiki 的装备研发图标](https://wiki.biligame.com/blhx/装备研发)，只存图标链接。首次构建时若无法访问该页，仍保留文字和数量。

## 数据对应

- [日服研发配方](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/sharecfg/equip_upgrade_data.lua) 的 `target_id` 对应目标装备，`upgrade_from` 对应要消耗的一件前置装备。每个配方独立保留 `coin_consume` 和 `material_consume`。用 [日服研发树](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/sharecfg/equip_upgrade_template.lua) 核对装备节点。多条路线可任选其一。展开“上一步”仅显示该步的成本。
- [日服设计图合成表](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/sharecfg/compose_data_template.lua) 的 `equip_id` 对应合成结果。合成消耗 `material_id` 所指的设计图 `material_num` 张和 `gold_num` 物资。研发和合成允许同时存在，分别计价。
- 科研期数来自 [日服科研项目预览](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/sharecfg/technology_data_template.lua) 中的 `blueprint_version`。检查 `drop_client` 里直接出现的设计图，以及 [奖励展示表](https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/sharecfgdata/item_virtual_data_statistics.lua) 中 `display_icon` 列出的设计图。仅标记出现过的奖励候选，不能保证掉落。活动、商店、装备箱、关卡掉落等途径需另行核对。
- 以上日服数据均来自 AzurLaneTools 社区维护的 JP 配置快照。材料和装备数量由本地快照提供。已装备数量单列，不判断锁定状态、开发开放条件或能否立即制作。缺失快照时隐藏数量。

## 核对样例

试作型 XF5U 飞碟 T0（17420）直接消耗 F4U 海盗 T3（17240）一件、机密实验计划 6 份、舰载机研发图纸 SSR 型 2 张、军工级电子元件 20 份、物资 2000。可用 F2A 水牛 T3（17040）向上研发得到海盗，也可用海盗 T3 设计图 10 张及物资 120 直接合成海盗。这里的研发图纸是通用开发材料。日服合成表中没有 XF5U 专属设计图配方。

本次构建含 304 条研发配方，对应 292 件产物，11 件有多条直接路线。仓库合成 315 种，其中 86 种在科研奖励预览出现过。

## 接入

在装备详情用 `GearLab.render(id)`。`GearLab.has(id)` 检查是否有任一配方。`GearLab.cleanSources(values)` 对旧版 BWiki 结果清除误入的模板字段，仍需在渲染普通文字时进行 HTML 转义。
