# 后宅和心情

在「后宅」选择目标心情。31 对应脱离低心情，121 对应出击经验加成，150 为回满。右侧选舰可比较三种安排的等待时间。表中的时间是按上次同步后不再出击、无额外加成估算的剩余时长。

| 场所 | 普通舰每 6 分钟 | 誓约舰每 6 分钟 | 自然恢复上限 |
| --- | ---: | ---: | ---: |
| 宅外 | 2 | 3 | 119 |
| 一楼训练 | 4 | 5 | 150 |
| 二楼休息 | 5 | 6 | 150 |

- 宅外已有的高心情会保留。未计入温泉、临时道具和新发生的战斗。同步后继续出击时，可手动校准单舰心情或重新同步。
- 「推荐换班」先处理心情不高于 30 的舰，再优先当前本地编队，随后按心情从低到高排。二楼优先。只用空位和已经达标的成员。手动安排时也优先替换达标舰。要提前让人离开，可点卡片右上角的减号。
- 预排和校准只记录在当前浏览器，假设调整当下就生效。请按清单在游戏里完成换人。可撤销上一步或还原上次同步名单。新快照会使旧的本地预排失效。
- 日服[后宅数据](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/net/protocol/p19_pb.lua)包含楼层、容量和实例号，不标出具体床位。校验人数、模板和实例后才显示入住名单。缺少有效名单会标明模拟状态，以两层各六个空位供预排。
- [日服心情时钟](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/model/proxy/bayproxy.lua#L104-L170)以全港为单位。上次恢复时间加 360 秒得到下一次。只有当登录和采集时间处于同一有效周期时使用校验过的时钟，否则按同步后 6 分钟为第一跳估算。达到目标所需跳数等于心情缺口除以每跳回复量后向上取整。
- [日服舰船配置](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/model/vo/ship.lua#L1-L34)、[心情分档](https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/sharecfg/energy_template.lua)、[后宅资料](https://wiki.biligame.com/blhx/后宅)与[心情说明](https://wiki.biligame.com/blhx/心情)可交叉核对。

在项目目录执行 `node dorm_test.js` 和 `python -B -m unittest research_test` 可检查计时、容量、优先级和离线数据读取。
