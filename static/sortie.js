/* Local advice only. A duplicate is disposable only under strict dominance. */
(function(root){
 'use strict';
 const all=()=>extra.commanders||[];
 const info=c=>catsData.cats?.[c.template_id];
 const group=c=>info(c)?.group_type;
 const label=CatGuide.title;
 const talents=c=>(c.abilities||[]).map(id=>catsData.talents?.[id]);
 const abilities=c=>talents(c).map(t=>nm(t?.name));
 const skill=c=>catsData.skills?.[c.skills?.[0]?.id];
 const special=t=>t.group_id>=500||t.add.some(a=>a[0]===3);
 const pinned=()=>new Set(JSON.parse(localStorage[Profiles.key('catPins')]||'[]'));
 const fleets=c=>(extra.fleets||[]).filter(f=>f.commanders?.some(v=>v.id===c.id)).map(f=>f.id);
 const qualified=c=>group(c)&&c.abilities?.length&&c.skills?.length===1&&skill(c)?.lv&&
   HarborCats.resolve([],[c.id,0]).status==='match'&&talents(c).every(t=>t.group_id&&t.add.length);
 function covers(a,b){
   if(a.group_id!==b.group_id||a.add.length!==b.add.length)return false;
   return b.add.every(([kind,regions,types,id,v])=>a.add.some(([k,r,t,key,n])=>
     k===kind&&key===id&&n>=v&&v>=0&&JSON.stringify([regions,types])===JSON.stringify([r,t])));
 }
 function dominates(a,b){
   return a.template_id===b.template_id&&a.level>b.level&&skill(a).lv>=skill(b).lv&&
     talents(b).every(t=>talents(a).some(other=>covers(other,t)));
 }
 function analyze(){
   const pins=pinned(),cats=all(),available=cats.filter(qualified).sort((a,b)=>b.level-a.level||a.id-b.id);
   const known=new Set(available),complete=extra.fleets?.length&&extra.fleets.every(f=>Array.isArray(f.commanders));
   const rows=cats.map(c=>{
     const other=available.filter(a=>a!==c&&group(a)===group(c));
     const row={c,kind:'keep',assigned:fleets(c),pin:pins.has(c.id)};
     if(row.pin)return {...row,reason:'pin'};
     if(row.assigned.length)return {...row,reason:'assigned'};
     if(!known.has(c)||!complete)return {...row,kind:'review',reason:'unknown'};
     if(!other.length)return {...row,reason:'only'};
     const rare=talents(c).filter(special);
     if(rare.length)return {...row,reason:'rare',detail:rare.map(t=>nm(t.name)).join(' · ')};
     if(c.level>1||skill(c).lv>1||c.skills[0].exp!==0)return {...row,reason:'trained'};
     const better=other.find(a=>dominates(a,c));
     if(better)return {...row,kind:'retire',reason:'covered',better};
     const unique=talents(c).filter(t=>!other.some(a=>talents(a).some(x=>covers(x,t))));
     if(unique.length)return {...row,reason:'unique',detail:unique.map(t=>nm(t.name)).join(' · ')};
     return {...row,kind:'review',reason:'different',better:other[0]};
   });
   const order={retire:0,review:1,keep:2};
   return rows.sort((a,b)=>order[a.kind]-order[b.kind]||group(a.c)-group(b.c)||b.c.level-a.c.level||a.c.id-b.c.id);
 }
 const kinds=()=>({
   all:tr('全部','All','すべて'),keep:tr('建议保留','Keep','残す'),
   retire:tr('建议退役','Retire candidates','退役候補'),review:tr('待确认','Review','要確認')
 });
 function why(row){
   const text={
     pin:tr('你已标记保留','Marked to keep','保護済み'),
     assigned:tr('已派遣到游戏编队','Assigned to fleet','実艦隊に配属中')+' '+row.assigned.join(' / '),
     unknown:tr('派遣、技能或天赋记录不完整，先不要动。','Incomplete data. Keep for now.','情報不足のため保留。'),
     only:tr('没有可替代的同名猫。','No other verified copy.','同名の代わりがいません。'),
     rare:tr('保留特殊天赋','Preserve special talent','特殊能力を保護'),
     trained:tr('已投入培养资源，先留着。','Already trained. Keep for now.','育成済みのため保護。'),
     covered:tr('这只未培养。同名猫等级更高，技能等级不低，每项天赋效果都能覆盖。','Untrained. A higher-level copy matches or beats its skill level and every talent.','未育成。同名の上位個体がスキルと全能力をカバー。'),
     unique:tr('其他同名猫没有同等天赋','No copy matches this talent','同名で代替できない能力'),
     different:tr('单项天赋有重复，但没有一只同名猫能完整替代。想多队同时用就留。','Talents overlap but no single copy replaces this one. Keep for parallel fleets.','一部重複しますが完全な代役はいません。複数艦隊用に保留。')
   };
   return text[row.reason]+(row.detail?' · '+row.detail:'');
 }
 let filter='all',query='';
 function catRow(r){
   const {c,kind,better}=r;
   const compare=better?`<div class="soAlt"><strong>${kind==='retire'?tr('留这只','Keep this copy','こちらを残す'):tr('同名对照','Compare','比較')}　${esc(label(better))}</strong><small>${esc(abilities(better).join(' · '))}</small></div>`:'';
   return `<article class="soCard ${kind}" data-cat-id="${c.id}">
    <div class="line"><h3>${esc(label(c))}</h3><span class="soTag">${kinds()[kind]}</span></div>
    <p>${esc(why(r))}</p>${CatGuide.describe(r)}<div class="soTalents">${abilities(c).map(t=>`<span>${esc(t)}</span>`).join('')}</div>
    ${compare}<div class="soFoot"><details><summary>${tr('看技能和天赋','Skills & talents','スキルと能力')}</summary>
    ${HarborCats.catInfo(c)}${better?HarborCats.catInfo(better):''}</details>
    ${btn('so:pin:'+c.id,r.pin?'Lock':'LockOpen',r.pin?tr('已保护','Protected','保護中'):tr('标记保留','Protect','保護'),'plain')}</div></article>`;
 }
 function listRows(rows){
   return rows.filter(r=>(filter==='all'||filter===r.kind)&&norm([r.c.id,...Object.values(info(r.c)?.name||{}),...talents(r.c).flatMap(t=>Object.values(t?.name||{}))].join(' ')).includes(norm(query)))
     .map(catRow).join('')||`<p class="muted">${tr('没有符合条件的猫。','No matches.','該当なし。')}</p>`;
 }
 function renderPage(){
   const rows=analyze(),retire=rows.filter(r=>r.kind==='retire');
   const brief=!rows.length?tr('快照缺少指挥喵，请重新同步。','No cat data. Sync again.','オフニャ情報がありません。再同期してください。'):
    retire.length?tr('腾位置可以先看','Check these first','枠を空ける候補')+'　'+retire.map(r=>label(r.c)+' → '+tr('留','keep','残す')+' #'+r.better.id).join(' / '):
    tr('暂时没有能被完整替代的未培养猫。','No fully redundant untrained copies.','完全に代替できる未育成の個体はいません。');
   main.innerHTML=`<div class="pagebar"><h1>${L('cats')} <small>${rows.length}</small></h1>${btn('sortie','Sailboat',tr('当前方案带哪只','Cats for current plan','現在の編成におすすめ'))}</div>
    ${CatGuide.beginner(rows)}
    <section class="soIntro"><strong>${esc(brief)}</strong>
    <p>${tr('只给建议，不会操作游戏。退役前请在游戏内核对锁定、猫舍和其他编队。编号供本地识别，在游戏里请对照名字、等级和天赋。标记保留只在本机生效。','Advice only. Check locks, cattery and other fleets in game first. Protection is local.','提案のみです。ゲームでロック・ネコハウス・他の編成を確認してください。保護は端末内のみです。')}</p></section>
    <div class="line soFilters"><div class="row wrap">${Object.entries(kinds()).map(([key,title])=>btn('so:filter:'+key,'',title+'　'+rows.filter(r=>key==='all'||key===r.kind).length,key===filter?'primary':'')).join('')}</div>
    <input type="search" id="catSearch" value="${esc(query)}" placeholder="${tr('名字、天赋或 ID','Name, talent or ID','名前・能力・ID')}"></div>
    <div id="catResults" class="soGrid">${listRows(rows)}</div>`;
   $('catSearch').oninput=e=>{query=e.target.value;$('catResults').innerHTML=listRows(rows)};
 }

 const station=CatGuide.station;
 function fit(c,list){
   return talents(c).filter(t=>t.add.some(([kind,nations,hulls])=>kind<=2&&list.some(s=>s&&
     (!nations.length||nations.includes(def(s)?.nation))&&(!hulls.length||hulls.includes(htype(s))))));
 }
 function recommend(lists,flat=lists.flat()){
   const used=new Set(),avoid=new Set(analyze().filter(r=>r.kind==='retire').map(r=>r.c.id));
   return lists.map((list,i)=>{
     const current=HarborCats.resolve(list),ids=[0,0];
     const estimate=pair=>Combat.estimate(list,{pair,groupSlots:flat,offset:i*6,armor:'medium',duration:60,enemyLevel:125}).dps;
     const base=estimate('off');
     const pool=all().filter(c=>qualified(c)&&!used.has(c.id)&&!avoid.has(c.id)&&CatGuide.family(c)!=='sub').map(c=>{
       const role=CatGuide.family(c),types=CatGuide.roles[role]?.types||[];
       const targets=list.filter(s=>s&&types.includes(htype(s))).length;
       const matching=fit(c,list),delta=(estimate([c.id,0])||0)-(base||0);
       return {c,matching,targets,role,score:delta+matching.length*.5+c.level*.01+targets*2};
     }).sort((a,b)=>b.score-a.score||a.c.id-b.c.id);
     const picks=[null,null];
     for(const entry of pool){
       if(!list.some(Boolean)||picks.every(Boolean))break;
       if(picks.some(v=>v&&group(v.c)===group(entry.c)))continue;
       let pos=station(entry.c);
       if(pos===-1)pos=picks[0]?1:0;
       if(picks[pos]){
         if(station(picks[pos].c)!==-1)continue;
         picks[1-pos]=picks[pos];
       }
       picks[pos]=entry;
       used.add(entry.c.id);
     }
     picks.forEach((r,j)=>{if(r)ids[j]=r.c.id});
     const after=estimate(ids);
     return {list,current,ids,picks,gain:after==null||base==null?null:after-base};
   });
 }
 const sub=s=>s&&[8,17,22].includes(htype(s));
 function submarines(){
   const saved=(extra.fleets||[]).map(f=>f.submarine?.map(id=>byId.get(id)).filter(sub)||[]).filter(a=>a.length);
   const picks=[],seen=new Set();
   for(const s of owned.filter(sub)){
     if(seen.has(s.group)||FleetPrefs.excluded(s.group))continue;
     picks.push(s);seen.add(s.group);
     if(picks.length===3)break;
   }
   return {saved,picks};
 }
 const checklist=()=>tr('出击检查','Sortie check','出撃確認');
 const reminder=lists=>lists?.some(a=>a?.some(Boolean))?btn('sortie','ListChecks',tr('带猫 · 带潜艇','Cats & subs','オフニャ・潜水艦'),'soReminder'):'';
 function start(parent){
   let lists=parent?.sortieLists;
   if(parent?.view==='siren')lists=parent.current?.teams?.map(t=>t.list);
   if(parent?.view==='recommend')lists=[parent.current.list];
   lists=lists?.length?lists:(root.FleetMode?.lists(plan())||[slots()]);
   const source=parent?.view==='eventTeams'?parent:(!parent||parent.view==='overview')&&typeof plan==='function'?plan():null;
   const stage=root.CampaignView?.stage(source);
   const subs=submarines();
   if(stage){
     if(stage.fleets===1)lists=lists.slice(0,1);
     subs.picks=root.CampaignView.picks(source);
     subs.campaign=true;
     subs.unavailable=!stage.submarines;
   }
   const groupSlots=stage?root.CampaignView.withSubs(source,lists.flat()):lists.flat();
   const world=parent?.view==='siren'||source?.mode==='siren';
   return {teams:recommend(lists,groupSlots),subs,groupSlots,checked:new Set(),
     crossMode:world?'world':'event',battle:source?.battle||parent?.battle||1};
 }
 function render(d){
   const check=k=>`<label class="soCheck"><input type="checkbox" data-check="${k}" ${d.checked.has(String(k))?'checked':''}>${tr('我已核对','Checked','確認済み')}</label>`;
   const teamCards=d.teams.map(({list,current,ids,picks,gain},i)=>{
     const saved=current.status==='match'?current.ids.map(id=>id?'#'+id:'—').join(' / '):current.status==='empty'?tr('未派遣','None','未配属'):tr('未匹配到唯一游戏编队','No exact saved match','一致する編成なし');
     return `<section class="soCard"><div class="line"><h3>${tr('舰队','Fleet','艦隊')} ${i+1}</h3>${check(i)}</div>
      <small>${esc(list.filter(Boolean).map(shipName).join(' / '))}</small>
      <p>${tr('快照派遣','Snapshot','保存済み')}　${saved}</p>
      ${picks.map((r,j)=>`<div class="soPick"><span>${j?tr('参谋','Staff','参謀'):tr('司令','Command','指揮')}</span>
       <div>${r?`<strong>${esc(label(r.c))}</strong>
       <small>${r.targets?tr(...CatGuide.roles[r.role].title)+' × '+r.targets+' · ':''}${esc(r.matching.map(t=>nm(t.name)).join(' · ')||tr('基础面板加成','Base stats','基礎補正'))}</small>
       <small>${fleets(r.c).length?tr('原派遣','Assigned','配属先')+' '+fleets(r.c).join(' / '):''}</small>`:'—'}</div></div>`).join('')}
      ${ids.some(Boolean)?`<div class="line"><strong>${gain==null?'—':(gain>=0?'+':'')+gain.toFixed(1)} DPS</strong>${btn('so:dps:'+i,'ChartNoAxesCombined',tr('带猫试算','Preview','試算'))}</div>`:tr('暂无适用的猫','No eligible cats','候補なし')}</section>`;
   }).join('');
   const subtitle=d.subs.campaign?tr('主线推荐','Campaign picks','海域の推奨'):tr('按等级推荐','By level','レベル順');
   const subList=a=>esc(a.map(s=>shipName(s)+' Lv.'+s.level).join(' / '))||'—';
   const body=`<p class="muted">${tr('按队序分配，不重复用猫。结合司令或参谋位置、舰种、天赋覆盖和静态面板。DPS 与不带猫比较，按中甲 60 秒估算，未计触发技能。','Fleet order, no reuse. Considers position, applicable talents and stats. Gain over no cats, medium armor, 60s, excluding procs.','順番に重複なく選択。配置・能力・基礎補正を考慮。中装甲60秒、発動効果を除く未配属時との差。')}</p>
    <div class="soGrid">${teamCards}</div><section class="soIntro"><div class="line"><h3>${tr('潜艇支援','Submarine support','潜水支援')}</h3>${check('sub')}</div>
    <p>${d.subs.unavailable?tr('本关不可编入潜艇','Submarines unavailable','潜水艦隊は編成不可'):subtitle+'　'+subList(d.subs.picks)}</p>
    ${d.subs.unavailable?'':d.subs.saved.map(a=>`<small>${tr('已保存','Saved','保存済み')}　${subList(a)}</small>`).join('')}
    <p ${d.subs.unavailable?'hidden':''}>${tr('请在游戏中确认关卡支持潜艇、已编入并开启支援。未计潜艇油耗。勾选仅在本次检查有效。','Verify stage eligibility, assignment and support switch in game. Sub oil excluded. Checks last until closed.','海域の制限・編成・支援設定をゲーム内で確認。潜水燃料は除外。確認は今回のみ。')}</p></section>`;
   return {head:checklist(),body,foot:btn('so:organize','ListChecks',L('cats'))+btn('back','Check',L('close'),'primary'),
    after:()=>dialog.querySelectorAll('[data-check]').forEach(el=>el.onchange=()=>d.checked[el.checked?'add':'delete'](el.dataset.check))};
 }
 function act(d,k,v){
   if(k==='dps'){
     const t=d.teams[+v];
     push('damage',{slots:clone(t.list),pair:t.ids.slice(),groupSlots:d.groupSlots,offset:+v*6,
       crossMode:d.crossMode,battle:d.battle,duration:60,armor:'medium',enemyLevel:125});
   }
   if(k==='organize'){closeAll();navigate('cats')}
   if(k==='learn'){CatGuide.choose(v);renderPage()}
   if(k==='find'){
     filter='all';query=v;renderPage();
     const card=document.querySelector('[data-cat-id="'+v+'"]');
     if(card){card.querySelector('details').open=true;card.scrollIntoView({block:'center'})}
   }
   if(k==='filter'){filter=v;query='';renderPage()}
   if(k==='pin'){
     const pins=pinned();
     if(pins.has(+v))pins.delete(+v);else pins.add(+v);
     localStorage[Profiles.key('catPins')]=JSON.stringify([...pins]);renderPage();
   }
 }
 root.Sortie={analyze,recommend,reminder,start,renderPage,render,act};
})(window);
