/* Local targets and snapshot-only research planning. No AzurPilot I/O here. */
(function(root){
 'use strict';
 const PRESET='Research.Research.PresetFilter';
 const UR={2:[14500,'457'],3:[23120,'234'],4:[39340,'tenrai'],5:[22280,'152'],
           6:[43160,'203'],7:[85600,'la9'],8:[44320,'305'],9:[49080,'ta152']};
 const weights={
   balanced:{dev:100,fate:35,gear:100,coin:15},
   ships:{dev:300,fate:85,gear:25,coin:15},
   gear:{dev:20,fate:5,gear:300,coin:15},
   finish:{dev:100,fate:35,gear:100,coin:15}
 };
 const strategies=()=>({
   balanced:tr('智能均衡','Balanced','バランス'),
   ships:tr('科研船优先','Ships first','開発艦優先'),
   gear:tr('装备优先','Gear first','装備優先'),
   finish:tr('毕业补全','Near completion','完成間近'),
   custom:tr('自定义','Custom weights','重みを指定')
 });
 const kinds=()=>({
   ships:tr('强化蓝图','Ship blueprints','強化ユニット'),
   gear:tr('彩装图纸','UR gear designs','虹装備設計図'),
   mixed:tr('蓝图与彩装','Ships & UR gear','強化・虹装備'),
   general:tr('一般装备图纸','Other gear designs','その他の設計図')
 });
 const integer=(n,max=9999999)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
 const ids=o=>Object.keys(o).map(Number);
 function direction(g,finish){
   const ships=g.shipScore,ur=g.urScore,other=g.otherScore;
   if(!g.score)return '';
   if(other>Math.max(ships,ur))return 'general';
   if(finish)return ships>=ur?'ships':'gear';
   if(ships>=2*ur)return 'ships';
   if(ur>=2*ships)return 'gear';
   return 'mixed';
 }
 function preferences(raw){
   const p=raw||{},manual={},custom={};
   for(const [key,qty] of Object.entries(p.manual||{})){
     if(integer(+key)&&+key&&integer(qty,99)&&qty)manual[+key]=qty;
   }
   for(const [key,value] of Object.entries(weights.balanced)){
     const n=p.custom?.[key];
     custom[key]=integer(n,key==='coin'?100:500)?n:value;
   }
   return {strategy:[...Object.keys(weights),'custom'].includes(p.strategy)?p.strategy:'balanced',
     usePlans:p.usePlans!==false,firstUR:p.firstUR!==false,includeFate:p.includeFate!==false,
     series:integer(p.series,99)?p.series:0,group:integer(p.group)?p.group:0,custom,manual};
 }
 function read(){
   try{return preferences(JSON.parse(localStorage[Profiles.key('harborResearchPlan')]||'{}'))}
   catch{return preferences()}
 }
 function snapshot(){
   return {research,dock,ware,stock,extra,cat,plans,recipes:gearLabData?.blueprints};
 }
 function planDemand(sources,base){
   const demand={};
   for(const plan of sources){
     const counts=new Map();
     const teams=root.FleetMode?.lists(plan)||[plan.slots];
     for(const team of teams)for(const ship of team||[]){
       for(const raw of ship?.gear||[]){
         const id=base?.[raw]||raw;
         if(integer(id)&&id)counts.set(id,(counts.get(id)||0)+1);
       }
     }
     for(const [id,count] of counts){
       if(count>(demand[id]?.count||0))demand[id]={count,name:plan.name};
     }
   }
   return demand;
 }
 function gearRows(data,p){
   const {cat,extra,stock,recipes}=data;
   const plans=p.usePlans?planDemand(data.plans||[],cat.equip_base):{};
   const items=new Map(extra.items.map(x=>[x.id,x.count]));
   const rows=[];
   for(const id of ids(recipes)){
     const {series,item,count,coins}=recipes[id];
     if(!series?.length||!integer(count)||!count||!integer(item)||!item)continue;
     const first=p.firstUR&&series.some(n=>UR[n]?.[0]===id);
     const plan=plans[id],manual=p.manual[id]||0;
     const target=Math.max(manual,plan?.count||0,Number(first));
     const owned=stock.equips[id]?.total||0,prints=items.get(item)||0;
     const missing=Math.max(0,target-owned);
     const need=Math.max(0,missing*count-prints);
     const ready=Math.min(missing,Math.floor(prints/count));
     rows.push({id,series,item,count,coins,target,plan,manual,first,owned,prints,missing,need,ready});
   }
   return rows;
 }
 function groupRows(ships,gear,p){
   const w=weights[p.strategy]||p.custom;
   const finish=p.strategy==='finish',groups=new Map();
   for(const s of ships){
     if(!groups.has(s.series))groups.set(s.series,{series:s.series,dev:0,fate:0,coin:0,
       prints:0,shipScore:0,gearScore:0,urScore:0,otherScore:0,ships:[],gear:[]});
     if(p.group&&p.group!==s.group)continue;
     const g=groups.get(s.series);
     const dev=s.gap_dev,fate=p.includeFate?s.gap_fate:0;
     const coin=s.coin_enabled?(dev+fate):0;
     const discount=s.coin_enabled?w.coin/100:1;
     // In completion mode rank the nearest positive milestone, never a completed one.
     const close=dev?w.dev/(1+dev/50):fate?w.fate/(1+fate/50):0;
     const score=discount*(finish?close:(dev*w.dev+fate*w.fate)/100);
     g.ships.push({s,dev,fate,coin,score});
     g.shipScore=finish?Math.max(g.shipScore,score):g.shipScore+score;
     g.dev+=dev;g.fate+=fate;g.coin+=coin;
   }
   for(const e of gear){
     if(!e.target)continue;
     for(const series of e.series){
       const g=groups.get(series);
       if(!g)continue;
       if(!e.need)continue;
       const copies=e.need/e.count;
       const bonus=e.manual||e.plan?2:1;
       const score=w.gear*(finish?1/(1+copies*2):copies*bonus)/e.series.length;
       g.gearScore=finish?Math.max(g.gearScore,score):g.gearScore+score;
       g.gear.push({...e,score});
       if(UR[series]?.[0]===e.id)g.urScore=score;
       else g.otherScore=finish?Math.max(g.otherScore,score):g.otherScore+score;
       g.prints+=e.need;
     }
   }
   const rankings=[];
   for(const g of groups.values()){
     if(p.series&&p.series!==g.series)continue;
     g.score=finish?Math.max(g.shipScore,g.gearScore):g.shipScore+g.gearScore;
     g.kind=direction(g,finish);
     const suffix=UR[g.series]?.[1];
     if(g.kind==='ships')g.preset=`series_${g.series}_blueprint_only`;
     if(g.kind==='gear')g.preset=`series_${g.series}_${suffix}_only`;
     if(g.kind==='mixed')g.preset=`series_${g.series}_blueprint_${suffix}`;
     rankings.push(g);
   }
   return rankings.sort((a,b)=>b.score-a.score||b.series-a.series);
 }
 function analyze(data,raw){
   const p=preferences(raw);
   const {dock,ware,research:r,extra,cat,stock,recipes}=data;
   const fresh=x=>x?.capture_end_local===dock?.capture_end_local&&(!x?.region||!dock?.region||x.region===dock.region);
   if(!dock?.capture_end_local||!fresh(r)||!r?.available||!r.ships?.length||
      !r.ships.every(s=>integer(s.series,99)&&s.series&&integer(s.gap_dev)&&integer(s.gap_fate)))return {error:'sync'};
   const equipment=fresh(ware)&&fresh(extra)&&Array.isArray(extra?.items)&&!!stock?.equips&&!!cat?.equips&&!!recipes;
   const gear=equipment?gearRows(data,p):[],ships=r.ships;
   const incomplete=(!gear.length&&(p.usePlans||p.firstUR))||ids(p.manual).some(id=>!gear.some(e=>e.id===id));
   const unknown=!!p.group&&!ships.some(s=>s.group===p.group)||!!p.series&&!ships.some(s=>s.series===p.series);
   const rankings=groupRows(ships,gear,p);
   const best=rankings.find(g=>g.score>0);
   const error=unknown?'target':incomplete?'gear':'';
   return {p,ships,gear,rankings,best:error?undefined:best,error,gold:fresh(extra)?extra.player?.gold:null};
 }
 function propose(result,inst){
   const {best,error}=result;
   if(error)return {reason:error};
   if(!best)return {reason:'done'};
   if(!best.preset)return {reason:'general'};
   if(!inst)return {reason:'offline'};
   const current=inst.values?.[PRESET],supported=inst.options?.[PRESET];
   if(current==='custom')return {reason:'custom'};
   if(!Array.isArray(supported)||!supported.includes(current)||!supported.includes(best.preset))return {reason:'unsupported'};
   if(current===best.preset)return {reason:'match'};
   return {draft:{[PRESET]:best.preset}};
 }

 const title=()=>tr('智能科研规划','Research planner','研究プラン');
 const label=id=>nm(cat.equips[id])==='?'?'#'+id:nm(cat.equips[id]);
 const shipLabel=s=>nm(cat.ships[s.group])==='?'?'#'+s.group:nm(cat.ships[s.group]);
 function note(reason){
   const text={
     sync:['缺少同次同步的科研记录，请重新同步。','Sync the account to refresh research data.','研究データを再同期してください。'],
     target:['所选舰船或期数已失效，请重选。','Select an available ship or series.','対象艦または期を選び直してください。'],
     gear:['缺少对应的库存或科研配方，请同步并更新图鉴，或关闭装备目标。','Refresh inventory and recipes, or turn off gear targets.','所持品と図鑑を更新するか、装備目標を解除してください。'],
     done:['当前目标没有计分缺口，请检查库存、目标和权重。','No weighted gaps. Check stock, goals and weights.','加点対象の不足なし。所持数・目標・重みをご確認ください。'],
     offline:['未核对本机预设。','Local presets are unverified.','ローカルの設定は未確認です。'],
     general:['该期普通图纸可在研究室获得，未验证专用预设。请手动选择项目。','This series drops non-UR designs. No verified preset targets them. Select projects manually.','通常設計図は当期の研究で入手可能。対応プリセット未確認のため手動で選択してください。'],
     custom:['本实例使用自定义过滤器，保留原配置。','This instance uses a custom filter. It will be preserved.','独自フィルターを使用中のため現状を維持します。'],
     unsupported:['该实例没有可写的对应预设，请手动核对。','No matching writable preset on this instance.','該当する書き込み可能な設定がありません。'],
     match:['当前预设已匹配。','Preset already matches.','すでに一致しています。']
   };
   return text[reason]?tr(...text[reason]):'';
 }
 function headline(best){
   return `S${best.series} · ${kinds()[best.kind]}`;
 }
 function reasonLine(g){
   const top=g.ships.filter(x=>x.score>0).sort((a,b)=>b.score-a.score)[0];
   const ur=UR[g.series]?.[0];
   const target=g.gear.filter(e=>g.kind==='general'?e.id!==ur:e.id===ur).sort((a,b)=>b.score-a.score)[0];
   const parts=[];
   if(top&&g.kind!=='gear'&&g.kind!=='general'){
     const row=top.dev?tr('满强化差','to Dev 30','強化30まで残り'):tr('天运差','to Fate max','竜骨完了まで残り');
     parts.push(`${shipLabel(top.s)} · ${row} ${top.dev||top.fate}`);
   }
   if(target&&g.kind!=='ships')parts.push(`${label(target.id)} · ${tr('还差图纸','designs short','設計図不足')} ${target.need}`);
   return parts.join('　/　');
 }
 function proposal(inst){
   const result=analyze(snapshot(),read()),offer=propose(result,inst);
   if(!offer.draft)return {message:note(offer.reason)};
   const {p,best}=result;
   return {...offer,message:`${strategies()[p.strategy]}　${headline(best)}　${reasonLine(best)}`};
 }
 function summary(){
   const {best,error}=analyze(snapshot(),read());
   if(error==='sync')return '';
   const text=best?headline(best):tr('检查目标','Review goals','目標を確認');
   return `<div class="rp-home" data-rp-home><span>${title()} · ${esc(text)}</span>${btn('pilot:research','Link','AzurPilot')}</div>`;
 }
 function pick(key,text,options,current){
   return `<label>${text}<select data-rp="${key}">${options.map(([value,name])=>
     `<option value="${value}" ${value===current?'selected':''}>${esc(name)}</option>`).join('')}</select></label>`;
 }
 function toggle(p,key,text){
   return `<label><input type="checkbox" data-rp="${key}" ${p[key]?'checked':''}>${text}</label>`;
 }
 function number(key,value,max,name){
   return `<input type="number" min="0" max="${max}" step="1" aria-label="${esc(name)}" data-rp="${key}" value="${value}">`;
 }
 function settings({p,ships}){
   const checkboxes=toggle(p,'includeFate',tr('含已开放天运','Include unlocked Fate','実装済の竜骨を含む'))+
     toggle(p,'usePlans',tr('读入本地配装方案','Use saved loadouts','保存編成を反映'))+
     toggle(p,'firstUR',tr('每期首件彩装','First UR per series','各期の虹装備を1個'));
   const weightNames={dev:tr('满强化','Dev 30','強化30'),fate:tr('天运','Fate','竜骨'),
     gear:tr('装备','Gear','装備'),coin:tr('物资强化保留权重 %','Coin weight retained %','資金強化の重み %')};
   const w=weights[p.strategy]||p.custom;
   const custom=Object.entries(weightNames).map(([id,name])=>
     `<label>${name} ${p.strategy==='custom'?number('w-'+id,w[id],id==='coin'?100:500,name):`<b>${w[id]}</b>`}</label>`).join('');
   const series=[...new Set(ships.map(s=>s.series))].sort((a,b)=>b-a).map(n=>[n,'S'+n]);
   const options=ships.map(s=>[s.group,`S${s.series} · ${shipLabel(s)}`]);
   return `<div class="rp-controls">
     ${pick('strategy',tr('策略','Strategy','方針'),Object.entries(strategies()),p.strategy)}
     ${pick('series',tr('限定期数','Series','対象期'),[[0,tr('全部','All','全期')],...series],p.series)}
     ${pick('group',tr('指定科研船','Ship target','目標艦'),[[0,tr('全体','All ships','全艦')],...options],p.group)}
     </div><div class="rp-checks">${checkboxes}</div><div class="rp-weights">${custom}</div>`;
 }
 function table(head,body){
   return `<div class="rp-scroll"><table><thead><tr>${head.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${body.join('')}</tbody></table></div>`;
 }
 function rankingsView({rankings,p}){
   const heads=[tr('期数','Series','期'),tr('强化差','Dev gap','強化不足'),tr('天运差','Fate gap','竜骨不足'),
     tr('可用物资','Coin-eligible','資金可'),tr('图纸差','Design gap','設計図不足'),tr('优先分','Priority','優先度')];
   const lines=rankings.map(g=>`<tr><th>S${g.series}</th><td>${g.dev}</td><td>${p.includeFate?g.fate:'—'}</td><td>${g.coin}</td><td>${g.prints}</td><td>${Number(g.score.toPrecision(3))}</td></tr>`);
   const rule=p.strategy==='finish'?
     tr('各期只取最接近完成的加权目标。先算满强化，满后再算天运。','Each series uses its closest weighted milestone. Dev 30 precedes Fate.','各期で重み付きの完成間近な目標を1件採用。強化30の後に竜骨を評価。'):
     tr('每差 100 张蓝图或 1 件装备计一份权重。方案与自定装备加倍，多期图纸均摊。','One weight per 100 ship prints or one gear copy. Planned and manual gear counts twice. Shared designs split across series.','ユニット100枚または装備1個に対する重み。編成・指定装備は2倍、複数期の設計図は均等配分。');
   const coin=tr('可用物资列是可用物资补的蓝图数，按保留比例计分。分数不预测掉率。','Coin-eligible shows prints replaceable with coins. They keep a fraction of their weight. Scores do not predict drops.','資金可は資金で補える枚数。指定比率で減点します。優先度はドロップ率ではありません。');
   return `<details data-rp-section="rank"><summary>${tr('各期缺口与权重','Series gaps & weights','期別不足と重み')}</summary>${table(heads,lines)}<p>${rule} ${coin}</p></details>`;
 }
 function shipView({rankings,p,gold}){
   const heads=[tr('科研船','Ship','開発艦'),tr('专属库存','Prints','所持'),tr('强化差','Dev gap','強化不足'),
     tr('天运差','Fate gap','竜骨不足'),tr('物资原价估算','Full coin cost','資金定価目安')];
   const lines=rankings.flatMap(g=>g.ships.map(({s,dev,fate,coin})=>{
     const cost=s.coin_enabled&&s.coin_price?formatNum(coin*s.coin_price):'—';
     return `<tr><th>S${s.series} · ${esc(shipLabel(s))}</th><td>${formatNum(s.stock)}</td><td>${dev}</td><td>${p.includeFate&&s.max_level>30?fate:'—'}</td><td>${cost}</td></tr>`;
   }));
   return `<details data-rp-section="ships"><summary>${tr('专属蓝图与物资','Ship prints & coins','専用ユニット・資金')} · ${tr('持有物资','Coins','所持資金')} ${formatNum(gold)}</summary>
     ${table(heads,lines)}<p>${tr('专属库存先抵强化，再抵天运。物资按剩余缺口乘单价，未抵每日折扣、通用蓝图或待领取奖励。','Stock covers development first, then Fate. Coin estimates exclude discounts, universal prints and unclaimed rewards.','所持分は強化優先、残りは竜骨に充当。割引・汎用ユニット・未受取報酬は除外。')}</p></details>`;
 }

 function gearView({gear,p}){
   const visible=gear.filter(e=>!p.series||e.series.includes(p.series))
     .sort((a,b)=>b.target-a.target||b.need-a.need||b.series.at(-1)-a.series.at(-1));
   const heads=[tr('科研装备','Research gear','研究装備'),tr('自定总数','Set total','指定総数'),tr('目标','Goal','目標'),
     tr('成品','Owned','所持'),tr('图纸 / 每件','Designs / copy','所持図 / 必要数'),tr('可造','Craftable','作成可'),tr('还差图纸','Design gap','不足図')];
   const rows=visible.map(e=>{
     const name=label(e.id);
     const source=['S'+e.series.join('/'),e.plan?`${e.plan.name} ×${e.plan.count}`:'',e.first?tr('首件','First','初回'):''].filter(Boolean).join(' · ');
     const cost=e.ready&&e.coins?`<small>${formatNum(e.ready*e.coins)} ${tr('物资','coins','資金')}</small>`:'';
     return `<tr><th>${esc(name)}<small>${esc(source)}</small></th><td>${number('gear-'+e.id,e.manual,99,name)}</td>
       <td>${e.target}</td><td>${e.owned}</td><td>${e.prints} / ${e.count}</td><td>${e.ready}${cost}</td><td>${e.need}</td></tr>`;
   });
   const count=visible.filter(e=>e.need>0).length;
   const tips=tr('仅列研究室产出的设计图。每套方案（含理论）内各队合计，跨方案取最大，再与自定总数、首件目标取最大。自定填 0 取消。成品含已穿戴，图纸够造的部分不再计缺口。','Lab designs only. Add all fleets per saved plan, including theory builds. Use the maximum across plans, manual totals and first copies. Set 0 to clear. Owned includes equipped copies. Craftable copies reduce demand.','研究室の設計図のみ。理論編成を含めプラン内の各艦隊を合算し、プラン間・指定数・初回の最大数を採用。0で指定解除。装備中と作成可能分を控除。');
   return `<details data-rp-section="gear"><summary>${tr('装备目标与图纸','Gear goals & designs','装備目標と設計図')} · ${tr('缺图纸','Short','不足')} ${count} / ${visible.length}</summary>
     <p>${tips}</p>${table(heads,rows)}</details>`;
 }
 function content(inst,modal){
   const result=analyze(snapshot(),read());
   const {best,error}=result;
   if(error==='sync')return `<p>${note(error)}</p>`;
   const {reason,draft}=propose(result,inst);
   const about=tr('预设只影响研究室的选项顺序，不能指定单舰或保证掉落。','Presets prioritize projects. They cannot target a single ship or guarantee drops.','研究候補の優先順です。個艦指定・入手保証はありません。');
   const apply=tr('核对预设并写入','Review preset change','変更内容を確認');
   const action=modal?(draft?btn('ap:smart','ArrowRight',apply,'primary'):''):btn('pilot:research','Link','AzurPilot');
   let status=note(reason);
   if(modal&&inst){
     status+=' '+tr('只调整预设，保留任务开关和资源设置。','Only the preset changes. Task and resource settings stay as configured.','プリセットのみ変更。実行・資源設定は維持。');
     if(inst.values?.['Research.Scheduler.Enable']===false)status+=' '+tr('当前科研任务已关闭。','Research task is off.','研究タスクはオフです。');
   }
   const reset=error?`<button type="button" data-rp-reset>${tr('重置规划目标','Reset goals','目標をリセット')}</button>`:'';
   const target=result.ships.find(s=>s.group===result.p.group);
   let pin='';
   if(!modal&&target){
     const pending=target.state!=='built'&&root.Research?.expTasks(target).some(t=>!['ready','claimed'].includes(t.status));
     pin=pending?`<button type="button" data-r="exp-pin:${target.group}">${tr('将指定科研船用于配队经验目标','Use selected ship as fleet EXP goal','指定艦を経験値目標にする')}</button>`:
       `<p>${tr('指定舰无待完成的经验任务。','No pending EXP task for this ship.','この艦に未達成の経験値任務はありません。')}</p>`;
   }
   return `<div class="rp-title"><h3>${title()}</h3>${action}</div>
     <div class="rp-advice">${best?`<strong>${esc(headline(best))}</strong> · ${esc(reasonLine(best))}`:''}
     <p>${esc(status)} ${about}</p>${reset}</div>
     ${settings(result)}${pin}${rankingsView(result)}${shipView(result)}${gearView(result)}`;
 }
 function panel(inst,modal=false){
   return `<div class="rp-panel" data-rp-panel>${content(inst,modal)}</div>`;
 }
 function repaint(node){
   const expanded=new Map();
   for(const el of node.querySelectorAll('details[open]')){
     const area=el.querySelector('.rp-scroll');
     expanded.set(el.dataset.rpSection,[area?.scrollTop,area?.scrollLeft]);
   }
   node.innerHTML=content(node.rpInstance,!!node.rpModal);
   for(const el of node.querySelectorAll('details')){
     const scroll=expanded.get(el.dataset.rpSection);
     if(!scroll)continue;
     el.open=true;
     const area=el.querySelector('.rp-scroll');
     area.scrollTop=scroll[0];area.scrollLeft=scroll[1];
   }
 }
 function save(p){
   try{localStorage[Profiles.key('harborResearchPlan')]=JSON.stringify(preferences(p))}
   catch{toast(tr('无法保存本地科研目标','Could not save local goals','研究目標を保存できません'))}
   for(const panel of document.querySelectorAll('[data-rp-panel]'))repaint(panel);
   for(const home of document.querySelectorAll('[data-rp-home]'))home.outerHTML=summary();
 }
 function update(node){
   const key=node.dataset.rp;
   if(!key)return;
   const p=read();
   if(node.type==='checkbox')p[key]=node.checked;
   else if(key==='strategy')p.strategy=node.value;
   else if(key==='series'){p.series=+node.value;p.group=0}
   else if(key==='group'){
     p.group=+node.value;
     if(p.group)p.series=research.ships.find(s=>s.group===p.group)?.series||0;
   }else{
     const [kind,id]=key.split('-');
     const n=Math.max(0,Math.min(+node.max,Math.trunc(+node.value)||0));
     if(kind==='gear')p.manual[id]=n;
     if(kind==='w')p.custom[id]=n;
   }
   save(p);
 }
 function bind(container,inst,modal=false){
   const panel=container.querySelector('[data-rp-panel]');
   if(!panel)return;
   panel.rpInstance=inst;panel.rpModal=modal;
   panel.onchange=e=>update(e.target);
   panel.onclick=e=>{if(e.target.closest('[data-rp-reset]'))save({})};
 }
 root.ResearchPlan={summary,panel,bind,proposal,analyze,propose};
})(window);
