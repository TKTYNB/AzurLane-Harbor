/* Regional public-data refresh controls. Checking never schedules an update. */
(function(root){
 'use strict';
 const titles={
  enemies:['更新敌方资料','Update enemies','敵データの更新'],
  updates:['更新中心','Update center','更新センター'],
  events:['只更新活动','Events only','イベントのみ更新'],
  ships:['更新舰船','Update ships','艦船を更新'],
  equipment:['更新装备','Update gear','装備を更新']
 };
 const sections=[
  ['events','Flag',['活动海域','Events','イベント'],['开放时间、出击条件与周回油耗上限','Schedules, sortie rules and clearing caps','開催期間・出撃条件・周回燃料上限']],
  ['banners','Sparkles',['限时建造','Limited builds','期間限定建造'],['当期限时建造名单与时间','Featured ships and dates','対象艦と開催期間']],
  ['ships','Ship',['舰船','Ships','艦船'],['图鉴、获取途径、科研、常驻池、舰船属性与主线普通及困难关卡','Catalog, sources, research, permanent pools, stats and Normal / Hard stages','図鑑・入手方法・研究・通常建造・艦船性能・通常とハードの海域']],
  ['equipment','Wrench',['装备','Gear','装備'],['装备、特殊兵装、武器属性与研发路线','Gear, augments, weapon stats and Gear Lab','装備・特殊装備・武器性能・装備開発']]
 ];
 const latest=new Map(),checked=new Set();
 const preference=()=> 'harborCheckUpdates:'+Profiles.region();
 const enabled=()=>localStorage.getItem(preference())==='1';
 function title(kind){
  if(kind==='banners')return L('bannerUpdate');
  if(kind==='update')return L('fullUpdate');
  return titles[kind]?tr(...titles[kind]):''
 }
 function missingShips(){
  if(typeof cat==='undefined'||!cat?.ships)return 0;
  const missing=new Set();
  const now=Date.now();
  for(const pool of bannerData?.pools||[]){
   if(Date.parse(pool.end)<=now)continue;
   for(const ship of pool.ships||[])if(!cat.ships[ship.group])missing.add(ship.group)
  }
  return missing.size
 }
 function warning(){
  if(session.regions?.[Profiles.region()]===false)return tr(
   '本服的基础资料不完整。请先全量更新。','Regional data is incomplete. Run a full update first.',
   'この地域の基礎データが不足しています。先に一括更新してください。');
  const n=missingShips();
  return n?tr(`本服卡池有 ${n} 艘舰船尚未收录，请更新舰船图鉴。`,
   `${n} featured ${n===1?'ship is':'ships are'} missing from the local catalog. Update ships to include ${n===1?'it':'them'}.`,
   `建造対象のうち ${n} 隻が図鑑にありません。艦船データを更新してください。`):''
 }
 function releaseText(local,remote){
  if(!remote)return '';
  const changed=[];
  for(const [key,,name] of sections.slice(0,2)){
   const version=local?.[key]?.revision;
   if(version&&version!==remote.revision)changed.push(tr(...name))
  }
  const source=tr('公开资料版本','Public release','公開データ')+' '+remote.region+' '+remote.version;
  return changed.length?source+' · '+changed.join(' / ')+tr('与本地版本不同',' differs from local data','はローカルと異なります'):source
 }
 async function check(local){
  const remote=await api('update_check');
  if(remote.region!==Profiles.region())return '';
  latest.set(remote.region,remote);
  return releaseText(local,remote)
 }
 async function startup(){
  const code=Profiles.region();
  if(!enabled()||checked.has(code)||session?.state?.running)return;
  checked.add(code);
  try{
   const local=await api('updates');
   await check(local);
   const remote=latest.get(code);
   if(remote&&['events','banners'].some(k=>local[k]?.revision&&local[k].revision!==remote.revision))
    toast(tr('本服公开资料有变化，可前往更新中心查看。','Regional data changed. See the update center.','公開データが変わりました。更新センターで確認できます。'))
  }catch{/* An offline startup should remain quiet. */}
 }
 function dateStamp(item){
  const date=item?.date;
  const value=date?.includes('T')?Profiles.clock(date):date;
  return [item?.version,value||'—'].filter(Boolean).join(' · ')
 }
 function center(){
  const code=Profiles.region(),message=warning();
  const label=tr('启动时检查本服版本','Check this region on startup','起動時にこの地域の更新を確認');
  const help=tr('只向 GitHub 查询区服版本，不上传账号或自动更新。结果缓存 15 分钟。','Checks GitHub for the regional release. Results are cached for 15 minutes. No account data is sent or updates installed.','GitHub の地域別バージョンを確認し、結果を15分間保存します。アカウント情報の送信や自動更新は行いません。');
  const rows=sections.map(([kind,icon,name,summary])=>`<button class="up-row" data-act="${kind}" title="${esc(title(kind))}">
    ${ic(icon,20)}<span><strong>${tr(...name)}</strong><small>${tr(...summary)}</small></span>
    <time data-date="${kind}">—</time>${ic('ChevronRight',16)}</button>`).join('');
  const body=`<section class="up-center">
   <div class="up-meta"><b>${code} · ${Profiles.label(code)}</b><span>${tr('资料时间','Data dates','データ日時')} · ${Profiles.zone()}</span></div>
   ${message?`<p class="up-warning">${esc(message)}</p>`:''}
   <div class="up-options">${rows}</div>
   <div class="up-check"><label><input type="checkbox" data-start-check ${enabled()?'checked':''}>${label}</label>
   <button data-check-release>${ic('RefreshCw',15)}${tr('检查版本','Check now','更新を確認')}</button></div>
   <p>${help}</p><div class="up-release" role="status"></div>
  </section>`;
  async function after(){
   const node=dialog.querySelector('.up-center');
   if(!node)return;
   const status=node.querySelector('.up-release');
   const button=node.querySelector('[data-check-release]');
   node.querySelector('[data-start-check]').onchange=e=>localStorage.setItem(preference(),e.target.checked?'1':'0');
   let local;
   button.onclick=async()=>{
    button.disabled=true;
    status.textContent=tr('正在检查…','Checking…','確認中…');
    try{status.textContent=await check(local)}
    catch{status.textContent=tr('无法查询公开版本，本地资料保持不变。','Could not check the release. Local data is unchanged.','公開版を確認できませんでした。ローカルデータに変更はありません。')}
    finally{button.disabled=false}
   };
   try{
    local=await api('updates');
    if(!node.isConnected||local.region!==code)return;
    for(const date of node.querySelectorAll('[data-date]'))date.textContent=dateStamp(local[date.dataset.date]);
    if(!button.disabled&&latest.has(code))status.textContent=releaseText(local,latest.get(code))
   }catch{status.textContent=tr('未能读取资料时间。','Could not read local dates.','データ日時を取得できませんでした。')}
  }
  return {head:title('updates'),body,foot:btn('update','Layers',L('fullUpdate'),'primary'),after}
 }
 function render(d){
  if(d.view==='updates')return center();
  const kind=d.view,event=kind==='events',missing=warning();
  const detail={
   events:tr('刷新活动开放时间、两队出击条件、海域和周回油耗上限。保留已过期的活动记录。不会下载舰船、装备图鉴或更新卡池。',
    'Refresh schedules, two-fleet restrictions, maps and clearing caps. Closed events are archived. Catalogs and build pools are unchanged.',
    '開催期間・2艦隊の出撃条件・海域・周回燃料上限を更新します。終了済みイベントは記録に残し、図鑑や建造は変更しません。'),
   ships:tr('更新舰船图鉴、属性、改造、获取途径、科研、常驻建造及主线普通与困难关卡。同步更新共用的技能与物品资料。装备图鉴、活动时间与限时建造保持不变。',
    'Update ships, stats, retrofits, sources, research, permanent builds and Normal / Hard stages, plus shared skills and items. Gear, event schedules and limited builds stay unchanged.',
    '艦船図鑑・性能・改造・入手方法・研究・通常建造・通常とハードの海域と、共通のスキル・アイテムを更新します。装備図鑑・開催期間・期間限定建造は変更しません。'),
   equipment:tr('更新装备、特殊兵装、武器属性与研发路线。同步更新共用的技能与物品资料。舰船图鉴、活动时间与建造池保持不变。',
    'Update gear, augments, stats and Gear Lab, plus shared skills and items. Ships, schedules and build pools stay unchanged.',
    '装備・特殊装備・武器性能・装備開発と、共通のスキル・アイテムを更新します。艦船図鑑・開催期間・建造は変更しません。')
  }[kind];
  const review=event&&session.hasSnapshot?`<label class="up-review"><input type="checkbox" data-rebuild-event ${d.rebuildEvent?'checked':''}>
    ${tr('更新后打开活动推荐','Open event recommendations after updating','更新後にイベント編成候補を開く')}</label>`:'';
  const body=`<section class="up-confirm"><strong>${Profiles.region()} · ${Profiles.label(Profiles.region())}</strong>
   <p>${detail}</p><p class="muted">${tr('校验通过后才替换本服资料。账号和编队保持不变。','Only verified files for this region are replaced. Account and fleet plans stay local and unchanged.','検証した地域別データのみ反映します。アカウントや編成は変更しません。')}</p>
   ${missing?`<p class="up-warning">${esc(missing)}</p>`:''}${review}</section>`;
  function after(){
   const box=dialog.querySelector('[data-rebuild-event]');
   if(box)box.onchange=()=>{d.rebuildEvent=box.checked}
  }
  const primary=session.regions?.[Profiles.region()]===false?btn('update','Layers',L('fullUpdate'),'primary'):
   btn('start:'+kind,'RefreshCw',title(kind),'primary');
  return {head:title(kind),body,foot:btn('back','',L('cancel'))+primary,after}
 }
 root.Updates={title,render,startup};
})(window);
