(function(root){
 'use strict';
 const armorText=k=>({
  light:tr('轻甲','Light','軽装甲'),medium:tr('中甲','Medium','中装甲'),heavy:tr('重甲','Heavy','重装甲')
 })[k];
 const category=j=>j===5?'spweapons':'equips';
 const format=n=>Number.isFinite(n)?n.toLocaleString(undefined,{minimumFractionDigits:1,maximumFractionDigits:1}):'—';
 const gearName=(e,j)=>nm(e)+(j===5?'':' T'+e.tech);
 const waiting=job=>job.status.includes('pending');
 function start(){
  const source=clone(slots());
  const index=source[si]?si:source.findIndex(Boolean);
  return {source,index,armor:'medium',duration:0,includeSecondaries:false,needs:false}
 }
 function control(d){
  const armor=['light','medium','heavy'].map(k=>`<button data-act="th:armor:${k}" aria-pressed="${k===d.armor}">${armorText(k)}</button>`);
  const durations=[0,30,60,90,120,180].map(n=>`<option value="${n}" ${d.duration===n?'selected':''}>${n?n+' s':tr('持续输出','Sustained','継続火力')}</option>`);
  return `<div class="th-controls">
    <div class="row">${armor.join('')}</div><select id="th-duration" aria-label="${tr('战斗时长','Battle duration','戦闘時間')}">${durations.join('')}</select>
    <label><input type="checkbox" id="th-close" ${d.includeSecondaries?'checked':''}>${tr('近距副炮','Close-range guns','近距離副砲')}</label>
    <span class="muted">${tr('目标','Target','敵')} Lv.125 · EVA 50 · AA 150</span>
   </div>`
 }
 function score(label,n){
  return `<div><span>${label}</span><strong>${format(n)}</strong> DPS</div>`
 }
 function metrics(job){
  return `<div class="th-metrics">
   ${score(tr('当前实装','With stock','現装備'),job.actual.dps)}
   ${score(tr('原方案满强化','Plan at max','現構成・最大'),job.original.dps)}
   ${score(tr('理论配装满强化','Optimized at max','推奨・最大'),job.optimized.dps)}
   </div>`
 }
 function needList(job){
  const demand=new Map();
  (root.FleetMode?.all(job.slots)||job.slots).forEach((s,i)=>{
   if(!s)return;
   for(let j=0;j<6;j++){
    const e=item(s,j);
    if(!e)continue;
    const type=category(j),key=type+':'+e.id;
    if(!demand.has(key))demand.set(key,{key,e,j,total:qty(type,e.id).total,n:0,names:new Set()});
    const row=demand.get(key);
    row.n++;
    row.names.add(shipName(s))
   }
  });
  return [...demand.values()].filter(row=>row.n>row.total).sort((a,b)=>(b.n-b.total)-(a.n-a.total))
 }
 function shopping(missing){
  if(!missing.length)return `<p class="th-ready">${ic('CircleCheck')}${tr('库存数量足够，请另行核对强化等级。','Enough copies. Check enhancement levels separately.','必要数を所持済みです。強化値は別途ご確認ください。')}</p>`;
  return `<div class="th-shop">${missing.map(({key,e,j,n,total,names})=>
   `<button class="th-row" data-act="eq:${key}">${iconItem(e)}
    <span class="grow"><b>${esc(gearName(e,j))}</b><small>${esc([...names].join(' · '))}</small></span>
    <span><b class="missing">${L('missing')} × ${n-total}</b><small>${tr('持有','Owned','所持')} ${total} / ${n}</small></span>${ic('Route',17)}</button>`).join('')}</div>`
 }
 function equipment(d,i,j){
  const job=d.job,s=job.slots[i],e=item(s,j),old=item(d.source[i],j),copy=d.copies[i][j];
  if(!e)return `<span class="th-row muted">${j===5?L('sp'):String(j+1)} · ${L('empty')}</span>`;
  const level=job.levels[i][j],type=category(j);
  const suffix=job.actualLevels[i][j]===null?'':' +'+job.actualLevels[i][j];
  const before=old?gearName(old,j)+suffix:L('empty');
  const upgrade=copy.status!=='missing'&&copy.level<level;
  const plan=upgrade?'+'+copy.level+' → +'+level:stockLabel(type,e.id,copy);
  return `<button class="th-row" data-act="eq:${type}:${e.id}" data-how="${type}:${e.id}" title="${esc(L('how'))}">
   ${iconItem(e,level)}
   <span class="grow"><b>${esc(gearName(e,j))}</b><small>${tr('原装','Was','元装備')} · ${esc(before)}</small></span>
   <span class="${copy.status}">${esc(plan)}</span>${ic('Route',16)}</button>`
 }
 function member(d){
  const i=d.index,job=d.job,s=job.slots[i];
  if(!s)return `<p>${L('choose')}</p>`;
  const name=esc(shipName(s));
  if(job.status[i]!=='done'){
   const msg=job.status[i]==='ship'?tr('未持有实舰，缺少面板属性。','No owned ship stats.','未所持のため能力値がありません。'):tr('此舰当前无法可靠估算，保留原配装。','Insufficient model coverage. Kept the original.','計算対象外のため元の構成を保持します。');
   return `<p>${name} · ${msg}</p>`
  }
  return `<div class="th-selected"><b>${name}</b>
    <span>${format(job.actual.ships[i]?.dps)} → <strong>${format(job.optimized.ships[i]?.dps)}</strong> DPS</span>
    <small>${tr('已评估','Compared','評価数')} ${formatNum(job.trials[i])}</small></div>
    <div class="th-grid">${six(j=>equipment(d,i,j)).join('')}</div>`
 }
 function results(d){
  const {job}=d;
  const missing=needList(job);
  const total=missing.reduce((sum,r)=>sum+r.n-r.total,0);
  const ships=job.slots.map((s,i)=>!s?'':`<button data-act="th:ship:${i}" aria-pressed="${!d.needs&&i===d.index}">
    <span class="rank${def(s).rarity}">${img(def(s),false,looks(s))}</span>
    <b>${esc(shipName(s))}</b><small>${format(job.optimized.ships[i]?.dps)}</small></button>`);
  const partial=job.status.some(x=>x!=='empty'&&x!=='done');
  return `${metrics(job)}
   <div class="th-tabs">${ships.join('')}<button data-act="th:needs" aria-pressed="${d.needs}">${ic('ListChecks',22)}
    <b>${tr('缺件清单','Needed','不足一覧')}</b><small class="${total?'missing':''}">${total}</small></button></div>
   ${partial?`<p class="borrow">${tr('部分舰船未参与寻优，总值仅汇总可计算部分。','Some ships were skipped. Totals cover modeled damage only.','対象外の艦があります。計算可能な分のみ集計しています。')}</p>`:''}
   ${d.needs?shopping(missing):member(d)}
   <p class="th-note">${tr('全图鉴满强化，不限库存。点击装备查看获取途径。按已建模水面伤害局部寻优，未计生存、防空收益、弹幕和多数技能。','Max enhancement, no stock limit. Select gear for sources. Local search for modeled surface DPS, excluding survival, anti-air value, barrages and most skills.','在庫を問わず最大強化で試算。装備を選ぶと入手先を表示します。対艦火力の局所探索で、耐久・対空・弾幕・大半のスキルは対象外です。')}</p>`
 }
 function run(d){
  const job=d.job;
  const next=()=>{
   if(modalStack.at(-1)!==d||job!==d.job)return;
   const i=job.status.indexOf('pending');
   if(i<0){
    d.copies=root.FleetMode?.copies(job.slots)||Engine.allocate(job.slots);
    showModal();
    return
   }
   const label=$('th-working');
   if(label)label.textContent=shipName(job.slots[i]);
   job.step(i);
   requestAnimationFrame(next)
  };
  requestAnimationFrame(next)
 }
 function render(d){
  d.job??=Theory.start(d.source,{armor:d.armor,duration:d.duration,includeSecondaries:d.includeSecondaries});
  const busy=waiting(d.job);
  if(!busy&&!d.copies)d.copies=root.FleetMode?.copies(d.job.slots)||Engine.allocate(d.job.slots);
  const content=busy?`<div class="wait"><progress></progress><b id="th-working"></b></div>`:results(d);
  const canSave=!busy&&d.job.status.includes('done')&&Engine.valid(d.job.slots);
  return {head:tr('理论输出配装','Theoretical DPS loadout','理論火力装備'),
   body:`<div class="th-body">${control(d)}${content}</div>`,
   foot:`<small class="grow">${tr('另存会按实际库存匹配强化等级，保留缺件。','Saving uses actual enhancement levels and flags missing gear.','保存時は実際の強化値を使い、不足を表示します。')}</small>`+
    btn('back','',L('back'))+(canSave?btn('th:save','Save',tr('另存全队方案','Save new fleet','別編成で保存'),'primary'):''),
   after:()=>{
    $('th-duration').onchange=e=>restart(d,{duration:+e.target.value});
    $('th-close').onchange=e=>restart(d,{includeSecondaries:e.target.checked});
    if(busy)run(d)
   }}
 }
 function restart(d,options){
  Object.assign(d,options,{job:null,copies:null,scroll:0});
  showModal()
 }
 function act(d,action,value){
  if(d.view!=='theory'&&!(d.view==='opt'&&d.theory))return;
  if(action==='armor')return restart(d,{armor:value});
  if(action==='save'){
   if(waiting(d.job)||!d.job.status.includes('done')||!Engine.valid(d.job.slots))return;
   const name=tr('理论配装','DPS plan','理論装備')+' · '+armorText(d.armor)+' · '+plan().name;
   const updated=root.FleetMode.withTeam(clone(plan()),clone(d.job.slots));
   return newPlan({...updated,name:name.slice(0,48)})
  }
  d.needs=action==='needs';
  if(action==='ship')d.index=+value;
  d.scroll=dialog.scrollTop;
  showModal()
 }
 root.TheoryView={start,render,act,needList};
})(window);
