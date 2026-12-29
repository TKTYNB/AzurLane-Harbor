// Only the server resolves a discovery ID to a MuMu installation and local port.
(function(root){
 'use strict';
 const labels={
  ready:['游戏运行中','Game running','起動中'],
  installed:['请打开游戏','Launch the game','ゲームを起動してください'],
  no_app:['未找到游戏','Game not found','ゲームなし'],
  stopped:['未启动','Stopped','停止中'],
  booting:['正在启动','Starting up','起動中'],
  adb_error:['连接失败','Connection failed','接続失敗'],
  unsupported:['暂不支持','Unsupported','未対応'],
  busy:['正在使用','Busy','使用中']
 };
 const errors={
  not_found:['未找到 MuMu，请检查安装位置。','MuMu was not found. Check the installation.','MuMu が見つかりません。インストール先をご確認ください。'],
  query_failed:['未能读取模拟器列表，请确认 MuMu 能正常打开后重试。','Could not read the instance list. Check MuMu and retry.','一覧を取得できません。MuMu の起動を確認して再試行してください。'],
  preview:['预览模式下无法连接模拟器。','Emulator access is off in preview.','プレビューでは接続できません。']
 };
 function available(data){
  return data.instances.filter(r=>r.status==='ready'&&r.selectable&&/^[a-f0-9]{32}$/.test(r.id))
 }
 function view(data){
  const ready=available(data);
  const preselect=ready.length===1&&ready[0].id===data.selected;
  const idle=data.instances.filter(r=>!ready.includes(r));
  const id=r=>esc((r.region?r.region+' · ':'')+(r.name||'MuMu')+' · #'+r.index);
  const hint=tr('请打开游戏所在的模拟器和对应区服的客户端，再重新检测。','Launch the game for your region in MuMu, then refresh.','エミュレーターと対象のゲームを起動してから再検出してください。');
  let content='';
  if(ready.length){
   const label=tr('选择区服和模拟器','Choose a region and emulator','地域とエミュレーターを選択');
   const options=ready.map(r=>`<option value="${r.id}">${id(r)} · ${tr(...labels.ready)}</option>`);
   content=`<select aria-label="${label}" id="instanceSelect"><option value="" disabled ${preselect?'':'selected'}>${label}</option>${options.join('')}</select><p id="instanceRegion"></p>`
  }else content=`<p role="status">${errors[data.error]?tr(...errors[data.error]):hint}</p>`;
  if(idle.length){
   const details=idle.map(r=>`<div><span>${id(r)}</span><span>${tr(...(labels[r.status]||labels.unsupported))}</span></div>`);
   content+=`<details ${!ready.length&&idle.length<=3?'open':''}><summary>${tr('暂不可同步','Unavailable','同期不可')} · ${idle.length}</summary>${details.join('')}</details>`
  }
  return content
 }
 async function detect(d){
  const panel=$('instancePanel');
  const start=dialog.querySelector('[data-act="start:sync"]');
  const retry=dialog.querySelector('[data-act="detect"]');
  if(!panel||!start||!retry||retry.disabled)return;
  const consent=$('syncConsent');
  d.target=null;
  consent.checked=false;
  consent.disabled=true;
  start.disabled=retry.disabled=true;
  panel.textContent=tr('正在查找 JP、CN、EN 客户端…','Looking for JP, CN and EN clients…','JP・CN・EN 版を確認中…');
  let data;
  try{data=await api('instances')}
  catch{data={instances:[],error:'query_failed'}}
  if(!panel.isConnected||modalStack.at(-1)!==d)return;
  retry.disabled=false;
  panel.innerHTML=view(data);
  const select=$('instanceSelect');
  if(!select)return;
  function choose(){
   const target=available(data).find(r=>r.id===select.value);
   const code=target?.region;
   const info=$('instanceRegion');
   let hint=tr('请选择要同步的客户端。','Select the game to sync.','同期するクライアントを選択してください。');
   const needsData=code&&session.regions?.[code]===false;
   if(needsData){
    hint=tr('请先切换到 '+code+' 并全量更新资料库。','Switch to '+code+' and run a full data update first.',code+' に切り替え、先にデータを一括更新してください。')
   }else if(code){
    hint=tr('将按 '+code+' 登录角色保存，其他账号不变。','The snapshot will be saved to the signed-in '+code+' player. Other accounts stay unchanged.',code+' のログインキャラクターに保存します。他のアカウントは変更されません。');
    if(code!=='JP')hint+=tr('此区服同步尚未实机验证。',' Sync for this region has not been tested on a device.','この地域の同期は実機未検証です。')
   }
   info.textContent=hint;
   info.classList.toggle('sg-warning',!!needsData);
   d.target=needsData?null:target?.id||null;
   consent.disabled=!d.target;
   consent.checked=false;
   start.disabled=true
  }
  consent.onchange=()=>{start.disabled=!d.target||!consent.checked};
  select.onchange=choose;
  select.value=data.selected&&available(data).length===1?data.selected:'';
  choose()
 }
 function panel(){
  return `<section class="sg-instances"><div class="line"><b>${tr('同步目标','Sync target','同期先')}</b>${btn('detect','RefreshCw',tr('重新检测','Refresh','再検出'))}</div><div id="instancePanel" aria-live="polite"></div></section>`
 }
 root.Instances={panel,detect,available,view};
})(window);
