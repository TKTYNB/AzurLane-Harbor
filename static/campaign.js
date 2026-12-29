/* Campaign recommendations. Threats come from the chapter guides linked below.
 * Selection points are local preferences, never game requirements or pass rates. */
(function(root){
 'use strict';
 const guides={
  9:'https://gamewith.jp/azurlane/article/show/80219',
  10:'https://jpneet.com/game/azur-ep10/',
  11:'https://www.inoino-subcal.com/entry/2018/04/20/070000',
  12:'https://gamewith.jp/azurlane/article/show/109652',
  13:'https://pasokau.com/stage13_normal',
  14:'https://pasokau.com/stage14_normal',
  15:'https://pasokau.com/mainstory15_normal',
  16:'https://pasokau.com/stage16_normal'
 };
 const chapterNames=['','一','二','三','四','五','六','七','八','九','十','十一','十二','十三','十四','十五','十六'];
 const topics={
  13:'13图模块化组队思路',
  15:'碧蓝海事局第十五章专题攻略',
  16:'主线第16章开荒指南'
 };
 const wiki=title=>'https://wiki.biligame.com/blhx/'+encodeURIComponent(title);
 const tactics={
  basic:[
   '先稳住旗舰与先锋领舰。道中靠续航连续作战，Boss 战看持续输出。',
   'Protect the flagship and lead vanguard. Favor recovery for repeated fights and sustained damage for the boss.',
   '旗艦と前衛先頭を守り、道中は連戦の回復、ボスは継続火力を重視します。'
  ],
  escort:[
   '自爆艇会威胁后排。道中优先带副炮的战列或战巡，留意旗舰起火。',
   'Bomb boats threaten the back line. Favor a BB or BC with secondary guns and protect the flagship from fires.',
   '自爆ボート対策に副砲を積んだ戦艦・巡戦を道中へ。旗艦の炎上にも注意。'
  ],
  aviation:[
   '持续空袭会消耗后排。两队都重视防空炮和自动迎击，Boss 队兼顾集火。',
   'Repeated air attacks wear down the back line. Bring AA guns and interceptors on both fleets, with burst damage for the boss.',
   '連続空襲に備えて両隊に対空砲と自動迎撃機を用意し、ボス戦では集中火力も確保。'
  ],
  command:[
   '空袭与指挥舰增伤叠加。两队优先防空和迎击，保留水面炮火处理防空舰与指挥舰。',
   'Command ships amplify incoming damage. Prioritize AA and interception on both fleets, with guns to clear AA and command ships.',
   '空襲と指揮艦の強化が重なる海域。両隊で対空・迎撃を優先し、防空艦と指揮艦に砲撃も用意。'
  ],
  night:[
   '夜战注意隐蔽和贴近的自爆艇、量产舰。道中优先速射副炮与回复，Boss 队保留持续炮火。',
   'At night, watch concealment and rushing boats. Favor rapid secondary fire and healing for mobs, sustained guns for the boss.',
   '夜戦の隠蔽と自爆ボート・量産艦の接近に注意。道中は速射副砲と回復、ボスは継続砲撃を重視。'
  ],
  raid:[
   '密集空袭持续压迫后排。两队都优先防空和自动迎击，另核对地图的航母支援舰队。',
   'Heavy raids pressure both back lines. Prioritize AA and interception on both fleets. Check the map’s separate carrier support fleet.',
   '激しい航空攻撃に備え、両隊で対空と自動迎撃を最優先。海域の空母支援艦隊も確認。'
  ],
  ambush:[
   '前半仍有夜战隐蔽。用副炮拦截量产型阳炎，持续炮击处理高耐久战舰，留意旗舰起火。',
   'Night concealment applies. Use secondary guns against rushing Kagerō units, sustained fire against battleships and watch flagship fires.',
   '前半は夜間隠蔽あり。副砲で量産型カゲロウを迎撃し、継続砲撃で高耐久戦艦を処理。旗艦の炎上に注意。'
  ],
  fog:[
   '后半空袭显著增强。两队优先防空和迎击，兼顾航空视野。战场迷雾会影响索敌与路线。',
   'Raids intensify here. Prioritize AA and interception on both fleets, plus aviation for visibility. Fog affects scouting and routing.',
   '後半は航空攻撃が激化。両隊で対空・迎撃と航空による視界を重視。戦場の霧で索敵や進路が変わります。'
  ]
 };

 function describe(stage){
  const match=String(stage?.stage||'').match(/(\d+)-(\d+)/);
  const chapter=Number(stage?.chapter||match?.[1]),node=Number(match?.[2]||0);
  if(!Number.isInteger(chapter)||chapter<1||chapter>16)return null;
  const hard=!!stage.hard,late=node>=3;
  let key='basic';
  if(chapter===10||chapter===11)key='escort';
  if(chapter===12)key='aviation';
  if(chapter===13)key='command';
  if(chapter===14)key='night';
  if(chapter===15)key='raid';
  if(chapter===16)key=late?'fog':'ambush';
  const aa={basic:0,escort:1,aviation:3,command:3,night:1,raid:3,ambush:2,fog:3}[key];
  const asw=chapter===16||([14,15].includes(chapter)&&late);
  const boats=['escort','night','ambush'].includes(key);
  const fire=[10,11,13,14,16].includes(chapter);
  const map=wiki('第'+chapterNames[chapter]+'章');
  const hardGuide=hard&&[13,14].includes(chapter);
  const url=hardGuide?`https://pasokau.com/stage${chapter}_hard`:guides[chapter]||map;
  const reference=topics[chapter]&&!hard?wiki(topics[chapter]):map;
  return {key,chapter,node,hard,aa,asw,boats,fire,url,reference,hardGuide,
   mobLevel:stage.mobLevel,bossLevel:stage.bossLevel,single:stage.fleets===1||chapter===1};
 }
 const carrier=t=>t===6||t===7;
 const artillery=t=>[4,5,10,13].includes(t);
 const value=x=>Number.isFinite(x)&&x>0?x:0;
 const scale=(x,limit)=>Math.min(1,value(x)/limit);
 const typeOf=s=>typeof htype==='function'?htype(s):s.type;
 const aaScale={basic:0,escort:.12,aviation:.76,command:1,night:.16,raid:1.2,ambush:.32,fog:1.1};

 // Include ships outside the short role list if their actual template has
 // multiple AA mounts. This is potential, not an estimate of kills per wave.
 function aaSpecialist(s,tags){
  if(tags.includes('aa'))return true;
  const mounts=typeof combatData!=='undefined'&&combatData?.ships?.[s.template_id]?.mounts;
  if(!mounts)return false;
  return cat.templates?.[s.template_id]?.slots?.some((types,j)=>
   mounts[j]>1&&(types.includes(6)||types.includes(21)))||false;
 }

 function bonus(profile,s,i,values={},tags=[],d={}){
  if(!profile||!s||!Number.isInteger(i)||i<0||i>11)return 0;
  const all=d.solo||profile.single;
  if(all&&i>=6)return 0;
  const r=i%6,main=r<3,mob=i<6,boss=!mob||all,type=typeOf(s);
  const aa=aaScale[profile.key]||0;
  const hp=scale(values.durability,7500),eva=scale(values.dodge,170);
  const output=scale(Math.sqrt(value(values.dps)),60);
  let points=output*(boss?64:29);
  // Compare against the game's level ceiling, including for ships still
  // waiting for a limit break. Enemy levels above 125 are shown as-is.
  const enemy=boss?profile.bossLevel:profile.mobLevel;
  if(value(enemy)&&value(s.level)){
   const gap=Math.min(enemy,125)-s.level;
   points-=Math.min(72,Math.max(0,gap)*(profile.hard?4:3));
  }
  if(main){
   if(r===1&&mob&&tags.includes('sustain'))points+=82;
   if(r===0)points+=hp*22;
   if(artillery(type)){
    points+=scale(values.cannon,500)*(boss?17:10);
    if(profile.boats&&r===0)points+=39;
    if(profile.key==='command'&&r===0)points+=17;
   }
   if(carrier(type)){
    points+=scale(values.air,550)*(boss?18:10);
    points+=aa*(r===2?42:16);
   }
  }else{
   const lead=r===3;
   points+=hp*(lead?38:12)+eva*(lead?15:11);
   if(lead&&tags.includes('frontTank'))points+=25;
   if(profile.asw&&mob&&[1,2,20].includes(type)){
    points+=(r===5?45:14)*scale(values.antisub,200);
   }
  }
  // AA concentration in the middle vanguard slot leaves the lead slot for
  // a tank and the rear slot for ASW. Tag and panel points are independent.
  points+=aa*scale(values.antiaircraft,450)*(main?14:40);
  if(!main&&aa&&aaSpecialist(s,tags))points+=aa*(r===4?51:15);
  if(d.goal&&d.goal!=='push')points*=.25;
  return points;
 }

 function inspect(slots,copies){
  const result={count:0,levels:[],aa:0,air:0,asw:0,secondary:0,guns:0,carriers:0,healers:0,mainGuns:0,strike:0,
   lead:false,aaTag:false,missing:0,hasIntercept:typeof root.Engine?.intercepts==='function'};
  for(const [r,slot] of slots.entries()){
   if(!slot)continue;
   const s=typeof byId==='undefined'?slot:byId.get(slot.id);
   if(!s||s.group!==slot.group)continue;
   const t=typeOf(s),tags=root.Engine?.roles?.(s.group)||[];
   result.count++;
   if(value(s.level))result.levels.push(s.level);
   const healing=root.Squad?.healing?.(s,r,slot,copies?.[r])??tags.includes('sustain');
   if(healing)result.healers++;
   if(r===3)result.lead=tags.includes('frontTank')||[3,18].includes(t);
   if(r>=3&&aaSpecialist(s,tags))result.aaTag=true;
   if(r<3&&artillery(t))result.guns++;
   if(r<3&&carrier(t))result.carriers++;
   for(const [j,id] of (slot.gear||[]).entries()){
    if(!id)continue;
    if(copies?.[r]?.[j]?.status==='missing'){result.missing++;continue}
    const type=cat.equips[id]?.type;
    if(type===6||type===21)result.aa++;
    if(type===14||type===15)result.asw++;
    if(r<3&&artillery(t)&&type===4)result.mainGuns++;
    if(r<3&&carrier(t)&&(type===8||type===9))result.strike++;
    if(result.hasIntercept&&root.Engine.intercepts(id))result.air++;
    if(r<3&&artillery(t)&&j>0&&(type===1||type===2))result.secondary++;
   }
  }
  return result;
 }
 function fleetLine(p,slots,copies,k,solo){
  const a=inspect(slots,copies),mob=k===0,boss=solo||!mob;
  let title=mob?tr('道中','Mobs','道中'):'Boss';
  if(solo)title=tr('全清','All fights','全戦');
  if(!a.count)return `<div class="cp-line"><b>${title}</b><span>${tr('尚未编队','Empty fleet','未編成')}</span></div>`;
  const metrics=[],risks=[];
  const any=tr('炮舰 / 航母','Guns / CV','砲艦 / 空母');
  metrics.push(`${any} ${a.guns}/${a.carriers}`);
  if(a.levels.length){
   const low=Math.min(...a.levels),enemy=boss?p.bossLevel:p.mobLevel;
   metrics.push(tr('最低','Min','最低')+' Lv.'+low+(value(enemy)?' / '+tr('敌','Enemy','敵')+' '+enemy:''));
   if(value(enemy)&&low<Math.min(enemy,125))risks.push(tr('低等级舰易掉队','Check underleveled ships','低練度艦に注意'));
  }
  if(!a.lead)risks.push(tr('核对领舰承伤','Check lead durability','先頭の耐久を確認'));
  if(mob&&!a.healers)risks.push(tr('未识别续航舰','No known healer','回復役を未確認'));
  if(p.boats&&!a.secondary)risks.push(tr('未见主力速射副炮','No back-line secondary guns','主力の副砲なし'));
  if(p.aa>=2){
   metrics.push(tr('防空炮','AA guns','対空砲')+' '+a.aa);
   if(a.hasIntercept)metrics.push(tr('迎击槽','Interceptors','迎撃枠')+' '+a.air);
   if(!a.aa)risks.push(tr('缺防空炮','No AA guns','対空砲なし'));
   else if(p.aa===3&&!a.aaTag)risks.push(tr('核对先锋防空','Check vanguard AA','前衛対空を確認'));
   if(p.aa===3&&a.hasIntercept&&!a.air)risks.push(tr('未见自动迎击机','No interceptors','自動迎撃機なし'));
  }
  if(mob&&p.asw){
   metrics.push(tr('反潜装备','ASW gear','対潜装備')+' '+a.asw);
   if(!a.asw)risks.push(tr('侦察战前核对深弹或反潜机','Check depth charges or ASW planes for recon fights','偵察戦用の爆雷・対潜機を確認'));
  }
  if(boss&&!a.guns&&!a.carriers)risks.push(tr('核对 Boss 输出','Check boss damage','ボス火力を確認'));
  if(boss&&a.guns>a.mainGuns)risks.push(tr('核对主力主炮','Check main guns','主力の主砲を確認'));
  if(boss&&a.carriers&&!a.strike)risks.push(tr('未见鱼雷机或轰炸机','No torpedo or dive bombers','攻撃機・爆撃機なし'));
  if(a.missing)risks.push(tr('缺装未计','Missing gear excluded','不足装備は除外'));
  return `<div class="cp-line"><b>${title}</b><span>${metrics.join(' · ')}</span>${risks.length?`<em>${risks.join(' · ')}</em>`:''}</div>`;
 }
 function advice(stage,flat,d={},copies){
  const p=describe(stage);
  if(!p||!Array.isArray(flat))return '';
  const solo=p.single||d.solo;
  copies??=root.Engine?.allocateMany?.(flat);
  const rows=[fleetLine(p,flat.slice(0,6),copies?.slice(0,6),0,solo)];
  if(!solo)rows.push(fleetLine(p,flat.slice(6,12),copies?.slice(6,12),1,false));
  let summary=tr(...tactics[p.key]);
  if(p.asw)summary+=tr(' 道中侦察战需反潜。',' Prepare ASW for recon fleets.',' 偵察艦隊には対潜対策を。');
  if(p.chapter===15&&p.node>=3){
   const n=value(stage.bossCount)||(p.node===3?2:3);
   summary+=tr(` 开荒有 ${n} 次旗舰战，建议两支水面队交替挑战。`,` Alternate surface fleets for the ${n} boss fights on progression runs.`,` 攻略時のボス${n}戦は水上艦隊を交互に使うのがおすすめです。`);
  }
  if(p.hard)summary+=tr(' 困难模式另核对限定舰种和属性。',' Check Hard mode class and stat requirements.',' ハードの艦種・能力制限も確認。');
  const guides=tr('攻略','Guide','攻略');
  const standard=tr('普通参考','Normal guide','通常参考');
  const label=p.hard&&!p.hardGuide?standard:guides;
  const source=(url,name)=>`<a href="${url}" target="_blank" rel="noopener noreferrer">${name} ↗</a>`;
  const secondary=p.reference!==p.url?source(p.reference,'BWiki'):'';
  const note=tr('自律建议仅供参考。按装备槽和角色标签检查，未模拟技能、制空或通关率。',
                'Auto guidance from gear slots and role tags. Skills, air control and clear rates are not simulated.',
                '自動戦闘の目安。装備枠と役割から確認し、スキル・制空・攻略率は未計算。');
  return `<section class="cp-advice"><header><b>${tr('自律要点','Auto strategy','オートの要点')}</b>${p.aa===3?`<strong>${tr('高防空优先','Prioritize AA','対空優先')}</strong>`:''}${source(p.url,label)}${secondary}</header>
   <p>${summary}</p>${rows.join('')}<small>${note}</small></section>`;
 }
 root.Campaign={describe,bonus,advice};
})(window);
