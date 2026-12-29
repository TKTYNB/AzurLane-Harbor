/* Local fleet suggestions. Plans are independent alternatives, never sent to the game. */
(function(root){
 'use strict';
 const cost=s=>HarborFuel.ship(s);
 const member=(s,k)=>Engine.roles(s.group).includes(k);
 const mainShip=s=>[4,5,6,7,10,12,13,21,24].includes(htype(s));
 const fits=(s,t,i)=>!!(s&&t&&Research.qualifies(s,t,i));
 const free=(picks,s)=>!picks.some(a=>a&&a.group===s.group);
 const validTeam=l=>!!(l?.[0]&&l[3]&&Engine.valid(l));
 const make=s=>Engine.make(s);
 const modeText=k=>({
  standard:tr('常规推荐','Standard','通常編成'),train:tr('科研带练','PR training','開発艦育成'),
  economy:tr('低耗预设','Low-cost presets','省燃費周回'),bridge:tr('过渡替补','Substitutes','代替編成')
 }[k]);
 function eligible(s,t,i){
  if(!t||!s?.id)return false;
  const actual=ship(s);
  return !!actual&&actual.group===s.group&&!actual.npc&&!actual.activity_npc&&fits(actual,t,i)
 }
 function goalMission(goal){
  const {ship:v,task}=goal;
  const j=Research.expTasks?.(v).findIndex(t=>t.id===task.id)??-1;
  return {v,task,j}
 }
 const taskPosition=(t,i)=>!(t.side==='main'&&i>=3||t.side==='vanguard'&&i<3);
 function expCoverage(list,t){
  const positions=[],matches=[];
  list.forEach((s,i)=>{
   if(!s?.id||ship(s)?.group!==s.group||!taskPosition(t,i))return;
   positions.push(i);
   if(eligible(s,t,i))matches.push(i)
  });
  return {positions,matches}
 }
 function missions(){
  const list=(research?.ships||[]).filter(x=>x.state!=='built')
   .sort((a,b)=>Number(b.state==='active')-Number(a.state==='active')||Number(b.state==='paused')-Number(a.state==='paused')||b.series-a.series);
  return list.flatMap(v=>Research.expTasks(v).map((task,j)=>({v,task,j})))
 }
 const prefs=()=>root.FleetPrefs;
 const reserve=(base,positions)=>prefs()?.reserve(base,positions)||base;
 const preferenceKey=()=>root.Profiles?.key('harborOwnedOnly')||'harborOwnedOnly';
 function setGoal(d,key){
  d.section=key==='train'?'train':key==='oil'?'economy':'standard';
  if(key==='auto'||key==='power')d.style=key==='power'?'boss':'mob';
  if(key==='oil')d.preset=-1;
  d.skip=[];
  return d;
 }
 function start(section='standard',group,task){
  const selected=task&&missions().find(x=>x.v.group===group&&x.task.id===task);
  const d={section,owned:localStorage[preferenceKey()]!=='false',style:mode,goal:120,size:2,batch:0,
   mission:selected?.task.id||0,xpFirst:false,expBonus:false,preset:-1,cap:0,minLevel:70,baseline:clone(slots()),skip:[],regear:false};
  return prefs()&&section==='standard'&&arguments.length===0?setGoal(d,prefs().goal()):d
 }
 function trainees(d,t){
  const all=(research?.ships||[]).filter(x=>x.state==='built').map(v=>byId.get(v.ship_id)).filter(s=>s&&!prefs()?.excluded(s.group))
    .sort((a,b)=>a.level-b.level||a.group-b.group);
  if(d.missionOnly&&t)return {all,rest:[],blocked:[],batches:[],deferred:0};
  const below=all.filter(s=>s.level<d.goal&&s.level<s.max_level);
  // In XP-first mode, reserve the requested side for qualifying ships.
  const rest=below.filter(s=>!d.xpFirst||!t||!t.side||mainShip(s)!==(t.side==='main')||fits(s,t,mainShip(s)?2:4));
  const blocked=all.filter(s=>s.level<d.goal&&s.level>=s.max_level);
  const band=s=>s.level<70?0:s.level<100?1:2;
  const batches=[];
  // Keep a strong flagship, a healing ship and a lead vanguard in every batch.
  // Pair the lowest level first, without mixing the three level ranges.
  for(const s of rest){
   const main=mainShip(s);
   const choices=batches.filter(b=>b.length<d.size&&band(b[0])===band(s)&&b.filter(x=>mainShip(x)===main).length<(main?1:2));
   let batch=choices.find(b=>b.some(v=>mainShip(v)!==main));
   if(!batch&&main)batch=choices[0];
   if(!batch){batch=[];batches.push(batch)}
   batch.push(s)
  }
  // Merge spare frontline places only after pairing the two rows.
  for(let i=0;i<batches.length;i++){
   const b=batches[i];
   for(let j=i+1;j<batches.length&&b.length<d.size;j++){
    const x=batches[j];
    if(b.length+x.length>d.size||band(x[0])!==band(b[0]))continue;
    const mains=[...b,...x].filter(mainShip).length;
    if(mains<=1&&b.length+x.length-mains<=2){b.push(...x);batches.splice(j--,1)}
   }
  }
  return {all,rest,blocked,batches,deferred:below.length-rest.length}
 }
 function trainTeam(batch,t,xpFirst=false){
  const picks=six(()=>null), trainees=new Set(batch.map(s=>s.id));
  for(const s of batch){
   const i=mainShip(s)?2:picks[4]?5:4;
   picks[i]=make(s)
  }
  if(prefs())picks.splice(0,6,...reserve(picks,[1,0,2,3,5,4]));
  // Fill the healer first to keep it available, even if it also scores as flagship.
  for(const r of [1,0,3,2,5,4]){
   if(picks[r])continue;
   const options=Engine.candidates(r,'mob',picks).filter(a=>a.s.id&&!trainees.has(a.s.id));
   const high=options.filter(a=>a.s.level>=85&&(a.s.energy??100)>30);
   let pool=high.length?high:options;
   if(xpFirst&&t&&r!==1){
    const eligible=pool.filter(v=>fits(v.s,t,r));
    if(eligible.length)pool=eligible
   }
   if(r===1){
    const healers=pool.filter(v=>member(v.s,'sustain'));
    if(healers.length)pool=healers;
   }
   // Within a capable pool, matching XP conditions takes priority over raw score.
   const key=a=>a.score+(fits(a.s,t,r)?85:0)+(r===3?([3,18].includes(htype(a.s))?25:htype(a.s)===2?15:0):0);
   pool.sort((a,b)=>key(b)-key(a));
   picks[r]=make(pool[0]?.s)
  }
  return Engine.optimize(picks,'mob')
 }
 function recommend(d,t,includeAbsent,options){
  const list=Engine.recommend(d.style,includeAbsent,{skip:d.skip,...options});
  if(!t||list.some((s,i)=>eligible(s,t,i)))return list;
  // A low-level task ship can lose every scored slot or be displaced during
  // faction tuning. After tuning, keep five positions and choose one legal swap.
  let best;
  for(let i=0;i<list.length;i++){
   if(options.reserved?.[i]||!taskPosition(t,i))continue;
   const others=list.slice();
   others[i]=null;
   const rows=Engine.candidates(i,d.style,others,includeAbsent);
   const score=row=>row.score+options.adjust(i,row.s);
   const current=rows.find(({s})=>s.id===list[i]?.id&&s.group===list[i]?.group);
   const before=current?score(current):0;
   for(const row of rows){
    if(d.skip.includes(row.s.group)||!eligible(row.s,t,i))continue;
    const next=others.slice();
    next[i]=make(row.s);
    if(!Engine.valid(next))continue;
    const factions=root.HarborFactions?.evaluate?.(next)?.score||0;
    const gain=score(row)-before+1.5*factions;
    if(!best||gain>best.gain)best={gain,next}
   }
  }
  return best?Engine.optimize(best.next,d.style,options.keep):list
 }
 function standard(d,t){
  const adjust=t&&((i,s)=>eligible(s,t,i)?30:0);
  return recommend(d,t,!d.owned,{reserved:prefs()?.reserve(),adjust})
 }
 function bridge(d,t){
  // Reserve every ship that can stay, including the ones after the current slot.
  const reserved=reserve(d.baseline.map(s=>s&&ship(s)?clone(s):null));
  const roles=d.baseline.map(s=>s?Engine.roles(s.group):[]);
  const adjust=(i,s)=>{
   const ref=d.baseline[i],sameType=ref&&htype(s)===htype(ref);
   return (sameType?25:0)+roles[i].filter(r=>member(s,r)).length*22+(eligible(s,t,i)?20:0)
  };
  // Keeping a loadout also reserves its copies before allocating to substitutes.
  const keep=d.regear?[]:reserved.map(Boolean);
  return recommend(d,t,false,{reserved,adjust,keep})
 }
 function stageLabel(v){
  if(!v.event||!v.end||v.status==='example')return tr(...v.title);
  const now=Date.now();
  let status;
  if(now>=Date.parse(v.end))status=tr('已结束','Ended','終了');
  else if(now<Date.parse(v.start))status=tr('预告','Upcoming','予告');
  else status=tr('本服活动','Regional event','イベント');
  return status+'　'+tr(...v.title)
 }
 function eventRoleBonus(s,i,trio){
  if(i===0){
   if(member(s,'sustain'))return trio?60:18;
   if([6,7].includes(htype(s)))return 10;
  }
  if(i===3&&member(s,'frontTank'))return 10;
  return 0
 }
 function autoEvent(d,t){
  const picks=six(()=>null), trio=d.preset===-2;
  const stage=fuelData.stages?.find(x=>x.id===d.stage);
  const cap=stage?.[d.battle||'mob']||d.cap||0;
  const positions=trio?[0,3,4]:[0,3];
  const template=six(i=>positions.includes(i)?[1]:[]);
  const oilWeight=trio?4:8;
  picks.splice(0,6,...reserve(picks,positions));
  let totalOil=picks.reduce((n,s)=>n+(s?cost(s)||0:0),0);
  // Only real, fully identified templates with known oil costs. The marginal
  // oil penalty disappears above the cap, so heavier options can compete.
  for(const i of positions){
   if(picks[i])continue;
   const candidates=Engine.candidates(i,'mob',picks).filter(({s})=>
    s.level>=d.minLevel&&(s.energy??100)>30&&cost(s)!=null&&!d.skip.includes(s.group));
   const rank=({s,score})=>{
    const oil=cost(s);
    const marginal=cap?Math.min(oil,Math.max(0,cap-totalOil)):oil;
    const bonus=eventRoleBonus(s,i,trio);
    return score*.38+bonus-marginal*oilWeight+(eligible(s,t,i)?10:0)
   };
   candidates.sort((a,b)=>rank(b)-rank(a)||cost(a.s)-cost(b.s));
   const selected=candidates[0]?.s;
   if(!selected)continue;
   picks[i]=make(selected);
   totalOil+=cost(selected)
  }
  return {list:Engine.optimize(picks,'mob'),preset:{auto:true,slots:template,
     title:trio?['续航 1+2','Sustain 1+2','継戦 1+2']:['省油 1+1','Low cost 1+1','省燃費 1+1']}}
 }
 function eventTeam(d,preset,t){
  const picks=six(()=>null), changes=[];
  if(!preset)return {picks,changes};
  const template=preset.slots;
  picks.splice(0,6,...reserve(picks,template.map((a,i)=>a.length?i:-1).filter(i=>i>=0)));
  for(let i=0;i<6;i++){
   const ids=template[i]||[];
   if(!ids.length)continue;
   if(picks[i]){
    if(!ids.includes(picks[i].group))changes.push({i,from:ids[0],to:picks[i].group});
    continue;
   }
   const list=Engine.candidates(i,'mob',picks).filter(a=>free(picks,a.s)&&!d.skip.includes(a.s.group));
   const ready=list.filter(a=>a.s.level>=d.minLevel&&(a.s.energy??100)>30);
   const matches=s=>(!preset.zeroBreak?.includes(s.group)||s.breakout===0)&&(!preset.retrofit?.includes(s.group)||s.modernized);
   const named=ready.filter(a=>ids.includes(a.s.group));
   const exact=named.filter(a=>matches(a.s));
   const candidates=exact.length?exact:named;
   let chosen;
   if(!d.owned&&ids[0]&&cat.ships[ids[0]]&&!byGroup.has(ids[0])&&free(picks,{group:ids[0]})){
    const projected=Engine.candidates(i,'mob',picks,true).find(a=>a.s.group===ids[0]);
    chosen=projected?.s
   }
   if(!chosen){
    const pool=candidates.length?candidates:ready;
    const ref=cat.ships[ids[0]],preferred=Engine.roles(ids[0]);
    const score=a=>{
     const s=a.s,oil=cost(s);
     const match=preferred.filter(k=>member(s,k)).length;
     const fit=ref&&htype(s)===ref.type;
     return (fit?26:0)+match*24+(member(s,'sustain')&&preferred.includes('sustain')?60:0)
       +a.score*(preset.kind==='cheap'?.11:.42)-(oil??20)*(preset.kind==='cheap'?10:3)+(eligible(s,t,i)?10:0)
    };
    pool.sort((a,b)=>score(b)-score(a));
    chosen=pool[0]?.s;
   }
   picks[i]=make(chosen);
   const mismatch=chosen?.id&&!matches(chosen);
   if(chosen?.group!==ids[0]||mismatch)changes.push({i,from:ids[0],to:chosen?.group,mismatch})
  }
  return {picks:Engine.optimize(picks,'mob'),changes}
 }
 function lowCostTeam(d,t){
  const generate=task=>{
   if(d.preset<0)return autoEvent(d,task);
   const preset=economy.presets?.[d.preset];
   const {picks,changes}=eventTeam(d,preset,task);
   return {preset,list:picks,changes}
  };
  const baseline=generate();
  if(!t)return baseline;
  const proposed=generate(t);
  const stage=fuelData.stages?.find(v=>v.id===d.stage);
  const cap=stage?stage[d.battle||'mob']:d.cap;
  const before=HarborFuel.fleet(baseline.list,cap).cost;
  const after=HarborFuel.fleet(proposed.list,cap).cost;
  if(before==null||after==null||after>before)return baseline;
  if(baseline.list.some((slot,i)=>slot&&!proposed.list[i]))return baseline;
  return expCoverage(proposed.list,t).matches.length>expCoverage(baseline.list,t).matches.length?proposed:baseline
 }
 function build(d){
  const goal=root.Research?.expGoal?.()||null;
  const state={list:[],changes:[],batch:[],goal};
  if(d.expBonus&&goal){
   state.m=goalMission(goal);
   state.t=goal.task
  }
  if(d.section==='train'){
   state.m??=missions().find(x=>x.task.id===d.mission);
   state.t=state.m?.task;
   state.train=trainees(d,state.t);
   const batches=state.train.batches;
   d.batch=Math.min(Math.max(0,d.batch),Math.max(0,batches.length-1));
   state.batch=batches[d.batch]||[];
   state.list=state.batch.length||d.xpFirst&&state.t?trainTeam(state.batch,state.t,d.xpFirst):six(()=>null)
  }else if(d.section==='economy')Object.assign(state,lowCostTeam(d,state.t));
  else if(d.section==='bridge')state.list=bridge(d,state.t);
  else state.list=standard(d,state.t);
  if(state.t){
   state.coverage=expCoverage(state.list,state.t);
   state.earning=d.expBonus&&goal?goal.active:state.m.v.state==='active'&&state.t.status==='in_progress'
  }
  state.missing=count(state.list,s=>s&&!ship(s));
  state.conflict=prefs()?.check(state.list);
  if(state.batch.some(s=>!state.list.some(p=>p?.id===s.id)))state.conflict=tr('锁定舰占用了带练位，请减少锁定数量。','A lock displaced a trainee. Release a lock.','固定艦が育成枠を使用中です。');
  state.valid=!state.conflict&&validTeam(state.list)&&(!state.preset||state.preset.slots.every((v,i)=>!v.length||state.list[i]))&&(!d.owned||!state.missing);
  return state
 }

 const option=(id,label,opts,value)=>`<label class="plField"><span>${esc(label)}</span>
 <select data-pl="${id}" aria-label="${esc(label)}">${opts.map(([k,t])=>`<option value="${esc(k)}" ${String(value)===String(k)?'selected':''}>${esc(t)}</option>`).join('')}</select></label>`;
 const choice=(a,label,on,icon='')=>`<button data-plan="${esc(a)}" aria-pressed="${!!on}">${icon?ic(icon,16):''}${esc(label)}</button>`;
 const switches=(key,text,on,disabled=false)=>`<button type="button" class="lockSwitch" data-plan="${key}" role="switch" aria-checked="${!!on}" ${disabled?'disabled':''}><span></span>${esc(text)}</button>`;
 function expControl(d,s){
  const goal=s.goal,enabled=!!(d.expBonus&&goal);
  const toggle=switches('expBonus',tr('顺带刷任务经验','Include EXP targets','任務経験値も稼ぐ'),enabled,!goal);
  const open=btn('researchFocus:'+(goal?.ship.group||0),'Radar',tr('科研中心','Research','開発ドック'),'plain');
  if(!goal)return `<div class="plExp">${toggle}<span class="grow">${tr('请同步船坞，在科研中心的「配队经验目标」中选择未完成的任务。','Sync your dock and choose an unfinished Fleet EXP goal in Research.','ドックを同期し、開発ドックで未完了の「編成の経験値目標」を選んでください。')}</span>${open}</div>`;
  const {v,j}=goalMission(goal);
  const phase=j<0?'':' · '+tr('阶段','Phase','段階')+' '+(j+1);
  const status=goal.active?tr('进行中','In progress','進行中'):tr('预排中，当前不计经验','Preview only, no EXP yet','仮編成・現在は加算対象外');
  let coverage='';
  if(enabled){
   const {matches,positions}=s.coverage,side=goal.task.side;
   const row=side==='main'?L('main'):L('front');
   const n=matches.length+' / '+positions.length;
   coverage=`<strong class="${matches.length?'warehouse':'borrow'}">${row} · ${tr(`符合 ${n} 个出战位`,`${n} eligible ships`,`対象 ${n} 隻`)}</strong>`;
  }
  return `<div class="plExp">${toggle}<div class="grow"><b>${esc(nm(def(v)||v))}${phase}</b> · ${status}
    ${enabled&&goal.task.desc?`<small>${esc(nm(goal.task.desc))}</small>`:''}</div>${coverage}${open}</div>`
 }
 function controls(d,s){
  const ownedOnly=['train','bridge'].includes(d.section)||(d.section==='economy'&&d.preset<0);
  const key=d.section==='train'?'train':d.section==='economy'?'oil':d.section==='bridge'?'':d.style==='boss'?'power':d.style==='mob'?'auto':'';
  const goals=prefs()?`<div class="fpGoals">${Object.entries(prefs().titles()).map(([k,t])=>choice('objective:'+k,t,k===key)).join('')}
   <span class="grow"></span>${btn('prefs','Lock',tr('选舰规则','Ship rules','選艦条件'))}
   ${btn('eventTeams','Flag',tr('活动配队','Event teams','イベント編成'))}</div>`:'';
  return `${goals}<div class="plTabs">
 <div class="plSwitch">${['standard','bridge','train','economy'].map((k,i)=>choice('section:'+k,modeText(k),d.section===k,['Sparkles','ArrowRightLeft','Layers','Fuel'][i])).join('')}</div>
 ${switches('owned',tr('仅用持有舰船','Owned ships only','所持艦のみ'),ownedOnly||d.owned,ownedOnly)}</div>${expControl(d,s)}`;
 }
 function basicControl(d,s){
  const bridge=d.section==='bridge';
  const txt={balanced:tr('兼顾炮击、空袭、续航和防空。','A mix of shelling, aviation, healing and AA.','砲撃・航空・回復・対空をバランスよく。'),
   mob:tr('偏重开幕输出、治疗和前排生存。','Prioritizes early strikes, healing and defense.','開幕攻撃・回復・前衛の生存を重視。'),
   boss:tr('优先集火输出和增伤辅助。','Prioritizes burst and damage support.','集中火力と火力補助を優先。')};
  const replaced=d.baseline.map((v,i)=>!ship(v)&&s.list[i]?`<div class="plChange"><span>${v?esc(shipName(v)):L('empty')}</span>${ic('ArrowRight',13)}<b>${esc(shipName(s.list[i]))}</b></div>`:'').join('');
  return `<h3>${tr('作战目标','Battle role','戦闘目標')}</h3>
  <div class="plSwitch subMode">${['balanced','boss','mob'].map(k=>choice('mode:'+k,L(k),d.style===k)).join('')}</div>
  <p>${txt[d.style]}</p>
  ${root.HarborFactions?.evaluate?`<p class="plSmall">${tr('初选后按实际覆盖的队友复核阵营技能。配队分 × 1.5，整队最多加 15 分。','After the first pass, faction skills are scored by teammates covered. Team fit × 1.5 adds up to 15 points per fleet.','初期編成後に陣営スキルの対象となる味方を確認し、編成点 × 1.5 を各隊最大15点まで加算します。')}</p>`:''}
  ${bridge?`<h3>${tr('保留原队中的持有舰船','Retain owned members','所持済みの艦船を維持')}</h3>
  <p>${tr('填补空位和未持有舰，优先相近舰种与职责。','Fills gaps and replaces unowned ships by hull and role.','空き枠と未所持艦を近い艦種・役割で補います。')}</p>
  ${replaced||`<p>${tr('现有成员均可保留。','All positions are filled by owned ships.','全員所持済みです。')}</p>`}
  ${switches('regear',tr('同时重配全队装备','Rebuild all loadouts','全員の装備も変更'),d.regear)}`:
  `<h3>${tr('选舰依据','Selection rules','選出基準')}</h3>
  <div class="plScope">${[0,3].map(i=>L(i?'front':'main')+' '+new Set(Engine.candidates(i,d.style,[],!d.owned).map(a=>a.s.group)).size).join('　/　')}</div>
  <p>${tr('依次选择旗舰、两艘主力和三艘先锋。分数考虑等级、技能、突破、改造与位置职责。同分优先持有、原装备强化高、心情好的舰船。','Picks by position using levels, skills, limit breaks, retrofits and roles. Ties favor owned ships, upgraded gear and morale.','練度・スキル・限界突破・改造と配置で選出。同点なら所持、装備強化、コンディションを優先。')}</p>
  ${d.owned?'':`<p class="borrow">${tr('未持有候选按原型、满破、Lv.125、满技能、好感 100 参与评分。预排舰不计入实有油耗和 DPS。','Unowned candidates are scored at Lv.125, max breaks and skills, affinity 100, without retrofit. Their oil and DPS are unavailable.','未所持艦は未改造・Lv.125・限界突破とスキル最大・好感度100で仮採点。燃料・DPSは未集計。')}</p>`}`}
  <p class="plSmall">${tr('按位置评分，未模拟整场战斗。可点击舰名查看详情。','Ranked by position. No battle simulation. Select a ship for details.','配置別の評価です。艦名から詳細を確認できます。')}</p>`
 }
 function trainControl(d,s){
  const {rest,blocked,batches,all}=s.train;
  if(!all.length&&!missions().length)return `<p>${research.available?tr('尚无已建造的科研舰。','No built research ships.','開発済み艦はありません。'):tr('没有匹配当前船坞的科研快照。','No matching research snapshot.','研究情報がありません。')}</p>`;
  const options=missions().map(({v,task,j})=>[task.id,`${v.state==='active'?'● ':''}${nm(def(v))} · ${j+1} · ${L(task.side==='main'?'main':'front')}${task.status==='claimed'?' ✓':''}`]);
  const levelFields=`<div class="plTrainControls">
   ${option('goal',tr('目标等级','Target level','目標レベル'),[70,90,100,105,110,115,120,125].map(k=>[k,'Lv.'+k]),d.goal)}
   ${option('size',tr('每批最多','Max per batch','1組の育成枠'),[1,2,3].map(k=>[k,String(k)]),d.size)}</div>`;
  const fields=`${d.missionOnly?'':levelFields}${option('mission',tr('同时刷阵营经验','Faction EXP task','戦術データ収集'),[[0,tr('仅带练','Level only','育成のみ')],...options],s.t?.id||0)}
   ${s.t?`<div class="plSwitch subMode">${choice('priority:0',tr('带练优先','Level first','育成優先'),!d.xpFirst)}${choice('priority:1',tr('阵营经验优先','EXP first','任務優先'),d.xpFirst&&!d.missionOnly)}${choice('priority:2',tr('只刷任务','Task only','任務のみ'),!!d.missionOnly)}</div>`:''}`;
  if(d.missionOnly)return fields+`<p>${tr('暂停带练，优先选能累积任务经验的持有舰。保留治疗位，按整队最低等级推荐起步地图。','No trainees. Prioritize qualifying ships, keep a healer and suggest a stage for the lowest level.','育成を休止して対象艦を優先。回復枠を確保し最低レベルで海域を提案します。')}</p>`;
  return `${fields}
   ${d.xpFirst&&s.train.deferred?`<p class="plSmall">${tr('任务所需位置留给符合条件的舰船，暂缓带练 ','Reserving task slots. Deferred trainees: ','対象枠を優先し育成を保留した数 ')}${s.train.deferred}</p>`:''}
   <h3 class="line">${tr('带练顺序','Training order','育成順')}<span>${rest.length} / ${all.length}</span></h3>
   <div class="plOrder">${batches.map((batch,i)=>`<button data-plan="batch:${i}" aria-pressed="${d.batch===i}"><span>${String(i+1).padStart(2,'0')}</span><span class="grow">${batch.map(v=>`<span class="line"><b>${esc(shipName(v))}</b><small>Lv.${v.level}</small></span>`).join('')}</span>${ic('ChevronRight',14)}</button>`).join('')}</div>
   ${blocked.length?`<details class="plBlocked"><summary>${tr('当前等级已达上限','At level cap','現在の上限到達')} · ${blocked.length}</summary>${blocked.map(v=>`<div class="line"><span>${esc(shipName(v))}</span>Lv.${v.level}</div>`).join('')}</details>`:''}
   <p class="plSmall">${tr('按实际等级分组，优先练低等级。旗舰、治疗和领舰留给护航舰。','Grouped by level, lowest first. Flagship, healer and lead slots are reserved.','低レベル順に編成。旗艦・回復・前衛先頭は引率枠です。')}</p>`
 }
 function taskInfo(d,s){
  if(!s.t)return '';
  const {task:t,v,j}=s.m,good=s.coverage.matches,left=t.progress==null?null:Math.max(0,t.target-t.progress);
  const live=s.earning;
  const hint=t.status==='claimed'?tr('该任务已提交。','Task already submitted.','提出済みです。'):t.status==='ready'?tr('任务已达标，等待提交。','Ready to submit.','提出可能です。'):tr('该任务当前未进行，仅供预排。','Preview only. Task inactive.','進行中ではないため予行編成です。');
  return `<div class="plTask"><div class="line wrap"><b>${esc(nm(def(v)))} · ${tr('阶段','Phase','段階')} ${j+1}</b>
   <strong>${good.length} ${tr('艘符合条件','eligible','隻が対象')}</strong></div>
   <div class="plCondition">${esc(nm(t.desc))}</div>
   <div class="plBar"><i style="width:${Math.min(100,100*(t.progress||0)/Math.max(t.target,1))}%"></i></div>
   <div class="line wrap"><span>${formatNum(t.progress)} / ${formatNum(t.target)} EXP</span>
   <b class="${live&&good.length?'warehouse':'borrow'}">${!live?hint:!good.length?tr('没有符合条件的成员','No eligible members','該当艦なし'):left==null?tr('进度未知','Progress unknown','進捗不明'):tr('还差 ','Remaining ','残り ')+formatNum(left)+' EXP'}</b></div>
  </div>`
 }
 function oilControls(d,s){
  if(!s.preset)return `<p>${tr('日服参考阵容尚未加载。','No JP presets available.','日本版の編成例がありません。')}</p>`;
  const presets=economy.presets||[];
  return `<h3>${tr('按船坞生成','From your dock','所持艦から編成')}</h3>
   <div class="plSwitch subMode">${choice('preset:-1',tr('省油 1+1','Low cost 1+1','省燃費 1+1'),d.preset===-1)}${choice('preset:-2',tr('续航 1+2','Sustain 1+2','継戦 1+2'),d.preset===-2)}</div>
   <p class="plSmall">${tr('更新图鉴并同步账号后，新船可参与选舰。关卡上限来自本服配置，历史攻略需单独维护。','New ships qualify after catalog and account updates. Stage caps use regional data. Guide examples are curated separately.','図鑑更新と同期で新艦を選出対象に追加。上限は地域別データ、攻略例は別途更新。')}</p>
   <h3>${tr('日服历史攻略','Past JP guides','過去の攻略例')}</h3>
   <div class="plOrder presets">${presets.map((v,i)=>`<button data-plan="preset:${i}" aria-pressed="${i===d.preset}"><span class="grow"><b>${esc(tr(...v.title))}</b><small>${esc(v.source)}</small></span>${ic('ChevronRight',14)}</button>`).join('')}</div>
   ${option('minLevel',tr('持有舰最低等级','Min. owned level','所持艦の最低Lv'),[1,50,70,80,90,100,105,110,115,120,125].map(k=>[k,'Lv.'+k]),d.minLevel)}
   <p class="plSmall">${tr('优先从参考名单选择，缺船或练度不足时按舰种、职责和油耗替补。替补不保证通关。','Substitutes use hull, role and oil if the roster is missing or underleveled. Clear not guaranteed.','未所持やレベル不足は役割・艦種・燃費で代替。クリアは保証されません。')}</p>`
 }
 function capControls(d,s){
  const rows=fuelData.stages||[],stage=rows.find(v=>v.id===d.stage);
  const cap=stage?stage[d.battle||'mob']:d.cap;
  const {base,cost}=HarborFuel.fleet(s.list,cap);
  return `<div class="plCap">
   ${option('stage',tr('周回油耗上限','Farming cap','周回燃料上限'),[[0,tr('无上限 / 手动','Uncapped / manual','上限なし・手動')],...rows.map(v=>[v.id,stageLabel(v)])],d.stage||0)}
   ${stage?option('battle',tr('战斗','Battle','戦闘'),[['mob',L('mob')+' · '+stage.mob],['boss','Boss · '+stage.boss]],d.battle||'mob'):
   `<label class="plField"><span>${tr('手动上限','Manual cap','手動上限')}</span><input type="number" min="1" max="999" value="${d.cap||''}" data-pl="cap" placeholder="—"></label>`}
   <div class="plOil"><small>${tr('基础 → 每战','Base → Battle','基本 → 1戦')}</small><strong>${formatNum(base)} → ${formatNum(cost)}</strong></div>
   </div>${stage?`<div class="plSmall">${esc(tr(...stage.note))} ${link(stage.url,tr('关卡资料','Stage','海域情報'))}</div>`:''}`
 }

 function why(v,i,d,s){
  if(s.batch.some(x=>x.id===v.id))return tr('带练','Trainee','育成');
  if(d.section==='bridge'&&ship(d.baseline[i]))return tr('保留','Kept','維持');
  if(s.changes.some(a=>a.i===i))return tr('替补','Sub','代替');
  if(member(v,'sustain'))return tr('治疗','Healer','回復');
  if(i===0)return L('flag');
  if(i===3)return L('lead');
  if(i===4&&member(v,'bossSupport')&&d.style==='boss')return tr('辅助','Support','補助');
  if(member(v,'aa')&&i===4)return tr('防空','AA','対空');
  return [6,7].includes(htype(v))?tr('空袭','Air','航空'):tr('输出','Damage','火力')
 }
 function roster(d,s){
  return `<div class="plFaces">${s.list.map((v,i)=>{
   if(!v)return `<div class="plEmpty">${i<3?L('main'):L('front')} · ${L('empty')}</div>`;
   const ok=s.coverage?.matches.includes(i),train=s.batch.some(x=>x.id===v.id),a=ship(v);
   return `<div class="plMember ${train?'student':''}">
    <button class="plPortrait" data-act="ship:${v.group}:${v.id}" title="${esc(shipName(v))}">
    <span class="photo rank${def(v).rarity}">${img(def(v),false,looks(v),'',true)}
    <b>${why(v,i,d,s)}</b>${ok?`<em>${ic('Check',12)}${s.earning?tr('计经验','EXP','加算対象'):tr('符合','Eligible','対象')}</em>`:''}</span>
    <span class="plName"><b>${esc(shipName(v))}</b></span>
    <span class="plMeta"><span class="${a?'':'missing'}">${a?'Lv.'+a.level:L('unowned')}</span>
    ${a?`<span>${ic('Fuel',13)}${formatNum(cost(v))}</span>`:''}</span></button>
    ${(d.section==='standard'||s.preset?.auto)?`<button class="plSwap" data-plan="skip:${v.group}" aria-label="${L('switch')}" title="${L('switch')}">${ic('RefreshCw',14)}</button>`:''}</div>`
  }).join('')}</div>`
 }
 function teamInfo(d,s){
  if(s.preset){
   const p=s.preset;
   if(p.auto)return `<div class="plNote"><div class="line"><h3>${esc(tr(...p.title))}</h3>${btn('update','RefreshCw',L('refresh'))}</div>
   <p>${tr('从心情高于 30 的持有舰中，按练度、职责及新增油耗选人。续航队优先治疗。请选择适用的周回上限，出击前核对活动舰种与属性限制。','Ranks owned ships above 30 morale by readiness, role and marginal oil. Sustain favors healers. Choose a cap and check event restrictions.','コンディション30超の所持艦から練度・役割・追加燃料で選出。継戦は回復優先。周回上限を選んで出撃条件を確認してください。')}</p></div>`;
   return `<div class="plNote"><div class="line"><h3>${esc(tr(...p.title))}</h3>${link(p.url,p.source)}</div>
    <p>${esc(tr(...p.text))} ${esc(tr(...p.note))}</p>
    ${s.changes.length?`<span class="borrow">${tr('本地替补','Substitutions','代替')}　${s.changes.map(a=>a.mismatch?esc(shipName(s.list[a.i]))+' · '+(p.zeroBreak.includes(a.to)?tr('非零破','Limit broken','凸あり'):tr('尚未改造','No retrofit','未改造')):esc(nm(cat.ships[a.from]))+' → '+(a.to?esc(nm(cat.ships[a.to])):L('empty'))).join('　')}</span>`:''}</div>`
  }
  if(d.section==='train')return taskInfo(d,s);
  return ''
 }
 function render(d){
  const s=d.current=build(d),train=d.section==='train',eco=d.section==='economy',items=Engine.allocate(s.list).flat();
  const oil=HarborFuel.fleet(s.list);
  const usable=s.valid&&s.list.some(Boolean),batchN=s.train?.batches.length||0;
  const warnings=s.conflict?[s.conflict]:[];
  if(!train&&s.coverage&&!s.coverage.matches.length)warnings.push(tr('没有排入任务舰，请检查持有舰船、选舰规则和编队限制。','No eligible ship selected. Check your dock, ship rules and fleet constraints.','任務対象艦なし。所持艦・選艦条件・編成制限を確認してください。'));
  if(!train&&s.coverage?.matches.some(i=>ship(s.list[i]).level<70))warnings.push(tr('任务舰低于 70 级，请核对关卡难度和生存能力。','An EXP task ship is below Lv.70. Check stage difficulty and survivability.','任務対象艦にLv.70未満の艦がいます。海域難度と耐久を確認してください。'));
  if(train&&s.batch.some(x=>x.level<70))warnings.push(tr('低等级舰建议先用经验书或低难图起步，留意生存。','Use EXP packs or easier maps first for low levels.','低レベル艦は経験値パックや低難度海域で慣らしてください。'));
  if(train&&s.batch.length&&!s.list.some(x=>x&&member(x,'sustain')))warnings.push(tr('未匹配到治疗舰','No healer found','回復艦なし'));
  if(s.missing)warnings.push(L('unowned')+' × '+s.missing);
  if(eco&&s.changes.some(v=>v.mismatch))warnings.push(tr('实舰突破或改造状态与参考阵容不同，油耗按当前船坞计算。','Breaks or retrofits differ. Oil reflects your dock.','突破・改造が編成例と異なります。燃費は手持ちで計算。'));
  if(!usable&&eco)warnings.push(tr('缺少可用舰船，请降低等级门槛或换阵容。','A slot is missing. Lower the level floor or switch templates.','最低レベルか編成例を変更してください。'));
  const title=train&&!batchN?tr('阵营经验队','Faction XP fleet','戦術データ収集'):train?tr(`第 ${d.batch+1} 批 / ${batchN}`,`Batch ${d.batch+1} / ${batchN}`,`第 ${d.batch+1} 組 / ${batchN}`):L('preview');
  const footer=`<button class="plain" data-act="back">${L('cancel')}</button>
   <button class="plDamage" data-plan="dps" ${s.list.some(Boolean)?'':'disabled'}>${ic('ChartNoAxesCombined',17)}${tr('对比 DPS','Compare DPS','DPS比較')}</button>
   ${root.Sortie?.reminder([s.list])||''}<span class="grow"></span>
   ${train&&batchN>1?`<button data-plan="all" ${usable?'':'disabled'}>${ic('Layers',16)}${tr('全部另存','Save all','全組保存')} (${batchN})</button>`:''}
   <button data-plan="save" class="${train?'primary':''}" ${usable?'':'disabled'}>${ic('Save',16)}${tr('另存方案','Save new','新規保存')}</button>
   ${page==='fleet'?`<button data-plan="apply" class="${train?'':'primary'}" ${usable?'':'disabled'}>${ic('Check',16)}${L('apply')}</button>`:''}`;
  const right=(train&&!batchN&&!(d.xpFirst&&s.t))?`<div class="wait">${tr('没有低于目标等级且可继续升级的科研舰。','No research ships can be leveled toward this goal.','この目標で育成可能な計画艦はいません。')}</div>`:
  `<div class="plTop line wrap"><h2>${title}</h2>
  <span class="row plBattle">${ic('Fuel',16)}${tr('基础油耗 / 战','Base oil / battle','基本燃料 / 戦')} <b>${formatNum(oil.base)}</b></span></div>
  ${teamInfo(d,s)}${train?HarborFarming.render(d,s):''}${roster(d,s)}
  ${root.HarborFactions?.summary?.(s.list)||''}
  ${eco?capControls(d,s):''}
  <div class="line wrap plInventory"><span>${s.list.filter(Boolean).length} / 6</span>
  ${['warehouse','borrow','missing'].map(k=>`<span>${L(k)} <b class="${k}">${count(items,a=>a.status===k)}</b></span>`).join('')}</div>
  ${warnings.map(t=>`<p class="plWarn">${ic('TriangleAlert',15)}${esc(t)}</p>`).join('')}
  ${train?`<div class="plSmall">${tr('每批独立使用护航舰与装备，依次出击。','Batches share escorts and gear. Run them in sequence.','引率艦と装備を共有します。順番に出撃してください。')}</div>`:''}`;
  return {head:L('recommend'),body:controls(d,s)+`<div class="plLayout"><aside>${train?trainControl(d,s):eco?oilControls(d,s):basicControl(d,s)}</aside><section>${right}</section></div>`,foot:footer}
 }
 function oilTeams(d){
  const groups=plans.map((p,index)=>{
   const lists=root.FleetMode?.lists(p)||[p.slots];
   return lists.map((slots,team)=>({
    plan:p,team,slots,key:lists.length===1?index:`${index}/${team}`,
    name:lists.length===1?p.name:p.name+' · '+root.FleetMode.role(p,team)
   }))
  });
  // The dialog initially receives plan indices. Keep an explicit team selection
  // intact on every later redraw, even when the stage or other team changes.
  const rows=groups.flat();
  function selected(key,isBoss){
   const exact=rows.find(row=>row.key===key);
   if(exact)return exact;
   const group=groups[key]||groups[plans.indexOf(plan())]||groups[0];
   if(isBoss&&!group[0].plan.solo&&group[1])return group[1];
   return group[0]
  }
  const mobs=selected(d.mobPlan,false),boss=selected(d.bossPlan,true);
  d.mobPlan=mobs.key;
  d.bossPlan=boss.key;
  return {mobs,boss,options:rows.map(row=>[row.key,row.name])}
 }
 function oilWindow(d){
  const stages=fuelData.stages||[],query=stages.find(x=>x.id===d.stage);
  const {mobs,boss,options}=oilTeams(d);
  const battle=(p,limit)=>validTeam(p.slots)?HarborFuel.fleet(p.slots,limit).cost:null;
  const mobCost=battle(mobs,query?.mob),bossCost=battle(boss,query?.boss);
  const fleet=(name,p,limit,cost)=>`<div class="calcFleet"><span>${esc(name)}</span><div class="calcAvatars">${p.slots.map(v=>v?`<span title="${esc(shipName(v))}">${img(def(v),false,looks(v))}</span>`:'<span>–</span>').join('')}</div>
  <b>${formatNum(cost)}${limit?`<small> / ${limit}</small>`:''}</b></div>`;
  const total=query&&mobCost!=null&&bossCost!=null?query.entry+(query.battles-1)*mobCost+bossCost:null;
  const note=tr('按同一队连续出击或两队分工估算。编队间的舰船和装备冲突需自行调配。未计潜艇、额外战斗与道具倍率。','Uses the shortest route. Check both plans for shared ships or gear. No subs, additional fights or multipliers.','最短ルートを想定。艦や装備の重複は要確認。潜水艦・追加戦闘・アイテム倍率は含みません。');
  let scope='';
  if(mobs===boss&&mobs.team===0&&mobs.plan.solo){
   scope=tr('一队全清，二队仅提供支援，不计出战油耗。','Fleet 1 clears all battles. Support-only Fleet 2 costs no battle oil.','第1艦隊で全戦。支援のみの第2艦隊は燃料に含めません。');
  }else if([mobs,boss].some(row=>row.plan.mode==='siren')){
   scope=tr('按所选队伍模拟普通关卡周回。大型作战不适用此油耗。','Selected fleets are simulated on normal maps. This oil estimate does not apply to Operation Siren.','選択した艦隊で通常海域を試算します。セイレーン作戦には適用されません。');
  }
  const overlap=mobs!==boss&&(mobs.slots.some(x=>x&&boss.slots.some(y=>y?.group===x.group))||Engine.allocateMany(mobs.slots.concat(boss.slots)).flat().some(a=>a.status==='missing'));
  return {head:tr('周回油耗估算','Farming oil estimate','周回燃料の試算'),body:`<div class="plCalc">
   ${option('stage',tr('周回模式已生效的关卡','Stage in Clearing Mode','周回モードの海域'),[[0,tr('无上限 · 仅单战','No cap · per battle','上限なし・1戦のみ')],...stages.map(v=>[v.id,stageLabel(v)])],d.stage)}
   <div class="plTrainControls">${option('mobPlan',L('mob'),options,d.mobPlan)}${option('bossPlan','Boss',options,d.bossPlan)}</div>
   ${fleet(L('mob'),mobs,query?.mob,mobCost)}${fleet('Boss',boss,query?.boss,bossCost)}
   ${scope?`<p class="plSmall">${scope}</p>`:''}
   ${query?`<p class="plSmall">${esc(tr(...query.note))} ${link(query.url,tr('关卡资料','Stage','海域情報'))}</p>`:''}
   ${total!=null?`<div class="calcResult"><div>${tr('最短路线每周回','Per shortest run','最短ルート1周')}<b>${ic('Fuel')} ${total}</b></div>
    <span>${query.entry} + ${query.battles-1} × ${mobCost} + ${bossCost} = ${total}</span></div>`:''}
   ${mobCost==null||bossCost==null?`<p class="borrow">${tr('存在空缺或缺少油耗数据，无法计算整图。','Incomplete fleet or missing oil data.','編成または燃料データ不足です。')}</p>`:''}
   ${overlap?`<p class="borrow">${tr('两套方案共用舰船或装备不足，当前仅作估算。','Shared ships or insufficient gear. Estimate only.','艦の重複または装備不足があります。')}</p>`:''}
   <p class="muted">${note}</p>
   </div>`}
 }
 function savePlans(d){
  const list=d.current.train?.batches||[];
  const all=list.map((b,i)=>({name:planName(d,i),slots:trainTeam(b,d.current.t,d.xpFirst)}));
  if(!all.length||all.some((p,i)=>!validTeam(p.slots)||prefs()?.check(p.slots)||list[i].some(s=>!p.slots.some(v=>v?.id===s.id)))){toast(tr('部分批次缺少有效护航舰','Some batches lack escorts','一部に引率艦が不足しています'));return}
  const index=plans.length;
  plans.push(...all);changePlan(index);window.scrollTo(0,0);toast(L('saved')+' · '+all.length)
 }
 function planName(d,i){
  if(d.missionOnly&&d.current.m&&d.section==='train')return tr('阵营经验','Faction EXP','戦術データ収集')+' '+nm(def(d.current.m.v))+' '+(d.current.m.j+1);
  const suffix=d.section==='train'?` · ${i+1} · Lv.${d.goal}${d.current.m?' · '+nm(def(d.current.m.v))+' '+(d.current.m.j+1):''}`:d.section==='economy'?' · '+tr(...d.current.preset.title):' · '+L(d.style);
  const base=(modeText(d.section)+suffix).slice(0,42);
  let name=base,k=2;
  while(plans.some(p=>p.name===name))name=base+' ('+(k++)+')';
  return name
 }
 function redraw(d,selector){
  d.scroll=dialog.scrollTop;
  const y=dialog.querySelector('.plOrder')?.scrollTop||0;
  showModal();
  const nav=dialog.querySelector('.plOrder');
  if(nav)nav.scrollTop=y;
  if(selector)dialog.querySelector(selector)?.focus({preventScroll:true})
 }
 document.addEventListener('change',e=>{
  const k=e.target.dataset.pl,d=modalStack.at(-1);
  if(!k||!['recommend','oilCalc'].includes(d?.view))return;
  const value=e.target.value;
  if(k==='battle'||(['mobPlan','bossPlan'].includes(k)&&value.includes('/')))d[k]=value;
  else if(k==='cap')d[k]=Math.min(999,Math.max(0,Math.floor(+value)));
  else d[k]=+value;
  if(['goal','size','mission'].includes(k))d.batch=0;
  if(k==='mission'){d.expBonus=false;d.farming=null}
  if(!d.mission&&!d.expBonus){d.xpFirst=false;d.missionOnly=false}
  redraw(d,'[data-pl="'+k+'"]')
 });
 document.addEventListener('click',e=>{
  const el=e.target.closest('[data-plan]'),d=modalStack.at(-1);
  if(!el||d?.view!=='recommend')return;
  const [a,v]=el.dataset.plan.split(':'),s=d.current;
  if(a==='dps'){push('damage',{slots:clone(s.list),baseline:clone(d.baseline)});return}
  if(a==='objective'){setGoal(d,v);prefs().remember(v)}
  else if(a==='section'){d.section=v;d.skip=[]}
  else if(a==='owned'){d.owned=!d.owned;localStorage[preferenceKey()]=d.owned;d.skip=[]}
  else if(a==='expBonus'){
   d.expBonus=!d.expBonus&&!!s.goal;
   d.batch=0;
   d.farming=null;
   if(!d.expBonus&&!d.mission){d.xpFirst=false;d.missionOnly=false}
  }
  else if(a==='skip')d.skip.push(+v);
  else if(a==='priority'){
   d.xpFirst=!!+v;
   d.missionOnly=v==='2';
   d.batch=0;
   d.farming=null
  }
  else if(a==='regear')d.regear=!d.regear;
  else if(a==='mode'){mode=d.style=v;d.skip=[]}
  else if(a==='batch')d.batch=+v;
  else if(a==='preset'){
   d.preset=+v;
   d.skip=[];
   if(+v>=0){d.cap=0;d.stage=0}
  }
  else if(!s.valid)return;
  else if(a==='apply'){
   if(change(clone(s.list))){si=0;tab='edit';closeAll();fleet();toast(L('saved'))}
   return
  }else if(a==='save'){newPlan({name:planName(d,d.batch),slots:clone(s.list)});window.scrollTo(0,0);toast(L('saved'));return}
  else if(a==='all'){savePlans(d);return}
  redraw(d,'[data-plan="'+el.dataset.plan+'"]')
 });
 root.Planner={start,build,render,oilWindow};
})(window);
