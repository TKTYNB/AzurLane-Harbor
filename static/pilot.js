/* AzurPilot preferences. Only a reviewed delta leaves this dialog. */
(function(root){
 'use strict';
 const tabs=()=>({research:tr('科研方向','Research','研究'),explore:tr('每月开荒','Monthly exploration','月初探索'),boss:tr('月度 Boss','Monthly boss','月ボス'),transfer:tr('船坞与指挥喵','Dock & cats','ドック・オフニャ')});
 const filter='OpsiMonthBoss.OpsiFleetFilter.Filter',preset='Research.Research.PresetFilter',cube='Research.Research.UseCube';
 const fields={
   research:[
    ['Research.Scheduler.Enable','启用科研任务','Research task','研究タスク'],
    [preset,'科研过滤器','Project preset','研究フィルター'],
    [cube,'使用魔方','Cubes','キューブ'],
    ['Research.Research.UseCoin','使用物资','Coins','資金'],
    ['Research.Research.UsePart','使用部件','Parts','パーツ'],
    ['Research.Research.AllowDelay','资源不足时延迟科研','Wait for resources','資源不足時に延期'],
    ['Research.Research.AllowGenreT','允许 T 类科研','Allow T projects','T系を許可']
   ],
   explore:[
    ['OpsiExplore.Scheduler.Enable','启用每月开荒','Monthly exploration','月初探索を有効化'],
    ['OpsiExplore.OpsiFleet.Fleet','出击舰队','Sortie fleet','出撃艦隊'],
    ['OpsiExplore.OpsiFleet.Submarine','呼叫潜艇','Call submarines','潜水支援'],
    ['OpsiExplore.OpsiExplore.SpecialRadar','已购买并使用 5000 油记录仪','Used the 5,000 oil logger','燃料5000の記録装置を使用済み'],
    ['OpsiExplore.OpsiExplore.ForceRun','无视间隔强制运行','Force runs','強制出撃'],
    ['OpsiExplore.OpsiExplore.AllowHazard1Leveling','允许侵蚀 1 练级','Allow hazard 1 leveling','侵攻1の育成を許可'],
    ['OpsiExploreCleanup.Scheduler.Enable','开荒后补扫任务','Post-exploration cleanup','探索後の再確認'],
    ['OpsiGeneral.OpsiGeneral.BuyActionPointLimit','购买行动力次数上限','Oil purchase limit','行動力購入回数'],
    ['OpsiCrossMonth.Scheduler.Enable','跨月每日','Month-end dailies','月替わりデイリー']
   ],
   boss:[
    ['OpsiMonthBoss.Scheduler.Enable','启用月度 Boss','Monthly boss','月ボスを有効化'],
    ['OpsiMonthBoss.OpsiMonthBoss.Mode','难度','Difficulty','難易度'],
    ['OpsiMonthBoss.OpsiMonthBoss.CheckAdaptability','检查适应性 203 / 203 / 156','Check adaptability 203 / 203 / 156','適応値を確認 203 / 203 / 156'],
    [filter,'出击舰队过滤器','Fleet order','出撃順']
   ],transfer:[]
 };
 const names=()=>({
   true:tr('开启','On','オン'),false:tr('关闭','Off','オフ'),always_use:tr('总是使用','Always','常に使用'),
   only_no_project:tr('无项目可做时','No alternatives','他の候補なし'),
   only_05_hour:tr('0.5 小时或无项目时','0.5h or no alternatives','0.5時間・候補なし'),
   do_not_use:tr('不使用','Never','使用しない'),normal:tr('简单','Normal','通常'),
   normal_hard:tr('简单 + 困难','Normal + hard','通常 + 困難'),custom:tr('自定义','Custom','カスタム')
 });
 function display(value){
   const m=/^series_(\d+)_(.+)$/.exec(value);
   if(!m)return names()[value]||String(value??'—');
   if(lang==='cn'&&m[1]==='9'){
     const zh={blueprint_ta152:'九期 蓝图+Ta152',blueprint_only:'九期 仅蓝图',ta152_only:'九期 仅Ta152'};
     if(zh[m[2]])return zh[m[2]];
   }
   const item=m[2].replace('blueprint',tr('蓝图','Prints','指向型強化ユニット')).replace('_only',tr('优先',' first','優先')).replaceAll('_',' + ');
   return 'S'+m[1]+' · '+item;
 }
 const selected=d=>d.instances?.[d.index];
 const active=()=>research?.ships?.find(s=>s.state==='active');
 function changes(d){
   const before=selected(d)?.values||{};
   return Object.entries(d.draft).filter(([path,value])=>value!==before[path])
     .map(([path,value])=>({path,expected:before[path],value}));
 }
 const heading=()=>tr('AzurPilot 联动','AzurPilot settings','AzurPilot 連携');
 function start(tab){
   return {tab:tabs()[tab]?tab:'research',index:0,draft:{},instances:null,review:false,pending:false,error:'',notice:''};
 }
 function redraw(d){
   if(modalStack.at(-1)===d)showModal();
 }
 async function request(d,write=false){
   if(d.pending)return;
   const inst=selected(d),patch=changes(d);
   if(write&&(!d.review||!patch.length||!inst||!$('apConfirm')?.checked))return;
   d.pending=true;d.error='';d.notice='';
   redraw(d);
   try{
     const headers={'X-Harbor':session.token,'X-Harbor-Profile':Profiles.id(),'Content-Type':'application/json'};
     const body=write?JSON.stringify({name:inst.name,revision:inst.revision,changes:patch}):undefined;
     const res=await fetch('/api/pilot',{method:write?'POST':'GET',headers,body});
     if(!res.ok)throw res.status;
     const data=await res.json();
     d.instances=data.instances;
     d.index=Math.max(0,d.instances.findIndex(i=>i.name===inst?.name));
     d.draft={};d.review=false;d.scroll=0;d.undo=null;d.smart='';
     if(write){
       if(selected(d)?.name===inst.name)d.undo=Object.fromEntries(patch.map(c=>[c.path,c.expected]));
       d.notice=tr('已写入。请在 AzurPilot 刷新配置，下一次调度时核对。','Saved. Refresh AzurPilot and check the next run.','保存済み。AzurPilotを更新し、次の実行時に確認してください。');
     }
   }catch(status){
     d.instances??=[];d.review=false;
     if(d.smart){d.smart='';d.draft={}}
     d.error=status===409?tr('配置已变化或任务繁忙。请重新读取，再核对选择。','Settings changed or busy. Reload and check again.','設定変更または処理中です。再読込してください。'):
       status===400?tr('配置不兼容。检查舰队顺序或智能开荒是否冲突。','Check fleet order and smart exploration conflicts.','艦隊順とスマート探索の競合を確認してください。'):
       tr('无法确认结果，请重新读取配置核对。','Could not verify. Reload the settings.','結果を確認できません。再読込してください。');
   }finally{d.pending=false;redraw(d)}
 }
 function input(d,[path,...label]){
   const {values,options}=selected(d);
   if(!(path in values))return '';
   const current=values[path],value=d.draft[path]??current;
   let choices=options[path],control=`<b>${esc(display(current))}</b>`;
   if(choices){
     if(path===filter)control=`<input data-ap="${path}" maxlength="110" value="${esc(value)}">`;
     else control=`<select data-ap="${path}">${choices.map((o,i)=>`<option value="${i}" ${o===value?'selected':''}>${esc(display(o))}</option>`).join('')}</select>`;
   }
   return `<label class="apField ${current!==value?'changed':''}"><span>${tr(...label)}</span>${control}</label>`;
 }
 function researchHint(d){
   const s=active();
   const t=s&&Research.expTasks(s).find(t=>t.status==='in_progress');
   const message=tr('科研过滤器只决定研究室项目的优先级。请在游戏里选好研发方向，让符合要求的舰船实际出战赚经验。','Project priority affects lab choices. Faction EXP needs eligible ships in battle.','研究優先度は研究室の候補に適用。戦術データは対象艦の実戦で獲得します。');
   if(!s)return `<p>${message}</p>`;
   const option='series_'+s.series+'_blueprint_only';
   const config=selected(d);
   const can=config?.options[preset]?.includes(option)&&config.options[cube]?.includes('do_not_use');
   const qualifies=t&&owned.filter(x=>def(x)&&Research.qualifies(x,t,t.side==='main'?0:3)).slice(0,4);
   return `<h3>${esc(nm(def(s)))} · S${s.series}　${tr('强化蓝图缺口','Prints needed','強化ユニット不足')} ${formatNum(s.gap_dev)}</h3>
    ${t?`<p>${esc(nm(t.desc))} · ${tr('还差','Remaining','残り')} ${formatNum(t.progress==null?null:Math.max(0,t.target-t.progress))} EXP</p>
     <p>${tr('符合条件','Eligible','対象艦')}　${esc(qualifies.map(shipName).join(' / '))}</p>`:''}
    <p>${message}</p><div class="row wrap">
    ${can?btn('ap:prints','BookOpen',tr('草拟蓝图优先并保留魔方','Draft prints without cubes','強化ユニット優先・キューブ温存案')):''}
    ${t?btn('train:'+s.group+':'+t.id,'Layers',tr('安排阵营经验队','Faction EXP fleet','戦術データ編成')):''}</div>`;
 }

 function hint(d){
   const s=selected(d),v=s?.values||{};
   const progress=s?.progress?.replace(/^已完成百分之(.+)$/,'$1%');
   if(d.tab==='research')return researchHint(d);
   if(d.tab==='transfer')return `<h3>${tr('把船坞交给 AzurPilot','Dock handoff','ドックの受け渡し')}</h3>
     <p>${tr('下载后，在 AzurPilot 打开「舰队管理 → 舰船数据 → 扫描更新 → 导入舰船清单」。检查重名、改造、待核对项和原有零散经验，重复导入可能新增副本或覆盖经验与来源。船坞清单不包含编队、装备或账号凭证。','In AzurPilot go to Fleet management → Ship data → Scan update → Import ship list. Review duplicates, retrofits and existing EXP. Re-imports may add copies or overwrite EXP and source. No fleets, gear or credentials included.','AzurPilotの艦隊管理 → 艦船データ → スキャン更新で艦船一覧を取込。同名・改造を確認。再取込時は重複と経験値・入手元の上書きに注意。編成・装備・認証情報は含みません。')}</p>
     ${btn('ap:export','FileDown',tr('导出船坞 JSON','Export dock JSON','ドック出力'))}
     <p>${tr('指挥喵自动训练','Automatic cat training','オフニャ自動訓練')}　${esc(display(v['Meowfficer.MeowfficerTrain.Enable']))}</p>
     <p>${tr('Harbor 的保留标记只在本机生效。请先在游戏里锁猫，这里不更改训练和陪玩。','Protect cats in the game. Local pins do not change training or enhancement.','ゲーム内でロックしてください。保護マークはローカルのみで、訓練や強化は変更しません。')}</p>
     ${btn('ap:cats','Paw',L('cats'))}`;
   if(d.tab==='explore')return `<h3>${tr('每月开荒进度','Monthly exploration','月初探索')}　${esc(progress||'—')}</h3>
     <p>${tr('首次使用请先完成大世界主线、模拟战和塞壬试验场。','Finish the story, mock battle and testing grounds first.','先にメイン任務、模擬戦と実験場を完了してください。')}</p>
     <p>${tr('第 1 队建议摆续航队。确认游戏里队号一致。普通开荒无需买记录仪，用过才勾选。强制运行会额外消耗行动力。','Use a sustain team in fleet 1. Verify the in-game number. The logger is optional. Forcing runs costs extra AP.','第1艦隊に継戦型を配置。ゲーム内の番号を確認。記録装置は任意。強制出撃は行動力を追加消費します。')}</p>
     <p>${tr('智能开荒','Smart exploration','スマート探索')}　${esc(display(v['OpsiScheduling.OpsiSmartExplore.Enable']))}</p>
     <p>${tr('每月开荒与智能开荒二选一。跨月每日是单独的任务，下次计划','Use one exploration mode. Month-end dailies are separate. Next run','月初探索とスマート探索は排他。月替わりデイリーの次回予定')}　${esc(s?.crossNext||'—')}</p>
     <div class="row wrap">${s?btn('ap:gentle','Fuel',tr('草拟常规开荒','Draft normal runs','通常探索案')):''}${btn('siren','Compass',tr('查看四队','View fleets','艦隊を見る'))}</div>`;
   return `<h3>${tr('按游戏中的队号出击','Use in-game fleet numbers','ゲーム内の番号を使用')}</h3>
    <p>${tr('按 Harbor 默认分工，1 队道中、2 队炮击、3 队航空、4 队支援。先在游戏里摆好，再把对应编号填入脚本。','Harbor suggests 1 sustain, 2 shelling, 3 aviation, 4 support. Set them up in game before changing numbers.','基本は1道中・2砲撃・3航空・4支援。先にゲーム内で編成を合わせてください。')}</p>
    <p>${tr('CallSubmarine 在轮到它时呼叫潜艇。下面两种草案均放在首队之后。','CallSubmarine requests submarines at its position in the order. Both drafts call after the first fleet.','CallSubmarine の位置で潜水支援を要請。両案とも最初の艦隊の後です。')}</p>
    <div class="row wrap">${s?.options[filter]?btn('ap:guns','Target',tr('炮队先打','Guns first','砲撃優先'))+btn('ap:air','Sailboat',tr('航队先打','Carriers first','航空優先')):''}
    ${btn('siren','Compass',tr('查看四队','View fleets','艦隊を見る'))}</div>`;
 }
 function diff(d,patch){
   const label=path=>tr(...Object.values(fields).flat().find(f=>f[0]===path).slice(1));
   const stay=fields.research.filter(([path])=>[cube,'Research.Research.UseCoin','Research.Research.UsePart'].includes(path))
     .map(([path])=>label(path)+' · '+display(selected(d).values[path])).join('　');
   return `<h3>${tr('将修改','Changes to','変更先')}　${esc(selected(d).name)}.json · ${Profiles.region()}</h3>
    ${d.smart?`<p class="apReason">${esc(d.smart)}<br>${tr('保持原设置','Unchanged','現状維持')}　${esc(stay)}</p>`:''}
    ${patch.map(c=>`<div class="apDiff"><strong>${label(c.path)}</strong><span>${esc(display(c.expected))}</span>${ic('ArrowRight',15)}<b>${esc(display(c.value))}</b></div>`).join('')}
    <p>${tr('保存会影响脚本之后的调度和资源消耗。建议先暂停该实例并保存 WebUI 编辑。不会启动脚本、替换游戏编队或重置进度。','Changes affect future tasks and resource use. Pause the instance and save WebUI edits first. No script launch, fleet replacement or progress reset.','次の実行と資源消費に影響します。該当インスタンスを一時停止し、WebUIの編集を保存してください。スクリプトの起動・ゲーム内編成変更・進捗初期化は行いません。')}</p>
    <label class="soCheck"><input type="checkbox" id="apConfirm">${tr('已核对实例、队号和资源消耗','I checked the instance, fleets and costs','対象・艦隊・消費を確認しました')}</label>`;
 }
 function render(d){
   const inst=selected(d),patch=changes(d),busy=d.pending;
   const head=heading();
   if(busy||d.instances===null)return {head,body:`<p>${tr('正在核对配置…','Checking settings…','設定を確認中…')}</p>`,after:()=>{if(!busy)request(d)}};
   const pick=inst?`<select id="apInstance" aria-label="AzurPilot" ${patch.length?'disabled':''}>${d.instances.map((s,i)=>`<option value="${i}" ${d.index===i?'selected':''}>${Profiles.region()} · ${esc(s.name)}.json</option>`).join('')}</select>`:'';
   const nav=Object.entries(tabs()).map(([id,t])=>btn('ap:tab:'+id,'',t,d.tab===id?'primary':'')).join('');
   const alert=d.error||d.notice;
   const missing=tr('未找到本服可识别的配置。请检查 HARBOR_AZURPILOT_DIR 及客户端包名。','No matching regional instance. Check HARBOR_AZURPILOT_DIR and the selected client.','該当地域の設定なし。HARBOR_AZURPILOT_DIR とクライアントを確認してください。');
   const body=d.review?diff(d,patch):`<div class="line wrap"><div class="row wrap">${nav}</div>${pick}</div>
     ${!inst?`<p>${missing}</p>`:''}
     ${alert?`<p role="status" class="${d.error?'apWarn':'apOk'}">${esc(alert)}</p>`:''}
     ${d.tab==='research'?root.ResearchPlan?.panel(inst,true)||'':''}
     <section class="soIntro">${hint(d)}</section>
     ${inst?fields[d.tab].map(f=>input(d,f)).join(''):''}`;
   const foot=d.review?btn('ap:edit','ChevronLeft',tr('返回修改','Back','戻る'))+`<button id="apWrite" data-act="ap:write" class="primary" disabled>${tr('确认写入 AzurPilot','Apply to AzurPilot','AzurPilot に反映')}</button>`:
    btn('ap:reload','RefreshCw',patch.length?tr('放弃草稿并重读','Discard & reload','下書きを破棄'):tr('重新读取','Reload','再読込'))+
    (d.undo&&!patch.length?btn('ap:undo','Undo2',tr('预览撤销','Review undo','元に戻す')):'')+
    `<span class="grow"></span><button class="primary" data-act="ap:review" ${patch.length?'':'disabled'}>${tr('核对修改','Review','確認')} · <span id="apCount">${patch.length}</span></button>`;
   return {head,body,foot,after:()=>bind(d)};
 }
 function bind(d){
   if(d.tab==='research'&&!d.review)root.ResearchPlan?.bind(dialog,selected(d),true);
   if($('apConfirm'))$('apConfirm').onchange=e=>$('apWrite').disabled=!e.target.checked;
   if($('apInstance'))$('apInstance').onchange=e=>{d.index=+e.target.value;d.undo=null;d.notice='';redraw(d)};
   for(const node of dialog.querySelectorAll('[data-ap]')){
     const key=node.dataset.ap;
     node.oninput=()=>{
       const value=key===filter?node.value.trim():selected(d).options[key][+node.value];
       d.draft[key]=value;
       node.closest('label').classList.toggle('changed',value!==selected(d).values[key]);
       const n=changes(d).length;
       $('apCount').textContent=n;
       $('apCount').closest('button').disabled=!n;
       $('apInstance').disabled=!!n;
     };
   }
 }
 function act(d,k,v){
   if(d.pending)return;
   if(k==='reload'||k==='write')return request(d,k==='write');
   if(k==='export')return PilotExport.download();
   if(k==='cats'){closeAll();navigate('cats');return}
   d.error='';d.notice='';d.scroll=0;
   if(k==='tab')d.tab=v;
   if(k==='edit'){
     d.review=false;
     if(d.smart){d.smart='';d.draft={}}
   }
   if(k==='smart'&&d.tab==='research'&&!d.review){
     if(changes(d).length){
       d.error=tr('请先核对已有修改，或放弃草稿并重读。','Review existing edits or discard and reload first.','先に現在の変更を確認するか、破棄して再読込してください。');
     }else{
       const offer=root.ResearchPlan.proposal(selected(d));
       if(offer.draft){
         d.draft=offer.draft;d.smart=offer.message;d.review=true;
       }else d.notice=offer.message;
     }
   }
   if(k==='undo'&&d.undo)d.draft={...d.undo};
   if(k==='review'||k==='undo')d.review=changes(d).length>0;
   const set=(path,value)=>{
     const options=selected(d)?.options[path];
     if(options&&(!options.length||options.includes(value)))d.draft[path]=value;
     else d.error=tr('部分选项不可写，请在 AzurPilot 核对。','Some options are read-only. Check AzurPilot.','一部変更不可。AzurPilotで確認してください。');
   };
   if(k==='prints'&&active()){
     set(preset,'series_'+active().series+'_blueprint_only');
     set(cube,'do_not_use');
   }
   if(k==='gentle'){
     set('OpsiExplore.Scheduler.Enable',true);
     set('OpsiExplore.OpsiFleet.Fleet',1);
     set('OpsiExplore.OpsiFleet.Submarine',false);
     set('OpsiExplore.OpsiExplore.ForceRun',false);
     set('OpsiExplore.OpsiExplore.AllowHazard1Leveling',false);
     set('OpsiGeneral.OpsiGeneral.BuyActionPointLimit',0);
   }
   if(k==='guns'||k==='air')set(filter,k==='guns'?'Fleet-2 > CallSubmarine > Fleet-3 > Fleet-4 > Fleet-1':'Fleet-3 > CallSubmarine > Fleet-2 > Fleet-4 > Fleet-1');
   if(['prints','gentle','guns','air'].includes(k)&&!changes(d).length)d.notice=tr('已与这份建议一致。','Already matches.','提案と一致しています。');
   redraw(d);
 }
 root.Pilot={start,render,act};
})(window);
