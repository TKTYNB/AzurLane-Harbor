# 船坞立绘和专属特殊兵装

## 大胆

[大胆（Le Hardi，ル・アルディ）](https://wiki.biligame.com/blhx/大胆) 的舰船组为 80105。旧图鉴的 `dadan_rw.webp` 是不完整的分层图。公开页面中标为「大胆立绘.jpg」的[原图](https://patchwiki.biligame.com/images/blhx/c/cd/ggqyactla86zkkzsydv5yjm34qm1zu8.jpg)为 1000 × 1500，[缩略图](https://patchwiki.biligame.com/images/blhx/thumb/c/cd/ggqyactla86zkkzsydv5yjm34qm1zu8.jpg/700px-%E5%A4%A7%E8%83%86%E7%AB%8B%E7%BB%98.jpg)为 700 × 1050。两者均已在浏览器中验证，人物上身完整。该图包含背景，原图和备用图共用同一图床，离线或该图床不可用时可能无法显示。

`build_catalog.py` 重建时直接选用原图。旧图鉴由 `DockPlus.art(o,retro)` 在显示时替换已知错误地址，`DockPlus.alt(o,retro)` 提供缩略图，未来其他图源和改造图保持原样。没有更改现有图鉴或在项目中保存图片。

## 专武提示

- [特殊兵装](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/model/vo/spweapon.lua) 的 `GetRarity` 读取原始稀有度。[ItemRarity](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/model/const/itemrarity.lua) 中 2 蓝、3 紫、4 金。[图鉴配置](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/sharecfgdata/spweapon_data_statistics.lua) 中紫色通用兵装符合 `unique=0, rarity=3, tech=2`，例如[双剑 T2](https://wiki.biligame.com/blhx/双剑T2)。
- 船坞与舰船详情使用当前实例的 `spweapon[0].template_id`，编队编辑器使用方案中的 `sp`。先用 `spweapon_base` 将强化等级归到基础兵装编号，再查该区服 `unique` 与舰船组相符的专武。未持有舰船、临时舰、空槽、蓝色兵装、已装备专武或图鉴尚无对应专武时不提示。
- 船坞角标要求当前模板的 `sp` 明确开放，并经 `Engine.spUnlocked` 和 `Engine.canEquip` 验证原兵装与专武都可用。若快照与舰种、槽位或模板信息冲突，详情说明限制，船坞不显示可换角标。图鉴收录不代表当前活动可获取或仓库材料足够。
- 详情和编队提示区分仓库有闲置、已被其他舰船占用、未持有、实舰已装备但本地方案选了通用兵装。库存依据当前快照，未为其他本地方案预留。点击打开该专武的装备详情，不会换装、制作或修改账号。专武与通用兵装的实际收益需结合技能和作战场景判断。
- 调用 `DockPlus.badge(s)` 和 `DockPlus.notice(s)` 时传入实舰。编队使用 `DockPlus.notice(slot,true)`，由实舰编号核对持有状态和当前模板。重新同步后即时读取新库存。

在 Harbor 目录执行 `node dock_plus_test.js`。测试仅使用公开图鉴和模拟舰船，覆盖立绘路径、强化归并、不同库存、空槽、改装兼容、三语及编队和实舰差异。

在船坞的状态下拉框中选择「可换专武」，可以集中列出满足提醒条件的舰船。
