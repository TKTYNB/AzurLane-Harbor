/* VM-only interaction checks. No network, disk mutations or browser. */
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const read=name=>fs.readFileSync(path.join(__dirname,'static',name+'.js'),'utf8');
async function test(region,lang){
 const apiCalls=[],toasts=[],data=new Map();
 const regionInfo={region,banners:{revision:'a'},events:{revision:'b'}};
 const box={},check={},toggle={},status={};
 const node={isConnected:true,querySelectorAll:()=>[],querySelector:key=>({
  '[data-check-release]':check,'[data-start-check]':toggle,'.up-release':status
 })[key]};
 const ctx={
  session:{hasSnapshot:true,regions:{[region]:true}},
  Profiles:{region:()=>region,label:()=>region,zone:()=>'+8',clock:String},
  cat:{ships:{}},bannerData:{pools:[{end:'2100-01-01',ships:[{group:1}]}]},
  dialog:{querySelector:k=>k==='.up-center'?node:box},toast:msg=>toasts.push(msg),
  localStorage:{harborLang:lang,getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)},
  api:async name=>{apiCalls.push(name);return name==='updates'?regionInfo:{region,version:'2.3',revision:'b'}},
  btn:(action,icon,label)=>'<button data-act="'+action+'">'+label+'</button>',esc:String,ic:()=>''};
 ctx.window=ctx;
 vm.createContext(ctx);
 for(const file of ['strings','updates'])vm.runInContext(read(file),ctx);
 const updates=ctx.Updates;
 await updates.startup();
 assert.deepEqual(apiCalls,[]);
 const center=updates.render({view:'updates'});
 assert(center.body.includes(region));
 for(const kind of ['events','banners','ships','equipment','update']){
  assert((center.body+center.foot).includes('data-act="'+kind+'"'));
  assert(updates.title(kind))
 }
 await center.after();
 assert.deepEqual(apiCalls,['updates']);
 await check.onclick();
 assert(status.textContent.includes(region+' 2.3'));
 assert.deepEqual(apiCalls,['updates','update_check']);
 toggle.onchange({target:{checked:true}});
 await updates.startup();
 await updates.startup();
 assert.equal(toasts.length,1);
 assert.deepEqual(apiCalls,['updates','update_check','updates','update_check']);
 toggle.onchange({target:{checked:false}});
 for(const view of ['events','ships','equipment']){
  const d={view},screen=updates.render(d);
  assert(screen.foot.includes('start:'+view));
  assert(!screen.body.includes('undefined'));
  assert(screen.body.includes('up-warning'));
  if(view==='events'){
   screen.after();
   box.checked=true;box.onchange();
   assert.equal(d.rebuildEvent,true);
   ctx.session.hasSnapshot=false;
   assert(!updates.render(d).body.includes('data-rebuild-event'));
   ctx.session.hasSnapshot=true;
  }
 }
 ctx.session.regions[region]=false;
 assert(!updates.render({view:'events'}).foot.includes('start:events'))
}
(async()=>{
 for(const region of ['JP','CN','EN'])for(const lang of ['cn','jp','en'])await test(region,lang);
 console.log('Update center passed: 3 regions × 3 languages, opt-in checks, confirmation, data gaps and previews.')
})().catch(error=>{console.error(error);process.exitCode=1});
