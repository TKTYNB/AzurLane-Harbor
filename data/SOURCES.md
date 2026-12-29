# 图鉴数据与图片来源

图鉴只包含游戏公开配置和网页链接。玩家的持有状态、练度、装备数量需要另行导入。构建脚本不连接游戏服务器，不读取账号数据，也不会请求图片文件。

在 Harbor 目录下运行以下命令可以更新图鉴。需要 Python 3.10 或更高版本、互联网连接，无需额外安装库。

    python -X utf8 -B data/build_catalog.py

脚本读取公开表格的文本，不运行下载的代码。内容通过基础检查后才替换当前文件。若 BWiki 临时不可用而本机有旧图鉴，将沿用之前匹配过的页面标题，顶层 `wiki_index` 显示 `cached`。首次构建没有缓存时从公开配置中的名称和 T 级推测页面，标为 `names`，部分百科链接可能无法命中。若游戏配置读取失败则保留原有图鉴。

## 配置和名称

- [日服公开统计表](https://github.com/AzurLaneTools/AzurLaneLuaScripts/tree/main/JP/sharecfgdata) 和 [日服图鉴分组表](https://github.com/AzurLaneTools/AzurLaneLuaScripts/tree/main/JP/sharecfg) 决定角色、装备和特殊兵装的范围。舰船以 ship_data_group 的 group_type 为准，排除隐藏记录、非图鉴角色和战斗用临时模板。科研船、联动、META 和布里保留。图鉴收录不代表当期可获取。
- 日文名称来自日服表，另用[国服配置](https://github.com/AzurLaneTools/AzurLaneLuaScripts/tree/main/CN)和[英文服配置](https://github.com/AzurLaneTools/AzurLaneLuaScripts/tree/main/EN)按相同模板 ID 对照。国服名称占位符使用 name_code 表展开。阵营与装备分类采用中文简称。
- 舰船的 slots 是满突破、未改造时的五个装备位。retro_slots 表示默认改造形态。遇到多种改造形态、未突破舰或未满破舰时，以 templates 中实际模板 ID 的 slots、type 和 sp 为准。sp 取自 can_get_proficency。retrofit 表示存在改造路线，不代表玩家已完成改造。retro_rarity 是基础稀有度加一、上限为 6 的图鉴展示值。
- 同一装备不同强化等级按基础 ID 合并，不同 T 级保留为独立条目。equip_base 和 spweapon_base 分开使用，二者的数字 ID 可能相同。max_level 为表内最高强化级别，装备禁用舰种见 forbidden，同舰互斥组见 equip_limit。特殊兵装按 unique 和 usability 判断适用范围，空的 usability 回退到 spweapon_type 的可用舰种。

## 获取途径与图片

- [碧蓝航线 BWiki 碧蓝海事局装备数据](https://wiki.biligame.com/blhx/模块:装备数据) 提供页面名称。索引结合 sub_equips 中的 ID、T 级和是否为特殊兵装进行匹配。wiki 指向具体 T 级页面，可查看整装获取、设计图掉落等条目，wiki_group 则指向总览。wiki_exact 为索引是否命中，不能保证页面一直可访问或获取资料完整。[舰娘数据索引](https://wiki.biligame.com/blhx/模块:舰娘数据) 另用于匹配舰船页面。
- 舰船的头像、立绘由 [iujab/azurlane-images](https://github.com/iujab/azurlane-images) 提供。装备和特殊兵装图标使用 [xyz-alpha/AzurLaneFleet](https://github.com/xyz-alpha/AzurLaneFleet)，备用地址来自 [twocanoftuna/AzurLaneFleet](https://github.com/twocanoftuna/AzurLaneFleet)。少数图片使用对应 BWiki 原文列出的图片地址，详情见同条目的 wiki 链接。
- 部分立绘由人物、舰装和背景等图层组成。图鉴根据公开文件目录优先选用带有 _renwu 和 _rw 等后缀的人物层。信浓、俾斯麦 Zwei 等另有特殊图层，按预览核对后的文件名匹配。人物层可能省略舰装、背景或特效。若获取图片目录失败，则优先沿用本地 art_assets 索引。
- 图像版权归 Manjuu、Yongshi、Yostar 或相关权利人所有。本工具仅供个人非商业资料查阅，图片不随图鉴分发。显示图片时会向外部图片服务请求对应资源。离线、访问频率过高、图床迁移或新内容上线后，部分图片与页面可能暂不可用。备用图床的更新进度有差异。

## 初版核验

初版收录 913 个舰船分组（含 110 种改造路线）、927 个基础装备 ID 和 273 个特殊兵装基础 ID。三个语种名称均已填充。舰船原形及改造的头像、立绘和装备类主图逐项对照了社区图床的公开文件目录。图床外的 2 幅立绘与 5 个装备图标均以 HTTP HEAD 确认其图片类型，其他资源按类型抽查。未逐张检查画面内容。

已在浏览器中预览新泽西、信浓、俾斯麦 Zwei、拉菲 II、武藏、关岛、独角兽改、圣地亚哥改、乌尔里希·冯·胡滕、埃吉尔、海伦娜改、云仙、阿尔萨斯、白凤、埃尔德里奇改以及部分特殊分层角色的人物图。

## 获取来源与开放状态

在 Harbor 目录更新图鉴后，执行下列命令重建 sources.json。常规更新读取日服配置、建造时间、主线掉落和活动表；单舰补充资料沿用已验证的本地记录。

    python -X utf8 -B data/build_sources.py

可选参数 --refresh-pages 会额外检查一批常规表格未覆盖的单舰攻略页面，耗时更长。公开表暂时不可用时，脚本保留上次可用的记录。cached 标出本次复用的主表。日期基于日本时间，JSON 中的状态是生成时快照。

### 数据依据

- 日服[舰船图鉴配置](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/sharecfg/ship_data_group.lua)按分组 ID 提供建造池、推荐关卡、活动、勋章支援、商店、科研与任务信息。[国服配置](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/CN/sharecfg/ship_data_group.lua)仅用于活动中文名检索，不用来判定日服当前可获得性。
- 日服社区 Wiki 的[建造时间速查表](https://azurlane.wikiru.jp/?建造時間早見表)、[主线掉落表](https://azurlane.wikiru.jp/?ドロップ一覧)、[第十六章](https://azurlane.wikiru.jp/?第十六章)、[活动列表](https://azurlane.wikiru.jp/?イベント一覧)及各舰攻略页补充建造时间、关卡和历史活动途径。比如杜威的图鉴推荐海域为 13-3，[杜威页面](https://azurlane.wikiru.jp/?デューイ)记录道中掉落，第十六章页面另列 16-2。补充记录可能有遗漏或与游戏后续更新不同。
- 特定活动还参考了日服官方公告 [757](https://www.azurlane.jp/news/757)、[771](https://www.azurlane.jp/news/771)、[773](https://www.azurlane.jp/news/773)、[777](https://www.azurlane.jp/news/777) 和 [779](https://www.azurlane.jp/news/779)。活动结束和兑换截止可能不同。公告补充项随脚本维护，更新时不会自动确认后续所有活动或复刻。

### 查询口径

1. 一个角色可以同时拥有多个来源。活动、联动、打捞、兑换、建造等标签包括历史途径。限时建造耗时仅说明该舰曾进入相应建造池。已被移出常驻池的历史耗时单列在 historical_build_time。
2. 常驻途径包含有条件解锁、商店随机刷新、随机支援和档案海域掉落。常驻不意味着购买或出货有保证。maps 是主线关卡，recommended_maps 为日服配置推荐的子集。event_maps 仅记录能对应到活动的部分关卡，不穷举全部活动掉落。
3. 限时活动仅指人工核对过公告、且生成日位于已知活动期间内的记录。维护当天需以实际开关服时间为准。其余活动记录反映曾经的获取方式。暂未确认开放、联动限定和轮换或任务均不代表永久绝版。未收录的活动和复刻需要查阅[日服公告](https://www.azurlane.jp/)。
4. 每舰的 refs 对应顶层 references 来源。特殊标记 wiki 使用该舰自身的日服攻略链接。中文页面链接 wiki_cn 仅为对照。图鉴全量更新不依赖玩家数据。

### 主线掉落节点

每舰的 `boss_maps` 仅列明文记载只在 Boss 战掉落的关卡，`mob_maps` 仅列有道中掉落记录的关卡。未标注关卡的节点类型待核实。两栏逐关人工维护，不从稀有度或同舰其他地图推断。

- 日服社区攻略分别列出 [10-4 神通](https://pasokau.com/ijn_jintsuu)、[13-4 邦克山](https://pasokau.com/uss_bunker_hill)、[14-4 新奥尔良](https://pasokau.com/uss_new_orleans)、[15-4 休斯敦II](https://pasokau.com/uss_houstonii)、[16-4 藤波](https://pasokau.com/ijn_fujinami) 的 Boss 限定标记。[第十五章](https://azurlane.wikiru.jp/?第十五章)还记录 15-4 的前两次中枢战也可能掉落休斯敦II。
- [第十章](https://azurlane.wikiru.jp/?第十章)、[第十一章](https://azurlane.wikiru.jp/?第十一章)、[第十二章](https://azurlane.wikiru.jp/?第十二章)和[杜威](https://azurlane.wikiru.jp/?デューイ)页面直接区分部分关卡的 Boss 和道中掉落。7-4 凤翔参考[海域攻略](https://wikiwiki.jp/onjazurlane/海域攻略)和[玩家记录](https://azurlane.wikiru.jp/?コメント/鳳翔)。[7-3 五十铃](https://ameblo.jp/hitasurarakushite/entry-12811056618.html)与[9-2 拉德福特、杰金斯](https://azurlane.wikiru.jp/?コメント/ラドフォード)为日服玩家报告，可信度低于图鉴或公告。请在游戏战斗前的掉落预览复核。

## 研发与科研项目

「更新图鉴数据」会运行 `research_build.py`，写入 data/research.json。静态资料来自 [AzurLaneTools 的日服配置](https://github.com/AzurLaneTools/AzurLaneLuaScripts/tree/main/JP)。使用 ship_data_blueprint、task_data_template、ship_strengthen_blueprint 等配置核对开发任务、阵营与舰种组合、每级经验需求、天运是否开放和专属蓝图。技术项目读取 technology_data_template，追赶进度对应 technology_catchup_template。中文与英文任务名按相同任务 ID 对照，科研项目分类为日语译名，编号取自同 ID 的国服配置。

同步时将日服科研与任务记录和道具库存对应，生成 account/research.json。账号文件与静态资料分开。更新静态资料不会改变已保存的任务记录，新配置在下次同步时应用。未收到完整科研记录时，船坞、仓库与基础信息仍可使用。蓝图缺口只抵扣该舰专属库存。经验任务推荐使用实际阵营和舰种组合，队伍与装备沿用本地方案的校验逻辑。

港湾日夜背景由 OpenAI 图像生成工具创作，保存在本机。选择的舰船立绘和缩略图仍使用前述社区图源。
