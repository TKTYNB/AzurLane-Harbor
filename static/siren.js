/* Operation Siren. Match each ship group once across all four fleets.
 * The position weights are planning preferences, not combat multipliers. */
(function(root){
 'use strict';
 const sets=['mix','guns','air','support'];
 const presets={
  support:['跨队支援','Fleet support','別艦隊支援'],
  mix:['均衡补位','Balanced reserve','混成支援'],
  guns:['炮击增援','Gunnery reserve','砲撃支援'],
  air:['航空增援','Carrier reserve','航空支援']
 };
 const roles={
  guns:['战列 / 战巡','BB / BC','戦艦・巡戦'],air:['航母 / 轻航','CV / CVL','空母・軽母'],
  heal:['回复','Healer','回復'],flex:['炮击或航空','Guns or air','砲撃・航空'],
  lead:['承伤','Tank','先頭防御'],cover:['防护 / 防空','Cover / AA','防御・対空'],
  gunSupport:['炮击辅助','Gun support','砲撃支援'],airSupport:['空袭辅助','Air support','航空支援'],strike:['输出','Damage','攻撃']
 };
 const fleets={
  support:{title:presets.support,icon:'LifeBuoy',mode:'balanced',
    roles:['flex','flex','flex','lead','cover','strike'],weights:[20,42,14,24],
    tip:['按前三队受益对象选择跨队支援舰。','Prioritize support for fleets 1–3.','第1～3艦隊への支援を優先。']},
  mob:{title:['道中续航','Sustained clearing','道中・回復'],icon:'Heart',mode:'mob',
    roles:['guns','heal','air','lead','cover','strike'],weights:[36,40,14,10],
    tip:['优先回复舰与承伤先锋，适合连续清杂。','Prioritize healing and a durable lead for repeated battles.','連戦に備え、回復艦と耐久に優れた前衛を優先。']},
  bb:{title:['战列爆发','BB burst','戦艦・集中砲撃'],icon:'Crosshair',mode:'boss',
    roles:['guns','guns','guns','lead','gunSupport','strike'],weights:[30,45,15,10],
    tip:['主力优先战列与战巡。按敌方装甲选主炮，注意炮击减伤。','Prioritize BBs and BCs. Match guns to armor and check for shelling resistance.','戦艦・巡戦を優先。装甲に合わせて主砲を調整し、砲撃耐性を確認。']},
  cv:{title:['航母攻坚','Carrier strike','空母・集中攻撃'],icon:'Waves',mode:'boss',
    roles:['air','air','air','lead','airSupport','strike'],weights:[30,40,15,15],
    tip:['集中空袭对付高耐久目标。核对敌方航空减伤与移动速度。','Focus airstrikes on durable targets. Check air resistance and movement.','高耐久の敵に航空攻撃を集中。航空耐性と移動速度を確認。']},
  mix:{title:['混合补位','Mixed reserve','混成・補完'],icon:'Layers',mode:'balanced',
    roles:['guns','air','flex','lead','cover','strike'],weights:[20,55,15,10],
    tip:['保留炮击和航空两种手段，补足强敌剩余血量。','Bring both guns and aircraft to finish weakened bosses.','砲撃と航空を組み合わせ、強敵の残り耐久を削る。']},
  guns:{title:['炮击补位','Extra gunnery','砲撃・追撃'],icon:'Target',mode:'boss',
    roles:['guns','guns','guns','lead','gunSupport','strike'],weights:[24,51,15,10],
    tip:['航空受限时用第二支炮队接力。对轻甲可另换高爆主炮。','Use a second gun line against air resistance. Consider HE against light armor.','航空耐性を持つ敵に第2の砲撃艦隊を投入。軽装甲には榴弾も検討。']},
  air:{title:['航空补位','Extra airstrikes','航空・追撃'],icon:'Compass',mode:'boss',
    roles:['air','air','air','lead','airSupport','strike'],weights:[24,46,15,15],
    tip:['敌方炮击减伤时以第二支航空队接力。对重甲核对鱼雷机命中。','Use a second carrier wave against shelling resistance. Check torpedo hits on heavy armor.','砲撃耐性を持つ敵に第2の空母艦隊を投入。重装甲には艦攻の命中も確認。']}
 };
 const armorNames={light:['轻甲','Light','軽装甲'],medium:['中甲','Medium','中装甲'],heavy:['重甲','Heavy','重装甲']};
 const title=()=>tr('大世界编队','Operation Siren','セイレーン作戦');
 const config=i=>['mob','bb','cv',sets[i]||'mix'].map(k=>fleets[k]);
 const clamp=n=>Math.min(1,Math.max(0,n));
 const sum=a=>a.reduce((s,x)=>s+x,0);
 function profile(s){
  const skills=(s.skills||[]).filter(x=>x.max_level>1&&Number.isFinite(x.level));
  const level=clamp((s.level||0)/125);
  const limit=Number.isFinite(s.breakout)?clamp(s.breakout/3):null;
  const training=skills.length?sum(skills.map(x=>clamp(x.level/x.max_level)))/skills.length:null;
  const tags=Engine.roles(s.group);
  const type=htype(s);
  const guns=[4,5].includes(type),heal=tags.includes('sustain');
  const air=[6,7].includes(type)&&!heal;
  // Air Raid Assistance applies to carriers. Plymouth boosts a gun flagship.
  const airRaid=+s.group===30186||(s.skills||[]).some(x=>[1081,14680].includes(+x.id));
  const fit={
   guns,air,heal,flex:guns||air,
   lead:[3,18].includes(type)||tags.includes('frontTank'),
   cover:tags.includes('protection')||tags.includes('aa'),
   gunSupport:tags.includes('bossSupport')&&!airRaid,
   airSupport:airRaid||(tags.includes('bossSupport')&&+s.group!==29905),
   strike:tags.includes('dps')||[1,2,20].includes(type)
  };
  return {s,fit,level,limit,training};
 }
 function rate(p,role,weights){
  const values=[+p.fit[role],p.level,p.limit,p.training];
  let weighted=0,totalWeight=0;
  values.forEach((value,i)=>{
   if(value===null)return;
   weighted+=value*weights[i];
   totalWeight+=weights[i];
  });
  return 100*weighted/totalWeight;
 }
 // Rectangular Hungarian algorithm. Rows are fleet positions, columns are
 // ship groups. Each cell keeps its best real instance for that position.
 function assign(matrix){
  const n=matrix.length,m=matrix[0].length;
  const u=Array(n+1).fill(0),v=Array(m+1).fill(0),taken=Array(m+1).fill(0);
  for(let i=1;i<=n;i++){
   taken[0]=i;
   const dist=Array(m+1).fill(Infinity),seen=Array(m+1).fill(false),via=Array(m+1).fill(0);
   let j=0;
   do{
    seen[j]=true;
    const r=taken[j];let next=0,delta=Infinity;
    for(let k=1;k<=m;k++){
     if(seen[k])continue;
     const gap=matrix[r-1][k-1]-u[r]-v[k];
     if(gap<dist[k]){dist[k]=gap;via[k]=j}
     if(dist[k]<delta){delta=dist[k];next=k}
    }
    for(let k=0;k<=m;k++){
     if(seen[k]){u[taken[k]]+=delta;v[k]-=delta}
     else dist[k]-=delta
    }
    j=next;
   }while(taken[j]);
   do{const k=via[j];taken[j]=taken[k];j=k}while(j);
  }
  const pick=Array(n);
  for(let j=1;j<=m;j++)if(taken[j])pick[taken[j]-1]=j-1;
  return pick;
 }
 function bestCandidate(group,main,role,weights){
  let top=null;
  for(const p of group){
   if(p.main!==main)continue;
   const score=rate(p,role,weights);
   // Keep the first instance in the group's sort order on a tie.
   if(!top||score>top.score)top={s:p.s,score,match:p.fit[role]};
  }
  return top;
 }
 const locked=()=>root.FleetPrefs?.locked?.()||[];
 const banned=group=>root.FleetPrefs?.excluded?.(group);
 function choose(cfg,options){
  const groups=new Map();
  const locks=new Map(locked().map(v=>[v.group,v.id]));
  for(const side of [0,3]){
   for(const s of Engine.pool(side)){
    if(!s.id||s.npc||s.activity_npc||banned(s.group))continue;
    if(locks.has(s.group)&&locks.get(s.group)!==s.id)continue;
    if(!groups.has(s.group))groups.set(s.group,[]);
    groups.get(s.group).push({...profile(s),main:side===0});
   }
  }
  const columns=[...groups.values()];
  const rarity=p=>def(p.s)?.rarity||0;
  columns.forEach(group=>group.sort((a,b)=>
   b.s.level-a.s.level||Number(!!b.s.modernized)-Number(!!a.s.modernized)||a.s.id-b.s.id
  ));
  columns.sort((a,b)=>
   rarity(b[0])-rarity(a[0])||b[0].s.level-a[0].s.level||a[0].s.group-b[0].s.group
  );
  const cells=cfg.flatMap(f=>f.roles.map((role,index)=>
   columns.map(group=>bestCandidate(group,index<3,role,f.weights))
  ));
  // Each row has a private fallback, so the solver never fills a position
  // with a wrong-side ship, a simulated copy or another fleet's member.
  const blocked=10000;
  const costs=cells.map((row,i)=>{
   const candidates=row.map(c=>c?100-c.score-(locks.has(c.s.group)?1000:0):blocked);
   const emptyCost=[0,3].includes(i%6)?400:200;
   const fallbacks=Array.from({length:24},(_,j)=>i!==j?blocked:emptyCost);
   return candidates.concat(fallbacks);
  });
  const solve=matrix=>assign(matrix).map((j,i)=>cells[i][j]||null);
  const initial=solve(costs);
  const held=(c)=>locks.has(c?.s.group);
  const tune=(picks,rows)=>Engine.tuneFactions(picks,rows.map((r,i)=>held(picks[i])?[]:r),.5);
  if(!root.CrossFleet)return tune(initial,cells);
  // Estimate marginal coverage against the first legal assignment. Only
  // move matched roles to other matches and never drop a reserved instance.
  const lists=cfg.map((_,k)=>initial.slice(k*6,k*6+6).map(c=>c?.s||null));
  const bonuses=new Map(),mode={mode:'siren',battle:options.battle};
  function contribution(c,i){
   const team=Math.floor(i/6),key=team+'-'+c.s.id;
   if(!bonuses.has(key)){
    const total=sum(lists.map((list,k)=>k===team?0:root.CrossFleet.score(c.s,i%6,list,mode)));
    const weight=team===3?options.supportWeight:.65;
    bonuses.set(key,Math.min(18,total*weight));
   }
   return bonuses.get(key);
  }
  const adjusted=cells.map((row,i)=>row.map(c=>{
   if(!c||initial[i]?.match&&!c.match)return null;
   const cross=contribution(c,i);
   return {...c,fitScore:c.score,score:c.score+cross};
  }));
  const weighted=costs.map((row,i)=>row.map((cost,j)=>{
   if(j>=columns.length)return cost;
   const c=adjusted[i][j];
   return c?cost-(c.score-c.fitScore):blocked;
  }));
  const picks=assign(weighted).map((j,i)=>adjusted[i][j]||null);
  return tune(picks,adjusted).map(c=>c?{...c,score:c.fitScore}:null);
 }
 function valid(flat,allocation){
  if(flat.length!==24||flat.some(x=>!x?.id))return false;
  if(new Set(flat.map(x=>x.group)).size!==24)return false;
  if(new Set(flat.map(x=>x.id)).size!==24)return false;
  for(let i=0;i<24;i+=6)if(!Engine.valid(flat.slice(i,i+6)))return false;
  return !allocation.flat().some(x=>x.status==='missing');
 }
 function build(preset=3,options={}){
  const cfg=config(preset),battle=options.battle||1;
  const supportWeight=preset===3?2:1;
  const cleanup=options.cleanup===true;
  if(cleanup)cfg[3]={...cfg[3],weights:[22,56,14,8]};
  const preference=cleanup?supportWeight*.45:supportWeight;
  const picks=options.manual?options.manual.map((s,i)=>{
   if(!s)return null;
   const f=cfg[Math.floor(i/6)],main=i%6<3;
   return bestCandidate([{...profile(s),main}],main,f.roles[i%6],f.weights);
  }):choose(cfg,{supportWeight:preference,battle});
  const flat=Engine.optimizeMany(picks.map(c=>Engine.make(c?.s)),cfg.map(f=>f.mode));
  const allocation=Engine.allocateMany(flat);
  const teams=cfg.map((f,i)=>{
   const offset=i*6,list=flat.slice(offset,offset+6),selected=picks.slice(offset,offset+6);
   const gear=allocation.slice(offset,offset+6);
   const dps={};
   for(const armor of Object.keys(armorNames)){
    const result=typeof Combat!=='undefined'&&Combat.estimate(list,{groupSlots:flat,offset,armor,enemyLevel:125});
    dps[armor]=result||{dps:null,count:0,total:0}
   }
   const filled=selected.filter(Boolean);
   return {f,list,selected,gear,dps,
    count:filled.length,fit:filled.filter(x=>x.match).length,
    transfers:gear.flat().filter(x=>x.status==='borrow').length,
    gaps:list.reduce((n,s,j)=>n+(s?gear[j].slice(0,5).filter(v=>v.status==='empty').length:0),0)};
  });
  const lists=teams.map(team=>team.list);
  const cross={};
  if(root.CrossFleet)for(const armor of Object.keys(armorNames)){
   cross[armor]=root.CrossFleet.analyze(lists,{mode:'siren',armor,battle});
  }
  const conflict=root.FleetPrefs?.check?.(flat)||'';
  return {teams,flat,allocation,cross,preference,conflict,valid:!conflict&&valid(flat,allocation)};
 }
 function start(){return {preset:root.CrossFleet?3:0,team:0,baseline:clone(slots()),cleanup:false,battle:1,editing:-1}}

 function member(t,j,index){
  const s=t.list[j],pick=t.selected[j],role=tr(...roles[t.f.roles[j]]);
  const position=[L('flag'),L('main'),L('main'),L('lead'),L('front'),L('front')][j];
  const label=`<span class="sr-slot">${position} · ${role}</span>`;
  const change=`<button class="sr-change" data-act="siren:edit:${index}">${tr('替换','Swap','交代')}</button>`;
  if(!s)return `<div class="sr-row sr-empty">${label}${tr('船坞缺少可选舰船','No eligible ship','対象の艦が不足しています')}${change}</div>`;
  const src=pick.s,matched=pick.match;
  const gear=t.gear[j].map((g,k)=>{
   const eq=item(s,k);
   if(!eq)return `<span class="sr-blank" title="${esc(L('empty'))}">—</span>`;
   const kind=k===5?'spweapons':'equips';
   const owner=g.from?byId.get(g.from):null;
   const status=L(g.status)+(g.status==='borrow'&&owner?' · '+shipName(owner)+' #'+owner.id:'');
   const hint=nm(eq)+' +'+g.level+' · '+status;
   return `<button type="button" data-act="eq:${kind}:${eq.id}" data-how="${kind}:${eq.id}" title="${esc(hint)}" aria-label="${esc(hint)}" class="sr-eq ${g.status}">${iconItem(eq,g.level)}</button>`;
  }).join('');
  const labelFit=matched?tr('适配','Match','適合'):tr('替补','Substitute','代替');
  return `<div class="sr-row">
    <button class="sr-unit" type="button" data-act="ship:${s.group}:${s.id}">
     <span class="sr-icon rank${def(s).rarity}">${img(def(s),false,!!src.modernized)}</span>
     <span>${label}<strong>${esc(shipName(s))}</strong><small>${esc(hull(htype(s)))} · Lv.${src.level}</small></span>
    </button>
    <div class="sr-rating ${matched?'':'sr-low'}"><b>${pick.score.toFixed(1)}</b><small>${labelFit}</small>${change}</div>
    <div class="sr-strip">${gear}</div>
   </div>`;
 }
 function replacements(v,index){
  const sameSide=(i,j)=>(i%6<3)===(j%6<3);
  const selected=v.teams.flatMap(t=>t.selected.map(c=>c?.s||null));
  const options=[];
  for(const [j,s] of selected.entries()){
   if(j===index||!s||!sameSide(index,j))continue;
   const where=tr(`第 ${Math.floor(j/6)+1} 队`,`Fleet ${Math.floor(j/6)+1}`,`第${Math.floor(j/6)+1}隊`);
   options.push([`swap-${j}`,`${where} · ${j%6+1} · ${shipName(s)}`]);
  }
  const used=new Set(selected.filter(Boolean).map(s=>s.group));
  const current=selected[index];
  if(!locked().some(s=>s.id===current?.id)){
   const spare=Engine.pool(index%6).filter(s=>!used.has(s.group)&&!banned(s.group)&&!s.npc&&!s.activity_npc);
   spare.sort((a,b)=>b.level-a.level||a.group-b.group);
   for(const s of spare)options.push([`dock-${s.id}`,`${shipName(s)} Lv.${s.level} · #${s.id}`]);
  }
  return options;
 }
 function editor(d,v){
  if(!(d.editing>=0))return '';
  const idx=d.editing,choices=replacements(v,idx);
  const label=v.flat[idx]?shipName(v.flat[idx]):L('empty');
  return `<div class="sr-edit"><label>${esc(label)} →
   <select data-sr-replace>${choices.map(([id,name])=>`<option value="${id}">${esc(name)}</option>`).join('')}</select></label>
   <button data-act="siren:replace:${idx}" ${choices.length?'':'disabled'}>${tr('换位 / 换舰并复评','Swap and reassess','交代・再評価')}</button>
   <button data-act="siren:edit:-1">${L('cancel')}</button>
   <small>${tr('换舰后会重新分配四队装备。选择其他队的舰船会交换位置。','All four loadouts are reassigned. Choosing a member of another fleet swaps positions.','4艦隊の装備を再配分。他隊の艦船を選ぶと位置を交換します。')}</small></div>`;
 }
 function replace(d,index){
  const v=d.current,key=dialog.querySelector('[data-sr-replace]')?.value;
  if(index!==d.editing||!replacements(v,index).some(([k])=>k===key))return;
  const [action,n]=key.split('-'),manual=v.teams.flatMap(team=>team.selected.map(c=>c?.s||null));
  if(action==='swap')[manual[index],manual[+n]]=[manual[+n],manual[index]];
  else manual[index]=byId.get(+n);
  const result=build(d.preset,{...d,manual});
  if(result.conflict){toast(result.conflict);return}
  d.current=result;d.editing=-1;
 }
 function report(d,v){
  if(!v.cross?.medium||!root.CrossFleet)return '';
  const headings=[tr('无支援','Base','支援なし'),tr('属性差分','Buff Δ','属性差'),tr('支援弹幕','Barrage','支援弾幕'),tr('合计','Total','合計')];
  const rows=Object.entries(armorNames).map(([armor,label])=>{
   const {base,buff,barrage,total}=v.cross[armor].teams[d.team];
   const values=[base,buff,barrage,total].map(n=>`<td>${Number.isFinite(n)?n.toFixed(1):'—'}</td>`).join('');
   return `<tr><th>${tr(...label)}</th>${values}</tr>`;
  });
  return `<section class="sr-cross"><b>${tr('60 秒接战 · DPS 差分','60s battle · DPS change','60秒戦 · DPS比較')}</b>
   <table class="cf-table"><thead><tr><th>Lv.125</th>${headings.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>
   <small>${tr('默认敌机动 50，防空 150。假设全弹接触，再算命中与暴击。仅估算已核定的属性和 9 种满级支援弹幕。其余弹幕、破甲与易伤未计。上方持续 DPS 不限时。','Enemy EVA 50, AA 150. Full contact before hit and crit rolls. Only verified stats and nine max-level barrages included. Other shots, armor breaks and vulnerability omitted. Above DPS is sustained.','敵回避50・対空150。全弾接触後に命中・会心を計算。確認済み属性と最大レベルの9種の弾幕のみ。その他の弾幕・装甲破壊・被ダメ上昇は未計算。上は時間無制限。')}</small>
   ${root.CrossFleet.matrix(v.cross.medium,v.teams.map(t=>t.list),d.team)}
   </section>`;
 }
 function setup(d,v){
  const rules=root.FleetPrefs?btn('prefs','Settings',tr('锁定与排除','Ship rules','固定・除外')):'';
  if(!root.CrossFleet)return rules;
  const battle=Array.from({length:6},(_,i)=>`<button data-act="siren:battle:${i+1}" aria-pressed="${d.battle===i+1}">${i+1}${i===5?'+':''}</button>`).join('');
  return `<div class="sr-navrow">${rules}${btn('crossFleet','BookOpen',tr('跨队技能图鉴','Cross-fleet skills','別艦隊支援図鑑'))}
   <button role="switch" aria-checked="${!!d.cleanup}" data-act="siren:cleanup">${tr('提高补刀权重','Prioritize finishing','追撃重視')} · ${d.cleanup?'ON':'OFF'}</button>
   <span>${tr('战斗序号','Battle no.','戦闘回数')}</span><div class="sr-battle">${battle}</div>
   </div><div class="sr-note">${tr('按所选战斗序号统一预演各队。切换序号、规则或预设将重新选舰。','Simulates this battle number for every fleet. Changes to the number, rules or preset rebuild the fleets.','各隊を指定戦闘回数で試算。回数・制約・プリセット変更時は再編成します。')}</div>`;
 }
 function render(d){
  const v=d.current??=build(d.preset,d),team=v.teams[d.team],f=team.f;
  const ships=v.flat.filter(Boolean).length,held=v.teams.reduce((n,t)=>n+t.transfers,0);
  const missing=v.teams.reduce((n,t)=>n+t.gaps,0);
  const nav=sets.map((k,i)=>`<button type="button" data-act="siren:preset:${i}" aria-pressed="${i===d.preset}">${tr(...presets[k])}</button>`).join('');
  const tabs=v.teams.map((t,i)=>`<button type="button" aria-pressed="${i===d.team}" data-act="siren:team:${i}"><span>${ic(t.f.icon,17)} ${i+1} · ${tr(...t.f.title)}</span><small>${t.count}/6　${tr('适配','Matches','適合')} ${t.fit}/6</small></button>`).join('');
  const warning=!v.valid?`<div class="sr-warn">${ic('TriangleAlert',16)}${ships<24?
   tr('未集齐 12 名主力与 12 名先锋。缺位留空，仅可预览。','Requires 12 distinct main and 12 distinct vanguard ships. Only preview is available.','主力12隻と前衛12隻が必要です。不足のためプレビューのみ。'):
   tr('编队或装备分配有冲突，无法保存。','Fleet or gear conflict. Saving is disabled.','編成または装備に重複があり、保存できません。')}</div>`:'';
  const w=f.weights;
  const weights=`${tr('定位','Role','役割')} ${w[0]}%　${tr('等级','Level','レベル')} ${w[1]}%　${tr('突破','Limit breaks','限界突破')} ${w[2]}%　${L('skills')} ${w[3]}%`;
  const side=(label,start)=>`<section><h3>${label}</h3>${[0,1,2].map(n=>member(team,start+n,d.team*6+start+n)).join('')}</section>`;
  const table=Object.keys(armorNames).map(k=>{
   const r=team.dps[k];
   return `<span>${tr(...armorNames[k])}<b>${Number.isFinite(r.dps)?Math.round(r.dps).toLocaleString():'—'}</b><small>${r.count}/${r.total}</small></span>`;
  }).join('');
  const body=`<div class="sr-board">
   <div class="sr-top"><div class="sr-nav">${nav}</div><div class="sr-count">${ic('Ship',16)} ${ships}/24　${L('borrow')} ${held}　${tr('普通装备空槽','Empty gear slots','通常装備の空き')} ${missing}</div></div>
   ${setup(d,v)}${warning}${v.conflict?`<p class="sr-warn">${esc(v.conflict)}</p>`:''}<div class="sr-tabs">${tabs}</div>
   <div class="sr-summary"><div><b>${tr(...f.title)}</b> · ${tr(...f.tip)}</div><small>${weights}</small></div>
   ${root.HarborFactions?.summary?.(team.list)||''}
   <div class="sr-members">${side(L('main'),0)}${side(L('front'),3)}</div>
   ${editor(d,v)}${root.Sortie?.reminder(v.teams.map(t=>t.list))||''}
   <div class="sr-dps"><b>${tr('本队估算 DPS','Fleet DPS estimate','艦隊推定 DPS')} · Lv.125</b>${table}</div>
   <div class="sr-note">${tr('分数为位置适配建议。橙线表示调拨装备。DPS 旁为已计算 / 已装武器槽，空槽未计入。','Scores indicate position fit. Orange marks transfers. DPS shows calculated / equipped weapon slots, excluding empty slots.','点数は配置の目安です。橙線は移動装備。DPS 横は計算対象 / 装備済みの兵装枠数です。')}</div>
   ${report(d,v)}
   <details class="sr-info"><summary>${tr('选舰依据与限制','Selection criteria and limits','選定基準と制約')}</summary>
    ${root.CrossFleet?`<p>${tr('支援分按初选队伍的触发条件及覆盖人数计算。前三队的支援权重各 0.65，第四队当前权重','Support is scored against initial recipients. Fleets 1–3 each use 0.65. Fleet 4 uses','初期対象で支援点を算出。第1～3隊の支援係数は各0.65、第4隊は')} ${v.preference.toFixed(2)}${tr('，单舰最多加 18 分。补刀开启时提高第四队等级权重。矩阵按最终队伍重算未加权支援分。',', capped at +18 per ship. Finishing raises fleet 4 level weight. Matrix shows final, unweighted support.','、1隻最大18点。追撃重視で第4隊のレベル比重を上げます。表は確定編成の係数適用前の点数です。')}</p>`:''}
    ${root.HarborFactions?.evaluate?`<p>${tr('初选后按阵营技能覆盖复核换舰和换位。每队最多加 5 分，不降低已匹配的定位。单舰分数仅显示位置适配。','After assignment, swaps consider faction coverage, worth up to 5 points per team. Matched roles are preserved. Individual scores show position fit only.','初期配分後、陣営スキルの対象に応じて入れ替えを検討します。各隊最大5点加算、適合済みの役割は維持。個別の点数は配置適合のみです。')}</p>`:''}
    <p>${tr('仅用实舰，每个舰船组至多一艘。所有位置一起分配，最大化总适配分。定位匹配取 1，替补取 0，等级按 125、突破按 3 归一化。技能取已知可升级技能的等级比例均值，缺项按其余权重重新计算。','Owned ships only, one per ship group. All positions are assigned together to maximize the combined score. A role match is 1 and a substitute 0. Level and limit breaks are divided by 125 and 3. Trainable skills use mean level progress. Missing terms are dropped and weights rescaled.','所持艦のみ、同一艦は各1隻。合計適合点が最大になるよう全枠を同時に配分。役割適合は1、代替は0。レベルは125、限界突破は3で割り、育成可能なスキルはレベル達成率の平均を使用。不明項目は除いて重みを再計算します。')}</p>
    <p>${tr('回复、防护与增伤等定位使用已有编队标签，覆盖有限。替补可能不具备相应技能。未模拟调速、适应性或敌方特殊减伤。装甲切换只用于估算，不会自动换装。','Healing, cover and support use a limited set of planner tags. Substitutes may lack the intended skill. No timing, adaptability or special boss resistance simulation. Armor previews do not change equipment.','回復・防御・支援は既存の編成タグで判定するため、代替艦が期待したスキルを持たない場合があります。発動タイミング、適応値、敵の特殊耐性は未計算。装甲比較で装備は変更されません。')}</p>
    <p>${tr('四队共用库存，保存为一套方案，可切换单队编辑。','All four fleets share inventory and stay together in one editable plan.','在庫を共有したまま4艦隊を一括保存し、切り替えて編集できます。')}</p>
    <div class="sr-links">${link('https://wiki.biligame.com/blhx/大世界组队思路略讲',tr('组队思路','Fleet roles','編成例')+' · CN')}${link('https://pasokau.com/seiren_teams_top',tr('编成示例','Examples','編成例')+' · JP')}</div>
   </details>
  </div>`;
  const compare=team.count?btn('siren:dps','ChartNoAxesCombined',tr('本队 DPS 对比','Compare DPS','DPS 比較')):'';
  const save=`<button type="button" class="primary" data-act="siren:save" ${v.valid?'':'disabled'}>${ic('Save')} ${tr('保存整套四队','Save four fleets together','4艦隊を一括保存')}</button>`;
  return {head:title(),body,foot:compare+save,after:null};
 }
 function save(d){
  const v=d.current;
  const conflict=v&&root.FleetPrefs?.check?.(v.flat);
  if(!v?.valid||conflict||!valid(v.flat,Engine.allocateMany(v.flat))){toast(conflict||L('invalid'));return}
  root.FleetMode.saveBundle('siren',v.teams.map(t=>t.list),d);
 }
 function act(d,x,y){
  if(!d?.current)return;
  if(x==='dps'){
   const t=d.current.teams[d.team];
   if(t.count)push('damage',{slots:clone(t.list),baseline:clone(d.baseline),groupSlots:clone(d.current.flat),offset:d.team*6});
   return;
  }
  if(x==='save'){save(d);return}
  if(x==='preset'&&sets[+y]){
   if(d.preset===+y)return;
   d.preset=+y;d.current=null;d.team=3;d.editing=-1
  }else if(x==='team'&&d.current.teams[+y]){d.team=+y;d.editing=-1}
  else if(x==='cleanup'){d.cleanup=!d.cleanup;d.current=null;d.editing=-1}
  else if(x==='battle'&&[1,2,3,4,5,6].includes(+y)){d.battle=+y;d.current=null;d.editing=-1}
  else if(x==='edit'&&Number.isInteger(+y)&&+y>=-1&&+y<24)d.editing=d.editing===+y?-1:+y;
  else if(x==='replace')replace(d,+y);
  else return;
  d.scroll=dialog.scrollTop;showModal();
  dialog.querySelector(`[data-act="siren:${x}:${y}"]`)?.focus({preventScroll:true});
 }
 root.Siren={config,start,build,render,act};
})(window);
