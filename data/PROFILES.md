# 本地区服与账号

## 选择客户端

点击顶栏的区服按钮，可以切换已有档案、修改本地显示名，或为另一个角色打开空白区服。空白区服不会生成或清空任何快照。资料库未就绪时先执行该区服的「全量更新」。同步前按[模拟器指引](MUMU.md)核对区服和实例。最终归档取决于所选客户端实际登录的角色。更改显示名只影响本地列表。

| 区服 | 对应 Android 客户端 | 活动时间 | 验证情况 |
|---|---|---|---|
| JP | [com.YoStarJP.AzurLane](https://play.google.com/store/apps/details?id=com.YoStarJP.AzurLane) | JST | 原版日服同步有实机记录 |
| CN | [com.bilibili.azurlane](https://wiki.biligame.com/blhx/%E7%A2%A7%E8%93%9D%E8%88%AA%E7%BA%BF10%E6%9C%8816%E6%97%A509%3A00%E6%B8%AF%E5%8C%BA%E6%94%B9%E5%BB%BA) | UTC+8 | B 服官包，未实机验证 |
| EN | [com.YoStarEN.AzurLane](https://play.google.com/store/apps/details?id=com.YoStarEN.AzurLane) | UTC−7 | 未实机验证 |

本次开发仅做离线测试。对照了 [JP](https://github.com/AzurLaneTools/AzurLaneLuaScripts/tree/main/JP/net/protocol)、[CN](https://github.com/AzurLaneTools/AzurLaneLuaScripts/tree/main/CN/net/protocol)、[EN](https://github.com/AzurLaneTools/AzurLaneLuaScripts/tree/main/EN/net/protocol) 的 common、p11、p12、p14、p15、p17、p19、p20、p25、p63 定义，核对时内容相同。公开定义仅能支持格式兼容性判断。能否收到相应明文、字段是否齐全及数值是否正确，要在各服分别确认。无法校验时不更新档案。未适配其他渠道包，也不会尝试解密或主动请求游戏服务。

## 保存与隔离

- `account/` 保留原版日服快照。首次关联需满足旧档数据完整、指挥官等级不降低、旧船坞非临时舰的实例编号与舰船组组合至少 90% 重合且至少涵盖 20 种舰船。此判断是兼容旧档的启发式方法，证据不足会另建档案。关联后的日服写入 `profiles/legacy-jp/`，原目录保持不变。
- 后续以区服、角色编号和注册时间组成的 SHA-256 摘要区分账号。目录名使用区服和摘要前 20 位，写入前比对完整摘要。缺少身份字段、摘要冲突或档案异常时停止保存。元数据不保存原始角色编号或注册时间。摘要是可关联的本地标识，分享文件前仍应移除 `account/` 和 `profiles/`。
- 船坞、仓库、其他养成数据与档案元数据一起提交，写入异常会尝试还原。科研单独标明是否可用，时间不一致时不可展示。别名保存在 `profiles/aliases.json`。当前标签页的档案独立选择，浏览器中的本地编队和看板舰按档案分开，旧日服继续沿用原键。
- 资料库使用 `data/`、`data/regions/CN/`、`data/regions/EN/`。更新时对子进程设置 `HARBOR_REGION`，仅发布对应区服的校验结果。`economy.json` 为共用参数。档案时间为电脑本地时间，活动时间按表中对应服显示。

## 离线验证

在 Harbor 目录运行 `python -B -m unittest profiles_test server_test mumu_discovery_test update_static_test`，另运行 `node profiles_test.js`、`node sync_guide_test.js` 和 `node banner_test.js`。测试使用临时文件、模拟设备响应、本地回环测试服务与已打包的公开资料，不启动模拟器或真实同步。
