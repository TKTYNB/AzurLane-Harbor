# 主线关卡的敌舰样本

[关卡资料](CAMPAIGN.md) · [武器资料](ENEMY_WEAPONS.md) · [随机推演](TRIALS.md)

选定普通或困难关卡后，Harbor 用该区服的关卡编号查找可能出现的敌舰。这里记录的是公开配置中的敌舰样本。不同远征、波次和条件分支不一定在一次战斗中同时出现。实际线路、战斗难度降低、敌方技能、救援、脚本增援和环境空袭可能改变结果。

## 核对一条记录

以日服 9.3.535 的 15-4 为例。可从 [关卡表](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/sharecfgdata/chapter_template.lua) 找到编号 1504。按以下顺序查表，每步都在同一版公开配置中完成。

1. 道中取 `expedition_id_weight_list` 中权重大于零的远征。Boss 取 `boss_expedition_id`，若有[多轮旗舰战](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/sharecfg/chapter_model_multistageboss.lua)则按覆盖顺序逐战解析。15-4 的三战对应 154013、154014、154015。
2. 由[远征表](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/sharecfgdata/expedition_data_template.lua)读出等级和 `dungeon_id`。例如 13-4 的 1304000 对应战斗脚本 1305400，编号不能直接通用。
3. 在[战斗脚本](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/gamecfg/dungeon/154015.lua)中依次取 `stages → waves → spawn` 的 `monsterTemplateID`。只使用自身带 `bossData` 的条目作为该战 Boss。最后一战的 1505012 对应瑞鹤，第二战的初月与若月各有标记，两者都保留。未找到标记时构建报错，避免将高耐久护卫当成 Boss。
4. [敌舰表](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/sharecfgdata/enemy_data_statistics.lua)中缺失的字段才沿 `base` 查找。零和空数组均是有效的覆盖值。护甲取 `armor_type`，1、2、3 分别对应轻、中、重甲。瑞鹤末战基础面板为 Lv.130、中甲、耐久 322400、机动 100、防空 495。
5. 根据[等级覆盖](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/mod/battle/data/unit/battleenemyunit.lua)与 [SetEnemyAttr](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/mod/battle/data/battleattr.lua)，若生成条目指定等级则优先使用，否则取远征等级。属性为 `基础值 + 成长值 × (等级 − 1) / 1000`。耐久向上取整，其他属性保留小数。未加入风险等级、战中增益或动态伤害修正。

## 文件格式

`enemies.json` 根对象保存 `version`、`region`、`revision`、`versionName`、`checkedAt`、`sources`、`stages` 和 `weapons`。`sources` 中的链接包含构建时使用的提交号。将 `dungeons` URL 里的 `{id}` 替换成条目的 `dungeon` 即可复查。

- `stages[关卡编号]` 含 `id, stage, hard, name, chapter, mob, boss`。普通 13-4 为 1304，困难为 11304。两组样本都带远征编号和名称、战斗脚本、场景序号、波次、模板编号、名称、舰种及等级。道中 `weight` 为原始远征权重，`battle=0`。Boss 的 `battle` 从 1 起。
- 同远征同场景、同波次内，模板、等级和阶段配置相同的条目合并到 `count`。不同波次独立保留。某些条件分支会重复出现同一 Boss，例如日服 1-1 的 103 与 104 波次。不要把所有候选样本的耐久直接当成一次实战的总耐久。
- `hp, eva, aa, hit, luck, fp, trp, avi, rld, asw` 依次为耐久、机动、防空、命中、幸运、炮击、雷击、航空、装填、反潜。`armor` 可为 `light`、`medium`、`heavy` 或未知值 `null`。
- 样本中的 `weapons` 保存基础装备编号，空数组表示公开表没有基础装备。逐阶段的 `phases` 保存切换条件、增减装备列表。仅 `phaseWeapons` 提供所有阶段新增武器的去重索引，不能视为全程同时开火。根对象 `weapons` 按武器编号收录可解析的武器详情，缺记录表示未建模。
- 未解析脚本中的 `reinforcement`、`airFighter`、随机装备、条件决策或实时刷怪时刻。Boss 列表不包含护卫。模拟命中和承伤只反映已选中的样本与建模范围。

## 复查和重建

从项目根目录运行。以下命令直接替换当前区服生成的 `enemies.json`，只写入本次请求的关卡。需要全服主线时去掉 `--stage 1304 1504`。

```powershell
python -B data/test_enemies.py
$env:HARBOR_REGION = 'JP'
$rev = (Get-Content -Raw -Encoding utf8 data/campaign.json | ConvertFrom-Json).revision
python -B data/build_enemies.py --revision $rev --stage 1304 1504 --cache-dir build/enemy-samples
```

国服、国际服将环境变量设为 `CN`、`EN`，并读取 `data/regions/<区服>/campaign.json`。区服之间不共用提交号。指定完整 `--revision` 时无需请求 GitHub 分支 API。若省略该参数则查询该服的最新公开版本。可用 `--version-name` 指定显示版本号。缓存按区服和提交号隔离，仅存公开配置文本。构建脚本不执行远端 Lua。

合成测试覆盖模板继承、零值覆盖、成长、远征与战斗编号分离、多轮 Boss、阶段武器、显式标记缺失等。另用 [JP 9.3.535](https://github.com/AzurLaneTools/AzurLaneLuaScripts/tree/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP)、[CN](https://github.com/AzurLaneTools/AzurLaneLuaScripts/tree/0fecbdbd80e3aaed1da920df8dfaeeba0858158d/CN) 和 [EN](https://github.com/AzurLaneTools/AzurLaneLuaScripts/tree/86426dae522bdbad641dc022390250fabff402f7/EN) 的公开配置核对了索引。每服 120 关，聚合出 12,250 条道中和 147 条显式 Boss 样本，共引用 933 个武器编号。该数字只核对样本索引，未验证每件武器的伤害，也未实战出击。
