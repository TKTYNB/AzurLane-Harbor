/* The sync worker supplies the countdown. This view never starts a job or a timer. */
(function(root){
 'use strict';

 function empty(){
  const code=root.Profiles?.region()||'JP';
  const refresh=root.Profiles&&session?.regions?.[code]===false;
  const heading=code+' · '+tr('首次同步账号','First sync','アカウントの初回同期');
  const text=refresh?tr(
   '此区服的本地资料尚未就绪。请先全量更新资料库，再同步游戏账号。',
   'Run a full update for this region before syncing your account.',
   'この地域のデータを一括更新してからアカウントを同期してください。'):tr(
   '还没有本地快照。请先启动游戏所在的模拟器，打开对应区服的客户端，再查看同步步骤。',
   'No local snapshot yet. Open Azur Lane in the emulator where you play, then review the sync steps.',
   'まだ同期データがありません。普段お使いのエミュレーターで『アズールレーン』を開き、同期手順を確認してください。');
  return `<section class="sg-empty">
   ${ic('Ship',36)}<h1>${heading}</h1><p>${text}</p>
   ${refresh?btn('update','RefreshCw',L('fullUpdate'),'primary'):btn('sync','RefreshCw',L('sync'),'primary')}
   ${btn('profiles','UserRound',tr('切换账号','Switch account','アカウントを切り替え'))}
  </section>`;
 }

 function intro(){
  const start=esc(L('start')), saved=esc(L('saved'));
  const steps=[
   [tr('打开游戏所在的模拟器','Open the emulator where you play','ゲームを入れたエミュレーターを起動'),
    tr('启动对应区服的《碧蓝航线》，等资源下载完成。先结束战斗，关闭模拟器里的无关应用。',
       'Launch Azur Lane for your region. Finish downloads and battles, then close unrelated apps in the emulator.',
       '普段お使いのエミュレーターで『アズールレーン』を開きます。ダウンロードや戦闘を終え、同じインスタンスの別のアプリを閉じてください。')],
   [tr(`点「${start}」，切回模拟器`,`Select “${start}” and switch to the emulator`,`「${start}」を押し、エミュレーターに戻る`),
    tr('Harbor 会自动重启游戏，保留游戏数据。请保持两个窗口打开，不用自己重启。',
       'Harbor restarts the game automatically and keeps your game data. Leave both windows open.',
       'Harbor がデータを消さずにゲームを再起動します。両方のウィンドウを開いたままお待ちください。')],
   [tr('90 秒内手动点进母港','Enter port manually within 90 seconds','90秒以内に手動で母港へ進む'),
    tr(`重启也计时。标题画面一出现就点进母港。进港后先别操作，等 Harbor 提示「${saved}」。`,
       `The restart counts toward the limit. Tap the title screen as soon as it appears. Stay in port without tapping until Harbor says “${saved}”.`,
       `再起動の時間も含みます。タイトル画面が表示されたらすぐにタップし、母港で Harbor の「${saved}」が出るまで操作せずに待ちます。`)]
  ];
  const privacy=tr(
   '同步会在本机临时记录整个实例的网络流量，可能包含登录信息，也可能短暂断线。只解析所选游戏的下行数据，不写入游戏。正常结束后删除临时记录，请勿强制退出。',
   'Harbor temporarily records all traffic from this instance on this PC. It may include login details and briefly interrupt the connection. Harbor reads only responses for the selected game and never writes to the game. It deletes the recording on normal completion. Do not force quit.',
   'この端末でインスタンス全体の通信を一時記録します。ログイン情報が含まれたり、一時的に切断されたりする場合があります。解析は選択したゲームの受信データのみで、ゲームへの書き込みはありません。正常終了時に記録を削除するため、強制終了しないでください。');
  const risk=tr(
   'Harbor 是非官方工具。分析游戏通信可能违反所在区服的条款，账号有被限制或封禁的风险。异常退出可能留下含敏感信息的临时文件。作者无法保证账号安全、数据完整或持续兼容。不能接受风险时请取消。',
   'Harbor is unofficial. Analyzing game traffic may violate regional terms and could lead to restrictions or a ban. A crash can leave sensitive files behind. Account safety, data integrity and compatibility are not guaranteed. Cancel if you do not accept these risks.',
   '非公式ツールです。通信の解析は利用規約に抵触し、アカウントが制限・停止されるおそれがあります。異常終了時には機密情報を含むファイルが残る場合があります。アカウントの安全性、データの完全性や互換性は保証されません。同意できない場合はキャンセルしてください。');
  const consent=tr('我已了解风险，确认本次仅同步自己的账号','I understand the risks and am syncing only my own account.','リスクを理解し、自分のアカウントのみ同期します。');
  return `<div class="sg-guide">
   <section class="sg-risk" aria-labelledby="sgRisk">
    <strong id="sgRisk">${tr('账号风险与免责声明','Account risks and disclaimer','アカウントのリスクと免責事項')}</strong>
    <p>${risk}</p>
    <p>${privacy}</p>
    <a href="https://github.com/TKTYNB/AzurLane-Harbor/blob/main/docs/SYNC_RISKS.md" target="_blank" rel="noopener noreferrer">${tr('数据处理与区服条款','Data handling and terms','データの取扱いと規約')} ↗</a>
    <label class="sg-confirm"><input type="checkbox" id="syncConsent" autocomplete="off">${consent}</label>
   </section>
   <ol class="sg-steps">${steps.map(([title,text],i)=>`<li>
    <span class="sg-number" aria-hidden="true">${i+1}</span>
    <div><strong>${title}</strong><p>${text}</p></div></li>`).join('')}</ol>
  </div>`;
 }

 function runningStep(message){
  const time=message.match(/^请点进港区\s*·\s*剩余\s*(\d+)\s*秒$/);
  if(time){
   return {
    step:1, seconds:time[1],
    title:tr('现在请在模拟器里点进母港','Enter port in the emulator now','エミュレーターで母港へ進んでください'),
    text:tr('看到标题画面就点进去。若已到母港，停在原处等 Harbor 自动校验，无需打开船坞。',
            'Tap the title screen when it appears. If you’re already in port, stay there while Harbor checks your data. No need to open the dock.',
            'タイトル画面が表示されたらタップしてください。すでに母港にいる場合は、ドックを開かずそのまま確認をお待ちください。')
   };
  }
  if(message==='正在重启游戏'||message==='正在重启日服'){
   return {
    step:0,
    title:tr('切回模拟器，等标题画面出现','Switch to the emulator and wait for the title screen','エミュレーターに戻り、タイトル画面を待ってください'),
    text:tr('Harbor 正在重启游戏，不用自己打开。标题画面一出现就点进母港。',
            'Harbor is restarting the game for you. Tap the title screen as soon as it appears to enter port.',
            'Harbor がゲームを再起動しています。自分で起動せず、タイトル画面が出たらすぐにタップして母港へ進んでください。')
   };
  }
  if(message==='正在校验数据'||message==='正在保存'){
   return {
    step:2,
    title:message==='正在保存'?tr('正在保存到本机','Saving on this PC','この端末に保存中'):
                              tr('已收到登录数据，正在校验','Checking the received data','受信したデータを確認中'),
    text:tr('保持 Harbor 打开，保存成功后页面会自动刷新。',
            'Keep Harbor open. The page will refresh after the snapshot is saved.',
            'Harbor を開いたままにしてください。保存が完了すると画面が自動で更新されます。')
   };
  }
  return {
   step:0,
   title:tr('正在检查模拟器连接','Checking the emulator connection','エミュレーターへの接続を確認中'),
   text:tr('请保持模拟器和游戏打开，等 Harbor 自动重启游戏。',
           'Keep the emulator and the game open. Harbor will restart the game automatically.',
           'エミュレーターとゲームを開いたまま、Harbor がゲームを再起動するまでお待ちください。')
  };
 }

 function failure(message){
  let title=message||L('error'),help='';
  if(message.includes('未收到完整登录数据')||message.includes('48 MB')){
   title=message.includes('48 MB')?
    tr(message,'The temporary recording reached 48 MB.','一時記録が上限の48 MBに達しました。'):
    tr(message,'Harbor did not receive the full login data within 90 seconds.','90秒以内にログインデータを受信できませんでした。');
   help=tr('本次未覆盖已有快照。请先下载完游戏资源，确认网络稳定后重试。标题画面一出现就点进母港，90 秒包含重启时间。',
           'Any previous snapshot is unchanged. Finish downloads and check your connection before retrying. Tap the title screen as soon as it appears. The 90 seconds include the restart.',
           '前回のデータは変更されていません。ダウンロードを完了し、通信状態を確認してから再度同期してください。再起動を含めて90秒以内にタイトル画面をタップし、母港へ進みます。');
  }else if(message.includes('无法确认 MuMu 已停止')){
   title=tr(message,'MuMu may still be recording traffic.','MuMu の通信記録が続いている可能性があります。');
   help=tr('请立即关闭该 MuMu 实例并检查临时目录，确认记录停止后再试。',
           'Close this MuMu instance immediately and check the temporary folder. Confirm that recording has stopped before retrying.',
           'すぐにこの MuMu インスタンスを閉じ、一時フォルダーを確認してください。記録の停止を確認するまで再試行しないでください。');
  }else if(/账号身份|账号标识|目标档案不完整/.test(message)){
   title=tr(message,'Harbor could not verify the account. The snapshot was not saved.','アカウントを確認できないため、保存しませんでした。');
  }else if(message.includes('资料库缺失或损坏')){
   title=tr(message,'Local data for this region is missing or damaged. Run a full update.','この地域のデータが不足または破損しています。一括更新してください。');
  }else if(/游戏所在的模拟器|未找到碧蓝航线日服|未找到所选区服客户端|与 MuMu 的连接中断/.test(message)){
   title=tr(message,'Harbor could not connect to the selected game.','選択したゲームに接続できませんでした。');
   help=tr('请在游戏所在的模拟器中打开对应区服的客户端，确认 ADB 连接正常后重试。',
           'Open Azur Lane in the emulator where you play. Check the ADB connection and retry.',
           '普段お使いのエミュレーターで『アズールレーン』を開き、ADB の接続を確認してから再試行してください。');
  }
  return `<div class="sg-failure"><strong>${esc(title)}</strong>${help?`<p>${help}</p>`:''}</div>`;
 }

 function progress(job){
  const message=job?.message||'';
  if(job?.running===false){
   if(!job.ok)return failure(message);
   return `<div class="sg-complete">${ic('CircleCheck',20)} ${esc(L('saved'))}</div>`;
  }
  const {step,seconds,title,text}=runningStep(message);
  const labels=[
   tr('自动重启','Restart','自動再起動'),
   tr('手动进港','Enter port','母港へ'),
   tr('校验保存','Verify & save','確認・保存')
  ];
  const timer=seconds?`<div class="sg-time" role="timer">
    <span>${tr('剩余时间','Time left','残り時間')}</span>
    <strong>${seconds}</strong>${tr('秒','s','秒')}</div>`:'';
  return `<div class="sg-progress">
   <ol class="sg-track">${labels.map((label,i)=>`<li${i===step?' aria-current="step"':''}>
    <span class="sg-number" aria-hidden="true">${i<step?ic('Check',14):i+1}</span>${label}</li>`).join('')}</ol>
   <div class="sg-action"><strong>${title}</strong>${timer}</div>
   <p>${text}</p>
  </div>`;
 }

 root.SyncGuide={intro,progress,empty};
})(window);
