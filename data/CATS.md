# 指挥喵与舰队面板

DPS 窗口可展开指挥喵栏。默认按本次快照中的全部舰船实例 ID 匹配游戏编队，舰船排列顺序可以不同。未持有的预排舰、重复 ID、部分匹配和多队同时命中都不会自动套用加成。选择下方的其他指挥喵可以查看技能和天赋，查看不会改变预览组合。

手动调整指挥喵或参谋喵时，对比的两支舰队使用同一手选组合。空位允许单独保留，两个位置不能使用同一只或同组指挥喵。自动模式则分别核对两队。关闭时不计算任何指挥喵加成。全部改动仅用于本地试算。

## 数据与边界

- 公开文本来自 [AzurLaneLuaScripts](https://github.com/AzurLaneTools/AzurLaneLuaScripts/tree/main/JP/sharecfg)。名称和说明按日服 ID 对齐中、英、日三套文本。属性、技能等级、升级经验和天赋条件采用日服配置。初版收录 36 种喵、171 项天赋、108 个技能等级和 30 级的喵经验表。各数据文件直达地址见本地生成的 `cats.json` 中的 `sources`。
- 基本属性使用 [commander_data_template](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/sharecfg/commander_data_template.lua)。[技能等级逻辑](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/model/vo/commander/commanderskill.lua)按当前技能 ID 读取 lv 和本级所需 exp。展开技能可查看截至当前等级的逐级说明。显示普通海域说明，特殊作战效果可能不同。
- [天赋解析](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/model/vo/commander/commandertalent.lua)按快照中已学天赋 ID 核对[天赋配置](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/sharecfg/commander_ability_template.lua)。不推断未学天赋、技能触发、弹幕、地图伤害或敌方减益。其他场景的队伍如作战档案、活动限定编组可能不在普通编队快照中。未知指挥喵、未知天赋或不完整派遣信息不计加成。
- 升级后在 Harbor 目录运行 `python -B data/build_cats.py` 可重新生成公开静态表。脚本仅从公开仓库读取配置文本，校验后原子替换本地 JSON。喵名称采用模板原名，无需读取自定义昵称。

## 算法

[日服 Commander](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/model/vo/commander/commander.lua#L312-L416)给出属性成长、倍率与条件检查逻辑。常数来自 [gameset](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/sharecfg/gameset.lua)，各属性权重来自 [commander_attribute_template](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/sharecfg/commander_attribute_template.lua)。

1. 单只指挥喵的指挥、战术、后勤分别取 `floor(基础值 + 基础值 × (等级 − 1) × 24 / 304)`。
2. 炮击权重为指挥 0.6、后勤 0.3，雷击权重为指挥 0.3、战术 0.6，航空权重为战术 0.3、后勤 0.6。设对应加权值为 x，单项加成百分数为 `6 − 1500 / (x + 250)`，保留三位小数。装填、命中、幸运没有这部分基础倍率。
3. 天赋按实际阵营和当前舰种联合筛选。两项筛选各自为空时表示该项不限。按 [CommanderConst](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/model/const/commanderconst.lua)的属性索引提取固定加值和面板比例。类型 3 的战斗效果只展示。
4. 两个位置独立计算后求和。按[日服 Ship.getProperties](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/model/vo/ship.lua#L1392-L1432)，先对舰体属性应用倍率并向下取整，再叠加固定天赋、装备和适用的科技值。若有装备倍率，原式把它与指挥喵倍率相加。单独的指挥喵倍率不会再次放大装备固定数值。

举例，Lv.1 伯克喵的三项能力是 52、65、44。炮击权重值 44.4，对应面板 +0.905%。若已学初级驱逐炮击天赋 101，驱逐舰额外获得炮击 +3，战列舰不获得这项固定值。参考[日服 Wiki 指挥喵说明](https://azurlane.wikiru.jp/?オフニャ)。

## 接口

`HarborCats.resolve(slots, pair)` 接受 `'auto'`、`'off'` 或两个实例 ID 组成的数组。空位用 0 表示。只有 `status === 'match'` 的组合会计算静态属性。`HarborCats.bonus(resolved, nation, hullType)` 返回 `{ratio, flat}` 或 `null`。两个数组顺序均是炮击、雷击、航空、装填、命中、幸运，ratio 使用小数增量。界面入口为 `HarborCats.render(slots, pair)`，调整预览调用 `Damage.setCats(pair)`。

## 第一次带猫

「指挥喵整理」顶部可以切换战列、航母、巡洋、驱逐或潜艇队。每个示例都从当前快照的保留名单中挑选，给出司令和参谋的位置以及下一步练级建议。各示例可以重复用猫。点击猫名可以对照游戏客户端名称、等级和天赋。编号仅用于区分本地副本。

常规猫的等级、技能和天赋各自计算。先在游戏内锁好主力猫，带去出击或放进喵窝。普通猫每 5 级有一个天赋点，先看该队能实际使用的属性。技能 1 升 2 需要一只同名猫，2 升 3 再需三只。陪玩会消耗素材，特殊猫请以游戏内说明为准。参考[日服入门公告](https://www.azurlane.jp/news/325)和[指挥喵资料](https://wiki.biligame.com/blhx/指挥喵)。

只有同一模板的更高等级猫能完整覆盖天赋、技能等级不低，且这只猫未派遣、没有特殊天赋、等级为 1、技能无投入，才列作退役候选。多项天赋分散在不同猫上时不能合并当作完整替代。快照不保证含锁定、喵窝或特殊编队，操作前请回游戏确认。标记保留只影响本地建议。

编队页的「带猫 · 带潜艇」按舰队顺序分配，避免多队重复使用同一只猫。同名猫不能同时进入同一队。结合基础技能位置、适用舰种、天赋和中甲 60 秒静态 DPS 选择。潜艇从船坞按等级取不同舰船组，另列出游戏里保存的潜艇队。勾选只在本次出击检查里有效，无法据此判断游戏的支援开关是否开启。
