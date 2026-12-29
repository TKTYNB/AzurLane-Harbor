/* JP cross-fleet support. See data/CROSSFLEET.md for sources. */
(function(root){
 'use strict';
 const skills={
   10110:[151930,"Happy D","Happy D","ハッピーD"],
   10517:[14520,"领向自由的炮火","Freedom Through Firepower","その火力は自由のために"],
   10655:[4161,"空域辅助","Supporting Wings","航空戦力支援"],
   10709:[151460,"时代新启","Next Generation","ニュージェネレーション"],
   10710:[16220,"跨越悲伤之城","Waltzing Beyond Tragedy","悲しきワルツを終わらせて"],
   10722:[14630,"空域辅助·独立","Supporting Wings - Independence","航空戦力支援・インディペンデンス"],
   11802:[17350,"战况报告·现场放送","On-Air Broadcast Assistance","ライブキャスト・サイドアシスト"],
   20138:[151270,"恪尽其责","By This Power, Shall Duty be Done","その力で責務を尽くす"],
   20238:[152730,"群星的交响","Orchestra of the Stars","星々のオーケストラ"],
   20513:[15690,"威慑的忠义之刃","Scatter, Minions of Darkness!","轟け！ロイヤルスラッシュ！"],
   20516:[151230,"运筹帷幄之中","Thus Moves the King","策謀巡らすライオンマインド"],
   20602:[16510,"空域辅助·百眼巨人","Supporting Wings - Argus","航空戦力支援・アーガス"],
   20606:[13430,"广域舰船维护","Waters of Styx","ハデス・リペアラー"],
   20707:[16450,"无法回避的命运","You Can't Escape♪","動いても無駄よ♪"],
   30129:[14870,"迅光雷袭","Within the Thunder's Roar","雷鳴轟々"],
   30319:[17030,"荡涤诸恶","Exorcism for the Mortal Realm","諸悪調伏、人の世のために"],
   30409:[152850,"灭尽旧朽","Wash Away the Old, Usher in the New","更新せし除旧の新波"],
   30508:[13170,"敌无不击","Crush Any Contender!","凌げば討つ！"],
   30510:[16050,"公方之护","Musashi's Guardianship","武蔵の守り"],
   30708:[13590,"幽蝶之梦","Dreamwaker's Bow","弓張りの夢蝶"],
   30715:[150470,"破一役以破全局","From Advantage Seized, Victory Bequeathed","一戦制すは全局を決す"],
   40152:[150680,"跃动心火","Soaring Heart","ぶっ飛べハート！"],
   40503:[15070,"变革者的现实谈","Revolutionary's Prosaic","変革者の現実談"],
   40505:[16770,"讴歌真理之耀","Reborn Temple of Iron","蘇りし鋼鉄の聖堂"],
   40507:[152350,"不焚的血契之稿","May the Pact of Blood Never Burn Away","血の契りは燃やし尽くさん"],
   40704:[150750,"英勇者的无畏之翼","Dauntless Wings of the Hero","恐れなき勇傑の翼"],
   60508:[150960,"超级艺术家","Apex Artist","ずばり、スーパーアーティスト☆"],
   69901:[19510,"开拓与探险之途","Untold Tales","半分は頑張ってさしあげますわっ！"],
   70303:[152160,"冻结要塞","Frozen Fortress","凍結要塞 "],
   70502:[17610,"坚如磐石的堡垒","Adamantine, the Walls of Forts Impregnable","守り通せ、磐石なる堅城"],
   71801:[15310,"共进意志","Strong-Willed Support","隠密な支援射撃（苦手）"],
   80110:[153200,"有点浪漫故事会","A Story With a Dash of Romance","ちょいロマン物語"],
   80503:[150020,"攻击指令 『裁决降临』","Attack Command: Holy Judgment","攻撃コマンド「聖裁降臨」"],
   80504:[153180,"所向披靡的征服","Conquérante Unit: Invincible March","コンケラントユニット「無敵征服」"],
   129901:[190120,"宝石治愈之歌","Ruby's Refrain of Restoration","潤して、ペドレーリアの歌"],
   970501:[800180,"幽蝶终归海","The Butterfly's Last Gasp","漂う残響のコトバ"]
 };
 const groups=Object.keys(skills).map(Number);
 const alsace=[150040,'情感失控 『临界爆发』','Emotional Overflow: Critical Flashpoint','感情モジュール誤作動「臨界爆発」'];
 const airFamily=[10655,10722,20602];
 const cfg='https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/JP/sharecfg/';
 const timing={
   10517:20,40505:18,30510:'15 / 35',30129:30,20513:30,71801:20,70502:18,80503:16,
   30715:15,40704:16,30319:20,40152:25,60508:20,20516:18,10709:25,10110:5,
   70303:'8 / 16',40507:30,20238:15,30409:20,80504:18,80110:5,10710:20,
   30708:15,30508:20,69901:20,970501:20
 };
 const limits={10710:4,40503:5,11802:5,40152:5,60508:3,20516:3,40507:3,20707:3};
 // Lv.10 only. Power, projectile count including repeats, correction, L/M/H %.
 const shots={
   70502:['sn_sovetsky_soyuz',[300,1,100,110,140,110],[200,6,100,110,140,110]],
   80503:['ffnf_alsace',[380,1,100,150,115,130],[50,4,100,150,115,130],[115,8,100,150,115,130]],
   30319:['ijn_unzen',[40,4,100,80,100,130,'trp'],[20,20,100,140,100,70]],
   20516:['hms_lion',[140,9,100,140,110,90]],
   30510:['ijn_musashi',[207,2,100,150,150,150],[207,4,100,100,140,140]],
   10517:['uss_new_jersey',[181,3,110,65,135,115],[20,32,100,100,100,100]],
   30129:['ijn_shimakaze',[80,15,100,80,100,130,'trp']],
   20513:['hms_vanguard',[130,4,100,110,110,110]],
   71801:['sn_kronshtadt',[56,6,110,75,115,75]]
 };
 const t=(a,b,c)=>typeof tr==='function'?tr(a,b,c):a;
 const categories=()=>({buff:t('增益','Buff','強化'),barrage:t('弹幕','Barrage','弾幕'),heal:t('治疗','Heal','回復'),defense:t('减伤','Mitigation','軽減')});
 const tags=()=>({active:t('生效','Active','有効'),inactive:t('未触发','Inactive','無効'),unknown:t('待核实','Unverified','未確認')});
 function real(s){
   if(!s?.id)return null;
   const src=typeof byId!=='undefined'?byId.get(+s.id):s;
   return src&&src.group===s.group&&!src.npc&&!src.activity_npc?src:null;
 }
 const type=s=>cat.templates?.[s?.template_id]?.type||cat.ships[s?.group]?.type;
 const nation=s=>cat.ships[s?.group]?.nation;
 function rank(s,id=skills[s?.group]?.[0]){
   const level=s?.skills?.find(v=>v.id===id)?.level;
   return Number.isInteger(level)&&level>0&&level<=10?level:0;
 }
 const air=s=>[6,7].includes(type(s));
 function line(s,slot,target,mode,preview=0,definition=skills[s.group]){
   const g=s.group,[skill,...names]=definition,level=preview||rank(s,skill),lv=level||10;
   const world=(mode?.mode||mode)==='siren',battle=mode?.battle||1;
   const ten=[5,6.1,7.2,8.3,9.4,10.5,11.6,12.7,13.8,15][lv-1];
   const rows=[];
   const all=()=>true,front=(_,j)=>j>=3,bbFlag=type(target[0])===5;
   const limit=limits[g];
   const url=cfg+(world&&[4161,14630,16510,13430,13590,13170,16220,19510,16450].includes(skill)?'skill_world_display':'skill_data_template')+'.lua';
   function add(kind,text,filter=all,attrs={},test=true,uncertain=false){
     const targets=[];
     target.forEach((v,j)=>{if(v&&filter(v,j))targets.push(j)});
     let status='active',reason=t('支援舰需存活','Provider must survive','支援艦の生存が必要');
     if(!level){status='unknown';reason=t('实舰技能未确认，显示满级参考','Skill unavailable. Max-level reference','スキル不明、最大レベル参考')}
     else if(!test||limit&&battle>limit){status='inactive';reason=t('旗舰或战斗次数不符','Flagship or battle number mismatch','旗艦・戦闘回数が条件外')}
     else if(!targets.length){status='inactive';reason=t('无适用对象','No eligible target','対象なし')}
     else if(uncertain){status='unknown';reason=t('依赖实时战况，不计分','Live battle condition, unscored','戦況依存、採点外')}
     if(limit)text+=t(` · 前 ${limit} 战`,` · first ${limit} battles`,` · 最初の${limit}戦`);
     const weight=kind==='barrage'?1.6:1+targets.length*.35;
     const score=status==='active'?weight*(.5+lv*.05):0;
     rows.push({group:g,id:s.id,slot,skill,level,name:t(...names),kind,text,status,reason,targets,score,attrs,url});
   }
   const buff=(text,filter,attrs,test=true)=>add('buff',text,filter,attrs,test);
   if(skill===150040){
     const n=3+lv*.5;
     buff(t('鸢尾与维希暴击率','Iris and Vichya crit rate','アイリス・ヴィシア会心率')+` +${n}%`,v=>[8,9].includes(nation(v)),{rate:n});
     return rows;
   }
   if(g===80503)rows.push(...line(s,slot,target,mode,preview?(rank(s,150040)||10):0,alsace));
   if(airFamily.includes(g)){
     const n=world?[2,2.1,2.2,2.4,2.6,2.8,3.1,3.4,3.7,4][lv-1]:3+lv*.5;
     buff(t('开场，航母及轻航航空、装填','Start, CV/CVL AVI & RLD','開始時、空母・軽母の航空・装填')+` +${n}%`,air,{avi:n,rld:n});
   }
   if(g===10517||g===40505){
     const faction=g===10517?1:4;
     const label=faction===1?t('白鹰','EU','ユニオン'):t('铁血','IB','鉄血');
     buff(t(`${label}旗舰，同阵营航母及轻航航空`,`${label} flagship, same-faction CV/CVL AVI`,`${label}旗艦、同陣営の空母・軽母の航空`)+` +${ten}%`,
       v=>air(v)&&nation(v)===faction,{avi:ten},nation(target[0])===faction);
   }
   if(g===20606){
     const n=world?[.5,.6,.7,.8,.9,1,1.1,1.2,1.3,1.5][lv-1]:[1,1.2,1.4,1.6,1.8,2,2.2,2.4,2.7,3][lv-1];
     add('heal',t('20 秒，先锋回复','20s, vanguard heals','20秒、前衛回復')+` ${n}% HP`,front);
   }
   if(g===30129)buff(t('驱逐雷击','DD TRP','駆逐の雷装')+` +${lv}%`,v=>type(v)===1,{trp:lv});
   if(g===20513){
     buff(t('皇家先锋炮击','RN vanguard FP','ロイヤル前衛の火力')+` +${lv}%`,(v,j)=>j>=3&&nation(v)===2,{fp:lv});
     buff(t('30 秒，全队防空','30s, fleet AA','30秒、全員の対空')+` +${lv}% / 15s`,all,{});
   }
   if(g===20138)buff(t('皇家炮击、雷击、防空','RN FP, TRP & AA','ロイヤル火力・雷装・対空')+` +${lv}%`,v=>nation(v)===2,{fp:lv,trp:lv});
   if(g===80504){
     const n=3+lv*.5;
     buff(t('战列、战巡、航战炮击','BB/BC/BBV FP','戦艦・巡戦・航戦の火力')+` +${n}%`,v=>[4,5,10].includes(type(v)),{fp:n});
   }
   if(g===30409){
     const n=lv===10?5:(28+lv*2)/10;
     buff(t('先锋炮击','Vanguard FP','前衛火力')+` +${n}%`,front,{fp:n});
   }
   if(g===10710){
     const n=1+lv*.5;
     buff(t('白鹰主力炮击','EU main fleet FP','ユニオン主力火力')+` +${n}%`,(v,j)=>j<3&&nation(v)===1,{fp:n});
   }
   if(g===71801)buff(t('战列旗舰，战列主炮散布 −2','BB flagship, BB spread −2','戦艦旗艦、戦艦の主砲散布 −2'),v=>type(v)===5,{},bbFlag);
   if(g===30319)buff(t('重巡高爆伤害','CA HE damage','重巡の榴弾ダメージ')+` +${2+lv*.5}%`,v=>type(v)===3,{});
   if(g===11802){
     buff(t('白鹰防空、命中','EU AA & HIT','ユニオン対空・命中')+` +${lv}%`,v=>nation(v)===1,{hit:lv});
     add('barrage',t('敌距旗舰 ≤65，间隔 5 秒，至多 5 次','Within 65 of flagship, 5s cooldown, up to 5','旗艦から65以内、5秒間隔、最大5回'),all,{},true,true);
   }
   if(g===40503){
     add('defense',t('铁血承伤 −5%','IB damage taken −5%','鉄血の被ダメージ −5%'),v=>nation(v)===4);
     buff(t('铁血暴击伤害','IB crit damage','鉄血クリティカルダメージ')+` +${lv}%`,v=>nation(v)===4,{crit:lv});
     add('barrage',t('近敌触发，每 5 秒至多一次，共 6 次','Nearby enemy, 5s cooldown, up to 6','敵接近、5秒間隔、最大6回'),all,{},true,true);
   }
   if(g===40507)add('heal',t('30 秒，旗舰回复 5% HP','30s, flagship heals 5% HP','30秒、旗艦耐久5%回復'),(_,j)=>j===0);
   if(g===129901){
     add('barrage',t('近敌触发，每 5 秒至多一次，共 5 次','Nearby enemy, 5s cooldown, up to 5','敵接近、5秒間隔、最大5回'),all,{},true,true);
     add('heal',t('第 5 次触发后，先锋首舰回复 5% HP','On fifth trigger, vanguard lead heals 5% HP','5回目、前衛先頭が5%回復'),(_,j)=>j===3,{},true,true);
   }
   if(g===20707)add('buff',t('旗舰首次攻击后 2 秒，按受击标记减速 2 秒','2s after first flagship shot or launch, slow for 2s by tokens','旗艦初撃2秒後、トークンに応じて2秒減速'),all,{},true,true);
   if(g===69901)add('defense',t('第 3–4 战，撒丁承伤','Battles 3–4, Sardegna damage taken','第3～4戦、サディア被ダメージ')+` −${3+lv*.5}%`,v=>nation(v)===6,{},[3,4].includes(battle));
   if(timing[g]){
     let text=t(`开战后 ${timing[g]} 秒`,`At ${timing[g]}s`,`開始${timing[g]}秒後`),ok=true;
     if(g===30708||g===30508){
       const end=world?4:5;
       const flag=g===30508;
       text+=t(` · 第 3–${end} 战`,` · battles 3–${end}`,` · 第3～${end}戦`);
       if(flag)text+=t('，战列旗舰',', BB flagship','、戦艦旗艦');
       ok=battle>=3&&battle<=end&&(!flag||bbFlag);
     }
     if(g===69901){text+=t(' · 前两战',' · first two battles',' · 最初の2戦');ok=battle<=2}
     if(g===970501){text+=t(' · 第 4–5 战',' · battles 4–5',' · 第4～5戦');ok=[4,5].includes(battle)}
     if(g===80110)text+=t('，旗舰首次主炮或空袭时追加一次',', again on first flagship shot/airstrike','、旗艦初回主砲・航空時に追加');
     if(g===80503){
       const bonus=[4.5,5.2,6,7,7.7,8.5,9.5,10.2,11,12][lv-1];
       text+=t('，点燃与易伤',', burn & vulnerability','、炎上・被ダメ上昇')+` +${bonus}% / 10s`;
     }
     if(g===70502||g===71801)text+=t('，附减速',', slows target','、減速');
     if(g===30510)text+=t('，落雷命中可破甲',', lightning can break armor','、落雷で装甲破壊');
     add('barrage',text,all,{},ok);
   }
   return rows;
 }
 function suppress(rows,target){
   const own=target.some(s=>airFamily.includes(s?.group)&&rank(s));
   const wings=rows.filter(r=>airFamily.includes(r.group)&&r.status==='active').sort((a,b)=>b.level-a.level);
   for(const row of wings.slice(own?0:1)){
     row.status=own?'unknown':'inactive';
     row.reason=own?t('本队有同类技能，仅取最高，不重复估算','Local Wings skill, highest only, not added','同隊にも同系統あり、重複計上なし'):t('同类技能只取最高','Highest Wings effect only','同系統は最大値のみ');
     row.score=0;
   }
   return rows;
 }
 function effects(providers,target,mode='event'){
   const receivers=target.map(real),rows=[],seen=new Set();
   providers.forEach((slot,j)=>{
     const s=real(slot);
     if(!skills[s?.group]||seen.has(s.group)||receivers.some(v=>v?.id===s.id))return;
     seen.add(s.group);
     rows.push(...line(s,j,receivers,mode));
   });
   return suppress(rows,receivers);
 }
 function score(s,j,target,mode='event'){
   if(!skills[s?.group])return 0;
   if(!rank(real(s))&&!(s.group===80503&&rank(real(s),150040)))return 0;
   const row=[];row[j]=s;
   return effects(row,target,mode).reduce((sum,e)=>sum+e.score,0);
 }
 const finite=Number.isFinite;
 const sum=rows=>rows.reduce((n,v)=>n+v,0);
 const format=v=>finite(v)?Number(v.toFixed(1)).toLocaleString():'—';
 // Fixed 60-second window. Recalculate only changed stats on Combat's weapon
 // parts, retaining its slot efficiencies, preload, critical gear and AA.
 function gain(row,bonuses){
   if(!finite(row?.dps)||!Object.keys(bonuses).length)return 0;
   const stats={...row.stats};
   for(const k of ['fp','trp','avi','rld','hit'])stats[k]*=1+(bonuses[k]||0)/100;
   const chance=Combat.rates(stats,row.level-125,{luck:0,evasion:50});
   let dps=0;
   for(const w of row.weapons){
     if(!finite(w.dps))continue;
     const attr=({gun:'fp',torpedo:'trp',air:'avi'})[w.kind];
     const crit=Math.min(1,w.crit+chance.crit-row.chance.crit+(bonuses.rate||0)/100);
     const scale=w.critScale+(bonuses.crit||0)/100;
     let damage=0;
     for(const p of w.parts){
       const power=p.base*p.corrected/100*(1+stats[attr]*p.ratio/10000)*w.efficiency;
       damage+=Combat.projectile(power,w.aa*p.armor*row.levelFactor,crit,scale).mean*p.count;
     }
     const speed=Math.sqrt((100+row.stats.rld)/(100+stats.rld));
     const launches=w.charges+Math.max(0,1+Math.floor((60-w.first*speed)/(w.cycle*speed)+1e-9));
     dps+=damage*chance.hit*w.contact*launches/60;
   }
   return Math.max(0,dps-row.dps);
 }
 function barrage(e,source,armor){
   const spec=shots[e.group];
   if(!source?.stats||e.level!==10||!spec)return null;
   const which=({light:3,medium:4,heavy:5})[armor]||4;
   let total=0;
   for(const part of spec.slice(1)){
     const stat=source.stats[part[6]||'fp'];
     const power=part[0]*part[2]/100*(1+stat/100);
     const hit=Combat.projectile(power,part[which]/100*source.levelFactor,source.chance.crit,1.5);
     total+=hit.mean*part[1]*source.chance.hit;
   }
   return total/60;
 }
 function analyze(lists,options={}){
   const mode={mode:options.mode||'siren',battle:options.battle||1};
   const armor=options.armor||'medium';
   const flat=options.groupSlots||lists.flat(),all=[];
   const base=lists.map((list,i)=>root.Combat?.estimate(list,{groupSlots:flat,offset:i*6,enemyLevel:125,duration:60,armor}));
   const teams=lists.map((list,to)=>{
     const incoming=[];
     lists.forEach((provider,from)=>{
       if(from===to)return;
       for(const e of effects(provider,list,mode))incoming.push({...e,from,to});
     });
     suppress(incoming,list.map(real));
     const buffs=list.map(()=>({}));
     let extra=0;
     for(const e of incoming){
       all.push(e);
       if(e.status!=='active')continue;
       if(e.kind==='barrage'){
         e.dps=barrage(e,base[e.from]?.ships?.[e.slot],armor);
         if(finite(e.dps))extra+=e.dps;
       }
       if(e.kind==='buff')for(const j of e.targets){
         for(const [key,v] of Object.entries(e.attrs))buffs[j][key]=(buffs[j][key]||0)+v;
       }
     }
     const raw=base[to]?.dps??null;
     const buff=sum(buffs.map((v,j)=>gain(base[to]?.ships?.[j],v)));
     return {base:raw,buff,barrage:extra,total:finite(raw)?raw+buff+extra:null,score:0};
   });
   for(const e of all)teams[e.from].score+=e.score;
   return {effects:all,teams};
 }
 const fmtRow=(e,target)=>{
   const recipient=e.kind==='barrage'?t('敌方','Enemy','敵'):e.targets.map(i=>shipName(target[i])).join(' · ')||'—';
   const note=e.kind==='barrage'&&e.status==='active'?
     (finite(e.dps)?` · +${format(e.dps)} DPS`:t(' · 伤害未计',' · damage uncounted',' · 威力未計算')):'';
   const label=`${shipName(e)} · ${e.name} Lv.${e.level||'?'}`;
   return `<div class="cf-line"><span data-status="${e.status}">${tags()[e.status]}${e.score?' +'+format(e.score):''}</span>
     <div><b>${esc(label)}</b> · ${categories()[e.kind]} · ${esc(e.text)}${note}
     <small>${esc(recipient)} · ${esc(e.reason)}</small></div></div>`;
 };
 function summary(providers,target,mode='event'){
   const rows=effects(providers,target,mode);
   if(!rows.length)return '';
   return `<details class="cf-box"><summary>${t('跨队支援','Cross-fleet support','別艦隊支援')} · ${rows.filter(e=>e.status==='active').length}/${rows.length}</summary>
     ${rows.map(e=>fmtRow(e,target)).join('')}</details>`;
 }
 function matrix(analysis,lists,selected){
   const {teams,effects:rows}=analysis;
   const cell=(from,to)=>{
     if(from===to)return '<td>—</td>';
     const here=rows.filter(e=>e.from===from&&e.to===to);
     const active=here.filter(e=>e.status==='active');
     const label=active.length?`+${format(sum(active.map(e=>e.score)))}`:'—';
     const names=[...new Set(active.map(e=>shipName(e)))].join(' · ');
     return `<td><b>${label}</b><small>${esc(names)}</small></td>`;
   };
   const heads=teams.map((_,i)=>`<th>→ ${i+1}</th>`).join('');
   const grid=teams.map((team,i)=>`<tr><th>${i+1}<small>+${format(team.score)}</small></th>${teams.map((_,j)=>cell(i,j)).join('')}</tr>`).join('');
   const details=teams.map((_,i)=>{
     if(i===selected)return '';
     const here=rows.filter(e=>e.from===i&&e.to===selected);
     if(!here.length)return '';
     const active=here.filter(e=>e.status==='active');
     return `<details><summary>${i+1} → ${selected+1} · ${active.length} / ${here.length} · +${format(sum(active.map(e=>e.score)))}</summary>
       ${here.map(e=>fmtRow(e,lists[selected])).join('')}</details>`;
   }).join('');
   const recovery=rows.filter(e=>e.to===selected&&['heal','defense'].includes(e.kind)&&e.status==='active');
   return `<section class="cf-box"><b>${t('跨队支援分 · 行提供，列受益','Support score · rows give, columns receive','支援点 · 行が提供、列が受益')}</b>
   <table class="cf-table"><thead><tr><th>↘</th>${heads}</tr></thead><tbody>${grid}</tbody></table>
   <p>${t('治疗与减伤','Healing and mitigation','回復・軽減')} · ${recovery.map(e=>esc(shipName(e)+' '+e.text)).join(' / ')||'—'}</p>
   ${details||t('本队没有匹配的跨队技能。','No matching support for this fleet.','この隊への支援なし。')}
   <small>${t('按支援舰存活、各队在同一海域计算。支援分代表覆盖偏好，不是伤害百分比。点选上方受益队，展开来源查看对象与条件。','Assumes living providers in the same area. Points reflect coverage, not damage %. Select a receiving fleet and expand a source for details.','同海域で支援艦生存を前提。支援点は対象の評価で、ダメージ率ではありません。受益隊を選び、提供隊を開いて条件を確認。')}</small></section>`;
 }
 const recipients={
   carrier:[...airFamily,10517,40505],
   main:[10710,71801,80504,40507],
   front:[20606,30129,20513,30319,30409,129901],
   nation:[10517,40505,40503,20513,10710,11802,20138,69901,80503]
 };
 const start=()=>({kind:'all',mode:'siren',owned:false,trigger:'all',recipient:'all'});
 function render(d){
   const labels=categories(),all=t('全部','All','すべて');
   const filters=(key,values)=>`<div class="cf-filters">${Object.entries(values).map(([k,v])=>`<button data-act="cf:${key}:${k}" aria-pressed="${String(d[key])===k}">${v}</button>`).join('')}</div>`;
   const dock=new Map();
   for(const v of byId.values()){
     if(!skills[v.group]||!real(v))continue;
     const prev=dock.get(v.group);
     if(!prev||rank(v)>rank(prev)||rank(v)===rank(prev)&&v.level>prev.level)dock.set(v.group,v);
   }
   const cards=[];
   const sorted=groups.slice().sort((a,b)=>Number(dock.has(b))-Number(dock.has(a))||rank(dock.get(b))-rank(dock.get(a)));
   for(const group of sorted){
     const ship=dock.get(group),s=ship||{id:0,group};
     if(d.owned&&!ship)continue;
     if(recipients[d.recipient]&&!recipients[d.recipient].includes(group))continue;
     const rows=line(s,0,[],d.mode,rank(ship)||10);
     if(d.kind!=='all'&&!rows.some(r=>r.kind===d.kind))continue;
     const limited=!!limits[group]||[30508,30708,69901,970501].includes(group);
     if(d.trigger==='limited'&&!limited||d.trigger==='flag'&&![10517,40505,30508,71801,80110,20707].includes(group))continue;
     if(d.trigger==='time'&&!timing[group]&&group!==20606)continue;
     const first=rows.find(r=>r.skill===skills[group][0])||rows[0];
     const level=ship?`Lv.${ship.level} · ${rank(ship)?'SLv.'+rank(ship):t('技能未确认','Skill unknown','未確認')}`:L('unowned');
     let reason=t('补充跨队火力','Off-fleet fire','別隊の火力支援');
     if(rows.some(r=>r.kind==='buff'))reason=t('强化指定对象','Targeted support','対象を強化');
     if(recipients.carrier.includes(group))reason=t('强化航母队','Boost carriers','空母支援');
     if(rows.some(r=>r.kind==='heal'))reason=t('补足续航','Sustain','継戦支援');
     if(group===20707)reason=t('配合首轮集火','Opening burst setup','初回集中攻撃の補助');
     const source=shots[group]?link('https://pasokau.com/'+shots[group][0],t('弹幕','Shots','弾幕')):'';
     cards.push(`<article class="cf-card"><header><button data-act="ship:${group}:${s.id}">
       <span class="cf-icon rank${def(s)?.rarity||1}">${img(def(s),false,!!ship?.modernized)}</span><span><b>${esc(shipName(s))}</b><small>${level}</small></span></button>
       <span>${reason}</span></header><b>${esc(first.name)} · Lv.${first.level}</b>
       ${rows.map(r=>`<p><strong>${labels[r.kind]}</strong> ${r.skill===first.skill?'':esc(r.name)+' #'+r.skill+' Lv.'+r.level+' · '}${esc(r.text)}</p>`).join('')}
       <footer>${link(first.url,'JP #'+first.skill)}${source}</footer></article>`);
   }
   const body=`<div class="cf-catalog">
   ${filters('mode',{siren:t('大世界','OpSi','セ作'),event:t('活动','Event','イベント')})}
   ${filters('kind',{all,...labels})}
   ${filters('recipient',{all:t('全部对象','All targets','全対象'),carrier:t('航母','Carriers','空母'),main:L('main'),front:L('front'),nation:t('指定阵营','Faction-specific','陣営指定')})}
   ${filters('trigger',{all:t('不限条件','All triggers','全条件'),flag:t('旗舰条件','Flagship','旗艦条件'),limited:t('限战斗次数','Battle limit','戦闘回数'),time:t('定时','Timed','時間指定')})}
   ${filters('owned',{false:t('全部舰船','All ships','全艦'),true:t('已持有','Owned','所持')})}
   <p>${cards.length} / ${groups.length} · ${t('优先显示已持有舰。技能未知或未持有时展示满级参考。支援舰须存活，空域辅助只取最高，同名效果不重复计入。','Owned first. Unknown or unowned skills show max-level references. Providers must survive. Only the highest Supporting Wings effect applies.','所持優先。未所持・未確認時は最大レベル参考。支援艦の生存が必要。航空戦力支援は最大値のみ。')}</p>
   <div class="cf-grid">${cards.join('')||t('没有匹配结果','No matches','該当なし')}</div></div>`;
   return {head:t('跨队技能图鉴','Cross-fleet skills','別艦隊支援図鑑'),body,foot:btn('back','ChevronLeft',L('back'))};
 }
 function act(d,x,y){
   if(!['mode','trigger','recipient','owned','kind'].includes(x))return;
   d[x]=x==='owned'?y==='true':y;
   showModal();
 }
 root.CrossFleet={start,render,act,effects,score,summary,matrix,analyze};
})(window);
