/* Read-only scenario planner. Changes stay on this modal, never in a fleet. */
(function(root){
 'use strict';
 const skies={
  free:['无空域争夺','Uncontested','制空権争いなし'],secure:['制空权确保','Supremacy','制空権確保'],
  advantage:['制空优势','Superiority','航空優勢'],parity:['势均力敌','Parity','航空均衡'],
  disadvantage:['制空劣势','Disadvantage','航空劣勢'],lost:['制空权丧失','Lost','制空権喪失']
 };
 const num=v=>Number.isFinite(v)?Math.round(v).toLocaleString('en-US'):'—';
 const pct=v=>Number.isFinite(v)?(100*v).toFixed(1)+'%':'—';
 const signed=n=>(n>0?'+':'')+n+'%';
 const enemyURL=d=>'enemies/'+d.stage.id;
 const current=d=>modalStack.at(-1)===d;
 function airSummary(stage,state,source){
  const submarines=EventTeams.airSupport(source,state.flat);
  const e=CampaignRun.conditions(stage,{...state,submarines},{steps:4});
  return `<div class="cpAir">${airReport(e,state.teams.length)}</div>`;
 }
 function airReport(e,teamCount){
  const details=e.fleets.map((f,i)=>{
   const name=i<teamCount?tr('第 '+(i+1)+' 队','Fleet '+(i+1),'第'+(i+1)+'艦隊'):tr('潜艇','Subs','潜水艦');
   return name+' '+num(f.power)+' ('+tr('防空 ','AA ','対空 ')+num(f.aa)+')';
  });
  const next=e.next?tr('距','To ','次の')+tr(...skies[e.next.status])+tr(' 还差 ',' +',' まであと ')+num(e.next.gap):'';
  const missing=e.fleets.some(f=>f.incomplete);
  return `<b>${tr('编队制空','Fleet air control','編成制空値')} · ${tr(...skies[e.estimate])} ${e.ours} / ${e.theirs}</b>
   <span>${details.join(' + ')} · ${tr('防空合计','Total AA','対空合計')} ${num(e.aa)}</span>
   ${next?`<span>${next}</span>`:''}
   ${missing?`<span class="crWarn">${tr('缺装或面板不完整','Missing gear or stats','装備・能力不足')}</span>`:''}`;
 }
 async function open(source){
  const stage=CampaignView.stage(source);
  if(!stage)return;
  const flat=source.current?.flat||source.teams.flat();
  const state=EventTeams.verify(source,flat);
  state.submarines=EventTeams.airSupport(source,flat);
  const d={stage,state,groupSlots:CampaignView.withSubs(source,flat),record:null,
    enemyIndex:0,defender:3,defenderArmor:'auto',phase:0,selected:0,autoPhase:1,
    contact:40,arcing:100,sky:'auto',passes:0,bonusLevel:0,incident:'none',steps:4,raid:6,
    resupply:0,startAmmo:stage.ammo||5,mobSeconds:120,bossSeconds:120,
    trials:1000,seed:42,loss:15,effective:90,torpedoLow:35,torpedoHigh:50,front:50,middle:20,rear:30,
    exposeStart:15,exposure:stage.chapter===14?10:0};
  try{d.record=await api(enemyURL(d))}catch{d.record=null}
  if(source.view?current(source):!modalStack.length)push('campaignRun',d);
 }
 function select(d,key,label,options){
  return `<label>${label}<select data-run="${key}">${options.map(([value,text])=>
   `<option value="${esc(value)}" ${String(d[key])===String(value)?'selected':''}>${esc(text)}</option>`).join('')}</select></label>`;
 }
 function input(d,key,label,min,max){
  return `<label>${label}<input type="number" data-run="${key}" min="${min}" max="${max}" value="${d[key]}"></label>`;
 }
 const title=row=>row.extra?tr('伏击','Ambush','待ち伏せ'):(row.boss?'Boss ':tr('道中 ','Mob ','道中 '))+row.ordinal;
 function settings(d,run){
  const {stage:m}=d,e=run.environment;
  const risk=m.risk;
  const exp=Array.from({length:(risk?.max||0)+1},(_,n)=>{
   const left=risk?.max-n;
   return [n,n===0?tr('红海 · 开荒','Red · first clear','危険 · 初攻略'):
    !left?tr('安全海域','Safe','安全海域'):tr('危险等级 ','Threat ','危険度 ')+left];
  });
  const mobs=run.mobs.map(g=>[g[0].expedition,g[0].expeditionName+' · '+g[0].expedition]);
  const options=n=>n.map(t=>[t,t+' s']);
  const supplies=run.rows.map(r=>[r.index+1,title(r)+' · '+(r.side+1)]);
  return `<div class="crControls">
   ${select(d,'passes',tr('海域危险度','Threat','危険度'),exp)}
   <div class="crSky">${d.sky==='auto'?tr('按编队判断','From fleet','編成から自動判定'):tr('手动对照','Manual test','手動比較')}<b>${tr(...skies[e.status])}</b></div>
   ${select(d,'mobSeconds',tr('道中时限','Mob limit','道中制限'),options([30,60,90,120,180]))}
   ${select(d,'bossSeconds',tr('Boss 时限','Boss limit','ボス制限'),options([60,90,120,180]))}
   ${mobs.length?select(d,'expedition',tr('道中样本','Mob sample','道中サンプル'),[[0,tr('总耐久中位组','Median total HP','耐久中央値')],...mobs]):''}
   ${select(d,'resupply',tr('战前补给 +3','Resupply +3','戦闘前補給 +3'),[[0,tr('不补给','None','なし')],...supplies])}
   ${select(d,'incident',tr('索敌情景','Recon scenario','索敵シナリオ'),[
    ['none',tr('无额外遭遇','No encounter','追加なし')],['ambush',tr('加一战伏击','One ambush','待ち伏せ1戦追加')],['raid',tr('首战前空袭','Pre-battle raid','初戦前の空襲')]])}
   <button type="button" data-cr-load ${d.loading?'disabled':''}>${d.loading?tr('更新中…','Updating…','更新中…'):mobs.length?tr('更新本关敌方资料','Refresh enemies','敵情報を更新'):tr('载入本关敌方资料','Fetch enemies','敵情報を取得')}</button></div>
   <div class="crState">${airReport(e,d.state.teams.length)}
    <span>${tr('海域减伤','Map mitigation','海域軽減')} <b>${e.mitigation}%</b> · ${tr('敌方有效等级','Enemy level','敵有効レベル')} ${d.bonusLevel-e.safe>=0?'+':''}${d.bonusLevel-e.safe}</span>
    <span>${tr('航空输出 / 承伤','Air dealt / taken','航空与 / 被')} ${signed(e.airControl)} / ${signed(e.enemyAirPercent)}</span>
    <span>${tr('命中 / 机动','HIT / EVA','命中 / 回避')} ${signed(e.mapHit)} / ${signed(e.dodgePercent)}</span>
    <span class="${e.exposed?'crWarn':''}">${tr('侦查','Recon','索敵')} ${e.recon} / ${m.recon??'—'} ${e.exposed?tr('伏击','Ambush','待ち伏せ')+' '+pct(e.chance)+' · '+tr('规避','Avoid','回避')+' '+pct(e.evade):''}</span></div>
   ${!risk?`<p class="crWarn">${tr('旧关卡表，请先更新舰船以启用降危和索敌。','Update ships to enable threat and recon.','艦船更新で危険度と索敵が利用できます。')}</p>`:''}
   ${!mobs.length?`<p class="crWarn">${tr('尚无同版本敌方资料。当前按关卡等级与中甲试算。首次载入将下载公开配置，耗时较长，不读取游戏。','No matching enemy samples. Using map levels and medium armor. First fetch downloads public tables and may take several minutes.','一致する敵情報なし。海域レベルと中装甲で仮計算。初回は公開データの取得に数分かかります。')}</p>`:''}
   <p class="crNote">${tr('按开荒出击时的实装、航空和防空估算，不计指挥喵和中途沉没。伏击和空袭需手动选，补给需确认地图可用。','Initial gear, AVI and AA on entry. Excludes cats and later losses. Select ambush or raid manually and verify supply points.','出撃時の装備・航空・対空で推定。オフニャ・途中撃沈は未集計。待ち伏せと空襲は手動指定。補給地点は要確認。')}</p>`;
 }
 function controls(d){
  return `<details class="crAdvanced" ${d.advanced?'open':''}><summary>${tr('自律假设、索敌与破隐','Auto, recon and focus assumptions','オート・索敵・発見条件')}</summary><div class="crControls">
   ${input(d,'steps',tr('行走步数','Steps','移動数'),1,30)}
   ${input(d,'bonusLevel',tr('敌方额外等级','Extra enemy levels','追加敵レベル'),0,20)}
   ${input(d,'startAmmo',tr('初始弹药','Starting ammo','初期弾薬'),0,6)}
   ${input(d,'raid',tr('空袭扣血上限 %','Raid cap %','空襲上限 %'),0,10)}
   ${select(d,'sky',tr('制空对照','Air override','制空比較'),[['auto',tr('按编队判断','From fleet','編成から自動判定')],...Object.entries(skies).map(([key,label])=>[key,tr(...label)])])}
   ${input(d,'exposeStart',tr('照明 / 破隐起点 s','Reveal starts, s','発見開始 s'),0,180)}
   ${input(d,'exposure',tr('集火持续 s','Focus duration, s','集中時間 s'),0,180)}
   ${input(d,'contact',tr('敌弹接触 %','Enemy contact %','敵弾接触 %'),0,100)}
   ${input(d,'arcing',tr('跨射接触 %','Arcing contact %','投射接触 %'),0,100)}
   ${input(d,'front',tr('领舰受击权重','Lead weight','先頭の重み'),0,100)}
   ${input(d,'middle',tr('中位受击权重','Middle weight','中央の重み'),0,100)}
   ${input(d,'rear',tr('尾舰受击权重','Rear weight','最後尾の重み'),0,100)}
   ${input(d,'effective',tr('非雷有效输出 %','Other output %','雷撃以外の有効率 %'),0,100)}
   ${input(d,'torpedoLow',tr('鱼雷下限 %','Torpedo min %','雷撃下限 %'),0,100)}
   ${input(d,'torpedoHigh',tr('鱼雷上限 %','Torpedo max %','雷撃上限 %'),0,100)}
   ${input(d,'loss',tr('道中溢出损耗 %','Mob overflow %','道中ロス %'),0,100)}
   ${input(d,'seed',tr('随机种子','Seed','乱数シード'),0,2147483647)}
   ${select(d,'autoPhase',tr('多阶段武器','Phase weapons','段階装備'),[[1,tr('按时间切换','Timed phases','時間で切替')],[0,tr('基础阶段','Base phase','基本段階')]])}</div>
   <p class="crNote">${tr('红海默认无额外等级。指定的破隐窗口提高后排受击集中度，持续 0 秒关闭。前排权重自动归一，接触率与命中判定分开。','Red maps add no enemy levels by default. Focus fire during a custom reveal window, 0 s disables it. Front weights are normalized. Contact and accuracy are separate.','赤海域は追加レベルなし。発見時間は後衛に集中、0秒で無効。前衛の重みは正規化し、接触と命中を分けます。')}</p></details>`;
 }
 function table(d,run){
  const labels=[tr('场次','Fight','戦闘'),tr('舰队','Fleet','艦隊'),tr('弹药','Ammo','弾薬'),
    tr('油耗','Oil','燃料'),tr('样本耐久','Sample HP','耐久'),tr('理论 DPS','Est. DPS','理論 DPS'),
    tr('通过 / 抵达','Clear / reached','突破 / 到達')];
  return `<div class="crTable"><table><thead><tr>${labels.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${run.rows.map(r=>{
   const result=d.result?.rows[r.index];
   const ammo=`${r.ammo} ${r.ammoBuff?signed(r.ammoBuff):''}`;
   return `<tr class="${r.index===d.selected?'crHere':''}"><td><button data-cr-select="${r.index}" aria-pressed="${r.index===d.selected}">${r.index+1} · ${title(r)}</button></td>
    <td>${r.side+1}</td><td class="${!r.ammo?'crWarn':''}">${ammo}</td>
    <td>${num(r.cost)}</td><td>${num(r.hp||null)}</td><td>${num(r.report.dps)}</td>
    <td class="${result?.reached>result?.cleared?'crWarn':''}">${result?num(result.cleared)+' / '+num(result.reached):'—'}</td></tr>`;
  }).join('')}</tbody></table></div>`;
 }
 function outcome(d){
  const r=d.result;
  if(!r)return '';
  const gaps=[
   r.gaps&&tr(`${r.gaps} 战无来袭批次`,`${r.gaps} fights without incoming fire`,`${r.gaps}戦に被弾データなし`),
   r.omitted&&tr('部分敌方武器缺失','Some enemy weapons missing','一部の敵兵装が不明'),
   r.assumed&&tr('部分我方装甲按中甲','Some armor assumed medium','一部中装甲を仮定')
  ].filter(Boolean);
  return `<div class="crResult" data-cr-results aria-live="polite">
   <strong>${tr('整轮达标','Full runs cleared','全戦突破')} ${pct(r.clears/r.trials)}</strong>
   <b>${num(r.clears)} / ${num(r.trials)}</b>
   <span>${tr('种子','Seed','シード')} ${r.seed} · C# ${num(r.elapsedMs)} ms · ${tr('总用时','Total','合計')} ${num(r.wall)} ms</span></div>
   ${gaps.length?`<p class="crWarn">${gaps.join(' · ')}</p>`:''}`;
 }
 function breakdown(d,row){
  const r=d.result?.rows[row.index];
  if(!r)return '';
  if(!r.reached)return `<p>${tr('没有样本抵达这场战斗。','No trials reached this battle.','この戦闘に到達した試行なし。')}</p>`;
  const stats=[
   [tr('旗舰沉没','Flagship sunk','旗艦撃沈'),num(r.flagshipLost)],
   [tr('先锋全灭','Vanguard lost','前衛全滅'),num(r.frontLost)],
   [tr('超时','Timeouts','時間切れ'),num(r.timeouts)],
   [tr('平均用时','Mean time','平均時間'),r.meanTime.toFixed(1)+' s'],
   [tr('平均损血','Mean HP lost','平均損失'),num(r.meanTaken)],
   [tr('旗舰 / 领舰剩余 P10','Flag / lead HP P10','旗艦 / 先頭耐久 P10'),pct(r.flagshipP10)+' / '+pct(r.leadP10)]
  ];
  return `<div class="crState">${stats.map(([label,v])=>`<span>${label} <b>${v}</b></span>`).join('')}</div>
   <p class="crNote">${tr('仅统计抵达本战的样本，P10 表示剩余耐久最低的一成附近。','Among trials reaching this fight. P10 is the 10th percentile of HP left.','到達した試行のみ集計。P10は残存耐久の下位10%点。')}</p>`;
 }
 function render(d){
  const run=CampaignRun.details(d),row=run.rows[d.selected];
  const ready=d.state.valid&&run.rows.every(r=>r.hp&&r.report.count);
  const head=esc(d.stage.stage)+' · '+tr('整轮推演','Simulate sortie','出撃シミュレーション');
  const body=`<fieldset class="crRun" ${d.pending||d.loading?'disabled':''}>
   ${settings(d,run)}${controls(d)}
   <div class="crButtons">
    <b>${tr('出击预算','Sortie cost','出撃燃料')} ${num(run.oil)} · ${tr('不锁油，不含潜艇','Uncapped, no subs','上限・潜水艦なし')}</b>
    ${select(d,'trials',tr('试算次数','Trials','試行数'),[100,1000,10000].map(v=>[v,num(v)]))}
    <button class="primary" data-cr-trials ${ready?'':'disabled'}>${d.pending?tr('推演中…','Running…','計算中…'):tr('运行随机推演','Run trials','試行開始')}</button>
   </div>
   ${d.error?`<p class="crWarn" role="alert">${esc(d.error)}</p>`:''}
   ${!ready&&run.mobs.length?`<p class="crWarn">${tr('请检查编队条件、武器面板和每场敌方样本。','Check fleet eligibility, weapon stats and enemies in each battle.','編成条件・武器データ・各戦の敵情報を確認してください。')}</p>`:''}
   ${outcome(d)}
   <p class="crNote">${tr('压力测试，不能当作实战胜率。道中重复同一组敌人，按耐久比例分配波次时间，Boss 只计标记目标。整组套用最高耐久敌舰的防御面板。未还原实际走位、全技能、点燃和漏机伤害。','Stress test only. Repeated mob sample, HP-weighted wave windows, marked bosses only. The toughest enemy by HP supplies defense stats. No movement, full skill set, fire or crash damage.','実戦勝率ではありません。同一道中、耐久比例のウェーブ時間、ボス本体のみ。最大耐久の敵で防御を近似。移動・全スキル・炎上・到達ダメージは未再現。')}</p>
   ${table(d,run)}
   <div class="crButtons"><strong>${title(row)} · Lv.${row.options.enemyLevel-run.environment.safe} ${esc(row.target?.name||'')}</strong>
    <button data-cr-time>${tr('单场输出时间轴','Damage timeline','与ダメージ推移')}</button></div>
   ${breakdown(d,row)}
   ${row.enemies.length?Pressure.render(row,d):''}
  </fieldset>`;
  return {head,body,after:()=>bind(d,run,row)};
 }
 function refresh(d){
  if(!current(d))return;
  d.scroll=dialog.scrollTop;
  showModal();
 }
 function bind(d,run,row){
  const box=dialog.querySelector('.crRun');
  box.querySelector('.crAdvanced').ontoggle=e=>{d.advanced=e.target.open};
  box.onchange=({target:el})=>{
   const key=el.dataset.run;
   if(!key)return;
   if(!el.value||!el.reportValidity()){el.value=d[key];return}
   const value=Number(el.value);
   d[key]=Number.isFinite(value)?value:el.value;
   if(key==='enemyIndex')d.phase=0;
   if(['incident','expedition'].includes(key)){
    d.phase=d.enemyIndex=d.selected=0;
    if(key==='incident')d.resupply=0;
   }
   if(key==='defender')d.defenderArmor='auto';
   if(!['enemyIndex','defender','phase','defenderArmor'].includes(key))d.result=null;
   d.error='';
   refresh(d);
  };
  box.querySelectorAll('[data-cr-select]').forEach(b=>b.onclick=()=>{
   d.selected=Number(b.dataset.crSelect);
   d.phase=d.enemyIndex=0;
   d.defenderArmor='auto';
   refresh(d);
  });
  box.querySelector('[data-cr-time]').onclick=()=>push('damage',{...row.options,analysis:'simulation',slots:row.team,targetHP:row.hp});
  box.querySelector('[data-cr-load]').onclick=()=>loadEnemies(d);
  box.querySelector('[data-cr-trials]').onclick=()=>simulate(d,run);
 }
 async function loadEnemies(d){
  d.loading=true;
  d.error='';
  refresh(d);
  try{
   let status=await api(enemyURL(d),'POST');
   while(status.running){
    await new Promise(resolve=>setTimeout(resolve,1000));
    status=await api('status');
   }
   if(!status.ok)throw Error(status.message);
   const record=await api(enemyURL(d));
   if(!record?.stages?.[d.stage.id])throw Error('data');
   d.record=record;
   d.phase=d.enemyIndex=d.expedition=0;
   d.result=null;
  }catch{
   d.error=tr('载入失败。请检查网络、关卡版本或其他更新任务，已有样本保留。','Fetch failed. Check the network, stage version or other updates. Existing samples were kept.','取得失敗。接続・海域版・他の更新を確認してください。既存データを保持します。');
  }finally{d.loading=false;refresh(d)}
 }
 async function simulate(d,run){
  d.pending=true;
  d.result=null;
  d.error='';
  refresh(d);
  const start=performance.now();
  try{
   const {payload,omitted,assumed,gaps}=CampaignRun.trials(run.rows,d);
   const response=await fetch('/api/trials',{method:'POST',headers:{'X-Harbor':session.token,'Content-Type':'application/json'},body:JSON.stringify(payload)});
   const data=await response.json();
   if(!response.ok||data.error)throw Error(data.error||'engine');
   d.result={...data,omitted,assumed,gaps,wall:performance.now()-start};
  }catch(e){
   d.error=tr('推演失败。请检查参数、缩短时限或减少次数，Windows 需要 .NET Framework。','Check parameters, reduce duration or trials, and confirm Windows .NET Framework is available.','条件・試行数・制限時間と Windows .NET Framework を確認してください。')+' '+e.message;
  }finally{d.pending=false;refresh(d)}
 }
 root.CampaignRunView={open,render,airSummary};
})(window);
