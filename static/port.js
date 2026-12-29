'use strict';
// Keep each library's filters while navigating within the session.
const libraryStates=new Map();
function navigate(view,initial){
 if(['gear','dock','album'].includes(page))libraryStates.set(page,filters);
 page=view;
 filters=initial?{...defaultFilters(),...initial}:libraryStates.get(view)||defaultFilters();
 render();window.scrollTo(0,0)
}
function goPage(index){
 pickFilter().p=index;results();
 if(dialog.open)dialog.scrollTop=0;else window.scrollTo(0,0)
}
function jumpInput(p,max){
 return `<label class="jumpfield"><input inputmode="numeric" autocomplete="off" data-jump="${max}" value="${p}" aria-label="${L('pageNo')}" title="${L('pageNo')} 1–${max}"> / ${max}</label>
 <button class="jumpgo" type="button" data-jump-go>${L('jump')}</button>`
}
function submitPage(input){
 const n=input.value.normalize('NFKC').trim(),max=+input.dataset.jump;
 if(!/^\d+$/.test(n)||+n<1||+n>max){
  const msg=tr(`请输入 1 到 ${max} 之间的整数`,`Enter a page from 1 to ${max}`,`1～${max} の整数を入力してください`);
  input.setCustomValidity(msg);input.reportValidity();input.select();return
 }
 goPage(+n-1)
}
document.addEventListener('input',e=>{if(e.target.matches('[data-jump]'))e.target.setCustomValidity('')});
document.addEventListener('focusin',e=>{if(e.target.matches('[data-jump]'))e.target.select()});
document.addEventListener('click',e=>{
 if(e.target.closest('[data-jump-go]'))submitPage(e.target.closest('.pagination').querySelector('[data-jump]'))
});
document.addEventListener('keydown',e=>{
 if(e.isComposing||e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.key==='Enter'&&e.target.matches('[data-jump]')){e.preventDefault();submitPage(e.target);return}
 if(e.target.matches('input,textarea,select')||e.target.isContentEditable)return;
 const root=dialog.open?dialog:main;
 if(e.key==='/'){
  if(!dialog.open&&!main.querySelector('.search input'))navigate('album');
  const hit=root.querySelector('.search input');
  if(hit){e.preventDefault();hit.focus();hit.select()}
 }
 if(['ArrowLeft','ArrowRight'].includes(e.key)&&!e.target.closest('[role="tablist"]')){
  const target=root.querySelector('[data-act="p:'+(e.key==='ArrowLeft'?-1:1)+'"]');
  if(target&&!target.disabled){e.preventDefault();target.click()}
 }
});
const routeNames={
 '建造':['Build','建造'],'打捞':['Drop','ドロップ'],'兑换':['Exchange','交換'],'科研':['Research','開発'],'活动':['Event','イベント'],'联动':['Collab','コラボ'],'任务':['Mission','任務'],'签到':['Login','ログイン'],'档案':['War Archives','作戦履歴'],'META':['META','META'],'其他':['Other','その他'],'未知':['Unknown','不明'],
 '轻型':['Light','小型艦'],'重型':['Heavy','大型艦'],'特型':['Special','特型艦'],'限时':['Limited','期間限定']
};
const routeName=k=>routeNames[k]?tr(k,...routeNames[k]):k;
const availabilityNames={
 permanent:['常驻途径','Permanent','常設'],limited:['限时活动','Limited event','期間限定'],uncertain:['暂未确认开放','Opening unconfirmed','開催未確認'],rotation:['轮换或任务','Rotation or mission','ローテ・任務'],collab:['联动限定','Collab only','コラボ限定'],unavailable:['暂不可获取','Unavailable','現在入手不可'],retired:['确认绝版','Discontinued','入手終了'],unknown:['待核实','Unverified','未確認']
};
const sourceStatus=s=>s?.status==='limited'&&s.period?.end&&Profiles.clock().slice(0,10)>s.period.end?'uncertain':s?.status||'unknown';
const statusName=k=>tr(...(availabilityNames[k]||availabilityNames.unknown));
function lockSwitch(f){
 return `<button class="lockSwitch" role="switch" aria-checked="${f.onlyLocked}" data-act="onlyLocked"><span></span>${L('onlyLocked')}</button>`
}
function sourceControls(f){
 if(!sources.ships)return `<p class="muted">${tr('暂无获取途径，请在设置更新图鉴。','Update the catalog in Settings for acquisition data.','設定から図鑑を更新してください。')}</p>`;
 const all=Object.values(sources.ships),tags=new Set(all.flatMap(s=>s.tags)),states=new Set(all.map(sourceStatus));
 return `<div class="sourceFilters">
 <span title="${tr('多选时匹配全部已选途径，含往期活动。','Matches all selected methods, including past events.','過去のイベントを含み、選択した全ての条件に一致します。')}">${L('how')}</span><div class="routeList">${Object.keys(routeNames).filter(k=>tags.has(k)).map(k=>`<button data-act="route:${esc(k)}" aria-pressed="${f.routes.includes(k)}">${esc(routeName(k))}</button>`).join('')}</div>
 ${filterSelect('pool',tr('建造池','Build pool','建造種類'),['轻型','重型','特型','限时'].map(k=>[k,routeName(k)]),f)}
 ${filterSelect('availability',L('availability'),Object.keys(availabilityNames).filter(k=>states.has(k)).map(k=>[k,statusName(k)]),f)}</div>`
}
function syncRouteButtons(){
 main.querySelectorAll('.routeList button').forEach(b=>b.setAttribute('aria-pressed',filters.routes.includes(b.dataset.act.split(':')[1])))
}
function sourceMatch(o,f){
 const src=sources.ships?.[o.group];
 return (!f.availability||f.availability===sourceStatus(src))&&(!f.pool||src?.pools.includes(f.pool))&&f.routes.every(v=>src?.tags.includes(v))
}
function albumCaption(o,unlocked,s){
 const src=sources.ships?.[o.group];
 const map=filters.q.normalize('NFKC').trim();
 const hint=(src?.maps.includes(map)&&map)||(filters.pool&&src?.build_time)||src?.recommended_maps?.[0]||src?.maps?.[0]||routeName(src?.tags?.[0]);
 return L(!unlocked?'locked':s?'owned':'past')+(hint?' · '+esc(hint):'')
}
function sourcePanel(o){
 const s=sources.ships?.[o.group];if(!s||(s.region&&s.region!==Profiles.region()))return '';
 const region=Profiles.region();
 const config=region+' '+tr('图鉴','collection','図鑑');
 const key=sourceStatus(s),names={jp:config,config,build:tr('建造表','Build times','建造時間'),drops:tr('掉落表','Drops','ドロップ表'),ch16:tr('第十六章','Ch. 16','第十六章'),events:tr('活动表','Events','イベント')};
 const refs=(s.refs||[]).filter(k=>sources.references?.[k]&&!['dewey','cn_titles'].includes(k));
 const refTitle=k=>{
  if(names[k])return names[k];
  if(k.startsWith('news'))return tr('公告','News','お知らせ')+' '+k.slice(4);
  if(/^ch\d+$/.test(k))return tr('第 '+k.slice(2)+' 章','Ch. '+k.slice(2),'第'+k.slice(2)+'章');
  if(k.includes('report'))return tr('玩家报告','Player report','プレイ報告');
  return tr('掉落攻略','Drop guide','攻略記事')
 };
 const row=(title,v)=>v?`<div class="srcRow"><span>${esc(title)}</span><b>${esc(v)}</b></div>`:'';
 const historical=!!s.historical_build_time&&!s.build_time||s.pools.length===1&&s.pools[0]==='限时'&&key!=='limited';
 const jp=[...new Set([...s.jp,...s.events])].join(' / ');
 const detail=lang==='cn'?s.details.filter(v=>!/^(日服活动 · |联动作品 · |国服活动名对照 · |日服常驻建造池 · |日服 Wiki 建造耗时 |历史活动建造耗时 |日服公告活动期 · |日服 Wiki 所载活动期 · )/.test(v)):[jp,
  s.status==='collab'||key==='uncertain'?tr('','Check local announcements for reruns.','復刻は各地域のお知らせをご確認ください。'):'',
  s.maps.length?tr('','Campaign','通常海域')+' · '+s.maps.join(', '):'',
  s.boss_maps?.length?tr('','Boss only','ボス限定')+' · '+s.boss_maps.join(', '):'',
  s.mob_maps?.length?tr('','Also drops from mobs','道中でも入手可能')+' · '+s.mob_maps.join(', '):''].filter(Boolean);
 const eventNames=s.events.map((v,i)=>lang==='cn'&&s.events_cn[i]?s.events_cn[i]+' / '+v:v).join('、');
 return `<section class="ways">
 <div class="line"><h2>${L('how')}</h2><b class="status ${key}">${statusName(key)}</b></div>
 <div class="sourceTags">${s.tags.map(k=>`<span>${esc(routeName(k))}</span>`).join('')}</div>
 ${row(tr('建造池','Pool','建造種類'),s.pools.map(routeName).join(' / '))}
 ${row(historical?tr('历史耗时','Past timer','過去の建造時間'):tr('建造时间','Build time','建造時間'),s.build_time||s.historical_build_time)}
 ${row(tr('推荐海域','Stage','推奨海域'),(s.recommended_maps.length?s.recommended_maps:s.maps.slice(0,3)).join(' / '))}
 ${row(tr('活动海域','Event map','イベント海域'),s.event_maps?.join(' / '))}
 ${row(routeName('联动'),s.collab)}
 ${row(routeName('活动'),eventNames)}
 ${row(tr('记录活动期','Event dates','開催期間'),s.period?.start&&s.period?.end?s.period.start+' — '+s.period.end:'')}
 <ul>${detail.map(v=>`<li>${esc(v)}</li>`).join('')}</ul>
 ${s.tags.includes('科研')?btn('researchFocus:'+o.group,'Radar',L('research')):''}
 <div class="srcFoot"><small>${region} · ${esc(sources.updated?Profiles.clock(sources.updated).slice(0,10):'—')} · ${lang==='cn'?esc(s.confidence):tr('','Source snapshot','資料取得日')}</small>
 <div class="sourceLinks">${link(s.wiki,region==='JP'?'JP Wiki':config)}${refs.map(k=>link(sources.references[k],refTitle(k))).join('')}</div></div></section>`
}
function showcase(){
 return [...new Set([research.active,...slots().map(s=>s?.group),...owned.filter(s=>s.married).map(s=>s.group),...owned.map(s=>s.group),...Object.values(cat.ships).map(s=>s.group)])].filter(g=>cat.ships[g]?.art)
}
function changeShowcase(step){
 const list=showcase();if(!list.length)return;
 const index=Math.max(0,list.indexOf(+localStorage[Profiles.key('harborPin')]));
 localStorage[Profiles.key('harborPin')]=list[(index+step+list.length)%list.length];renderCover()
}
function renderCover(){
 const o=cat.ships[localStorage[Profiles.key('harborPin')]]||cat.ships[showcase()[0]];
 if(!o)return;
 const s=byGroup.get(o.id)?.[0];
 $('seascape').innerHTML=`<button class="portArt" ${attr('art:'+o.id+':0',L('art'))} aria-label="${L('art')}">${img(o,true,false,'artimg',true)}</button>
 <div class="signature"><button class="idPlate" data-act="ship:${o.id}:${s?.id||0}">
 <span>${esc(nation(o.nation))}　/　${hull(o.type)}${s?'　Lv.'+s.level:''}</span>
 <strong>${esc(nm(o))}${ic('ChevronRight',22)}</strong></button>
 <div class="row">${mini('showcase:-1','ChevronLeft',tr('上一艘','Previous ship','前の艦船'))}${mini('showcase:1','ChevronRight',tr('下一艘','Next ship','次の艦船'))}${mini('art:'+o.id+':0','Expand',L('art'))}</div></div>`
}
const dropsTitle=()=>tr('打捞路线','Drop routes','周回ルート');
function dropRoutes(all){
 const stages=new Map(),pending=new Set();
 for(const o of Object.values(cat.ships)){
  if(got.has(o.group))continue;
  for(const map of sources.ships?.[o.group]?.maps||[]){
   if(!/^\d+-\d+$/.test(map))continue;
   if(!stages.has(map))stages.set(map,[]);
   stages.get(map).push(o);pending.add(o.group)
  }
 }
 const byStage=(a,b)=>a[0].localeCompare(b[0],'en',{numeric:true});
 const options=[...stages.entries()].sort(byStage),total=pending.size;
 if(all)return {total,rows:options};
 // Assign a target only once. Prefer the stage covering the most remaining ships.
 const rows=[];
 while(pending.size){
  let best=[];
  for(const [map,list] of options){
   const left=list.filter(o=>pending.has(o.group));if(left.length>(best[1]?.length||0))best=[map,left]
  }
  if(!best.length)break;
  rows.push(best);best[1].forEach(o=>pending.delete(o.group))
 }
 return {total,rows}
}
function stageCondition(o,map){
 const s=sources.ships[o.group];
 if(s.boss_maps?.includes(map))return tr('仅 Boss','Boss only','ボス限定');
 if(s.mob_maps?.includes(map))return s.details.some(v=>v.includes('玩家报告'))?tr('道中 · 玩家报告','Mob · reported','道中・報告あり'):tr('道中也掉落','Mobs too','道中も可');
 return tr('掉落节点待核实','Node unverified','出現艦隊未確認')
}
function dropList(d){
 const {total,rows}=dropRoutes(d.all);
 if(!total)return `<p>${tr('没有匹配主线掉落的未解锁舰船。','No locked campaign drops.','未入手の通常海域ドロップ艦はありません。')}</p>`;
 return `<div class="line wrap"><h2>${tr('未解锁 '+total+' 艘 · '+rows.length+' 个主线关卡',total+' locked ships · '+rows.length+' stages','未入手 '+total+' 隻 · 通常海域 '+rows.length+' ステージ')}</h2>
 <div class="row">${btn('dropMode:0','',tr('合并目标','Group targets','まとめる'),d.all?'':'primary')}${btn('dropMode:1','',tr('所有关卡','All stages','すべての海域'),d.all?'primary':'')}</div></div>
 <p class="muted">${d.all?tr('每艘舰船会列在所有已知的主线掉落关卡下。','Ships appear at every known campaign drop.','確認できた全ての通常海域に艦船を表示します。'):tr('优先选择能打捞更多未解锁舰船的关卡，目标数相同时优先较早章节。未计算掉率和油耗。','Stages with more targets come first. Ties favor earlier chapters. Rates and fuel costs are excluded.','未入手艦が多い海域を優先し、同数なら前の章を選びます。確率・燃料は含みません。')}</p>
 <div class="stageRows">${rows.map(([map,list])=>`<section class="stageRow">
 <button class="stageKey" data-act="stage:${esc(map)}" title="${L('album')}">${ic('Flag',15)}${esc(map)}${ic('ChevronRight',15)}</button>
 <div class="stageShips">${list.map(o=>`<button class="dropShip" data-act="ship:${o.group}:0">${iconItem(o)}<span class="grow"><b>${esc(nm(o))}</b><small class="${sources.ships[o.group].boss_maps?.includes(map)?'borrow':sources.ships[o.group].mob_maps?.includes(map)?'warehouse':'muted'}">${stageCondition(o,map)}</small></span></button>`).join('')}</div>
 </section>`).join('')}</div>`
}
function port(){
 const all=Object.values(cat.ships),unseen=all.filter(o=>!got.has(o.group)),have=all.length-unseen.length;
 const pr=research.ships?.find(s=>s.group===research.active),p=extra.player;
 const task=pr?.tasks.find(t=>t.subtype===1041&&t.status==='in_progress'&&t.progress!=null&&t.target);
 const done=pr?.tasks.filter(t=>t.status==='claimed').length;
 const progress=task?task.progress/task.target:0;
 const routeCount=k=>count(unseen,o=>sources.ships?.[o.id]?.tags.includes(k));
 const routeLinks=['打捞','建造','联动'].map(k=>[k,routeCount(k)]).filter(a=>a[1]);
 const shortcut=(a,name)=>`<button class="path" data-act="${a}">${esc(name)}${ic('ChevronRight',16)}</button>`;
 const header=(icon,heading,link)=>`<div class="line"><h2>${ic(icon,21)}${esc(heading)}</h2>${link}</div>`;
 const cover=pr&&cat.ships[pr.group];
 main.innerHTML=`<div class="port">
 <section id="seascape" aria-label="${L('art')}"></section>
 <div class="brief"><div class="portInner">
 <header class="portHead"><div class="line"><h1>${tr('我的港区','My port','マイ母港')}</h1><b>${Profiles.region()}　Lv.${p.level}</b></div>
 <div class="line supplyLine"><span>${ic('Clock3',14)}${tr('同步于','Synced','同期')} ${esc(dock.capture_end_local.replace('T',' ').slice(0,16))}</span><span title="${L('oil')}">${ic('Fuel',16)}${formatNum(p.oil)}</span><span title="${L('gold')}">${ic('Coins',16)}${formatNum(p.gold)}</span></div></header>
 <section id="jpBanners">${Banners.home()}</section>
 <section class="portResearch">
 ${header('Radar',tr('舰船研发','Ship development','開発ドック'),shortcut(cover?'researchFocus:'+pr.group:'page:research',L('research')))}
 ${cover?`<div class="prTitle"><button data-act="ship:${pr.group}:0" title="${esc(nm(cover))}">${img(cover,false,false,'',true)}</button>
 <div class="grow"><strong>${esc(nm(cover))}</strong><span>${pr.rarity}　${tr('第 '+pr.series+' 期','Series '+pr.series,'第'+pr.series+'期')}</span></div>
 <div class="taskCount"><strong>${done}<small> / ${pr.tasks.length}</small></strong><span>${tr('已提交','Submitted','提出済み')}</span></div></div>
 ${task?`<div class="line xpLine"><span>${esc(nm(task))}</span><b>${(progress*100).toFixed(1)}%</b></div>
 <div class="meter" role="progressbar" aria-label="${esc(nm(task))}" aria-valuenow="${task.progress}" aria-valuemax="${task.target}"><i style="width:${Math.min(progress*100,100)}%"></i></div>
 <div class="line xpFoot"><span>${formatNum(task.progress)} / ${formatNum(task.target)}</span>
 <b>${tr('还差','Remaining','残り')} ${formatNum(Math.max(0,task.target-task.progress))} EXP</b></div>`:''}`:
 `<p class="muted">${research.available?tr('当前没有正在开发的舰船。','No ship in development.','開発中の艦船はありません。'):tr('当前快照未包含科研进度。','No research data in this snapshot.','このデータには開発情報がありません。')}</p>`}
 ${ResearchPlan.summary()}
 </section>
 <section class="collection">
 ${header('BookOpen',tr('收集进度','Collection','収集状況'),`<div class="row">${sources.ships?shortcut('drops',dropsTitle()):''}${shortcut('missingShips',L('onlyLocked')+' · '+unseen.length)}</div>`)}
 <div class="portSummary"><div class="donut" style="--percent:${have/all.length*100}%"><strong>${(100*have/all.length).toFixed(1)}%</strong></div>
 <div class="grow"><div class="fraction"><strong>${have}</strong> / ${all.length}　${L('unlocked')}</div>
 <div class="missingRoutes" title="${tr('未解锁舰船的已知途径，含往期活动，分类可重叠。','Known sources of locked ships. Includes past events. Counts overlap.','過去のイベントを含み、重複があります。')}">${routeLinks.map(([k,n])=>`<button data-act="missingShips:${k}" title="${L('onlyLocked')} · ${routeName(k)}">${routeName(k)} <b>${n}</b></button>`).join('')}</div></div></div>
 </section>
 <section class="homeFleet">
 ${header('Ship',plan().name,shortcut('page:fleet',tr('编辑编队','Edit fleet','編成を編集')))}
 <div class="homeFaces">${slots().map((s,i)=>`<button ${attr('fleetSlot:'+i,s?shipName(s):L('empty'))} aria-label="${esc(s?shipName(s):L('empty'))}" class="rank${s?def(s).rarity:0}">${s?img(def(s),false,looks(s),'',true):ic('Plus')}</button>`).join('')}</div>
 </section></div></div></div>`;
 renderCover()
}
