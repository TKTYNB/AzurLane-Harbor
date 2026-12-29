# 日服限时建造

本页进度只统计同一限时建造池中明确列名的活动舰，包含未标 UP 的可造活动舰。普通陪跑、商店或活动任务专属奖励不计入。个人自选、条件复刻与新人专属池不代表全服同时开放。

## 本次核对

本机日期 2026-12-30，时区 UTC+08。构建和有效期一律按日本时间 UTC+09。日服公开配置为 9.3.535，2026-12-29 的 [JP 修订](https://github.com/AzurLaneTools/AzurLaneLuaScripts/commit/4c8c51441c94b1676c8ac949d566422a00fad0ef)。

[日服公告 777](https://azurlane.jp/news/777) 的《私の主人公へ》（致我的主角）建造期为 2026 年 12 月 16 日维护后至 2027 年 1 月 7 日维护前。活动编号 51214。英文标题取自[英语服公告](https://azurlane.yo-star.com/news/author/azur-lane/)，活动区间和舰船以日服为准。

| 舰船 | 图鉴组 | 建造概率 | UP |
| --- | ---: | ---: | --- |
| 诺曼底 | 80504 | 1.2% | 是 |
| 乔治·莱格 | 80205 | 2% | 是 |
| 克莱蒙梭·META | 970511 | 0.5% | 否 |
| 卡萨尔 | 90115 | 2.5% | 是 |

克莱蒙梭·META 也可兑换，但仍在建造池内。空想（80110）与骑士保罗（90116）属于同一活动的奖励舰，未列入建造池。日服的[后续说明](https://azurlane.jp/news/779)另列了空想正式加入的方法和期限。活动商店截止时间不能用于判定建造期限。

## 构建与更新

从 Harbor 目录执行 `python -B data/build_banners.py`，脚本同目录仅需 `build_catalog.py` 和 `build_construction.py` 两个 Python 模块，复用公开 HTTP 读取和 JP 修订号查询。无需本地 JSON、账号或游戏连接。构建成功后以临时文件替换同目录的 `banners.json`。文件下载或表结构校验失败会报错，不发布半份数据。

每次从 GitHub 取 JP 最近修订号，所有表锁定到同一提交。只把 Lua 当作文本解析，不执行远程代码。

1. [活动配置](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/sharecfg/activity_template.lua#L38128) 提供 `type=1`、时间、建造类型、活动舰模板和该活动的 `config_client.rate_tip`。
2. [建造材料配置](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/sharecfg/ship_data_create_material.lua) 只核对建造类型。通用材料的概率提示会保留旧名单。编号 10 里仍能看到安土。当前活动必须使用活动自身的概率提示。
3. [舰船统计](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/sharecfgdata/ship_data_statistics.lua) 解析基础模板、日文名和稀有度，[图鉴组表](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/sharecfg/ship_data_group.lua) 验证组号。模板名单必须和概率提示中的所有舰名逐项对应。一般权重为百分率乘 100。UR 的 10000 代表独占该稀有度份额，仍核对稀有度总概率，不能解释成每次必得。
4. 已核对公告的活动还需与记录中的日期、名单、UP 和概率完全匹配。新活动若成功解析且各表一致，自动使用 `sourceKind="jp_config"` 及带修订号的配置链接。仅在已核实的公告记录匹配时使用 `sourceKind="official"`。未来池没有人工维护的翻译时，取各舰共同的日文活动标题，无法确认时显示活动编号。
5. [自选配置](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/4c8c51441c94b1676c8ac949d566422a00fad0ef/JP/sharecfg/activity_ship_create.lua) 中可供玩家选择的舰船不能直接视为 UP。条件池、未知结构、任一舰名或概率缺失的池单独降级，不能用部分名单判为已收齐。

## 客户端约定

- `status` 等于 `verified` 表示构建时至少一个池可核实。`pools` 按池独立列出。`uncertain` 中的未知活动不影响其他池，也不能用已确认的池替代未知池判断全局进度。没有可用池时 `status="unknown"`。
- 客户端每次展示仍须检查 `pool.verified`、非空的 `ships` 和 `start <= 当前时刻 < end`。按 `ships[].group` 比对已解锁舰船组，每项另含日文 `name`、`template`、`rarity`、`pickup` 和百分数 `rate`，可在本地旧图鉴还未更新时显示。历史解锁记录不完整时不能把缺记录直接当成未解锁。
- `configStart/configEnd` 为原始定时配置。本期原值 12 月 16 日 00:00 和 1 月 7 日 16:00 不能替代维护公告。`start/end` 是保守的可判定区间，从开服次日 00:00 起算。日间维护的结束日从 00:00 开始暂停判断，`maintenanceEnd=true`。维护当天可能仍有一段可建造时间，界面应提示以维护为准。右端点到达后即使没有刷新，也不得重用旧名单或判定已全部获得。
- `python -B data/test_banners.py` 使用本地合成配置验证多池、未 UP 活动舰、奖励排除、时间边界、异常名单和发布文件结构。
