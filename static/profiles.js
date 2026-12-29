// Keep a tab's selection stable when a second Harbor tab switches accounts.
(function(root){
 'use strict';
 const currentKey='harborProfile',legacy='legacy-jp',regions=['JP','CN','EN'];
 const valid=id=>/^(?:legacy-jp|new-(?:JP|CN|EN)|(?:jp|cn|en)-[0-9a-f]{20})$/.test(id);
 function selected(){
  const stored=sessionStorage.getItem(currentKey)||localStorage.getItem(currentKey);
  const value=valid(stored)?stored:legacy;
  sessionStorage.setItem(currentKey,value);
  return value
 }
 let active=selected();
 const id=()=>session?.profile||active;
 const region=()=>session?.region||'JP';
 const key=name=>id()===legacy?name:`${name}:${id()}`;
 function remember(value){
  active=value;
  sessionStorage.setItem(currentKey,value);
  localStorage.setItem(currentKey,value)
 }
 function reset(){
  remember(legacy);
  if(session)session.profile=legacy
 }
 function switchTo(value){
  if(job||!valid(value))return;
  remember(value);
  root.location.reload()
 }
 function label(code){
  if(code==='CN')return tr('B 服','Bilibili','中国版');
  if(code==='EN')return tr('国际服','Global','グローバル版');
  return tr('日服','Japan','日本版')
 }
 // Public schedules use fixed server offsets, independent of browser locale.
 const zone=()=>({JP:'JST',CN:'UTC+8',EN:'UTC−7'})[region()];
 const news=()=>({JP:'https://azurlane.jp/news/',CN:'https://game.bilibili.com/blhx/',EN:'https://azurlane.yo-star.com/news/'})[region()];
 function clock(value=Date.now()){
  const ms=new Date(value).getTime();
  if(!Number.isFinite(ms))return '';
  const hours={JP:9,CN:8,EN:-7}[region()];
  return new Date(ms+hours*3600000).toISOString().slice(0,16).replace('T',' ')
 }
 function button(){
  const profile=session?.profiles?.find(p=>p.id===id());
  const title=tr('切换账号','Switch account','アカウントを切り替え');
  const name=profile?.name||label(region());
  return `<button class="pf-button" ${attr('profiles',title+' · '+name)} aria-label="${esc(title+' · '+name)}" ${job?'disabled':''}>
   ${ic('UserRound',16)}<span>${esc(region())}</span>${ic('ChevronDown',14)}</button>`
 }
 const start=()=>({editing:null,saving:false});
 function editRow(d,p){
  const label=tr('显示名称','Display name','表示名');
  return `<div class="pf-edit">
    <input id="pf-name" maxlength="40" value="${esc(p.name)}" aria-label="${label}" ${d.saving?'disabled':''}>
    ${mini('pf:cancel','X',L('cancel'))}
    <button class="primary" data-act="pf:save" ${d.saving?'disabled':''}>${tr('保存','Save','保存')}</button>
   </div>`
 }
 function row(d,p){
  const current=p.id===id();
  const date=(p.captured||'').slice(0,16).replace('T',' ');
  const text=tr('切换','Switch','切替');
  const title=tr('重命名','Rename','名前を変更')+' · '+p.name;
  const action=current?
   `<span class="pf-current">${ic('Check',16)}${tr('当前','Current','選択中')}</span>`:
   btn('pf:switch:'+p.id,'',text,'',text+' · '+p.name);
  const detail=`<div class="pf-detail">
    <div class="pf-name"><strong>${esc(p.name)}</strong>${mini('pf:edit:'+p.id,'Pencil',title)}</div>
    <small>Lv.${esc(p.level)} · ${esc(date)}</small></div>${action}`;
  return `<li ${current?'aria-current="true"':''}><span class="pf-code">${esc(p.region)}</span>
    ${d.editing===p.id?editRow(d,p):detail}</li>`
 }
 function blank(code){
  const value='new-'+code,here=value===id();
  const available=session.regions?.[code];
  const status=available?tr('资料已就绪','Data ready','データあり'):tr('需更新资料','Update needed','要更新');
  return `<button data-act="pf:switch:${value}" ${here?'aria-current="true" disabled':''}>
    <strong>${code}</strong><span>${label(code)}</span>
    <small>${here?tr('当前区服','Selected','選択中'):status}</small></button>`
 }
 function render(d){
  const profiles=session.profiles||[];
  const head=tr('本地账号','Local accounts','ローカルアカウント');
  const heading=tr('添加账号','Add an account','アカウントを追加');
  const guide=tr('选择区服，打开对应的游戏客户端，再点「同步账号」。Harbor 会按登录角色分别保存快照和编队。',
    'Choose a region, open its game client, then sync. Harbor keeps a separate snapshot and fleet plans for each player.',
    '地域を選び、該当するゲームを開いて同期します。データと編成はプレイヤーごとに保存されます。');
  const note=tr('B 服和国际服同步尚未实机验证。','Sync on CN and EN has not been tested on a device.',
    '中国版とグローバル版の同期は実機未検証です。');
  const list=profiles.length?`<ul class="pf-list">${profiles.map(p=>row(d,p)).join('')}</ul>`:'';
  const body=`${list}<div class="pf-new"><h3>${heading}</h3>
   <p>${guide}</p><div class="pf-regions">${regions.map(blank).join('')}</div>
   <p class="pf-note">${ic('Info',15)}${note}</p></div>`;
  const foot=btn('sync','RefreshCw',L('sync'),'primary');
  function after(){
   const input=$('pf-name');
   if(!input||d.saving)return;
   input.select();
   input.onkeydown=e=>{
    if(e.key==='Enter'&&!e.isComposing){e.preventDefault();act(d,'save')}
   }
  }
  return {head,body,foot,after}
 }
 async function save(d){
  const input=$('pf-name'),name=input?.value.trim();
  if(!name||name.length>40){
   input?.focus();
   return toast(tr('请输入 1 至 40 个字符','Enter 1–40 characters','1～40文字で入力してください'))
  }
  d.saving=true;
  input.disabled=true;
  try{
   const headers={'X-Harbor':session.token,'X-Harbor-Profile':id(),'Content-Type':'application/json'};
   const res=await fetch('/api/profiles',{method:'POST',headers,body:JSON.stringify({id:d.editing,name})});
   if(!res.ok)throw Error();
   session.profiles=(await res.json()).profiles;
   d.editing=null;
   renderTop()
  }catch{
   toast(tr('名称未保存，请稍后重试','Could not save the name. Try again.','名前を保存できませんでした。再試行してください。'))
  }finally{
   d.saving=false;
   if(modalStack.at(-1)===d)showModal()
  }
 }
 function act(d,action,value){
  if(job||!d||d.saving)return;
  if(action==='switch')return switchTo(value);
  if(action==='save'&&d.editing)return save(d);
  d.editing=action==='edit'?value:null;
  showModal()
 }
 root.Profiles={id,key,region,switchTo,reset,button,start,render,act,label,clock,zone,news};
})(window);
