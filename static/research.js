/* Development dock. All state and recommendations are local to this tab. */
(function () {
  'use strict';
  let selected=0, stage=0, series=null, queueView='queue', strategy='power', snapshot;
  const n=v=>v==null?'—':Number(v).toLocaleString('en-US');
  const txt=v=>esc(v?.[lang]||v?.jp||v?.cn||v?.en||'');
  const title=v=>esc(nm(cat.ships[v.group]||v));
  const numbering=s=>tr('第 '+s+' 期','Series '+s,'第'+s+'期');
  const progress=t=>t?.progress!=null && t?.target>0 ? Math.max(0,Math.min(1,t.progress/t.target)):null;
  const remaining=t=>t?.progress==null||!t.target?null:Math.max(0,t.target-t.progress);
  const ratio=t=>progress(t)==null?'—':(Math.floor(progress(t)*1000)/10).toFixed(1)+'%';
  const ts=v=>v>0?new Date(v*1000).toLocaleString({cn:'zh-CN',jp:'ja-JP',en:'en-GB'}[lang],
    {month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}):'—';
  const status=k=>({
    claimed:tr('已提交','Submitted','提出済み'),ready:tr('待提交','Ready','提出可能'),
    in_progress:tr('进行中','In progress','進行中'),locked:tr('未解锁','Locked','未開放'),
    active:tr('开发中','Developing','開発中'),paused:tr('已暂停','Paused','一時停止'),
    unstarted:tr('未开始','Not started','未着手'),built:tr('已获得','Built','開発済み')
  }[k]||tr('进度未知','Unknown','進捗不明'));
  const expTasks=s=>(s.tasks||[]).filter(t=>t.side && (t.pairs?.length||t.nations?.length||t.types?.length));
  const goalKey=()=>Profiles.key('harborResearchExpGoal');
  function preference(){
    try{
      const p=JSON.parse(localStorage[goalKey()]||'null');
      if(Number.isSafeInteger(p?.group)&&p.group>0&&Number.isSafeInteger(p.taskId)&&p.taskId>=0)return p;
    }catch{}
    return {group:0,taskId:0};
  }
  const complete=(s,t)=>s.state==='built'||['ready','claimed'].includes(t.status)||remaining(t)===0;
  function resolveGoal(p){
    const current=research.ships.find(s=>s.group===research.active)||research.ships.find(s=>s.state==='active');
    const ship=p.group?research.ships.find(s=>s.group===p.group):current;
    const tasks=ship?expTasks(ship):[];
    const pending=tasks.filter(t=>!complete(ship,t));
    const next=pending.find(t=>t.status==='in_progress')||pending[0];
    const task=p.taskId?tasks.find(t=>t.id===p.taskId):next||tasks.at(-1);
    const done=!!task&&complete(ship,task);
    const active=!done&&ship===current&&ship?.state==='active'&&task?.status==='in_progress';
    return {ship,tasks,task,done,active};
  }
  function expGoal(){
    if(!research?.available||!research.ships?.length||!research.capture_end_local||
       research.capture_end_local!==dock?.capture_end_local||
       (research.region&&dock.region&&research.region!==dock.region))return null;
    const {ship,task,active,done}=resolveGoal(preference());
    return task&&!done?{ship,task,active}:null;
  }
  const focusTask=s=> {
    const tasks=expTasks(s);
    return tasks.find(t=>t.id===stage)||tasks.find(t=>t.status==='in_progress')||
      tasks.find(t=>!['claimed','ready'].includes(t.status))||tasks.at(-1);
  };
  const current=()=>research.ships.find(s=>s.group===selected)||research.ships.find(s=>s.group===research.active)||
    research.ships.find(s=>s.state==='active')||research.ships.find(s=>s.state==='paused')||research.ships.at(-1);
  const stageButton=(action,caption,on)=>`<button type="button" data-r="${action}" aria-pressed="${!!on}">${caption}</button>`;
  const full=v=>v.max_level>30;
  const phase=v=>v.state!=='built'?'—':!full(v)?tr('未开放','Unavailable','未実装'):
    v.level<30?status('locked'):`${v.level-30} / ${v.max_level-30}`;
  const dev=v=>v.state==='built'?`${Math.min(v.level,30)} / 30`:'—';
  const gain=v=>v.state!=='built'?'—':v.next_exp?`${n(v.exp)} / ${n(v.next_exp)}`:v.level>=v.max_level?'MAX':n(v.exp);
  const labelShip=s=>s.state==='unstarted'&&s.unlocked===false?status('locked'):status(s.state);
  function focus(group) {
    selected=+group||0;
    stage=0;
    queueView='queue';
    series=research?.ships?.find(s=>s.group===selected)?.series??null;
    snapshot=research;
  }

  // Task pairs, where available, are exact intersections of faction and hull.
  // Never combine nations and classes from unrelated branches in a task.
  function qualifies(s,t,i) {
    if (!s || !t || (t.side==='main' && i>=3) || (t.side==='vanguard' && i<3)) return false;
    const faction=def(s)?.nation, type=htype(s);
    if (t.pairs?.length) return t.pairs.some(([f,c])=>+f===faction && +c===type);
    return (!t.nations?.length||t.nations.includes(faction))&&(!t.types?.length||t.types.includes(type));
  }
  function rankCandidate(s,r,training) {
    const type=htype(s);
    const battle=s.level+Math.min(Number(s.breakout)||0,3)*3+Number(s.modernized)*3+
      (s.energy>120?5:s.energy<=30?-45:0)+(def(s)?.rarity||0)*1.3;
    // In training mode retain a useful level floor while favouring ships below 120.
    const growth=training && s.level<120 && s.level<s.max_level?
      Math.min(s.level/90,1)*28:0;
    const role=r===3?([3,18].includes(type)?15:type===2?6:0):r===0?([4,5,10].includes(type)?7:0):0;
    return battle+growth+role;
  }
  function suggest(t) {
    const defaults=Engine.recommend('mob'), used=new Set();
    const fleet=six(r=>{
      const pool=Engine.pool(r).filter(s=>!used.has(s.group));
      const candidates=pool.filter(s=>qualifies(s,t,r));
      const pick=rows=>rows.sort((a,b)=>rankCandidate(b,r,strategy==='train')-rankCandidate(a,r,strategy==='train')||a.id-b.id)[0];
      const choice=pick(candidates)||pool.find(s=>s.id===defaults[r]?.id)||pick(pool);
      if (!choice) return null;
      used.add(choice.group);
      return Engine.make(choice);
    });
    return Engine.optimize(fleet,'mob');
  }

  function taskRows(s) {
    const tasks=s.tasks||[];
    if(!tasks.length) return `<p class="muted">${txt(s.unlock_desc)||tr('尚无任务记录','No task records','任務データなし')}</p>`;
    const countClaimed=tasks.filter(t=>t.status==='claimed').length;
    const badges={claimed:'CircleCheck',locked:'Lock',ready:'Check',in_progress:'Clock3'};
    const known=tasks.some(t=>t.status!=='unknown');
    return `<div class="rs-sectionhead"><h3>${tr('开发任务','Development tasks','開発任務')}</h3>
      <span>${known?countClaimed+' / '+tasks.length+' '+tr('已提交','submitted','提出済み'):tr('未保留历史进度','No historical progress','過去の進捗なし')}</span></div>
      <div class="rs-tasks">${tasks.map((t,i)=>{
        const desc=txt(t.desc), value=t.progress==null?'—':n(t.progress);
        const before=(t.open_need||[]).map(id=>tasks.find(a=>a.id===id)).filter(Boolean).map(t=>txt(t)).join(' / ');
        const held=t.item_id?materials.find(it=>it.id===t.item_id)?.count:null;
        return `<details class="rs-task"><summary>
          <span class="rs-badge rs-${t.status}">${ic(badges[t.status]||'Info',17)}</span>
          <span class="rs-taskname">${txt(t)||('#'+(i+1))}<small>${value} / ${n(t.target)}</small></span>
          <span class="rs-status rs-${t.status}">${status(t.status)}</span>${ic('ChevronDown',14)}
        </summary><div class="rs-taskinfo">${desc}
        ${t.submitted_at?`<p>${tr('提交于','Submitted','提出')} ${ts(t.submitted_at)}</p>`:''}
        ${held!=null?`<p>${tr('库存','In stock','所持数')} ${n(held)}</p>`:''}
        ${t.status==='locked'&&before?`<p>${tr('前置任务','Prerequisites','前提任務')} · ${before}</p>`:''}
        ${t.status==='locked'&&t.unlock_hours?`<p>${tr('累计开发时间','Development time','累積開発時間')} ≥ ${t.unlock_hours} h</p>`:''}
        </div></details>`;
      }).join('')}</div>`;
  }
  function tactical(s) {
    const tasks=expTasks(s),t=focusTask(s);
    if (s.state==='built') return `<h2>${tr('强化进度','Development level','強化進捗')}</h2><div class="rs-builtnums">
      <div>${tr('强化等级','Development','強化レベル')}<strong>${dev(s)}</strong></div>
      <div>${tr('天运拟合','Fate Simulation','竜骨編纂')}<strong>${phase(s)}</strong></div>
      <div>${tr('本级经验','Current EXP','現在経験値')}<strong>${gain(s)}</strong></div>
      <div>${tr('专属蓝图','Blueprints','専用ユニット')}<strong>${n(s.stock)}</strong></div>
      <div>${tr('强化缺口','Dev. shortfall','強化不足数')}<strong>${n(s.gap_dev)}</strong></div>
      <div>${tr('天运额外缺口','Additional for Fate','竜骨追加不足数')}<strong>${full(s)?n(s.gap_fate):'—'}</strong></div></div>`;
    if (!t) return `<h2>${tr('开发条件','Unlock requirements','開発条件')}</h2><p>${txt(s.unlock_desc)||labelShip(s)}</p>`;
    const gate=s.state==='unstarted'&&txt(s.unlock_desc);
    return `${gate?`<p class="rs-gate"><b>${tr('开发条件','Prerequisite','開発条件')}</b> · ${gate}</p>`:''}
      <div class="rs-sectionhead"><h2>${tr('战术数据收集','Combat data collection','戦術データ収集')}</h2>
      <div class="rs-switch">${tasks.map((x,i)=>stageButton('stage:'+x.id,tr('阶段 ','Phase ','段階 ')+(i+1),x.id===t.id)).join('')}</div></div>
      <p class="rs-desc">${txt(t.desc)||txt(t)}</p>
      <div class="rs-values"><strong>${n(t.progress)} <small>/ ${n(t.target)} EXP</small></strong>
      <b>${progress(t)==null?status(t.status):ratio(t)}</b></div>
      <div class="rs-meter"><span style="width:${100*(progress(t)||0)}%"></span></div>
      <div class="rs-meta"><span>${remaining(t)==null?tr('本次同步没有该阶段的进度','No progress data for this phase','この段階の進捗データなし'):
      tr('还需 ','Remaining ','残り ')+n(remaining(t))+' EXP'}</span><span>${progress(t)==null?'':status(t.status)}</span></div>`;
  }
  function hero(s) {
    const o=def(s);
    return `<section class="rs-hero" id="rs-top">
      <div class="rs-illustration">
        <div class="rs-name"><span>${numbering(s.series)}　${esc(s.rarity)}　/　${labelShip(s)}</span>
        <h2>${title(s)}</h2>
        <small>${o?esc(nation(o.nation))+' · '+esc(hull(o.type)):''}</small></div>
        <button class="rs-art" data-act="art:${s.group}:0" title="${L('art')}" aria-label="${L('art')}">${img(o,true,false,'artimg',true)}
          <span>${ic('Expand',17)}</span></button>
      </div>
      <div class="rs-right"><div id="rs-tactical">${tactical(s)}</div>${taskRows(s)}</div></section>`;
  }

  const goalTitle=()=>tr('配队经验目标','Fleet EXP goal','編成の経験値目標');
  function goalView(s) {
    const p=preference(),{ship,tasks,task,active,done}=resolveGoal(p);
    const option=(id,name,value)=>`<option value="${id}" ${id===value?'selected':''}>${name}</option>`;
    const missing=tr('目标失效，请重选','Unavailable. Select again','対象を選び直してください');
    const follow=tr('自动跟随当前开发','Follow current project','開発中の艦に追従');
    const next=tr('自动跟随未完成阶段','First unfinished phase','未完了段階に追従');
    const name=x=>`S${x.series} · ${title(x)}`;
    const ships=research.ships.filter(x=>expTasks(x).length).sort((a,b)=>b.series-a.series);
    const shipOptions=ships.map(x=>option(x.group,name(x)+' · '+labelShip(x),p.group)).join('');
    const taskOptions=tasks.map((t,i)=>option(t.id,`${i+1} · ${txt(t)} · ${status(t.status)}`,p.taskId)).join('');
    const focus=focusTask(s),canPin=focus&&!complete(s,focus);
    const pin=tr('使用上方阶段','Use phase above','上の段階を指定');
    const preview=tr('预览目标编队','Preview target fleet','目標編成を確認');
    const none=tr('当前没有在研经验任务，可选择待开发舰船预排。','No active EXP task. Select a future project to plan ahead.','進行中の任務なし。未開発の艦を選んで事前に編成できます。');
    let badge=tr('预规划','Preview','事前計画');
    if(done)badge=tr('已完成 · 不再配队','Complete · no EXP priority','達成済み・優先対象外');
    else if(active)badge=status('in_progress');
    const left=remaining(task);
    const target=task?`<strong class="${active?'rp-active':''}">${badge} · ${name(ship)} · ${txt(task)}</strong>
      ${left!=null&&!done?`<span>${tr('剩余','Remaining','残り')} ${n(left)} EXP</span>`:''}
      <p>${txt(task.desc)}</p>`:`<p>${p.group?missing:none}</p>`;
    const hint=tr('活动和日常配队可选择优先带符合条件的舰船。预规划阶段暂不计经验。目标只保存在本机，不会切换游戏开发舰或更改研究室预设。',
      'Event and daily fleets can prioritize eligible ships. Preview phases do not earn EXP yet. This local goal leaves your in-game project and lab preset unchanged.',
      'イベント・日常編成で対象艦を優先できます。事前計画中は経験値が加算されません。端末内の目標で、ゲームの開発艦と研究設定は変更しません。');
    return `<div class="rp-title"><h3>${goalTitle()}</h3><div class="row wrap">
      ${canPin?`<button type="button" data-r="exp-pin:${s.group}:${focus.id}">${ic('Target',16)}${pin}</button>`:''}
      ${task&&!done?`<button type="button" data-r="exp-view">${ic('Layers',16)}${preview}</button>`:''}</div></div>
      <div class="rp-controls">
        <label>${tr('目标科研船','Target ship','目標艦')}<select data-exp="ship">${option(0,follow,p.group)}
          ${p.group&&!ship?option(p.group,missing,p.group):''}${shipOptions}</select></label>
        <label>${tr('战术数据阶段','Combat data phase','戦術データ段階')}<select data-exp="task" ${tasks.length?'':'disabled'}>
          ${option(0,next,p.taskId)}${p.taskId&&!task?option(p.taskId,missing,p.taskId):''}${taskOptions}</select></label>
      </div><div class="rp-advice" role="status">${target}</div><p>${hint}</p>`;
  }
  function setGoal(group,taskId=0){
    const ship=research.ships.find(s=>s.group===group);
    if(group&&!ship)return;
    if(taskId&&(!ship||!expTasks(ship).some(t=>t.id===taskId)))return;
    try{localStorage[goalKey()]=JSON.stringify({group,taskId})}
    catch{toast(tr('无法保存经验目标','Cannot save EXP goal','経験値目標を保存できません'))}
    $('rs-exp').innerHTML=goalView(current());
  }
  function changeGoal(e){
    const el=e.target;
    if(el.dataset.exp==='ship')setGoal(+el.value);
    if(el.dataset.exp==='task'){
      const ship=resolveGoal(preference()).ship;
      if(ship)setGoal(ship.group,+el.value);
    }
    $('rs-exp').querySelector(`[data-exp="${el.dataset.exp}"]`)?.focus({preventScroll:true});
  }

  function teamView(s) {
    const t=focusTask(s);
    if (s.state==='built'||!t) return '';
    const team=suggest(t), marks=team.map((v,i)=>qualifies(v,t,i)), num=marks.filter(Boolean).length;
    const names=[...new Set(t.nations||[])].map(x=>esc(nation(x))).join(' / ');
    const isPreview=s.state!=='active'||t.status!=='in_progress';
    const saveOK=num>0 && team[0] && team[3] && Engine.valid(team);
    return `<section class="rs-reco">
      <div class="rs-sectionhead"><h2>${tr('经验任务编队','Combat data fleet','経験値収集編成')} · ${title(s)} · ${txt(t)}</h2>
        <div class="rs-switch">${stageButton('strategy:power',tr('战力优先','Power','戦力優先'),strategy==='power')}
          ${stageButton('strategy:train',tr('练级优先','Leveling','育成優先'),strategy==='train')}</div></div>
      <div class="rs-sides">${[0,3].map(start=>`<div class="rs-side"><div class="rs-sidehead">${ic(start?'Waves':'Ship',16)}${L(start?'front':'main')}
        ${marks.slice(start,start+3).some(Boolean)?`<span>${names} · ${marks.slice(start,start+3).filter(Boolean).length} / 3</span>`:''}</div>
        <div class="rs-fleet">${team.slice(start,start+3).map((v,j)=>v?
          `<button class="rs-member ${marks[start+j]?'rs-match':''}" data-act="ship:${v.group}:${v.id}">
            <span class="rs-avatar rank${def(v).rarity}">${img(def(v),false,looks(v))}
            ${marks[start+j]?`<i>${ic('Check',12)}</i>`:''}</span>
            <span>${esc(shipName(v))}<small>Lv.${ship(v).level} · ${esc(hull(htype(v)))}</small></span>
          </button>`:`<span class="rs-blank">${L('empty')}</span>`).join('')}</div></div>`).join('')}</div>
      <div class="rs-sectionhead rs-save"><div>${num?
        tr('勾选标记表示符合经验条件，其余舰船提供支援。','Check marks identify eligible ships. Other ships provide support.','チェック付きの艦船が経験値の対象です。他は支援枠です。'):
        tr('当前没有符合条件的舰船。','No eligible ships in this dock.','条件を満たす艦船がありません。')}
        ${isPreview?tr('仅供预排，任务目前未在进行。','Preview only. This task is currently inactive.','現在は任務が進行していないため、事前編成です。'):''}
        ${remaining(t)>0&&num?`<span>${tr('平均每艘约需 ','Equal split per ship ','1隻あたり約 ')}${n(Math.ceil(remaining(t)/num))} EXP</span>`:''}
        ${strategy==='train'?`<small class="rs-strategy">${tr('优先选择未达当前等级上限的任务舰。','Priority goes to eligible ships below their current level cap.','現在のレベル上限に達していない対象艦を優先します。')}</small>`:''}</div>
      <button type="button" data-r="save" class="primary" ${saveOK?'':'disabled'}>${ic('Save',16)}${tr('另存为本地方案','Save new local plan','新規プランに保存')}</button></div>
    </section>`;
  }

  function lineup(s) {
    const all=[...new Set(research.ships.map(x=>x.series))].sort((a,b)=>b-a);
    const view=series??s.series;
    const filtered=research.ships.filter(v=>!view||v.series===view).sort((a,b)=>b.series-a.series);
    const fields=[tr('舰船','Ship','艦船'),tr('状态','Status','状態'),tr('强化等级','Dev. level','強化レベル'),
      tr('天运拟合','Fate Sim.','竜骨編纂'),tr('本级经验','Current EXP','現在経験値'),tr('专属蓝图','Blueprints','専用ユニット'),
      tr('强化缺口','Dev. shortfall','強化不足数'),tr('含天运总缺口','Incl. Fate Sim.','竜骨込み不足数')];
    return `<div class="rs-sectionhead"><h2>${tr('科研舰船','Research ships','計画艦')}</h2>
      <span>${tr('已获得','Built','開発済み')} ${filtered.filter(x=>x.state==='built').length} / ${filtered.length}</span></div>
      <div class="rs-periods">${[0,...all].map(k=>stageButton('series:'+k,k?numbering(k):L('all'),view===k)).join('')}</div>
      <div class="rs-tablewrap"><table class="rs-table"><thead><tr>${fields.map((x,i)=>`<th scope="col">${x}</th>`).join('')}</tr></thead>
      <tbody>${filtered.map(x=>`<tr class="${x.group===s.group?'rs-current':''}">
        <th scope="row"><button type="button" data-r="ship:${x.group}"><span class="rs-avatar rank${def(x)?.rarity}">${img(def(x))}</span>
        <span>${title(x)}<small>${numbering(x.series)} · ${esc(x.rarity)}</small></span>${ic('ChevronRight',14)}</button></th>
        <td class="rs-${x.state}">${labelShip(x)}</td><td>${dev(x)}</td><td>${phase(x)}</td><td>${gain(x)}</td><td>${n(x.stock)}</td>
        <td class="${x.gap_dev>0?'rs-gap':''}">${n(x.gap_dev)}</td><td class="${x.gap_total>0&&full(x)?'rs-gap':''}">${full(x)?n(x.gap_total):'—'}</td>
        </tr>`).join('')}</tbody></table></div>
      <p class="rs-note">${tr('缺口已扣除专属蓝图，不含通用蓝图或物资强化。尚未开放天运的舰船只显示强化缺口。',
        'Shortfalls deduct ship-specific blueprints. Universal blueprints and coin enhancement are excluded. Only the development shortfall is shown if Fate Simulation is unavailable.',
        '不足数は専用ユニットを差し引いた値です。汎用ユニットと資金強化は含みません。竜骨編纂が未実装の場合は強化不足数のみ表示します。')}</p>`;
  }
  function projectCost(p) {
    const costs=(p.consume||[]).map(([kind,id,count])=>{
      const item=kind===1&&id===1?L('gold'):txt(itemNames[id])||'#'+id;
      return item+' × '+n(count);
    });
    if(p.condition?.desc) costs.push(txt(p.condition.desc));
    return costs.join(' · ');
  }
  function queue() {
    const rows=research[queueView]||[];
    return `<div class="rs-sectionhead"><h2>${tr('科学研究室','Research Academy','科学研究室')}</h2>
      <div class="rs-switch">${stageButton('queue:queue',tr('研究队列','Queue','研究待ち')+' '+(research.queue?.length||0),queueView==='queue')}
        ${stageButton('queue:projects',tr('科研项目','Projects','研究項目')+' '+(research.projects?.length||0),queueView==='projects')}</div></div>
      ${rows.length?`<ol class="rs-projects">${rows.map((p,i)=>{
        const minutes=Math.round(p.duration/60), ahead=p.time>0&&p.time>research.capture_epoch;
        return `<li><span class="rs-num">${String(i+1).padStart(2,'0')}</span>
          <div><strong>${txt(p)||esc(p.code)||'#'+p.id}${p.target_group?' · '+txt(cat.ships[p.target_group]):''}</strong><small>${[p.series?numbering(p.series):'',p.code].filter(Boolean).map(esc).concat(projectCost(p)||[]).join(' · ')}</small></div>
          <span>${minutes?((Math.floor(minutes/60)?Math.floor(minutes/60)+' h ':'')+(minutes%60?minutes%60+' min':'')):'—'}</span>
          <span class="rs-deadline">${p.time?(ahead?tr('预计完成','Est. finish','完了予定'):tr('已到期','Elapsed','終了時刻経過'))+' '+ts(p.time):tr('未选择','Not selected','未選択')}</span></li>`;
      }).join('')}</ol>`:`<p class="muted">${tr('暂无记录','No records','記録なし')}</p>`}
      <p class="rs-note">${tr('按同步时的记录显示，时间为本地时间。','Snapshot at last sync. Times are local.','同期時の記録です。時刻は現地時間で表示します。')}</p>`;
  }
  function render() {
    const heading=tr('科研中心','Research','開発ドック');
    if (!research?.available||!research.ships?.length||research.capture_end_local!==dock.capture_end_local) {
      main.innerHTML=`<div class="pagebar"><h1>${heading}</h1></div><section class="rs-box">
        <h2>${tr('缺少科研记录','Research data unavailable','研究データなし')}</h2>
        <p>${tr('当前快照没有完整科研数据，请重新同步账号。','Sync the account to refresh incomplete research data.','研究データが不足しています。アカウントを再同期してください。')}</p>
        ${btn('sync','RefreshCw',L('sync'),'primary')}</section>`;
      return;
    }
    if (snapshot!==research) {
      selected=stage=0;series=null;queueView='queue';snapshot=research;
    }
    const s=current(),active=research.ships.find(x=>x.group===research.active);
    main.innerHTML=`<div class="rs-wrap"><div class="pagebar">
      <div class="row"><h1>${heading}</h1>
        ${active&&s!==active?`<button data-r="ship:${active.group}">${ic('RotateCcw',16)}${tr('回到当前开发','Current project','開発中に戻る')}</button>`:''}</div>
      <div class="row wrap">${btn('pilot','Link','AzurPilot')}${typeof Planner==='undefined'?'':btn('train:'+s.group+':'+(focusTask(s)?.id||0),'Layers',tr('科研带练','Train PR ships','開発艦の育成'))}<button data-r="jump:rs-roster">${ic('BookOpen',16)}${tr('各期科研船','All series','全期一覧')}</button>
        <button data-r="jump:rs-exp">${ic('Target',16)}${goalTitle()}</button>
        <button data-r="jump:rs-plan">${ic('Target',16)}${tr('智能科研规划','Research planner','研究プラン')}</button>
        <button data-r="jump:rs-queue">${ic('Clock3',16)}${tr('研究队列','Research queue','研究待ち')} · ${research.queue?.length||0}</button></div>
      </div>${hero(s)}
      <section class="rs-box rp-panel rp-exp" id="rs-exp">${goalView(s)}</section>
      <div id="rs-team">${teamView(s)}</div>
      <section class="rs-box" id="rs-plan">${window.ResearchPlan?.panel()||''}</section>
      <section class="rs-box" id="rs-roster">${lineup(s)}</section>
      <section class="rs-box" id="rs-queue">${queue()}</section></div>`;
    $('rs-exp').onchange=changeGoal;
    window.ResearchPlan?.bind(main);
  }
  document.addEventListener('click',e=>{
    const trigger=e.target.closest('[data-r]');
    if(!trigger||!main.contains(trigger)) return;
    const [action,v,id]=trigger.dataset.r.split(':');
    const s=current();
    if(action==='jump') { $(v)?.scrollIntoView({block:'start'});return; }
    if(action==='exp-view'){
      const goal=expGoal();
      if(!goal)return;
      focus(goal.ship.group);
      stage=goal.task.id;
      render();
      $('rs-team').scrollIntoView({block:'nearest'});
      return;
    }
    if(action==='exp-pin'){
      setGoal(+v,+id||0);
      $('rs-exp').scrollIntoView({block:'nearest'});
      return;
    }
    if(action==='ship') {
      focus(+v);
      render();window.scrollTo(0,0);return;
    }
    if(action==='save') {
      const t=focusTask(s),fleet=suggest(t);
      if(!fleet[0]||!fleet[3]||!Engine.valid(fleet)||!fleet.some((x,i)=>qualifies(x,t,i))) return;
      const name=`${nm(def(s))} · ${tr('科研','Research','開発')} ${expTasks(s).indexOf(t)+1}`.slice(0,42);
      let k=1,candidate=name;
      while(plans.some(p=>p.name===candidate)) candidate=name+' ('+(++k)+')';
      newPlan({name:candidate,slots:fleet});window.scrollTo(0,0);toast(L('saved'));return;
    }
    if(action==='series') { series=+v;$('rs-roster').innerHTML=lineup(s); }
    else if(action==='queue') { queueView=v;$('rs-queue').innerHTML=queue(); }
    else if(action==='stage'||action==='strategy') {
      if(action==='stage') {
        stage=+v;
        $('rs-tactical').innerHTML=tactical(s);
        $('rs-exp').innerHTML=goalView(s);
      }
      else strategy=v;
      $('rs-team').innerHTML=teamView(s);
    }
    const target=main.querySelector('[data-r="'+trigger.dataset.r+'"]');
    target?.focus({preventScroll:true});
    if (action==='series') target?.scrollIntoView({block:'nearest',inline:'nearest'});
  });
  window.Research={render,focus,qualifies,expTasks,expGoal};
})();
