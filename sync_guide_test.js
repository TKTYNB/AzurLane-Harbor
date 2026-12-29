/* Pure rendering tests. No emulator, network, account or sync worker. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
const ctx={
 localStorage:{},ic:k=>`<svg>${k}</svg>`,
 esc:value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'),
 btn:(act,icon,label)=>`<button data-act="${act}">${label}</button>`
};
ctx.window=ctx;
vm.createContext(ctx);
for(const file of ['strings','sync_guide']){
 vm.runInContext(read(`static/${file}.js`),ctx,{filename:file+'.js'});
}
const {empty,intro,progress}=ctx.SyncGuide;
const running=message=>progress({kind:'sync',running:true,message});
const failed=message=>progress({kind:'sync',running:false,ok:false,message});
const progressWords={
 cn:['正在检查','切回模拟器','点进母港','校验','正在保存'],
 en:['Checking','Switch to the emulator','Enter port','Checking the received data','Saving'],
 jp:['接続を確認','エミュレーターに戻り','母港へ','受信したデータ','保存中']
};
for(const [code,expected] of Object.entries(progressWords)){
 vm.runInContext(`lang="${code}"`,ctx);
 const first=empty(),body=intro();
 assert(first.includes('data-act="sync"'));
 assert(!first.includes('start:sync'));
 assert(body.includes(({cn:'碧蓝航线',en:'Azur Lane',jp:'アズールレーン'})[code])&&body.includes('90'));
 const emulator={cn:'游戏所在的模拟器',en:'emulator where you play',jp:'エミュレーター'}[code];
 assert(body.includes(emulator)&&first.includes(emulator));
 assert(!/127\.0\.0\.1|实例\s*\d|instance\s*\d|インスタンス\s*\d/i.test(first+body));
 assert(body.includes(vm.runInContext("L('start')",ctx)));
 assert(body.includes(vm.runInContext("L('saved')",ctx)));
 assert.equal((body.match(/<li>/g)||[]).length,3);
 assert(body.includes(({cn:'封禁',en:'ban',jp:'制限・停止'})[code]));
 assert(body.includes('docs/SYNC_RISKS.md'));
 assert.match(body,/<input type="checkbox" id="syncConsent" autocomplete="off">/);
 const messages=['准备同步','正在重启日服','请点进港区 · 剩余 87 秒','正在校验数据','正在保存'];
 messages.forEach((message,i)=>{
  const html=running(message);
  assert(html.includes(expected[i]),code+' '+message);
  assert.equal((html.match(/aria-current="step"/g)||[]).length,1);
  assert.equal(html.includes('role="timer"'),i===2);
  assert(!html.includes('undefined'));
 });
 assert.equal(running(''),running('准备同步'));
 assert.equal(running('正在重启游戏'),running('正在重启日服'));
 for(const seconds of [90,35,1]){
  assert(running(`请点进港区 · 剩余 ${seconds} 秒`).includes(`<strong>${seconds}</strong>`));
 }
 assert(progress({running:false,ok:true}).includes(vm.runInContext("L('saved')",ctx)));
 assert(failed('未收到完整登录数据，请在 90 秒内进入港区并保持网络稳定').includes('<p>'));
 assert(failed('已达到 48 MB 临时记录上限，请完成游戏资源下载后重试').includes('<p>'));
 assert(failed('请先启动游戏所在的模拟器，打开《アズールレーン》').includes('ADB'));
 assert(failed('无法确认 MuMu 已停止临时记录').includes('<p>'));
 assert(!failed('<img src=x>').includes('<img'));
 assert(!running('<b>42 秒</b>').includes('role="timer"'));
}
console.log('Sync guide passed: CN/EN/JP, first launch, five worker states, server countdown, success and errors.');
