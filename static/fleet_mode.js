/* One plan owns every team. Only the active team's slots are exposed to legacy editors. */
(function(root){
 'use strict';
 const sizes={single:1,dual:2,event:2,siren:4};
 const labels={
  single:['单队','Single','単隊'],dual:['双队','Dual','2艦隊'],
  event:['活动困难','Event Hard','イベントハード'],siren:['大世界','Op. Siren','セイレーン作戦']
 };
 const modeOf=p=>p.mode||'single';
 const lists=p=>p.teams||[p.slots];
 const index=p=>p.team||0;
 const title=k=>tr(...labels[k]);
 const bounded=(n,low,high,fallback)=>Number.isInteger(n)&&n>=low&&n<=high?n:fallback;
 const active=new Map();
 function bind(p){
  if(p.teams)p.slots=p.teams[p.team];
  return p;
 }
 function serialize(p){
  if(!p.teams)return p;
  const {slots,...bundle}=p;
  return bundle;
 }
 function distinct(teams){
  const ships=teams.flat().filter(Boolean);
  const ids=ships.map(s=>s.id).filter(Boolean);
  return new Set(ships.map(s=>s.group)).size===ships.length&&new Set(ids).size===ids.length;
 }
 function bundle(name,mode,teams,options){
  const p={name,mode,teams,team:bounded(options.team,0,teams.length-1,0)};
  if(mode==='siren'){
   p.preset=bounded(options.preset,0,3,3);
   p.battle=bounded(options.battle,1,6,1);
   p.cleanup=!!options.cleanup;
  }else{
   p.goal=['auto','power','oil','train'].includes(options.goal)?options.goal:'auto';
   p.solo=!!options.solo;
   p.expBonus=options.expBonus===true;
   p.target=[100,105,110,115,120,125].includes(options.target)?options.target:120;
   p.clear=mode==='event'&&!!options.clear;
   if(root.CampaignView?.enabled(options)){
    Object.assign(p,root.CampaignView.metadata(options));
    if(options.goal==='push')p.goal='push';
   }
   if(mode==='event'){
    p.stage=bounded(options.stage,1,Number.MAX_SAFE_INTEGER,null);
    p.eventRegion=String(options.eventRegion||options.region||Profiles.region()).slice(0,8);
    p.stageName=String(options.stageName||'').slice(0,70);
    p.eventStart=String(options.eventStart||'').slice(0,40);
   }
  }
  return bind(p);
 }
 function normalize(p,single){
  const mode=p.mode??'single';
  if(mode==='single'){
   if(p.teams||p.version===2)throw Error('single');
   return single(p);
  }
  if(!Object.hasOwn(sizes,mode)||!Array.isArray(p.teams)||p.teams.length!==sizes[mode]||p.version===1)throw Error('mode');
  const parsed=p.teams.map(slots=>single({name:p.name,region:p.region,slots}));
  const teams=parsed.map(s=>s.slots);
  if(!distinct(teams))throw Error('duplicate');
  if(root.CampaignView?.stage(p)?.fleets===1&&teams[1].some(Boolean))throw Error('fleet count');
  return bundle(parsed[0].name,mode,teams,p);
 }
 function exportPlan(p){
  const encode=list=>list.map(s=>s&&({...s,modernized:looks(s)}));
  const data={format:'harbor.fleet',version:p.teams?2:1,region:Profiles.region(),...serialize(p)};
  if(p.teams)data.teams=p.teams.map(encode);
  else data.slots=encode(p.slots);
  return data;
 }
 function withTeam(p,next){
  if(!p.teams)return {...p,slots:next};
  const teams=p.teams.slice();
  teams[p.team]=next;
  return bind({...p,teams});
 }
 function all(next=slots(),p=plan()){
  const flat=lists(withTeam(p,next)).flat();
  return root.CampaignView?.withSubs(p,flat)||flat;
 }
 const offset=()=>6*index(plan());
 function copies(next=slots()){
  return Engine.allocateMany(all(next)).slice(offset(),offset()+6);
 }
 function optimize(strategy){
  const p=plan(),flat=lists(p).flat(),current=index(p);
  const reserved=flat.map((_,i)=>Math.floor(i/6)!==current);
  const modes=lists(p).map(()=>strategy);
  const equipped=root.CampaignView?.enabled(p)?root.CampaignView.optimize(p,flat,modes,reserved):
   Engine.optimizeMany(flat,modes,reserved);
  return equipped.slice(offset(),offset()+6);
 }
 function damage(next){
  const p=plan(),m=root.CampaignView?.stage(p);
  const level=m&&(p.team===1||p.solo?m.bossLevel:m.mobLevel);
  return {slots:clone(next),groupSlots:clone(all(next)),offset:offset(),
   crossMode:p.mode==='siren'?'world':'event',battle:p.battle||1,enemyLevel:level||125};
 }
 function stage(p){
  if(root.CampaignView?.enabled(p))return root.CampaignView.stage(p);
  if(p.mode!=='event'||p.eventRegion!==Profiles.region())return;
  const row=EventTeams.stageOf(p);
  if(row&&(!p.eventStart||row.start===p.eventStart))return row;
 }
 function allowed(s,i){
  const m=stage(plan());
  if(m?.fleets===1&&offset()>0)return !s;
  const required=m?.limits[offset()+i];
  return !required?.length||!s||required.includes(htype(s));
 }
 function marks(s,i){
  const p=plan(),r=offset()+i;
  const types=stage(p)?.limits[r]||[];
  const goal=p.expBonus&&(!p.solo||r<6)&&root.Research?.expGoal?.();
  const xp=goal&&ship(s)&&Research.qualifies(ship(s),goal.task,i);
  const mismatch=types.length&&s&&!types.includes(htype(s));
  const labels=[types.map(hull).join(' / '),xp?(goal.active?tr('任务经验','Task EXP','任務経験値'):tr('符合预设','Planned EXP','計画対象')):''];
  return labels.some(Boolean)?`<small class="fmMark ${mismatch?'fmMismatch':''}">${labels.filter(Boolean).join(' · ')}</small>`:'';
 }
 function role(p,i){
  if(p.mode==='siren')return tr(...Siren.config(p.preset)[i].title);
  if(!p.teams)return title('single');
  if(p.solo)return i?tr('跨队支援','Support','別艦隊支援'):tr('全清','All fights','全戦');
  return i?'Boss':tr('道中','Mobs','道中');
 }
 function setup(mode,p){
  if(mode==='siren')return {...Siren.start(),preset:p?.preset??3,battle:p?.battle||1,cleanup:!!p?.cleanup,team:index(p||{})};
  const d={...EventTeams.start(),mode};
  if(mode==='dual'){d.stage=null;d.clear=false}
  if(p){
   if(stage(p))d.stage=p.stage;
   if(root.CampaignView?.enabled(p))Object.assign(d,root.CampaignView.metadata(p));
   Object.assign(d,{goal:p.goal,solo:p.solo,target:p.target,clear:p.clear,team:p.team,expBonus:p.expBonus&&!!root.Research?.expGoal?.()});
  }
  return d;
 }
 function make(mode,teams,d,name){
  const map=root.CampaignView?.stage(d);
  const m=mode==='event'?EventTeams.stageOf(d):map;
  const stageName=m?m.stage+' · '+m.name:'';
  const label=map?root.CampaignView.title(d):title(mode);
  const base=(label+(stageName?' · '+stageName:'')).slice(0,40);
  let unique=base,n=2;
  while(plans.some(p=>p.name===unique))unique=base+' ('+(n++)+')';
  return bundle(name||unique,mode,clone(teams),{...d,mode,stageName,eventStart:m?.start});
 }
 function blank(name){
  const mode=modeOf(plan()),empty=()=>Array(6).fill(null);
  if(mode==='single')return {name,slots:empty()};
  return make(mode,Array.from({length:sizes[mode]},empty),{...setup(mode,plan()),team:0},name);
 }
 function saveBundle(mode,teams,d){
  if(teams.length!==sizes[mode]||!distinct(teams)||!teams.every(t=>Engine.valid(t)))return toast(L('invalid'));
  plans.push(make(mode,teams,d));
  changePlan(plans.length-1);
  root.scrollTo(0,0);
  toast(L('saved'));
 }
 function switchMode(mode){
  if(!Object.hasOwn(sizes,mode)||mode===modeOf(plan()))return;
  const recent=active.get(mode);
  let pos=plans.indexOf(recent);
  if(pos<0||modeOf(plans[pos])!==mode)pos=plans.findLastIndex(p=>modeOf(p)===mode);
  if(pos>=0)return changePlan(pos);
  if(mode==='single')return newPlan({name:title(mode),slots:Array(6).fill(null)});
  const d=setup(mode);
  let teams;
  if(mode==='siren')teams=Siren.build(d.preset,d).teams.map(t=>t.list);
  else if(mode==='dual'||EventTeams.stageOf(d))teams=EventTeams.build(d).teams.map(t=>t.team);
  if(!teams||!distinct(teams)||!teams.every(t=>Engine.valid(t)))teams=Array.from({length:sizes[mode]},()=>Array(6).fill(null));
  newPlan(make(mode,teams,d));
 }
 let catCache;
 function cats(p){
  const key=JSON.stringify([lists(p),p.subs]);
  if(catCache?.key!==key||catCache.dock!==dock)catCache={key,dock,rows:Sortie.recommend(lists(p),all(p.slots,p))};
  return catCache.rows;
 }
 function catLine(row){
  if(!row?.ids.some(Boolean))return tr('暂无适用指挥喵','No eligible cats','オフニャ候補なし');
  return row.picks.map((r,i)=>`<span>${i?tr('参谋','Staff','参謀'):tr('司令','Command','指揮')} <b>${r?esc(CatGuide.title(r.c)):'—'}</b></span>`).join('');
 }
 function navigation(p){
  const mode=modeOf(p);
  active.set(mode,p);
  return `<div class="fmModes">${Object.keys(sizes).map(k=>`<button aria-pressed="${mode===k}" data-act="fm:mode:${k}">${title(k)}</button>`).join('')}</div>`;
 }
 function options(p){
  return plans.flatMap((q,i)=>modeOf(q)===modeOf(p)?[[i,q.name]]:[]);
 }
 function eventInfo(p){
  const m=stage(p);
  const update=btn('events','RefreshCw',tr('更新活动','Refresh event','イベント更新'),'plain');
  if(!m){
   const archived=eventRules?.archive?.[p.eventRegion]?.find(row=>row.id===p.stage&&row.start===p.eventStart);
   const info=archived?tr('已归档，请重新推荐当前活动','Archived. Rebuild for the current event.','終了済み・現行イベントを再提案してください'):
     tr('未匹配本服关卡。请更新活动后重新推荐。','No regional match. Update events and rebuild.','この地域に一致する海域なし。更新後に再提案してください。');
   return `<div class="fmLimit ev-issue">${esc(p.stageName)} · ${info} ${update}</div>`;
  }
  const state=EventTeams.verify(p,p.teams.flat());
  const active=EventTeams.isActive(m);
  const stageOptions=EventTeams.stages().map(row=>[row.id,row.stage+' · '+row.name]);
  const details=m.limits.map((a,i)=>a.length?`<span>${role(p,Math.floor(i/6))} #${i%6+1} · ${a.map(hull).join(' / ')}</span>`:'').join('');
  const status=state.valid?tr('预检通过','Checks passed','条件確認済み'):tr('检查限制','Check limits','条件を確認');
  const total=state.oil.total??'—';
  return `<section class="fmLimit"><div class="row wrap">
   ${select('fmStage',stageOptions,p.stage,tr('选择关卡','Stage','海域'))}
   ${active?'':`<b class="ev-issue">${tr('非开放期 · 仅供参考','Outside schedule','開催期間外')}</b>`}
   <b class="${state.valid?'ev-pass':'ev-issue'}">${status}</b>
   <span>${p.clear?tr('周回','Clearing','周回'):tr('普通','Regular','通常')} · ${ic('Fuel',14)} ${total}</span><small>${tr('限油 · 道中 / Boss / 潜艇','Caps · Mobs / Boss / Subs','上限 · 道中 / ボス / 潜水')} ${m.caps.map(x=>x||'—').join(' / ')}</small>${update}</div>
   <div class="fmClasses">${details}</div>${EventTeams.conditions(state)}</section>`;
 }
 function panel(p){
  const teams=lists(p),i=index(p);
  const rec=teams[i].some(Boolean)?`<button data-act="sortie" class="fmCats">${ic('Sparkles',15)}${tr('推荐指挥喵','Suggested cats','おすすめオフニャ')}${catLine(cats(p)[i])}${ic('ChevronRight',14)}</button>`:'';
  if(!p.teams)return rec;
  const alloc=Engine.allocateMany(all(p.slots,p));
  const map=root.CampaignView?.enabled(p);
  const one=map&&stage(p)?.fleets===1;
  const conflict=p.mode==='event'||map?'':FleetPrefs.check(teams.flat());
  const tabs=teams.map((team,k)=>{
   if(one&&k>0)return '';
   const issues=alloc.slice(6*k,6*k+6).flat().filter(a=>a.status==='missing').length;
   return `<button data-act="fm:team:${k}" aria-pressed="${i===k}">${k+1} · ${role(p,k)} <small>${team.filter(Boolean).length}/6</small>${issues?`<em>${L('missing')} ${issues}</em>`:''}</button>`;
  });
  if(map&&stage(p)?.submarines){
   tabs.push(`<button data-act="fm:subs">${ic('Waves',16)} ${tr('潜艇队','Submarines','潜水艦隊')} <small>${root.CampaignView.picks(p).length}/3</small></button>`);
  }
  return `<div class="fmNav"><div class="fmTeams">${tabs.join('')}</div>
   <div class="row wrap">${p.mode==='dual'&&!map?btn('fm:campaign','Flag',tr('主线开荒','Campaign','メイン攻略')):''}${btn('fm:overview','Layers',tr('全队总览','Overview','艦隊一覧'))}</div></div>
   ${map?root.CampaignView.saved(p):''}
   ${p.mode==='event'?eventInfo(p):''}${conflict?'<p class="ev-issue">'+esc(conflict)+'</p>':''}
   ${p.expBonus?'<div class="ev-training">'+EventTeams.expSummary(p,teams.flat())+'</div>':''}${rec}`;
 }
 function render(){
  const p=plan(),teams=lists(p),rows=cats(p);
  const report=CrossFleet.analyze(teams,{mode:p.mode==='siren'?'siren':'event',battle:p.battle,groupSlots:all(p.slots,p)});
  const copies=Engine.allocateMany(all(p.slots,p));
  const m=root.CampaignView?.stage(p);
  const cards=teams.map((team,k)=>{
   if(m?.fleets===1&&k>0)return '';
   const stats=report.teams[k];
   const alloc=copies.slice(k*6,k*6+6).flat();
   const statsLine=['warehouse','borrow','missing'].map(key=>`<span class="${key}">${L(key)} ${alloc.filter(x=>x.status===key).length}</span>`).join('');
   const icons=team.map(s=>s?`<span title="${esc(shipName(s))}">${img(def(s),false,looks(s))}</span>`:'<span>—</span>').join('');
   return `<article><div class="line"><b>${k+1} · ${role(p,k)}</b>${btn('fm:team:'+k,'Pencil',tr('编辑','Edit','編集'),'plain')}</div>
    <div class="fmStrip">${icons}</div>
    <div class="row wrap"><b>${ic('Fuel',15)} ${HarborFuel.fleet(team).base??'—'}</b>
    DPS ${stats.total==null?'—':Math.round(stats.total)} ${stats.buff||stats.barrage?`(+${Math.round(stats.buff+stats.barrage)})`:''}</div>
    <div class="row wrap">${statsLine}</div><div class="fmCats">${catLine(rows[k])}</div></article>`;
  }).join('');
  const conflict=FleetPrefs.check(teams.flat());
  return {head:esc(p.name),body:`<div class="fmBoard">${cards}</div>${m?.submarines?'<h3>'+tr('潜艇队','Submarines','潜水艦隊')+'</h3>'+root.CampaignView.subCards(p,false):''}
   <p class="muted">${tr('每战基础油耗。DPS 按中甲 Lv.125、60 秒估算，括号为跨队贡献。推荐猫需另行试算。','Oil per battle. DPS vs Lv.125 medium armor over 60 s. Cross-fleet gains in parentheses. Preview cats separately.','1戦の基礎燃料。中装甲Lv.125・60秒想定。括弧内は別艦隊の寄与。推奨オフニャは別途試算。')}</p>
   ${conflict?`<p class="ev-issue">${esc(conflict)}</p>`:''}${m?.fleets===1?'':CrossFleet.matrix(report,teams,p.team)}`,
   foot:btn('sortie','ListChecks',tr('指挥喵与潜艇','Cats & subs','オフニャ・潜水艦'))+btn('back','Check',L('close'),'primary')};
 }
 function action(x,y){
  const p=plan();
  if(x==='mode')return switchMode(y);
  if(x==='team'&&p.teams?.[+y]&&!(+y&&stage(p)?.fleets===1)){
   p.team=+y;bind(p);
   si=Math.max(0,slots().findIndex(Boolean));tab='edit';storePlans();closeAll();fleet();
  }
  if(x==='overview')push('overview',{sortieLists:stage(p)?.fleets===1?[p.slots]:lists(p)});
  if(x==='subs'&&root.CampaignView?.stage(p)?.submarines){
   push('eventTeams',{...root.CampaignView.metadata(p),editSubs:true});
  }
  if(x==='campaign'){
   const d=setup('dual',p);
   if(!stage(p))root.CampaignView.choose(d,'campaign',p.campaign||'normal');
   push('eventTeams',d);
  }
  if(x==='recommend'){
   if(!p.teams)return act('recommend');
   if(root.CampaignView?.enabled(p)&&!stage(p))return action('campaign');
   push(p.mode==='siren'?'siren':'eventTeams',setup(p.mode,p));
  }
 }
 function setStage(id){
  const p=plan();
  if(p.mode!=='event'||id===p.stage)return;
  const m=EventTeams.stages().find(row=>row.id===id);
  if(m){
   const stageName=m.stage+' · '+m.name;
   const name=p.stageName&&p.name.includes(p.stageName)?p.name.replace(p.stageName,()=>stageName).slice(0,48):p.name;
   replace({...p,name,stage:id,eventRegion:Profiles.region(),stageName,eventStart:m.start});
  }
  fleet();
 }
 function replace(p){
  if(!distinct(lists(p))||!Engine.valid(p.slots)){toast(L('invalid'));return false}
  historyStack.push(clone(plan()));
  if(historyStack.length>25)historyStack.shift();
  plans[pi]=p;storePlans();return true;
 }
 root.FleetMode={modeOf,lists,index,distinct,bind,serialize,normalize,exportPlan,withTeam,all,offset,copies,optimize,
  damage,allowed,marks,role,blank,saveBundle,navigation,options,panel,render,action,setStage,replace};
})(window);
