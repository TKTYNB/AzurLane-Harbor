'use strict';
const $=id=>document.getElementById(id),main=$('main'),dialog=$('modal'),topbar=$('top');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ic=(k,size=18)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.85">${glyphs[k]||''}</svg>`;
const attr=(act,title='')=>`data-act="${esc(act)}" title="${esc(title)}"`;
const btn=(a,k,text='',cls='',title='')=>`<button ${attr(a,title||text)} class="${cls}${text?'':' square'}" aria-label="${esc(title||text)}">${k?ic(k):''}${esc(text)}</button>`;
const mini=(a,k,title,cls='plain')=>btn(a,k,'',cls,title);
const url=v=>/^https:\/\//.test(v||'')?esc(v):'#';
const link=(u,t)=>`<a class="btn" href="${url(u)}" rel="noopener noreferrer" target="_blank">${esc(t)} ${ic('ExternalLink',15)}</a>`;
const img=(o={},art=false,retro=false,cls='',eager=false)=>{
 const path=art?DockPlus.art(o,retro):(retro&&o.retro_icon||o.icon);
 if(!path)return ic(art?'Image':'Anchor',art?62:19);
 const alt=art?DockPlus.alt(o,retro):retro&&o.retro_icon?o.icon:o.icon_alt;
 return `<img class="${cls}" src="${url(path)}" alt="" data-alt="${url(alt)}" loading="${art||eager?'eager':'lazy'}" draggable="false">`;
};
document.addEventListener('error',e=>{const im=e.target;if(im.tagName!=='IMG')return;
 const alt=im.dataset.alt;if(alt&&alt!=='#'&&im.src!==alt){delete im.dataset.alt;if(im.classList.contains('artimg'))im.classList.add('fallback');im.src=alt;return}
 const el=document.createElement('span');el.className='img-error';el.innerHTML=ic('Image',22);im.replaceWith(el)
},true);
let timer;function toast(msg){$('toast').textContent=msg;$('toast').classList.add('visible');clearTimeout(timer);timer=setTimeout(()=>$('toast').classList.remove('visible'),3400)}
const six=fn=>Array.from({length:6},(_,i)=>fn(i)),clone=structuredClone;
const select=(k,options,v,title='',cls='')=>`<select class="${cls}" data-select="${k}" aria-label="${esc(title||k)}" title="${esc(title)}">${options.map(([id,t])=>`<option value="${esc(id)}" ${String(id)===String(v)?'selected':''}>${esc(t)}</option>`).join('')}</select>`;
const nm=o=>o?.[lang]||o?.jp||o?.cn||o?.name_jp||o?.name_cn||o?.id||'?';
const hull=n=>hulls[n]?tr(...hulls[n]):cat.ship_types[n]||n;
const nation=n=>factions[n]?tr(...factions[n]):n===11?tr('郁金王国','Kingdom of Tulipa','チュリッパ'):lang==='cn'?cat.nations[n]:n>=100?tr('联动','Collab','コラボ')+' '+n:cat.nations[n]||n;
const eqtype=n=>gearTypes[n]?tr(...gearTypes[n]):n===21?tr('远程防空炮','Long range AA','長距離対空砲'):cat.equip_types[n]||n;
const rank=(v,gear=false)=> (gear?['','N','N','R','SR','SSR','UR']:['','','N','R','SR','SSR','UR'])[v]||'—';
const formatNum=v=>v==null?'—':v.toLocaleString();
const norm=v=>String(v??'').normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96)).replace(/[\s.·・'’‐–_-]/g,'');
function matches(o,q,s){
 if(!q.trim())return true;
 if(!searchIndex.has(o)){
  const src=cat.ships[o.group]===o&&sources.ships?.[o.group];
  const fields=[o.cn,o.jp,o.en,o.id,o.group,o.painting,o.wiki_title,o.template_id];
  if(src)fields.push(...src.events,...src.events_cn,...src.maps,...src.event_maps||[],src.collab,...src.tags,src.build_time,src.historical_build_time,...src.pools);
  searchIndex.set(o,fields.map(norm).join('\n'))
 }
 const text=searchIndex.get(o)+(s?'\n'+norm(s.id)+'\n'+norm(s.template_id):'');
 return q.normalize('NFKC').trim().split(/\s+/).every(t=>{
  if(/^\d{1,2}-[1-4]$/.test(t)&&cat.ships[o.group]===o)return !!sources.ships?.[o.group]?.maps.includes(t);
  return text.includes(norm(t))
 })
}
const count=(arr,fn)=>arr.filter(fn).length;
let cat,dock,ware,extra,session,owned,byId,byGroup,got,stock,game,plans=[],pi=0,si=0,page='home',tab='edit',modalStack=[],historyStack=[],mode='balanced',preview,job=null,pollTimer;
const plan=()=>plans[pi],slots=()=>plan().slots,ship=s=>byId.get(s?.id),def=s=>cat.ships[s?.group],item=(s,j)=>(j===5?cat.spweapons:cat.equips)[j===5?s?.sp:s?.gear?.[j]];
const looks=(s)=>!!(ship(s)?.modernized||s?.modernized);
const shipName=s=>nm(def(s))+(looks(s)?tr('改',' Retrofit','改'):'');
const htype=s=>cat.templates?.[ship(s)?.template_id]?.type||(looks(s)&&def(s).retro_type)||def(s).type;
let itemNames={},materials=[],skillNames={},research={},sources={},searchIndex,combatData={},economy={},fuelData={},gearLabData={},construction={},catsData={},bannerData={},eventRules={},campaignData={},ownSync=false,rebuildEvent=false;
const iconItem=(e,plus=null)=>`<span class="item rank${e?.unique!=null?e.rarity+1:e?.rarity||0}${e?.tech!=null?' equipment':''}">${e?img(e):ic('Plus',16)}${plus>0?`<small>+${plus}</small>`:''}</span>`;
const defaultFilters=()=>({q:'',state:'',type:'',nation:'',rarity:'',cat:'equips',p:0,sort:'level',onlyLocked:false,routes:[],availability:'',pool:''});
let filters=defaultFilters();
const theme=()=>localStorage.harborTheme||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
const setTheme=()=>{document.documentElement.dataset.theme=theme();document.documentElement.lang={cn:'zh-CN',en:'en',jp:'ja'}[lang];document.title='Harbor 3.3 — '+L(page)};
setTheme();
async function api(name,method='GET',target=null){
 const headers={'X-Harbor':session?.token||'','X-Harbor-Profile':Profiles.id()};
 if(target)headers['X-Harbor-Instance']=target;
 const res=await fetch('/api/'+name,{method,headers});
 if(name==='session'&&res.status===404&&Profiles.id()!=='legacy-jp'){
  Profiles.reset();return api('session')
 }
 if(!res.ok)throw Error(name+' '+res.status);return res.json()
}
function initData(){
 materials=(extra.items||[]).map(v=>({...itemNames[v.id],...v})).sort((a,b)=>b.count-a.count||a.id-b.id);
 Engine.init(cat,dock,ware);owned=dock.ships.filter(x=>!x.npc&&!x.activity_npc).sort((a,b)=>b.level-a.level||b.intimacy-a.intimacy);
 byId=new Map(owned.map(s=>[s.id,s]));byGroup=new Map();for(const s of owned){if(!byGroup.has(s.group))byGroup.set(s.group,[]);byGroup.get(s.group).push(s)}
 got=new Map((extra.groups||[]).map(g=>[g.id,g]));for(const s of owned)if(!got.has(s.group))got.set(s.group,{id:s.group,lv_max:s.level});
 stock={equips:{},spweapons:{}};
 function add(k,id,level,n,source){
  if(!id)return;const base=(k==='equips'?cat.equip_base:cat.spweapon_base)[id]||id;
  const x=stock[k][base]??={idle:0,worn:0,total:0,levels:{},owners:[]};
  x.total+=n;if(source){x.worn+=n;x.owners.push({s:source,level})}else{x.idle+=n;x.levels[level]=(x.levels[level]||0)+n}
 }
 for(const s of owned){
  for(const v of s.equip)add('equips',v.id,v.enhancement,1,s);
  for(const v of s.spweapon)add('spweapons',v.template_id,v.enhancement,1,s)
 }
 for(const w of ware.equipment)add('equips',w.template_id,w.level,w.idle);
 for(const w of ware.augments)add('spweapons',w.template_id,w.level,w.idle);
 game=(extra.fleets||[]).filter(f=>f.main.length||f.vanguard.length).map(f=>({name:L('game')+' '+f.id,slots:six(i=>Engine.make(byId.get(i<3?f.main[i]:f.vanguard[i-3])))})).filter(f=>Engine.valid(f.slots));
}
const qty=(catName,id)=>stock[catName][id]||{idle:0,worn:0,total:0,levels:{},owners:[]};
function normalizePlan(p){return FleetMode.normalize(p,normalizeSingle)}
function normalizeSingle(p){
 if(!p||!Array.isArray(p.slots)||p.slots.length!==6)throw Error('slots');
 const list=p.slots.map(x=>{
  if(x===null)return null;
  if(!Number.isSafeInteger(x.group)||!cat.ships[x.group]||!Array.isArray(x.gear)||x.gear.length!==5||![...x.gear,x.sp??0].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error('slot');
  const match=(!p.region||p.region===Profiles.region())&&ship(x)?.group===x.group?ship(x):byGroup.get(x.group)?.[0];
  return {id:match?.id||0,group:x.group,gear:[...x.gear],sp:x.sp||0,modernized:!!(match?.modernized??x.modernized)}
 });
 if(!Engine.valid(list))throw Error('invalid');
 return {name:String(p.name||L('draft')).trim().slice(0,48)||L('draft'),slots:list}
}
function storePlans(){localStorage[Profiles.key('harborPlans')]=JSON.stringify({plans:plans.map(FleetMode.serialize),pi});}
function change(next){
 if(next.some((s,i)=>s?.group!==slots()[i]?.group&&!FleetMode.allowed(s,i))){
  toast(tr('该关卡限制了此位置的舰种','Restricted class for this position','この枠は艦種制限があります'));return false;
 }
 return FleetMode.replace(FleetMode.withTeam(plan(),next));
}
function changePlan(n){pi=n;si=Math.max(0,slots().findIndex(Boolean));historyStack=[];tab='edit';storePlans();page='fleet';closeAll();render()}
function newPlan(p){plans.push(p);changePlan(plans.length-1)}
// Older services may serve a new index but still lack the new routes.
function waitForUpgrade(){
 clearInterval(keepAlive);
 const title=tr('正在切换到 Harbor 3.3','Switching to Harbor 3.3','Harbor 3.3 に切り替え中');
 const detail=tr('旧版服务将在空闲约 10 分钟后退出。本页会自动重试，已保存的编队会保留。','The previous service exits after about 10 minutes of inactivity. This page will retry automatically. Saved fleets are preserved.','旧バージョンのサービスは約10分間操作がないと終了し、自動的に再試行します。保存済みの編成は保持されます。');
 main.innerHTML=`<div class="wait" style="min-height:60vh;flex-direction:column;text-align:center"><img width="56" src="logo.svg" alt=""><h2>${title}</h2><p>${detail}</p></div>`;
 setTimeout(async()=>{
  try{
   const info=await api('health');
   if(info.version!==session.version)return location.reload()
  }catch{}
  main.innerHTML=`<div class="wait">${tr('请关闭所有 Harbor 窗口，等待 10 分钟后重新打开 Start Harbor.cmd。','Close all Harbor windows, wait 10 minutes and reopen Start Harbor.cmd.','Harbor のすべての画面を閉じ、10分待って Start Harbor.cmd を再度起動してください。')}</div>`
 },615000)
}
async function load(afterUpdate=false){
 try{
 session=await api('session');
 if(/^(2\.|3\.[012]\.)/.test(session.version))return waitForUpgrade();
 if(session.hasSnapshot===false){
  render();
  if(session.state.running){job=session.state;push('progress');poll()}
  return true
 }
 [cat,dock,ware,extra,itemNames,skillNames,research,sources,combatData,economy,fuelData,gearLabData,construction,catsData,bannerData,eventRules,campaignData]=await Promise.all([
  ...['catalog','dock','warehouse','extra','items','skills'].map(k=>api(k)),
  api('research').catch(()=>({available:false})),api('sources').catch(()=>({})),
  ...['combat','economy','fuel','gear_lab','construction','cats','banners','event_rules'].map(k=>afterUpdate?api(k):api(k).catch(()=>({}))),
  api('campaign').catch(()=>({}))
 ]);
 if(research.capture_end_local!==dock.capture_end_local)research={available:false};
 searchIndex=new WeakMap();
 window.HarborFuel?.init(fuelData,dock);
 historyStack=[];
 initData();FleetPrefs.load();Dorm.setup();
 const saved=JSON.parse(localStorage[Profiles.key('harborPlans')]||'{}');
 let lost=0;
 plans=[];for(const p of saved.plans||[]){try{plans.push(normalizePlan(p))}catch{lost++}}
 if(lost){localStorage[Profiles.key('harborBackup'+Date.now())]=JSON.stringify(saved);toast(tr('不兼容方案已本地备份','Incompatible plans backed up locally','互換性のない編成をバックアップしました'))}
 if(!plans.length){plans=[{name:tr('均衡舰队','Balanced fleet','バランス艦隊'),slots:Engine.recommend('balanced')}];storePlans()}
 pi=Math.max(0,Math.min(saved.pi||0,plans.length-1));si=Math.max(0,slots().findIndex(Boolean));render();if(session.state.running){job=session.state;poll()}
 return true
 }catch(e){
  main.innerHTML=`<div class="wait">${L('error')}  ${esc(e.message)} ${btn('reload','RefreshCw',L('retry'))}</div>`;
  console.error(e);
  return false
 }
}
function renderTop(){
 if(session?.hasSnapshot===false){
  topbar.innerHTML=`<div class="topwrap"><span class="brand"><img width="34" src="logo.svg" alt="">Harbor</span>
   <div class="tools">${Profiles.button()}${mini('theme',theme()==='dark'?'Sun':'Moon',L(theme()==='dark'?'light':'dark'))}
   ${select('lang',[['cn','简中'],['en','EN'],['jp','日本語']],lang,'Language','locale')}</div></div>`;
  return
 }
 const p=extra.player||{};
 topbar.innerHTML=`<div class="topwrap"><a class="brand" href="/" data-act="page:home"><img width="34" src="logo.svg" alt="">Harbor</a>
 <nav>${['home','fleet','dock','album','gear','research','dorm','cats'].map((k,i)=>btn('page:'+k,['Compass','Ship','Anchor','BookOpen','Boxes','Radar','Heart','Paw'][i],L(k),page===k?'on':'')).join('')}</nav>
 <div class="tools">${Profiles.button()}<span class="resources" title="${L('supply')}">Lv.${p.level||'—'} <span title="${L('oil')}">${ic('Fuel',15)}${formatNum(p.oil)}</span><span title="${L('gold')}">${ic('Coins',15)}${formatNum(p.gold)}</span></span>
 ${btn('sync','RefreshCw',job?jobTitle(job.kind):L('sync'),'primary')}
 ${mini('theme',theme()==='dark'?'Sun':'Moon',L(theme()==='dark'?'light':'dark'))}
 ${select('lang',[['cn','简中'],['en','EN'],['jp','日本語']],lang,'Language','locale')}
 ${mini('settings','Settings',L('sources'))}</div></div>`
}
function render(){
 document.body.dataset.page=page;setTheme();renderTop();
 if(session?.hasSnapshot===false){main.innerHTML=SyncGuide.empty();return}
 if(page==='home')port();
 else if(page==='fleet')fleet();
 else if(page==='research')Research.render();
 else if(page==='cats')Sortie.renderPage();
 else if(page==='dorm')Dorm.render();
 else library()
}
// Exclude the slot being edited, but count all other reservations within
// this plan. A transfer is a real copy and is not an inventory shortage.
function requested(category,id,exceptShip=-1,exceptSlot=-1){
 const regular=category==='equips';
 let copies=0;
 FleetMode.all().forEach((s,i)=>{
  if(!s)return;
  const equipment=regular?s.gear:[s.sp];
  equipment.forEach((itemId,j)=>{
   const slot=regular?j:5;
   if(i===exceptShip+FleetMode.offset()&&slot===exceptSlot)return;
   if(+itemId===+id)copies++;
  });
 });
 return copies
}
function stockLabel(k,id,a){
 const q=qty(k,id);
 if(!q.total)return tr('未持有','Not owned','未所持');
 if(a.status==='missing')return tr('数量不足','Shortage','個数不足');
 if(a.status==='borrow')return tr('需调拨','Transfer','要移動');
 return L(a.status)
}
function stockHint(k,id,a){
 const q=qty(k,id),need=requested(k,id);
 if(!q.total)return tr('未持有，点右侧查看获取途径','Not owned. See sources on the right.','未所持。右から入手先を確認');
 if(a.status==='missing')return tr(`需 ${need}，持有 ${q.total}，缺 ${need-q.total}`,`Need ${need}, own ${q.total}, short ${need-q.total}`,`必要 ${need}、所持 ${q.total}、不足 ${need-q.total}`);
 const noSpare=()=>tr('仓库无闲置','No spare','倉庫に在庫なし');
 if(a.status==='borrow'){
  const reason=q.idle?tr('闲置不足','No free spare','空き不足'):noSpare();
  const owner=byId.has(a.from)?shipName(byId.get(a.from))+' #'+a.from:'';
  return reason+'　'+owner
 }
 return q.idle?L('warehouse')+' '+q.idle:noSpare()
}
function gearButton(s,i,j,allocation){
 const category=j===5?'spweapons':'equips';
 const e=item(s,j);
 const hint=e?nm(e)+' / '+L(allocation.status)+' / '+stockHint(category,e.id,allocation):L('empty');
 const warning=allocation.status==='missing'?'<span class="stockFlag" aria-hidden="true">!</span>':'';
 return `<button class="sloticon ${allocation.status}" data-how="${category}:${e?.id||0}" ${attr('pickgear:'+i+':'+j,hint)}>${iconItem(e,allocation.level)}${warning}</button>`
}
function inventoryLabel(quantity,short){
 if(!quantity.total)return L('unowned');
 if(short)return tr('已全部分配','All allocated','割り当て済み');
 return L('warehouse')+' '+quantity.idle+' / '+L('worn')+' '+quantity.worn
}
function card(s,i,choose=true){
 if(!s)return `<button class="shipcard emptycard" data-act="pick:${i}">${ic('Plus',26)}${L('choose')}${choose?FleetMode.marks(null,i):''}</button>`;
 const o=def(s),v=ship(s),a=choose?allocation[i]:null;
 return `<div class="shipcard ${choose&&si===i?'active':''}"><button class="face" ${attr(choose?'select:'+i:'noop',shipName(s))}>
 <span class="photo rank${o.rarity}">${img(o,false,looks(s),'',true)}${choose?FleetMode.marks(s,i):''}${[0,3].includes(i)?`<b>${ic('Flag',13)}${L(i?'lead':'flag')}</b>`:''}</span>
 <span class="shiptext"><strong>${esc(shipName(s))}</strong><span>${hull(htype(s))} <b>${v?'Lv.'+v.level:L('unowned')}</b></span></span></button>
 ${choose?`<div class="strip">${six(j=>gearButton(s,i,j,a[j])).join('')}</div>`:''}</div>`
}
let allocation;
function fleet(){
 allocation=FleetMode.copies();
 const counts=['missing','borrow','warehouse'].map(k=>[k,count(allocation.flat(),v=>v.status===k)]);
 const missing=counts[0][1]+count(slots(),s=>s&&!ship(s));
 main.innerHTML=`${FleetMode.navigation(plan())}<div class="pagebar"><div class="row"><h1>${L('fleet')}</h1>${select('plan',FleetMode.options(plan()),pi,L('draft'),'planselect') }
 ${mini('rename','Pencil',L('rename'))}${mini('new','Plus',L('new'))}${mini('delete','Trash2',L('delete'))}</div>
 <div class="row wrap">${historyStack.length?mini('undo','Undo2',L('undo')):''}${btn('load','ShipWheel',L('load'))}${btn('import','FileUp',L('import'))}${btn('export','FileDown',L('export'))}</div></div>
 <div class="fpTools">
  ${btn('pilot:explore','Link','AzurPilot')}
  ${btn('prefs','Lock',tr('选舰规则','Ship rules','選艦条件'))}
  ${btn('tactics','SlidersHorizontal',tr('调速与对比','Timing & comparison','調整と比較'))}
  ${btn('crossFleet','BookOpen',tr('跨队技能','Cross-fleet skills','別艦隊スキル'))}
  ${Sortie.reminder(FleetMode.lists(plan()))}
 </div>
 ${FleetMode.panel(plan())}
 <div class="work"><section class="left">
 <div class="line fleetTools"><div class="row"><span class="summary">${slots().filter(Boolean).length} / 6</span><button class="oilTop" data-act="oilCalc" title="${tr('单场水面战斗基础油耗，不含入场和潜艇','Surface battle oil, excluding entry and subs','入場と潜水艦を除く水上艦隊の燃料')}">${ic('Fuel',16)}${formatNum(window.HarborFuel?.fleet(slots()).base)} ${tr('/ 战','/ battle','/ 戦')}${ic('ChevronRight',13)}</button></div>
 <div class="row">${btn('damage','ChartNoAxesCombined',tr('DPS 估算','DPS','DPS試算'))}${btn('opt','Wrench',L('opt'))}${btn('fm:recommend','Sparkles',L('recommend'),'primary')}</div></div>
 ${HarborFactions.summary(slots())}
 ${[0,3].map(n=>`<div class="grouphead">${ic(n?'Waves':'Ship',19)}<h2>${L(n?'front':'main')}</h2><hr><span>${slots().slice(n,n+3).filter(Boolean).length} / 3</span></div>
 <div class="squad">${[n,n+1,n+2].map(i=>card(slots()[i],i)).join('')}</div>`).join('')}
 ${counts[0][1]? `<button class="stockAlert" data-act="tab:stock">${ic('TriangleAlert',17)}<span class="grow">${tr(`装备缺 ${counts[0][1]} 件，查看缺口与获取途径`,`Short by ${counts[0][1]} items. View sources`,`装備が ${counts[0][1]} 個不足。入手先を確認`)}</span>${ic('ChevronRight',16)}</button>`:''}
 <button class="line checkbar" data-act="tab:stock">${ic('ListChecks')}<b>${L('stock')}</b><span class="grow"></span>${counts.reverse().map(([k,n])=>`<span class="${k}">${L(k)} <b>${k==='missing'?missing:n}</b></span>`).join('')}${ic('ChevronRight')}</button>
 </section><section class="detail"><div class="tabs">${['edit','stock'].map(k=>btn('tab:'+k,'',L(k)+(k==='stock'&&missing?' ('+missing+')':''),k===tab?'on':'')).join('')}</div>
 <div id="inspector">${tab==='edit'?editor():checklist()}</div></section></div>`
}
function editor(){
 const s=slots()[si];if(!s)return `<div class="wait">${btn('pick:'+si,'Plus',L('choose'))}</div>`;
 const o=def(s),v=ship(s);
 return `<div class="focus"><button class="portrait" ${attr('art:'+s.group+':'+(+looks(s)),L('art'))}>${img(o,true,looks(s),'artimg')}<span>${ic('Expand',15)}</span></button>
 <div class="bio"><div class="row"><span class="ranklabel">${rank(o.rarity)}</span>${hull(htype(s))}  /  ${esc(nation(o.nation))}</div>
 <h2>${esc(shipName(s))}</h2><div class="row">${v?`<strong>Lv.${v.level}</strong><span class="love">${ic('Heart',15)} ${v.affinity_display}</span><button class="dm-link" data-act="rest:${v.id}" title="${L('dorm')}">${L('mood')} ${v.energy}${ic('ChevronRight',13)}</button>`:L('unowned')}</div>
 <div class="row">${btn('pick:'+si,'ArrowRightLeft',L('switch'))}${mini('remove','CircleMinus',L('remove'))}${mini('ship:'+s.group+':'+s.id,'Info',L('detail'))}</div></div></div>
 <div class="line inset"><b>${L('eq')}</b><div class="row">${btn('restore','RotateCcw',tr('还原本舰','Reset ship','元に戻す'),'plain') }
 ${si%3?mini('swap:'+(si-1),'ChevronLeft',tr('向前换位','Move left','左へ')):''}${si%3!==2?mini('swap:'+(si+1),'ChevronRight',tr('向后换位','Move right','右へ')):''}</div></div>
 ${DockPlus.notice(s,true)}<div class="gearlist">${six(j=>{const e=item(s,j),a=allocation[si][j],type=j===5?'spweapons':'equips';
 if(j===5&&!Engine.spUnlocked(s))return `<div class="gearline"><button class="gearpick" disabled>${ic('Lock')} ${L('sp')} / ${L('locked')}</button></div>`;
 return `<div class="gearline" data-how="${type}:${e?.id||0}"><button class="gearpick" data-act="pickgear:${si}:${j}">${iconItem(e,a.level)}<span class="grow"><small>${j===5?L('sp'):String(j+1).padStart(2,'0')+(e?'   '+eqtype(e.type):'')}</small>
 <b>${e?esc(nm(e)):L('empty')}</b>${e?`<small class="stockHint ${['missing','borrow'].includes(a.status)?a.status:''}">${esc(stockHint(type,e.id,a))}</small>`:''}</span><span class="${a.status}">${e?stockLabel(type,e.id,a):L(a.status)}</span>${ic('ChevronRight',15)}</button>
 ${e?mini('eq:'+type+':'+e.id,a.status==='missing'?'Route':'Info',L('how'),a.status==='missing'?'stockSource':'plain'):''}</div>`}).join('')}</div>`
}
function checklist(){
 let html='';
 slots().forEach((s,i)=>{if(!s)return;let rows='';
 if(!ship(s))rows+=`<div class="missing">${L('unowned')}</div>`;
 allocation[i].forEach((a,j)=>{if(['equipped','empty'].includes(a.status))return;
 const e=item(s,j),k=j===5?'spweapons':'equips';
 rows+=`<button class="need" data-how="${k}:${e.id}" data-act="eq:${k}:${e.id}">${iconItem(e,a.level)}<span class="grow">${esc(nm(e))}<small class="${a.status}">${stockLabel(k,e.id,a)}　${esc(stockHint(k,e.id,a))}</small></span>${ic('ChevronRight',16)}</button>`});
 if(rows)html+=`<h3>${esc(shipName(s))}</h3>${rows}`});
 return `<div class="checks">${html||tr('当前方案无需调配装备','No equipment changes needed.','装備の移動は不要です。')}</div>`
}
function tabs(keys,current,action){return `<div class="tabs">${keys.map(k=>btn(action+':'+k,'',L(k),current===k?'on':'')).join('')}</div>`}
const needsUnique=s=>DockPlus.inspect(s).some(row=>!row.restriction);
function uniqueFilter(){
 const n=owned.filter(needsUnique).length;
 if(!n)return '';
 const label=tr('可换专武','Unique available','専用に変更可')+' · '+n;
 return `<button class="dp-filter" data-act="unique" aria-pressed="${filters.state==='unique'}">${ic('Sparkles',16)}${label}</button>`
}
function library(){
 const total=page==='dock'?owned.length:page==='album'?got.size+' / '+Object.keys(cat.ships).length:'';
 main.innerHTML=`<div class="pagebar"><div class="row"><h1>${L(page)}</h1><span class="summary">${total}</span>${page==='dock'?uniqueFilter():page==='gear'?tabs(['equips','spweapons','items'],filters.cat,'cat'):page==='album'&&sources.ships?btn('drops','Route',dropsTitle(),'dropAction'):''}</div>
 <div class="muted">${page==='album'?tr('灰色为未解锁 · 途径包含往期活动，多选时须同时满足','Gray ships are locked. All selected methods must match, including past events.','未入手はグレー。入手方法は過去のイベントを含み、複数選択時はすべてに一致'):page==='gear'?tr('右键装备查看获取途径','Right-click an item for sources','右クリックで入手方法を表示'):L('sync')+'　'+dock.capture_end_local.replace('T',' ')}</div></div>
 ${page==='album'?Construction.render():''}<section class="browser">${controls(page,filters)}<div id="results"></div></section>`;results()
}
const filterSelect=(k,d,opts,f)=>select(k,[['',d],...opts],f[k],d);
function controls(view,f){
 if(f.cat==='items')return `<div class="filters"><label class="search">${ic('Search')}<input type="search" value="${esc(f.q)}" placeholder="${L('search')}" aria-label="${L('search')}"></label>${mini('reset','RotateCcw',L('reset'))}</div>`;
 const isEq=['gear','pickgear'].includes(view), isSP=isEq&&f.cat==='spweapons', kind=isEq?f.cat:'ships',list=Object.values(cat[kind]);
 const opts=(key,fn)=>[...new Set(list.map(o=>o[key]))].sort((a,b)=>a-b).map(n=>[n,fn(n)]);
 const states=view==='album'?['unlocked','locked','owned','past']:isEq?['owned','warehouse','worn','unowned']:view==='pick'?['owned','unowned']:['marry','retro','unique'];
 return `<div class="filters"><label class="search">${ic('Search')}<input type="search" value="${esc(f.q)}" autocomplete="off" placeholder="${view==='album'?tr('搜索舰名、ID、关卡、活动或建造时间','Ship, ID, stage, event or build time','艦名・ID・海域・イベント・建造時間'):L('search')}" aria-label="${L('search')}"></label>
 ${view==='album'?lockSwitch(f):''}
 ${view==='album'&&f.onlyLocked?`<select disabled aria-label="${L('locked')}"><option>${L('locked')}</option></select>`:filterSelect('state',L('all'),states.map(k=>[k,k==='unique'?tr('可换专武','Unique available','専用に変更可'):L(k)]),f)}
 ${isSP?'':filterSelect('type',L('type')&& (isEq?tr('类别','Type','種類'):L('type')),opts('type',isEq?eqtype:hull),f)}
 ${isEq?'':filterSelect('nation',L('nation'),opts('nation',nation),f)}
 ${filterSelect('rarity',L('rarity'),opts('rarity',n=>rank(isSP?n+1:n,isEq)+' ('+n+')'),f)}
 ${mini('reset','RotateCcw',L('reset'))}</div>${view==='album'?sourceControls(f):''}`
}
function results(){
 const d=modalStack.at(-1),inModal=d&&['pick','pickgear'].includes(d.view);
 const view=inModal?d.view:page, f=inModal?d.f:filters;
 const box=$(inModal?'modalResults':'results');if(!box)return;
 if(f.cat==='items'){
   const rows=materials.filter(v=>matches(v,f.q));
   box.innerHTML=`<div class="pagination">${rows.length} / ${materials.length}</div><div class="materials">${rows.map(v=>`<div class="line" title="${esc(v.jp)}"><span><b>${esc(nm(v))}</b><small> #${v.id}</small></span><strong>${formatNum(v.count)}</strong></div>`).join('')||L('none')}</div>`;return
 }
 let arr=[],eq=['pickgear','gear'].includes(view),catName=f.cat;
 if(eq){
  const pool=inModal?Engine.allowed(slots()[d.i],d.j):Object.values(cat[catName]);
  arr=pool.map(o=>({o,n:qty(catName,o.id)})).filter(({n})=>!f.state||({owned:n.total,warehouse:n.idle,worn:n.worn,unowned:!n.total})[f.state]);
  arr.sort((a,b)=>Number(!!b.n.total)-Number(!!a.n.total)||b.o.rarity-a.o.rarity||b.o.tech-a.o.tech||b.n.idle-a.n.idle||a.o.id-b.o.id)
 }else if(view==='album'){
  arr=Object.values(cat.ships).map(o=>({o,s:byGroup.get(o.group)?.[0]})).filter(({o,s})=>sourceMatch(o,f)&&(f.onlyLocked?!got.has(o.id):!f.state||({unlocked:got.has(o.id),locked:!got.has(o.id),owned:!!s,past:!s&&got.has(o.id)})[f.state]));
  arr.sort((a,b)=>(a.o.book_id||9999)-(b.o.book_id||9999)||a.o.id-b.o.id)
 }else{
  let pool=inModal?Engine.pool(d.i):owned;
  arr=pool.filter(s=>f.state==='unique'?needsUnique(s):!f.state||({marry:s.married,retro:s.modernized,owned:true})[f.state]).map(s=>({o:def(s),s}));
  if(inModal){
   if(!f.state||f.state==='unowned')arr.push(...Object.values(cat.ships).filter(o=>!byGroup.has(o.group)&&![10000,10001,10002].includes(o.group)&&([4,5,6,7,10,12,13,21,24].includes(o.type)?d.i<3:[1,2,3,18,19,20,23].includes(o.type)&&d.i>=3)).map(o=>({o})));
   const taken=new Set(FleetMode.all().map((s,j)=>j===d.i+FleetMode.offset()?null:s?.group));
   arr=arr.filter(({o,s})=>!taken.has(o.group)&&FleetMode.allowed(s||{group:o.group},d.i))
  }
 }
 arr=arr.filter(({o,s})=>o&&(!f.type||Number(f.type)===(s?.modernized&&view!=='album'?o.retro_type:o.type))&&(!f.nation||+f.nation===o.nation)&&(!f.rarity||+f.rarity===o.rarity)&&matches(o,f.q,s));
 const size=inModal?30:60,last=Math.max(0,Math.ceil(arr.length/size)-1);f.p=Math.min(last,Math.max(0,f.p));
 const control=`<div class="line pagination"><span>${arr.length} ${tr('项','results','件')}</span><span class="grow"></span>${jumpInput(f.p+1,last+1)}<button class="square" data-act="p:-1" aria-label="${L('prev')}" ${f.p?'':'disabled'}>${ic('ChevronLeft')}</button><button class="square" data-act="p:1" aria-label="${L('next')}" ${f.p===last?'disabled':''}>${ic('ChevronRight')}</button></div>`;
 box.innerHTML=control+`<div class="tiles ${eq?'things':''}">${arr.slice(f.p*size,(f.p+1)*size).map(({o,s,n})=>{
 if(eq){
 const a=inModal?'setgear:'+o.id:'eq:'+catName+':'+o.id;
 const short=inModal&&n.total<=requested(catName,o.id,d.i,d.j);
 const label=inventoryLabel(n,short);
 let stockClass=n.total?'':'muted';
 if(short)stockClass='stockShort';
 return `<div class="thing"><button class="tile" data-how="${catName}:${o.id}" ${attr(a,nm(o)+' / '+L('how'))}>
 <span class="tileimg equipment rank${catName==='spweapons'?o.rarity+1:o.rarity}">${img(o)}<small>${rank(catName==='spweapons'?o.rarity+1:o.rarity,true)}${catName==='equips'?' T'+o.tech:''}</small></span>
 <b>${esc(nm(o))}</b><small class="${stockClass}">${label}</small></button>
 ${inModal?mini('eq:'+catName+':'+o.id,'Info',L('how'),'tinyinfo'):''}</div>`;
 }
 const unlocked=got.has(o.id),active=view==='album'?!unlocked:!s;
 const a=inModal?'setship:'+o.group+':'+(s?.id||0):'ship:'+o.group+':'+(s?.id||0);
 return `<button class="tile ${active?'locked':''}" ${attr(a,nm(o)+(s?' #'+s.id:''))}>
 <span class="tileimg rank${o.rarity}">${img(o,false,view!=='album'&&s?.modernized)}<small>${hull(o.type)}</small>${active?ic('Lock',16):s?.married?ic('Heart',15):''}${view==='dock'?DockPlus.badge(s):''}</span>
 <b>${esc(nm(o))}</b><small>${view==='album'?albumCaption(o,unlocked,s):s?'Lv.'+s.level+'　#'+s.id:L('unowned')}</small></button>`}).join('')}</div>`+(arr.length?'':`<div class="wait">${L('none')}</div>`)+(arr.length>size?control:'');
}
function push(view,props={}){
 if(dialog.open&&modalStack.length)modalStack.at(-1).scroll=dialog.scrollTop;
 modalStack.push({view,...props});showModal()
}
function closeAll(){modalStack=[];dialog.close()}
function back(){modalStack.pop();if(modalStack.length)showModal();else closeAll()}
function showModal(){
 const d=modalStack.at(-1);if(!d)return;
 let head='',body='',foot='',wide=false,after=null;
 const cancel=btn('back','',L('cancel'));
 switch(d.view){
 case 'pick':case 'pickgear':{
  const isShip=d.view==='pick';wide=true;head=isShip?L('choose')+' / '+L(d.i<3?'main':'front'):L('replace')+' / '+esc(shipName(slots()[d.i]));
  body=controls(d.view,d.f)+'<div id="modalResults"></div>';after=results;
  foot=cancel+(isShip?'':btn('setgear:0','CircleMinus',L('clear')));break}
 case 'ship':{
  const o=cat.ships[d.g],s=byId.get(d.id),was=got.get(o.id),instances=byGroup.get(o.id)||[],r=!!s?.modernized;
  head=esc(nm(o));wide=true;
  const ownedSlots=s?Engine.make(s):null;
  body=`<div class="profile"><button class="poster" data-act="art:${o.id}:${+r}">${img(o,true,r,'artimg')}${ic('Expand')}</button>
  <div><div class="line"><b>${rank(o.rarity)}　${hull(r?o.retro_type:o.type)}　${esc(nation(o.nation))}</b>${link(o.wiki,'BWiki')}</div><p class="muted">${esc(o.jp)} / ${esc(o.en)}</p>
  ${instances.length>1?select('instance',instances.map(v=>[v.id,`#${v.id}　Lv.${v.level}　${L('aff')} ${v.affinity_display}`]),d.id,L('owned')):''}
  ${s?`<div class="stats"><strong>Lv.${s.level}/${s.max_level}</strong><span>${L('aff')} ${s.affinity_display}</span><button class="dm-link" data-act="rest:${s.id}">${L('mood')} ${s.energy} · ${L('dorm')}${ic('ChevronRight',14)}</button>${s.married?`<span class="love">${L('marry')}</span>`:''}${r?' <b>'+L('retro')+'</b>':''}</div>
  ${DockPlus.notice(s)}<h3>${L('now')}</h3>${six(j=>{const v=item(ownedSlots,j);if(!v)return '';const lv=(j===5?s.spweapon[0]:s.equip[j]).enhancement,k=j===5?'spweapons':'equips';return `<button class="need" data-how="${k}:${v.id}" data-act="eq:${k}:${v.id}">${iconItem(v)}<span class="grow">${esc(nm(v))}</span>+${lv}${ic('ChevronRight',16)}</button>`}).join('')}
  <h3>${L('skills')}</h3>${s.skills.map(x=>`<div class="line skill"><span>${esc(tr(x.name_cn,skillNames[x.id]||x.name_jp,x.name_jp)||x.id)}</span><b>Lv.${x.level}</b></div>`).join('')||'—'}`:`<h3>${was?L('past'):L('locked')}</h3>${was?.lv_max?'Lv.'+was.lv_max:''}`}${sourcePanel(o)}</div></div>`;
  foot=btn('pin:'+o.id,'Star',L(+localStorage[Profiles.key('harborPin')]===o.id?'pinned':'pin'),'pin-button')+btn('art:'+o.id+':'+(+r),'Expand',L('art'))+(!s||!Engine.pool(0).includes(s)&&!Engine.pool(3).includes(s)?'':btn('assign:'+s.id,'Plus',L('add'),'primary'));break}
 case 'art':{
  wide=true;const o=cat.ships[d.g];head=esc(nm(o));
  body=ArtViewer.render(o,d.r);after=ArtViewer.bind;break}
 case 'assign':{
  const s=byId.get(d.id),n=Engine.pool(0).includes(s)?0:3;head=L('add')+' / '+esc(nm(def(s)));
  body=[n,n+1,n+2].map(i=>btn('assignTo:'+i,'ArrowRight',L(n?'front':'main')+' '+(i%3+1)+'　'+(slots()[i]?shipName(slots()[i]):L('empty')),'option')).join('');break}
 case 'eq':{
  const e=cat[d.k][d.id],q=qty(d.k,d.id);head=L('detail');
  const blueprint=d.k==='equips'&&materials.find(v=>v.jp===e.jp+'T'+e.tech+'設計図'||v.cn===e.cn+'T'+e.tech+'设计图'||v.cn===e.wiki_title+'设计图');
  const alt=lang==='jp'?'https://azurlane.wikiru.jp/?cmd=search&word='+encodeURIComponent(e.jp):'https://azurlane.koumakan.jp/wiki/Special:Search?search='+encodeURIComponent(e.en);
  body=`<div class="eqtitle">${iconItem(e)}<div><h2>${esc(nm(e))}</h2><span class="muted">${esc(lang==='jp'?e.cn:e.jp)}　${d.k==='equips'?eqtype(e.type)+' T'+e.tech:L('sp')}　#${e.id}</span></div></div>
   <div class="stats"><b>${L('total')} ${q.total}</b><b>${L('warehouse')} ${q.idle}</b><b>${L('worn')} ${q.worn}</b></div>
   ${!q.idle?`<p class="stockEmpty ${q.total?'borrow':'missing'}">${ic(q.total?'Info':'TriangleAlert',16)}${q.total?tr('仓库无闲置，已有装备均在舰上。','No spares. All copies are equipped.','倉庫の在庫はなく、全て装備中です。'):tr('尚未持有这件装备。','No copies owned.','この装備は未所持です。')}</p>`:''}
   ${q.idle?`<p>${L('warehouse')}　${Object.entries(q.levels).map(([level,n])=>'+'+level+' × '+n).join('　')}</p>`:''}
   ${blueprint&&!gearLabData.blueprints?.[d.id]?`<p><b>${L('blueprint')}　${blueprint.count}</b>　${esc(nm(blueprint))}</p>`:''}
   <h3>${L('how')}</h3>${d.k==='equips'?GearLab.render(d.id):''}<div id="ways" class="muted">${L('wait')}</div>
   <div class="row wrap">${link(e.wiki,'BWiki') }${link(alt,lang==='jp'?'攻略 Wiki':'EN Wiki')}</div><p class="muted">${tr('国服资料，各服活动和掉落以游戏内为准。','CN reference. Regional availability can differ.','中国版の情報です。他の地域と異なる場合があります。')}</p>
   ${q.owners.length?'<h3>'+L('worn')+'</h3>':''}${q.owners.map(({s,level})=>`<button class="need" data-act="ship:${s.group}:${s.id}">${iconItem(def(s))}<span class="grow">${esc(shipName(s))}　#${s.id}</span>+${level} ${ic('ChevronRight')}</button>`).join('')}`;
  after=()=>how(d);break}
 case 'rename':case 'new':case 'delete':{
  head=L(d.view);body=d.view==='delete'?`<p>${esc(plan().name)}　${tr('删除这个本地方案？','Delete this local plan?','このプランを削除しますか？')}</p>`:`<input id="planName" maxlength="48" value="${esc(d.view==='new'?L('draft')+' '+(plans.length+1):plan().name)}" autofocus aria-label="${L('draft')}">`;
  foot=cancel+btn('confirmPlan','',L(d.view==='delete'?'delete':'save'),'primary');break}
 case 'load':head=L('load');body=game.map((p,i)=>`<button class="option" data-act="game:${i}"><b>${p.name}</b>　${p.slots.filter(Boolean).map(s=>esc(shipName(s))).join(' / ')}</button>`).join('')||L('none');
  if(plan().teams)body='<p class="muted">'+tr('选择后仅替换当前队，可撤销。','Replaces this team only. You can undo.','選択中の艦隊のみ置き換えます。元に戻せます。')+'</p>'+body;
  break;
 case 'oilCalc':{const result=Planner.oilWindow(d);head=result.head;body=result.body;break}
 case 'poolList':head=Banners.heading();body=Banners.details();break;
 case 'overview':case 'pilot':case 'profiles':case 'prefs':case 'eventTeams':case 'crossFleet':case 'tactics':case 'sortie':
 case 'theory':case 'siren':case 'recommend':case 'damage':case 'campaignRun':{
  const views={campaignRun:CampaignRunView,overview:FleetMode,pilot:Pilot,profiles:Profiles,prefs:FleetPrefs,eventTeams:EventTeams,crossFleet:CrossFleet,tactics:Tactics,
    sortie:Sortie,theory:TheoryView,siren:Siren,damage:Damage,recommend:Planner};
  const result=views[d.view].render(d);
  head=result.head;body=result.body;foot=result.foot||'';wide=true;after=result.after;break}
 case 'opt':{
  head=L('opt');
  const toggle=`<label class="fmTheory"><input type="checkbox" id="optTheory" ${d.theory?'checked':''}>${L('theory')}
   <small>${d.theory?tr('不限库存，列出缺件与获取途径','Unlimited stock with sources','在庫制限なし・入手先を確認'):tr('当前仅使用装备库，含可调拨装备','Owned gear only, including transfers','所持装備のみ・移動可能分を含む')}</small></label>`;
  if(d.theory){
   const theory=TheoryView.render(d);
   head=theory.head;body=toggle+theory.body;foot=theory.foot||'';after=theory.after;wide=true;break
  }
  preview=FleetMode.optimize(mode);
  const alloc=FleetMode.copies(preview).flat();
  body=`<div class="row">${['balanced','boss','mob'].map(k=>btn('mode:'+k,'',L(k),mode===k?'primary':'')).join('')}</div>
  <p>${({balanced:tr('兼顾战列、航空输出和续航','Gunfire, aviation and sustain','砲撃・航空・継戦能力'),boss:tr('偏重集中输出与增伤辅助','Burst damage and support','集中火力と火力補助'),mob:tr('偏重治疗、预装填与防空','Healing, preload and anti-air','回復・開幕攻撃・対空')})[mode]}</p>
  ${toggle}
  <div class="preview">${preview.map((s,i)=>s?card(s,i,false):'<div></div>').join('')}</div>
  <p>${['warehouse','borrow','missing'].map(k=>L(k)+' '+count(alloc,a=>a.status===k)).join('　')}</p>
  <div class="muted">${tr('按练度、舰种和职责匹配库存。仅修改本地方案，可撤销。','Uses levels, roles and inventory. Changes only this local plan. Undo is available.','練度・艦種・役割と在庫を参照します。端末内の編成のみ変更し、元に戻せます。')}</div>`;
  foot=cancel+btn('optDps','ChartNoAxesCombined',tr('对比 DPS','Compare DPS','DPS比較'))+btn('apply','Check',L('opt'),'primary');break}
 case 'drops':wide=true;head=dropsTitle();body=dropList(d);break;
 case 'settings':head=L('sources');body=settings();break;
 case 'sync':
  head=L('sync');
  body=Instances.panel()+SyncGuide.intro();
  foot=cancel+btn('start:sync','RefreshCw',L('start'),'primary');
  after=()=>Instances.detect(d);break;
 case 'updates':case 'events':case 'ships':case 'equipment':{
  const r=Updates.render(d);head=r.head;body=r.body;foot=r.foot||'';after=r.after;break}
 case 'update':case 'banners':{
  head=jobTitle(d.view);
  const info=d.view==='banners'?tr(
   '仅刷新当前区服限时建造名单和时间，按现有账号快照重新核对。舰船、装备和账号数据保持不变。',
   'Refresh regional limited builds and dates using your saved unlocks. Ship and gear catalogs and account data stay unchanged.',
   '期間限定建造の一覧と期間のみ更新します。艦船・装備図鑑とアカウント情報は変更しません。'):tr(
   '刷新当前区服卡池、舰船图鉴、装备图鉴、科研、武器、研发、指挥喵与活动油耗。全部校验通过后替换本地资料。账号数据不会上传，攻略样例与评分权重随软件版本维护。',
   'Update regional pools, ship and gear catalogs, research, weapons, recipes, cats and stage caps. All files are checked before replacement. Account data stays local. Presets and weights ship with the app.',
   '建造、艦船・装備図鑑、研究、兵装開発、オフニャ、燃料上限を一括更新します。検証後に反映し、アカウント情報は送信しません。編成例と重みはアプリ更新で反映します。');
  body=`<p>${info}</p>`;
  foot=cancel+btn('start:'+d.view,'RefreshCw',head,'primary');break}
 case 'progress':
  head=jobTitle(job?.kind);
  body=(job?.kind==='sync'?'':'<progress></progress>')+'<div id="progress"></div>';
  after=updateProgress;break;
 case 'error':
  head=L('error');
  body=d.job?.kind==='sync'?SyncGuide.progress(d.job):'<p>'+esc(d.message)+'</p>';
  if(d.job?.kind==='sync')foot=btn('sync','RefreshCw',L('retry'),'primary');
  if(d.retryRead)foot=btn('reload','RefreshCw',L('retry'),'primary');
  break;
 }
 dialog.className=(wide?'wide ':'')+d.view+(d.theory?' theory':'');
 dialog.innerHTML=`<div class="dialogHead">${modalStack.length>1?mini('back','ChevronLeft',L('back')):''}<h2>${head}</h2><span class="grow"></span>${mini('close','X',L('close'))}</div><div class="body">${body}</div>${foot?`<div class="foot">${foot}</div>`:''}`;
 if(!dialog.open)dialog.showModal();dialog.scrollTop=d.scroll||0;after?.();if($('planName'))$('planName').select();
}
async function how(d){
 const div=$('ways');let values={};try{values=await api('how/'+d.k+'/'+d.id)}catch{}
 values=GearLab.cleanSources(values);
 if(!Object.keys(values).length&&d.k==='equips'&&GearLab.has(d.id)){div.textContent='';return}
 const translation={'整装获取':['整装获取','Full gear','完成品'],'所属科技箱':['所属科技箱','Tech box','装備箱'],'设计图掉落':['设计图掉落','Blueprints','設計図'],'其他设计图获取方式':['其他设计图获取方式','Other blueprints','他の設計図']};
 div.innerHTML=Object.entries(values).map(([k,v])=>`<p><b>${translation[k]?tr(...translation[k]):L('how')}</b>　${esc(v)}</p>`).join('')||`<p>${tr('请打开下方图鉴查看研发、活动和掉落信息。','Open a wiki for crafting, events and drops.','詳細は下の Wiki でご確認ください。')}</p>`
}
function settings(){
 return `<div class="line"><b>MuMu　/　${Profiles.region()}　Lv.${extra.player.level}</b>${btn('sync','RefreshCw',L('sync'),'primary')}</div>
 <p>${btn('pilot','Link',tr('AzurPilot 联动','AzurPilot settings','AzurPilot 連携'))}</p>
 <p>${dock.capture_end_local.replace('T',' ')}</p>
 <div class="stats"><span>${L('dock')} ${owned.length}</span><span>${L('unlocked')} ${got.size}</span><span>${L('past')} ${[...got.keys()].filter(k=>!byGroup.has(k)).length}</span></div>
 <p>${L('oil')}　${formatNum(extra.player.oil)}　　 ${L('gold')}　${formatNum(extra.player.gold)}</p>
 <div class="line"><h3>${L('album')}</h3>${btn('updates','RefreshCw',Updates.title('updates'))}</div>
 <p>${session.catalogDate}　${Object.keys(cat.ships).length} ${L('album')} / ${Object.keys(cat.equips).length} ${L('eq')}</p>
 <p>${tr('常驻池','Standard pools','常設建造')} ${esc([construction.version,construction.date].filter(Boolean).join(' / ')||'—')}　${tr('研发路线','Lab recipes','開発経路')} ${Object.values(gearLabData.routes||{}).flat().length}　${tr('指挥喵','Meowfficers','オフニャ')} ${extra.commanders?.length??'—'}</p>
 <p class="muted">${tr('实装后先更新图鉴，再同步账号。新船会参与按船坞选舰。活动关卡读取本服时间表，攻略阵容与角色权重随软件版本维护。','Update the catalog, then sync your account. New ships join dock-based picks. Event stages use the regional schedule. Guides and role weights ship with app releases.','図鑑更新後にアカウントを同期すると新艦が候補に入ります。海域は該当地域の日程、攻略例と役割の重みはアプリ更新で反映します。')}</p>
 <p>${L('how')}　${Profiles.region()} · ${esc(sources.updated?.slice(0,10)||'—')}　${Object.keys(sources.ships||{}).length} / ${Object.keys(cat.ships).length}</p>
 <p class="muted">${tr('获取途径含历史记录。限时和复刻开放情况请以本服公告为准。','Acquisition data includes past events. Refer to regional notices for current availability.','入手情報には過去の記録も含まれます。開催状況は公式告知をご確認ください。')}</p>
 <p class="muted">${tr('按本服舰船组统计，含联动和布里。游戏内收集率的分母可能不同。方案保存在此浏览器，换设备请导出 JSON。','Ship groups include collabs and Bulins. In-game completion may differ. Export JSON before switching browsers.','コラボやブリを含むため、ゲーム内の収集率と異なる場合があります。ブラウザを変更する前に JSON を出力してください。')}</p>
 <p>${tr('账号数据在本机处理，立绘和图标按需联网加载。点击装备详情时查询国服 Wiki。','Account data stays local. Artwork and icons load online. Equipment details query BWiki.','アカウント情報は端末内で処理。画像の表示や装備詳細の検索には通信が必要です。')}</p>
 <div class="row wrap">${link('https://github.com/AzurLaneTools/AzurLaneLuaScripts','AzurLaneTools') }${link('https://github.com/iujab/azurlane-images','AzurLane Images')}${link('https://xyz-alpha.github.io/AzurLaneFleet/','Fleet Tool') }${link('https://wiki.biligame.com/blhx/','BWiki') }${link('https://azurlane.wikiru.jp/','JP Wiki')}${link('https://www.azurlane.jp/policy','Yostar')}</div>
 <p class="muted">Harbor v${session.version}　${tr('非官方个人工具','Unofficial personal tool','非公式ツール')}</p>`
}
function jobTitle(kind){return Updates.title(kind)||L('syncing')}
function updateProgress(){
 const panel=$('progress');
 if(!panel||!job)return;
 if(job.kind!=='sync')panel.textContent=jobTitle(job.kind)+'　'+(job.message||'');
 else panel.innerHTML=SyncGuide.progress(job)
}
async function readNewBanners(){
 try{
  bannerData=await api('banners')
 }catch{
  // A completed build must not leave a stale "all collected" message.
  bannerData={};
  Banners.refresh();
  const message=tr('卡池文件已更新，暂时无法读取。请重试加载页面。','The pools were updated but could not be loaded. Retry to reload the page.','建造情報は更新されましたが読み込めません。再試行してページを再読み込みしてください。');
  push('error',{message,retryRead:true});
  return false
 }
 Banners.refresh();
 return true
}
async function poll(){
 clearTimeout(pollTimer);
 try{job=await api('status')}
 catch{pollTimer=setTimeout(poll,3000);return}
 if(job.running){
  renderTop();
  updateProgress();
  pollTimer=setTimeout(poll,1000);
  return
 }
 const last=job,followSync=ownSync&&last.kind==='sync';
 const rebuild=last.kind==='events'&&rebuildEvent;
 job=null;ownSync=false;rebuildEvent=false;
 if(last.ok&&followSync&&last.profile&&last.profile!==Profiles.id())return Profiles.switchTo(last.profile);
 if(last.kind!=='banners'||modalStack.at(-1)?.view==='progress')closeAll();
 renderTop();
 if(!last.ok){
  push('error',{message:last.message,job:last});
  return
 }
 const loaded=last.kind==='banners'?await readNewBanners():await load(['update','events','ships','equipment'].includes(last.kind));
 if(loaded&&rebuild&&session.hasSnapshot)push('eventTeams',EventTeams.start());
 if(loaded)toast(L('saved'))
}
async function start(kind){
 if(job)return;
 const d=modalStack.at(-1);
 if(d?.view!==kind)return;
 if(kind==='sync'&&(!d.target||!$('syncConsent')?.checked))return;
 const submit=dialog.querySelector('[data-act="start:'+kind+'"]');
 if(submit?.disabled)return;
 if(submit)submit.disabled=true;
 try{job=await api(kind,'POST',d.target);ownSync=kind==='sync';rebuildEvent=kind==='events'&&!!d.rebuildEvent;closeAll();push('progress');poll()}
 catch(e){if(submit)submit.disabled=false;push('error',{message:e.message})}
}
function download(){
 const data=FleetMode.exportPlan(plan());
 const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=document.createElement('a');
 a.href=u;a.download=plan().name.replace(/[\\/:*?"<>|]/g,'_')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),5000)
}
$('file').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 try{if(f.size>256000)throw Error('size');const p=JSON.parse((await f.text()).replace(/^\uFEFF/,''));if(![1,2].includes(p.version)||p.format!=='harbor.fleet')throw Error('format');newPlan(normalizePlan(p));toast(L('saved'))}
 catch{toast(L('invalid'))}
};
function pickFilter(){const d=modalStack.at(-1);return d?.f||filters}
document.addEventListener('change',e=>{
 const el=e.target,k=el.dataset.select,v=el.value;
 if(el.id==='optTheory'){
  const d=modalStack.at(-1);
  if(d?.view!=='opt')return;
  if(el.checked)Object.assign(d,TheoryView.start());
  Object.assign(d,{theory:el.checked,job:null,copies:null,scroll:0});showModal();return
 }
 if(!k)return;
 if(k==='lang'){lang=localStorage.harborLang=v;render();return}
 if(k==='fmStage'){FleetMode.setStage(+v);return}
 if(k==='plan'){changePlan(+v);return}
 if(k==='instance'){modalStack.at(-1).id=+v;showModal();return}
 if(k==='state'&&page==='dock'&&!dialog.open)document.querySelector('.dp-filter')?.setAttribute('aria-pressed',String(v==='unique'));
 const f=pickFilter();f[k]=v;f.p=0;results()
});
document.addEventListener('input',e=>{if(e.target.type==='search'&&e.target.closest('.filters')){const f=pickFilter();f.q=e.target.value;f.p=0;results()}});
function shipTo(s,i){
 const next=clone(slots());next[i]=s;if(!change(next))return;
 page='fleet';si=i;tab='edit';closeAll();render();window.scrollTo(0,0)
}
function act(code){
 const [k,x,y]=code.split(':'),i=+x,j=+y,d=modalStack.at(-1);
 switch(k){
 case 'fm':FleetMode.action(x,y);break;
 case 'pilot':push(k,Pilot.start(x));break;
 case 'ap':Pilot.act(d,x,y);break;
 case 'profiles':push(k,Profiles.start());break;
 case 'pf':Profiles.act(d,x,y);break;
 case 'prefs':push(k,FleetPrefs.start());break;
 case 'fp':FleetPrefs.act(d,x,y);break;
 case 'eventTeams':push(k,EventTeams.start());break;
 case 'ev':EventTeams.act(d,x,y);break;
 case 'campaignRun':CampaignRunView.open(d?.view==='eventTeams'?d:plan());break;
 case 'crossFleet':push(k,CrossFleet.start());break;
 case 'cf':CrossFleet.act(d,x,y);break;
 case 'tactics':push(k,Tactics.start());break;
 case 'tac':Tactics.act(d,x,y);break;
 case 'sortie':push(k,Sortie.start(d));break;
 case 'so':Sortie.act(d,x,y);break;
 case 'page':if(x!==page)navigate(x);break;
 case 'rest':closeAll();Dorm.focus(i);navigate('dorm');break;
 case 'dm':Dorm.act(x,y);break;
 case 'pin':localStorage[Profiles.key('harborPin')]=x;closeAll();navigate('home');toast(L('pinned')+' · '+nm(cat.ships[i]));break;
 case 'showcase':changeShowcase(i);break;
 case 'fleetSlot':si=i;tab='edit';navigate('fleet');if(!slots()[i])act('pick:'+i);break;
 case 'researchFocus':closeAll();Research.focus?.(i);navigate('research');break;
 case 'missingShips':navigate('album',{onlyLocked:true,routes:x?[x]:[]});break;
 case 'drops':push('drops',{all:false});break;
 case 'dropMode':d.all=!!i;d.scroll=0;showModal();break;
 case 'stage':closeAll();navigate('album',{q:x,onlyLocked:true,routes:['打捞']});break;
 case 'onlyLocked':filters.onlyLocked=!filters.onlyLocked;filters.p=0;library();document.querySelector('.lockSwitch')?.focus({preventScroll:true});break;
 case 'route':{
  const a=filters.routes;filters.routes=a.includes(x)?a.filter(v=>v!==x):a.concat(x);filters.p=0;
  syncRouteButtons();results();break
 }
 case 'theme':localStorage.harborTheme=theme()==='light'?'dark':'light';setTheme();renderTop();break;
 case 'reload':location.reload();break;
 case 'import':$('file').click();break;
 case 'export':download();break;
 case 'updates':case 'events':case 'ships':case 'equipment':
 case 'sync':case 'update':case 'banners':if(job)push('progress');else push(k);break;
 case 'detect':Instances.detect(d);break;
 case 'poolList':push(k);break;
 case 'theory':push(k,TheoryView.start());break;
 case 'th':TheoryView.act(d,x,y);break;
 case 'start':start(x);break;
 case 'settings':case 'load':case 'new':case 'rename':case 'delete':case 'opt':push(k);break;
 case 'siren':if(x)Siren.act(d,x,y);else push('siren',Siren.start());break;
 case 'recommend':push('recommend',Planner.start());break;
 case 'oilCalc':push(k,{mobPlan:pi,bossPlan:pi,stage:0});break;
 case 'train':push('recommend',Planner.start('train',i,j));break;
 case 'damage':push('damage',FleetMode.damage(slots()));break;
 case 'optDps':push('damage',{...FleetMode.damage(preview),baseline:clone(slots()),baselineContext:FleetMode.damage(slots())});break;
 case 'mode':mode=x;showModal();break;
 case 'apply':if(change(clone(preview))){si=Math.max(0,slots().findIndex(Boolean));tab='edit';closeAll();fleet();toast(L('saved'))}break;
 case 'confirmPlan':{
  if(d.view==='delete'){plans.splice(pi,1);if(!plans.length)plans.push({name:L('defaultName'),slots:Array(6).fill(null)});changePlan(0);break}
  const name=$('planName').value.trim();if(!name)return;
  if(d.view==='rename'){plan().name=name;storePlans();closeAll();fleet()}else newPlan(FleetMode.blank(name));break}
 case 'game':
  if(!plan().teams)newPlan(clone(game[i]));
  else if(change(clone(game[i].slots))){si=Math.max(0,slots().findIndex(Boolean));tab='edit';closeAll();fleet()}
  break;
 case 'undo':if(historyStack.length){plans[pi]=FleetMode.bind(historyStack.pop());si=Math.max(0,slots().findIndex(Boolean));storePlans();fleet()}break;
 case 'select':si=i;tab='edit';fleet();if(innerWidth<940)document.querySelector('.detail').scrollIntoView({block:'start'});break;
 case 'swap':{const ns=clone(slots());[ns[si],ns[i]]=[ns[i],ns[si]];if(change(ns)){si=i;fleet()}break}
 case 'remove':shipTo(null,si);break;
 case 'restore':shipTo(Engine.make(ship(slots()[si])||{group:slots()[si].group,id:0}),si);break;
 case 'tab':tab=x;fleet();if(innerWidth<940)document.querySelector('.detail').scrollIntoView();break;
 case 'unique':filters.state=filters.state==='unique'?'':'unique';filters.p=0;library();break;
 case 'cat':filters={...defaultFilters(),cat:x};library();break;
 case 'pick':push('pick',{i,f:defaultFilters()});break;
 case 'setship':shipTo(Engine.make(byId.get(j)||{group:i,id:0}),d.i);break;
 case 'pickgear':
  if(j===5&&!Engine.spUnlocked(slots()[i])){toast(tr('本舰尚未开放特殊兵装','Augment slot is locked','特殊装備枠は未解放です'));break}
  si=i;push(k,{i,j,f:{...defaultFilters(),cat:j===5?'spweapons':'equips'}});break;
 case 'setgear':{const s=clone(slots()[d.i]);if(d.j===5)s.sp=i;else s.gear[d.j]=i;
   const shortage=i&&qty(d.f.cat,i).total<=requested(d.f.cat,i,d.i,d.j);
   shipTo(s,d.i);
   if(shortage)toast(tr('已加入方案，库存不足。点击装备旁的路线图标查看来源。','Added to plan. Insufficient stock. Select the route icon for sources.','プランに追加。在庫不足です。経路アイコンで入手先を確認できます。'));
   break}
 case 'reset':{
  const f=pickFilter();Object.assign(f,{...defaultFilters(),cat:f.cat});if(d)showModal();else library();break}
 case 'p':goPage(pickFilter().p+i);break;
 case 'art':push('art',{g:i,r:!!j});break;
 case 'retro':d.r=!d.r;showModal();break;
 case 'eq':push('eq',{k:x,id:j});break;
 case 'ship':push('ship',{g:i,id:j});break;
 case 'assign':push('assign',{id:i});break;
 case 'assignTo':shipTo(Engine.make(byId.get(d.id)),i);break;
 case 'close':closeAll();break;
 case 'back':back();break;
 }
}
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-act]');
 if(el){e.preventDefault();act(el.dataset.act)}
 else if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)back()}
});
document.addEventListener('contextmenu',e=>{
 const el=e.target.closest('[data-how]');if(el&&!el.dataset.how.endsWith(':0')){e.preventDefault();act('eq:'+el.dataset.how)}
});
dialog.addEventListener('cancel',e=>{e.preventDefault();back()});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='planName')act('confirmPlan')});
const keepAlive=setInterval(()=>{
 api('health').catch(()=>{});
 if(page==='home'&&$('jpBanners'))Banners.refresh(true)
},60000);
load().then(ok=>{if(ok)Updates.startup()});
