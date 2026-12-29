// Only records local changes to the current snapshot. Never submits a dorm move.
(function(root){
 'use strict';
 const key=()=>root.Profiles?.key('harborDormV1')||'harborDormV1';
 let layout,base,clock,stamp,edits,previous,selected,goal=150;
 let query='',scope='waiting',limit=18,timer,rows=[],lastTick;
 function validEdits(changes){
  for(const [id,v] of Object.entries(changes)){
   if(!byId.has(+id))return false;
   if(!Number.isInteger(v.floor)||v.floor<0||v.floor>layout.floors)return false;
   if(!Number.isInteger(v.energy)||v.energy<0||v.energy>150)return false;
   if(!Number.isFinite(v.at)||v.at<clock.start)return false;
  }
  const occupancy=Array(layout.floors+1).fill(0);
  for(const s of owned){
   const floor=changes[s.id]?.floor??base.get(s.id);
   if(floor&&++occupancy[floor]>layout.capacity)return false;
  }
  return true
 }
 function setup(){
  const fresh=extra.capture_end_local===dock.capture_end_local&&extra.dorm;
  layout=fresh||{floors:2,capacity:6,ships:[]};
  stamp=dock.capture_end_local;
  clock=Morale.clock(stamp,layout.next_tick_seconds,Date.now());
  base=new Map(layout.ships.map(v=>[v.id,v.floor]));
  selected=null;previous=null;query='';scope='waiting';edits={};goal=150;limit=18;
  try{
   const saved=JSON.parse(localStorage.getItem(key()));
   if(saved?.stamp!==stamp||!validEdits(saved.edits))return;
   edits=saved.edits;
   if([31,121,150].includes(saved.goal))goal=saved.goal;
  }catch{/* A bad local plan must not hide the synced dorm. */}
 }
 function persist(){
  try{localStorage.setItem(key(),JSON.stringify({stamp,edits,goal}))}
  catch{toast(tr('无法保存后宅预排','Dorm plan could not be saved','寮舎プランを保存できません'))}
 }
 function current(now){
  const fleet=new Set(slots().map(s=>s?.id));
  rows=owned.filter(s=>def(s)&&Number.isInteger(s.energy)).map(s=>{
   const state=edits[s.id]||{energy:s.energy,floor:base.get(s.id)||0,at:clock.start};
   return {...Morale.project(s,state,clock,now),inFleet:fleet.has(s.id)}
  });
  lastTick=Morale.nextTick(clock,now)
 }
 const floorName=n=>[tr('宅外','Outside','寮外'),tr('一楼','1F','1階'),tr('二楼','2F','2階')][n];
 const targetText=()=>tr('目标心情','Morale goal','目標');
 const get=id=>rows.find(r=>r.ship.id===id);
 const here=n=>rows.filter(r=>r.floor===n);
 function duration(end,now){
  const seconds=Math.max(0,Math.ceil((end-now)/1000));
  const pad=n=>String(n).padStart(2,'0');
  return (seconds>=3600?Math.floor(seconds/3600)+':':'')+pad(Math.floor(seconds/60)%60)+':'+pad(seconds%60)
 }
 function until(row,floor,now){
  const end=Morale.eta(row,floor,goal,clock,now);
  if(end===null)return tr('需入宅','Dorm needed','入寮が必要');
  if(end<=now)return tr('已达标','Ready','達成');
  return `<time data-dm-time="${end}">${duration(end,now)}</time>`
 }
 function bar(row){
  const tone=row.energy<=30?'alert':row.energy<121?'primary':'ok';
  return `<span class="dm-meter"><i style="width:${row.energy/1.5}%;background:var(--${tone})"></i></span>`
 }
 function identity(row){
  const s=row.ship;
  return `<span class="dm-avatar rank${def(s).rarity}">${img(def(s),false,s.modernized)}</span><span class="dm-name"><b>${esc(shipName(s))}</b><small>Lv.${s.level} · #${s.id} ${s.married?ic('Heart',12):''}</small></span>`
 }
 function bed(row,now){
  const id=row.ship.id;
  return `<div class="dm-bed" data-ready="${row.energy>=goal}">
   <button class="dm-person" data-act="dm:pick:${id}" aria-pressed="${id===selected}">
    <span class="dm-line">${identity(row)}</span>
    ${bar(row)}
    <span class="dm-line"><strong>${row.energy}<small> / 150</small></strong><span>${until(row,row.floor,now)}</span></span>
   </button>
   ${mini('dm:out:'+id,'CircleMinus',tr('移出预排','Remove from plan','退寮を予定')+' · '+shipName(row.ship),'plain dm-remove')}
  </div>`
 }
 function floorPanel(n,now){
  const list=here(n);
  const kind=n===1?tr('训练','Training','訓練'):tr('休息','Rest','休憩');
  return `<section class="dm-floor">
   <div class="dm-head">${ic(n===1?'Sun':'Moon',18)}<h2>${floorName(n)} · ${kind}</h2><b>${list.length} / ${layout.capacity}</b>
   <small>${tr('每 6 分钟','Every 6 min','6分ごと')} +${Morale.rate(n,false)}　${L('marry')} +${Morale.rate(n,true)}</small></div>
   <div class="dm-beds">${list.map(r=>bed(r,now)).join('')}${Array.from({length:layout.capacity-list.length},()=>`<button class="dm-open" data-act="dm:move:${n}">${ic('Plus')}${tr('安排所选舰','Add selected','選択艦を配置')}</button>`).join('')}</div>
  </section>`
 }
 function editor(row,now){
  if(!row)return '';
  const s=row.ship;
  const options=[];
  for(let floor=0;floor<=layout.floors;floor++){
   options.push(`<button data-act="dm:move:${floor}" aria-pressed="${floor===row.floor}" ${floor===row.floor?'disabled':''}><b>${floorName(floor)}</b><span>${until(row,floor,now)}</span></button>`)
  }
  return `<div class="dm-editor"><div class="dm-line">${identity(row)}<strong>${row.energy}<small> / 150</small></strong></div>
   ${bar(row)}<div class="dm-times">${options.join('')}</div>
   <form id="dm-adjust"><label>${tr('当前心情','Set morale','現在値')} <input aria-label="${L('mood')}" name="energy" type="number" min="0" max="150" step="1" required value="${row.energy}"></label>
    <button type="submit">${tr('校准','Calibrate','補正')}</button><small>${tr('同步时','Synced','同期時')} ${s.energy}</small></form></div>`
 }
 function candidates(){
  const list=rows.filter(row=>{
   if(scope==='waiting'&&(row.floor||row.energy>=goal))return false;
   if(scope==='fleet'&&!row.inFleet)return false;
   return matches(def(row.ship),query,row.ship)
  }).sort(Morale.order);
  const container=$('dm-list');
  container.innerHTML=list.slice(0,limit).map(r=>`<button class="dm-line" data-act="dm:pick:${r.ship.id}" aria-pressed="${selected===r.ship.id}">
   ${identity(r)}<small>${r.inFleet?L('fleet')+' · ':''}${floorName(r.floor)}</small><b>${r.energy}</b></button>`).join('')
   +(list.length>limit?`<button data-act="dm:more">${tr('更多','More','さらに表示')} · ${limit} / ${list.length}</button>`:'')
   +(list.length?'':`<p class="muted">${tr('没有符合条件的舰船','No matching ships','該当艦なし')}</p>`);
  $('dm-count').textContent=list.length
 }
 function aside(now){
  const choices=[['waiting',tr('待恢复','Waiting','回復待ち')],['fleet',tr('当前编队','Fleet','現在の編成')],['all',L('all')]];
  return `<aside class="dm-aside">${editor(get(selected),now)}
    <div class="dm-tabs">${choices.map(([k,v])=>`<button data-act="dm:scope:${k}" aria-pressed="${scope===k}">${v}</button>`).join('')}<b id="dm-count"></b></div>
    <label class="dm-search">${ic('Search',16)}<input type="text" id="dm-search" placeholder="${esc(L('search'))}" aria-label="${esc(L('search'))}" value="${esc(query)}"></label>
    <div id="dm-list"></div></aside>`
 }
 function changes(){
  const lines=[];
  for(const r of rows){
   const old=base.get(r.ship.id)||0;
   if(old===r.floor)continue;
   lines.push(`<span>${esc(shipName(r.ship))} #${r.ship.id}　${floorName(old)} → ${floorName(r.floor)}</span>`)
  }
  if(!lines.length)return '';
  return `<details class="dm-changes" open><summary>${tr('游戏内待调整','Moves to make in game','ゲーム内での入れ替え')} · ${lines.length}</summary><div>${lines.join('')}</div></details>`
 }
 function render(){
  clearInterval(timer);
  const now=Date.now();
  current(now);
  if(!get(selected)){
   const queue=rows.filter(r=>r.energy<goal).sort(Morale.order);
   selected=(queue[0]||rows[0])?.ship.id
  }
  const ready=rows.filter(r=>r.floor&&r.energy>=goal).length;
  const waiting=rows.filter(r=>!r.floor&&r.energy<goal).length;
  const local=Object.keys(edits).length>0;
  const floors=Array.from({length:layout.floors},(_,i)=>floorPanel(i+1,now));
  main.innerHTML=`<div class="pagebar"><div class="row"><h1>${L('dorm')}</h1>
    <span class="muted">${tr('上次同步','Synced','最終同期')}　${esc(stamp?.replace('T',' '))}</span></div>
    <div class="row">
     <label>${targetText()} <select id="dm-target">${[31,121,150].map(g=>`<option ${goal===g?'selected':''}>${g}</option>`).join('')}</select></label>
     ${previous?mini('dm:undo','Undo2',L('undo')):''}
     ${local?btn('dm:reset','RotateCcw',tr('还原同步','Reset','同期時に戻す')):''}
     ${btn('dm:auto','ArrowRightLeft',tr('推荐换班','Plan rotation','入替を提案'),'primary')}
    </div></div>
   <div class="dm-grid"><div class="dm-left">
    <div class="dm-overview"><span>${ic('Clock3')}${tr('下次恢复','Next tick','次の回復')} <b><time data-dm-time="${lastTick}">${duration(lastTick,now)}</time></b></span>
    <span>${tr('可换出','Ready','交代可')} <b>${ready}</b></span><span>${tr('待入宅','Waiting','回復待ち')} <b>${waiting}</b></span></div>
    ${layout.next_tick_seconds===undefined?`<p class="dm-warning">${tr('未同步后宅，按两层各 6 位空房模拟。','Dorm unknown. Simulating two empty floors of six.','寮舎未同期。各階6枠の空室として試算します。')}</p>`:''}
    <p class="dm-note">${tr('按同步后没有再出击估算。选舰后点楼层预排，实际换人需在游戏内完成。','Assumes no sorties since sync. Select a ship and floor to preview. Make the moves in game.','同期後は出撃なしで試算。艦と階を選び、実際の入替はゲーム内で行います。')}</p>
    ${floors.join('')}${changes()}
    <details class="dm-help"><summary>${tr('心情、经验和换班规则','Morale, EXP and rotation','コンディションと交代の仕組み')}</summary>
     <p>${tr('心情 121 起出击经验增加 20%。宅外每 6 分钟恢复 2 点，誓约舰 3 点，最高自然恢复至 119。离开后宅时已有的高心情保留。','At 121+, sortie EXP rises by 20%. Outside, ships gain 2 per tick (3 if oathed) up to 119. Higher morale is retained.','121以上で出撃経験値が20%増加。寮外は6分ごとに2、ケッコン済みは3ずつ119まで回復します。退寮時の高い値は維持されます。')}</p>
     <p>${tr('优先心情不高于 30 的舰船，其次当前编队，再按心情从低到高。二楼优先，只用空位或替换已达目标的舰船。手动选择楼层也会先替换达标成员。','Ships at 30 or less come first, then the current fleet and lower morale. Upstairs fills first. Only open beds or ships at goal are replaced, including manual placement.','30以下、現在の編成、低い値の順で優先。2階から配置し、手動でも空き枠か目標達成済みの艦のみを使用します。')}</p>
     <p>${tr('温泉和活动加成未计入。校准和预排只保存在本机，下次同步后清空。','Excludes hot springs and event boosts. Local edits expire at the next sync.','温泉・イベント補正は対象外。端末内の変更は次回同期まで有効です。')}
     ${clock.synced?'':tr('未读到恢复计时，从快照起每 6 分钟估算。','Tick time unknown. Counted from snapshot.','回復時刻不明のため同期から計算。')}</p>
    </details></div>${aside(now)}</div>`;
  candidates();
  $('dm-search').oninput=e=>{query=e.target.value;limit=18;candidates()};
  $('dm-target').onchange=e=>{goal=+e.target.value;persist();render()};
  if($('dm-adjust'))$('dm-adjust').onsubmit=calibrate;
  timer=setInterval(updateTimes,1000)
 }
 function updateTimes(){
  if(page!=='dorm'||!$('dm-list')){clearInterval(timer);return}
  const now=Date.now();
  if(now>=lastTick){
   const active=document.activeElement;
   const focus=active?.id;
   const calibration=active?.closest('#dm-adjust')&&$('dm-adjust').elements.energy.value;
   const scroll=$('dm-list').scrollTop;
   render();
   $('dm-list').scrollTop=scroll;
   if(focus==='dm-search')$('dm-search').focus({preventScroll:true});
   if(typeof calibration==='string'){
    const input=$('dm-adjust').elements.energy;
    input.value=calibration;input.focus({preventScroll:true})
   }
   return
  }
  for(const el of main.querySelectorAll('[data-dm-time]'))el.textContent=duration(+el.dataset.dmTime,now)
 }
 function apply(moves,now){
  previous=edits;
  edits={...edits};
  for(const {row,floor} of moves)edits[row.ship.id]={floor,energy:row.energy,at:now};
  persist();render()
 }
 function calibrate(event){
  event.preventDefault();
  const input=event.target.elements.energy;
  if(!input.checkValidity())return;
  const row=get(selected);
  apply([{row:{...row,energy:input.valueAsNumber},floor:row.floor}],Date.now())
 }
 function move(row,floor,now){
  if(!row||row.floor===floor)return;
  const changes=[{row,floor}];
  const residents=here(floor);
  if(floor&&residents.length>=layout.capacity){
   const ready=residents.filter(r=>r.energy>=goal).sort((a,b)=>b.energy-a.energy);
   if(!ready.length)return toast(tr('这层尚无人达标，可先手动移出一艘。','No one is ready. Remove a ship first.','目標達成艦なし。先に1隻退寮させてください。'));
   changes.push({row:ready[0],floor:0})
  }
  apply(changes,now)
 }
 function act(action,value){
  const now=Date.now();
  current(now);
  switch(action){
   case 'out':return move(get(+value),0,now);
   case 'move':return move(get(selected),+value,now);
   case 'pick':{
    selected=+value;
    const scroll=$('dm-list').scrollTop;
    render();$('dm-list').scrollTop=scroll;
    if(innerWidth<900)document.querySelector('.dm-editor')?.scrollIntoView({block:'center'});
    return
   }
   case 'auto':{
    const moves=Morale.rotation(rows,layout,goal);
    if(!moves.length)return toast(tr('暂时无需换班或没有可用位置。','No rotation needed or no bed ready.','交代不要または空き枠がありません。'));
    selected=moves.at(-1).row.ship.id;
    return apply(moves,now)
   }
   case 'scope':scope=value;limit=18;query='';render();return;
   case 'more':limit+=24;candidates();return;
   case 'reset':previous=edits;edits={};break;
   case 'undo':if(previous){edits=previous;previous=null}break;
   default:return
  }
  persist();render()
 }
 function focus(id){selected=id;scope='all';query=''}
 root.Dorm={setup,render,act,focus};
})(window);
