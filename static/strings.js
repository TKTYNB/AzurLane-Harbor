let lang=localStorage.harborLang||'cn';
const tr=(cn,en,jp)=>({cn,en,jp})[lang]||cn;
const labels={
 cats:['指挥喵整理','Meowfficers','オフニャ整理'],
 fullUpdate:['全量更新','Full update','一括更新'],bannerUpdate:['只更新卡池','Pools only','建造のみ更新'],
 theory:['理论配装','DPS gear','理論装備'],
 home:['母港','Home','母港'],dorm:['后宅','Dorm','寮舎'],research:['科研中心','Research','開発艦'],onlyLocked:['仅未解锁','Locked only','未入手のみ'],jump:['跳转','Go','移動'],pageNo:['页码','Page','ページ番号'],
 availability:['获取状态','Availability','入手状況'],pin:['设为看板舰','Set as secretary','秘書艦に設定'],pinned:['当前看板舰','Secretary','秘書艦'],
 items:['道具与图纸','Materials','アイテム'],blueprint:['持有设计图','Blueprints held','所持設計図'],
 fleet:['编队','Fleets','編成'],dock:['船坞','Dock','ドック'],album:['舰船图鉴','Archive','艦船図鑑'],gear:['装备库','Equipment','装備庫'],
 sources:['数据与设置','Data & settings','データと設定'],sync:['同步账号','Sync account','同期'],light:['日间','Light','ライト'],dark:['夜间','Dark','ダーク'],
 load:['读取游戏编队','Load in-game fleet','ゲームの編成を読込'],draft:['方案','Plan','プラン'],new:['新建方案','New plan','新規作成'],rename:['重命名','Rename','名前変更'],delete:['删除','Delete','削除'],undo:['撤销','Undo','元に戻す'],
 import:['导入 JSON','Import JSON','JSON 読込'],export:['导出 JSON','Export JSON','JSON 出力'],recommend:['推荐编队','Recommend','おすすめ編成'],opt:['自动配装','Auto-equip','自動装備'],
 save:['保存','Save','保存'],cancel:['取消','Cancel','キャンセル'],close:['关闭','Close','閉じる'],back:['返回','Back','戻る'],ok:['确认','Confirm','確認'],
 main:['主力舰队','Main fleet','主力艦隊'],front:['先锋舰队','Vanguard','前衛艦隊'],flag:['旗舰','Flagship','旗艦'],lead:['领舰','Lead','先頭'],
 switch:['换舰','Change ship','艦船変更'],remove:['移除','Remove','外す'],choose:['选择舰船','Pick a ship','艦船選択'],add:['加入编队','Add to fleet','編成する'],
 edit:['调整装备','Edit loadout','装備変更'],stock:['调配清单','Checklist','調達リスト'],now:['当前装备','Equipped','装備中'],equipped:['本舰','On ship','装備中'],warehouse:['闲置','In storage','倉庫'],borrow:['调拨','Transfer','移動'],missing:['缺少','Missing','不足'],empty:['空位','Empty','空き'],
 how:['获取途径','How to obtain','入手方法'],find:['查找获取途径','Find acquisition info','入手先を検索'],search:['搜索中、英、日文名称或 ID','Search any name or ID','名前・ID で検索'],none:['没有符合条件的结果','No matches','該当なし'],all:['全部','All','すべて'],
 locked:['未解锁','Locked','未入手'],unlocked:['已解锁','Unlocked','入手済'],owned:['持有','Owned','所持'],past:['曾拥有','Previously owned','過去に所持'],unowned:['未持有','Not owned','未所持'],
 type:['舰种','Hull','艦種'],nation:['阵营','Faction','陣営'],rarity:['稀有度','Rarity','レア度'],level:['等级','Level','レベル'],aff:['好感','Affinity','好感度'],marry:['已誓约','Oathed','ケッコン'],mood:['心情','Morale','コンディション'],skills:['技能','Skills','スキル'],max:['上限','Cap','上限'],retro:['改造','Retrofit','改造'],art:['查看立绘','View artwork','立ち絵'],normal:['默认','Default','通常'],
 eq:['装备','Gear','装備'],sp:['特殊兵装','Augment','特殊装備'],equips:['常规装备','Gear','通常装備'],spweapons:['特殊兵装','Augments','特殊装備'],worn:['已穿戴','In use','装着中'],total:['总数','Total','合計'],catalog:['全部图鉴','All items','全図鑑'],replace:['替换','Replace','変更'],equip:['装上','Equip','装備する'],clear:['卸下','Unequip','外す'],detail:['详情','Details','詳細'],
 balanced:['均衡','Balanced','バランス'],boss:['攻坚','Boss','ボス戦'],mob:['道中','Clearing','道中'],apply:['使用推荐','Use lineup','編成に反映'],preview:['推荐预览','Preview','おすすめ確認'],
 next:['下一页','Next','次へ'],prev:['上一页','Previous','前へ'],refresh:['更新图鉴数据','Update catalog','図鑑を更新'],syncing:['同步中','Syncing','同期中'],wait:['请稍候…','Working…','処理中…'],retry:['重试','Retry','再試行'],start:['开始同步','Start sync','同期開始'],
 error:['操作失败','Unable to complete','処理に失敗しました'],saved:['已保存到本机','Saved locally','この端末に保存しました'],invalid:['请检查编队 JSON 的格式、舰种或装备兼容性','Check the JSON format, positions and equipment compatibility.','JSON 形式・配置・装備の適合性をご確認ください。'],
 defaultName:['第一舰队','Fleet 1','第一艦隊'],game:['游戏编队','In-game fleet','ゲーム編成'],reset:['清除筛选','Reset filters','条件リセット'],
 artFail:['立绘暂不可用','Artwork unavailable','立ち絵を表示できません'],supply:['账号资源','Resources','資源'],oil:['石油','Oil','燃料'],gold:['物资','Coins','資金'],
};
const L=k=>labels[k]?tr(...labels[k]):k;
const hulls={1:['驱逐','DD','駆逐'],2:['轻巡','CL','軽巡'],3:['重巡','CA','重巡'],4:['战巡','BC','巡戦'],5:['战列','BB','戦艦'],6:['轻航','CVL','軽母'],7:['航母','CV','空母'],8:['潜艇','SS','潜水'],10:['航战','BBV','航戦'],12:['维修','AR','工作'],13:['重炮','BM','砲艦'],17:['潜母','SSV','潜母'],18:['超巡','CB','超巡'],19:['运输','AE','運送'],20:['导驱','DDG-V','ミ駆前'],21:['导驱','DDG-M','ミ駆主'],22:['风帆潜','IX-S','風帆潜'],23:['风帆前','IX-V','風帆前'],24:['风帆主','IX-M','風帆主']};
const factions={1:['白鹰','Eagle Union','ユニオン'],2:['皇家','Royal Navy','ロイヤル'],3:['重樱','Sakura Empire','重桜'],4:['铁血','Iron Blood','鉄血'],5:['东煌','Dragon Empery','東煌'],6:['撒丁','Sardegna','サディア'],7:['北方联合','Northern Parliament','北方連合'],8:['自由鸢尾','Iris Libre','アイリス'],9:['维希教廷','Vichya','ヴィシア'],96:['飓风','Tempesta','テンペスタ'],97:['META','META','META'],98:['其他','Other','その他']};
const gearTypes={1:['驱逐炮','DD guns','駆逐砲'],2:['轻巡炮','CL guns','軽巡砲'],3:['重巡炮','CA guns','重巡砲'],4:['战列炮','BB guns','戦艦砲'],5:['鱼雷','Torpedoes','魚雷'],6:['防空炮','AA guns','対空砲'],7:['战斗机','Fighters','戦闘機'],8:['鱼雷机','Torpedo bombers','攻撃機'],9:['轰炸机','Dive bombers','爆撃機'],10:['设备','Auxiliary','設備'],11:['超巡炮','CB guns','超巡砲'],12:['水上机','Seaplanes','水上機'],13:['潜艇鱼雷','SS torpedoes','潜水魚雷'],14:['反潜设备','ASW','対潜'],15:['反潜机','ASW aircraft','対潜機'],17:['直升机','Helicopters','ヘリ'],18:['货物','Cargo','貨物'],20:['导弹','Missiles','ミサイル']};
