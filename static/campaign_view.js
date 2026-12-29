/* Campaign selections and the independent submarine roster live with a dual plan. */
(function(root){
 'use strict';
 const kinds=()=>({normal:tr('主线普通','Campaign','通常海域'),hard:tr('主线困难','Hard campaign','ハード海域')});
 const enabled=d=>d?.mode==='dual'&&['normal','hard'].includes(d.campaign);
 const title=d=>kinds()[d.campaign]||tr('通用双队','General','汎用');
 function maps(kind){
  if(typeof campaignData==='undefined'||campaignData?.region!==Profiles.region())return [];
  return (campaignData.stages||[]).filter(m=>m.hard===(kind==='hard'));
 }
 function stage(d){
  if(!enabled(d)||d.mapRegion&&d.mapRegion!==Profiles.region())return;
  return maps(d.campaign).find(m=>m.id===d.stage);
 }
 function choose(d,key,value){
  const old=stage(d);
  if(key==='campaign'){
   const kind=value==='hard'?'hard':value==='normal'?'normal':'';
   d.campaign=kind;
   d.goal=kind?'push':'auto';
   d.mapRegion=Profiles.region();
   d.clear=false;
   d.solo=false;
  }
  const rows=maps(d.campaign);
  let row;
  if(key==='chapter')row=rows.find(m=>m.chapter===+value);
  else if(key==='stage')row=rows.find(m=>m.id===+value);
  else row=rows.find(m=>m.stage===old?.stage)||rows.find(m=>m.stage==='13-4');
  row=d.campaign?(row||rows[0]):null;
  d.stage=row?.id??null;
  d.team=0;d.current=null;d.editor=null;d.showSubs=false;
  if(row?.fleets===1)d.solo=true;
  else if(old?.fleets===1)d.solo=false;
  d.subs=row?.submarines?recommend():[];
 }
 function fields(d,menu){
  const kind=menu('campaign',tr('海域','Map','海域'),[['',title({})],...Object.entries(kinds())],d.campaign||'');
  const m=stage(d);
  if(!m)return kind;
  const rows=maps(d.campaign);
  const chapters=[...new Set(rows.map(x=>x.chapter))].map(n=>[n,tr('第 '+n+' 章','Ch. '+n,n+'章')]);
  const nodes=rows.filter(x=>x.chapter===m.chapter).map(x=>[x.id,x.stage+' · '+x.name]);
  return kind+menu('chapter',tr('章节','Chapter','章'),chapters,m.chapter)+menu('stage',tr('关卡','Stage','ステージ'),nodes,m.id);
 }
 const submarine=s=>s&&[8,17,22].includes(htype(s));
 const usable=s=>s&&!s.npc&&!s.activity_npc&&!FleetPrefs.excluded(s.group);
 function readiness(s){
  const trainable=(s.skills||[]).filter(t=>t.max_level!==1);
  const ratio=trainable.reduce((n,t)=>n+t.level/(t.max_level||10),0)/Math.max(1,trainable.length);
  const equipment=(s.equip||[]).slice(0,2).reduce((n,e)=>n+(e.id?6+Number(e.enhancement||0):0),0);
  return s.level+6*(s.breakout||0)+16*ratio+equipment-(s.energy<=30?60:0);
 }
 function ranked(filter,value){
  const list=owned.filter(s=>usable(s)&&filter(s)).map(s=>({s,n:value(s)}));
  list.sort((a,b)=>b.n-a.n||b.s.level-a.s.level||a.s.id-b.s.id);
  return list.map(row=>row.s);
 }
 function distinct(rows){
  const seen=new Set();
  return rows.filter(s=>{
   if(!s||seen.has(s.group))return false;
   seen.add(s.group);return true;
  }).slice(0,3);
 }
 const identity=s=>s&&{id:s.id,group:s.group};
 const recommend=()=>distinct(ranked(submarine,readiness)).map(identity);
 function resolve(entries,region){
  if(!Array.isArray(entries))return [];
  return distinct(entries.slice(0,3).map(x=>{
   if(!Number.isSafeInteger(x?.group))return null;
   const match=byId.get(x.id);
   const s=(!region||region===Profiles.region())&&match?.group===x.group?match:byGroup.get(x.group)?.[0];
   return usable(s)&&submarine(s)?s:null;
  }));
 }
 function picks(d){
  if(!stage(d)?.submarines)return [];
  return resolve(d.subs??recommend());
 }
 // Reserve the submarines' actual copies before the surface fleets can borrow them.
 // They never enter the surface formation, stat checks or fuel calculation.
 function withSubs(d,flat){
  const subs=picks(d);
  return subs.length?flat.concat(subs.map(Engine.make)):flat;
 }
 function optimize(d,flat,modes,keep){
  const slots=withSubs(d,flat);
  const reserved=slots.map((_,i)=>i>=flat.length||keep[i]);
  return Engine.optimizeMany(slots,modes,reserved,stage(d)).slice(0,flat.length);
 }
 function metadata(options){
  const {campaign,stage:id,mapRegion,region,stageName}=options;
  const out={mode:'dual',campaign,stage:Number.isSafeInteger(id)?id:null,mapRegion:String(mapRegion||region||Profiles.region()).slice(0,8),
   stageName:String(stageName||'').slice(0,70)};
  const m=stage(out);
  const subs=resolve(options.subs,region).map(identity);
  if(m?.fleets===1)Object.assign(out,{team:0,solo:true});
  out.subs=m&&!m.submarines?[]:subs;
  return out;
 }
 function swap(d,i,id){
  if(!Number.isInteger(i)||i<0||i>2||!stage(d)?.submarines)return;
  if(!id){d.subs=recommend();return}
  const next=byId.get(id),team=picks(d);
  if(!usable(next)||!submarine(next))return;
  const old=team.findIndex(s=>s.group===next.group);
  if(old>=0&&old!==i)team[old]=team[i];
  team[i]=next;d.subs=team.filter(Boolean).map(identity);
 }
 const subLabel=()=>tr('潜艇队','Submarines','潜水艦隊');
 function subTab(d,m){
  if(!m.submarines)return '';
  return `<button data-act="ev:subs" aria-pressed="${!!d.showSubs}">${ic('Waves',16)} ${subLabel()} · ${picks(d).length}/3</button>`;
 }
 function subNames(d){
  const names=picks(d).map(shipName);
  return names.length?esc(names.join(' / ')):tr('暂无符合条件的潜艇','No available submarines','候補なし');
 }
 function subSummary(d,m){
  if(!m.submarines)return `<span class="ev-note">${tr('本关不可编入潜艇','Submarines unavailable','潜水艦隊は編成不可')}</span>`;
  return `<span class="cpSubSummary">${ic('Waves',16)} ${subLabel()} · ${subNames(d)}</span>`;
 }
 function subCards(d,changeable){
  const team=picks(d),pool=changeable?ranked(submarine,readiness):[];
  const cards=team.map((s,i)=>{
   const menu=pool.map(q=>`<option value="${q.id}" ${q.id===s.id?'selected':''}>${esc(shipName(q))} · Lv.${q.level} #${q.id}</option>`).join('');
   const gear=(s.equip||[]).slice(0,2).map(e=>itemName(e)).join(' / ');
   return `<article><button class="ev-ship" data-act="ship:${s.group}:${s.id}">${img(def(s),false,looks(s))}<span>
     <b>${i?i+1:L('flag')} · ${esc(shipName(s))}</b><small>Lv.${s.level} · ${L('mood')} ${s.energy??'—'}</small></span></button>
    <small>${gear||L('empty')}</small>
    ${changeable?`<select data-ev="sub${i}" aria-label="${subLabel()} ${i+1}">${menu}</select>`:''}</article>`;
  });
  return `<div class="ev-members cpSub">${cards.join('')||subNames(d)}</div>
   <div class="cpSubNote">${tr('按等级、突破、技能、前两槽实装与心情选舰。预留潜艇现装，出击前确认自动潜艇支援和覆盖范围。潜艇不计入水面属性与油耗。','Based on level, breaks, skills, first two mounts and morale. Current sub gear is reserved. Check auto sub support and range. Surface totals exclude subs.','練度・突破・スキル・現装備の最初の2枠とコンディションを考慮。潜水艦の装備を確保し、自動潜水支援と範囲を確認。水上の属性・燃料には含みません。')}
   ${changeable?btn('ev:subReset','RotateCcw',tr('重选潜艇','Reset subs','再選出'),'plain'):''}</div>`;
 }
 function itemName(e){
  const defn=cat.equips[cat.equip_base?.[e.id]||e.id];
  return defn?esc(nm(defn))+(e.enhancement?' +'+e.enhancement:''):L('empty');
 }
 // The chapter support slot is separate from regular submarines. No double assignment.
 function support(d,m,flat){
  if(!m.supportKind)return '';
  const sub=m.supportKind==='submarine';
  const used=new Set([...flat,...picks(d)].filter(Boolean).map(s=>s.group));
  const pool=ranked(s=>!used.has(s.group)&&m.supportTypes.includes(htype(s)),s=>{
   if(sub)return readiness(s);
   const mounts=combatData.ships?.[s.template_id]?.mounts||[];
   const potential=(cat.templates[s.template_id]?.slots||[]).reduce((n,types,j)=>n+(types.includes(7)?mounts[j]||0:0),0);
   const fighters=s.equip.filter(e=>e.id&&Engine.intercepts?.(e.id)).length;
   return potential*20+fighters*8+s.level*.4+(s.breakout||0)*5;
  });
  const names=distinct(pool).map(shipName).join(' / ')||'—';
  const label=sub?tr('另设潜水支援','Extra sub support','別枠の潜水支援'):tr('航空支援备选','Air support options','航空支援候補');
  const note=sub?tr('独立于潜艇队，额外消耗另计。','Separate from normal subs. Extra oil excluded.','通常潜水艦隊とは別枠。追加燃料は別計算。'):
   tr('优先战斗机搭载量，需在游戏内核对拦截机。','Fighter capacity first. Check interceptors in game.','戦闘機数優先。迎撃機はゲーム内で確認。');
  return `<div class="cpSupport"><b>${label}</b> ${esc(names)} <small>${note}</small></div>`;
 }
 function summary(d,m,{flat,copies}){
  const label=tr('自律开荒','Auto clear','オート攻略');
  const tags=[d.goal==='push'&&label,m.unlockLevel>0&&tr('指挥官 Lv.','Commander Lv.','指揮官Lv.')+m.unlockLevel,
   m.bossLevel&&'Boss Lv.'+m.bossLevel,m.bestAir>0&&tr('参考制空 ','Air reference ','参考制空 ')+m.bestAir].filter(Boolean);
  const shortage=Number(extra.player?.level)<m.unlockLevel;
  const status=shortage?`<span class="ev-issue">${tr('指挥官等级不足','Commander level too low','指揮官レベル不足')}</span>`:'';
  return `<div class="cpSummary"><div class="cpHead"><b>${esc(title(d))} ${esc(m.stage)}</b>
   <span>${esc(tags.join(' · '))}</span>${status}${subSummary(d,m)}</div>
   ${root.Campaign?.advice(m,flat,d,copies)||''}${support(d,m,flat)}</div>`;
 }
 function saved(d){
  const m=stage(d);
  if(!m)return `<div class="fmLimit ev-issue">${esc(d.stageName)} · ${tr('本服关卡数据不匹配，请重新选图。','No matching regional map. Select again.','該当地域の海域を再選択してください。')}${btn('fm:campaign','Flag',tr('选图','Maps','海域'))}</div>`;
  const flat=d.teams.flat(),state=EventTeams.verify(d,flat);
  const cost=state.oil.total==null?'—':state.oil.total;
  const caption=tr('整轮水面油耗','Surface oil / run','1周の水上燃料');
  const check=state.valid?tr('面板预检通过','Stat checks passed','能力条件確認済み'):tr('检查出击条件','Check sortie rules','出撃条件を確認');
  return `<div class="fmLimit cpSaved">
    <div class="line wrap"><b>${esc(d.stageName)}</b><span class="${state.valid?'ev-pass':'ev-issue'}">${check}</span>
    <span>${ic('Fuel',15)} ${caption} · ${cost}</span>
    ${btn('fm:campaign','RefreshCw',tr('选图与重配','Choose & rebuild','海域と再編成'),'plain')}</div>
    ${EventTeams.conditions(state)}${summary(d,m,state)}</div>`;
 }
 function missing(){
  return tr('本服暂无匹配的主线资料。请在更新中心更新舰船与主线资料。','No matching campaign data. Update ships and stages in the update center.','メイン海域のデータがありません。更新センターで艦船・海域を更新してください。');
 }
 root.CampaignView={enabled,title,stage,choose,fields,metadata,picks,withSubs,optimize,swap,subTab,subCards,summary,saved,missing};
})(window);
