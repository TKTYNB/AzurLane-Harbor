/* Pure VM tests with synthetic players and public regional data. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
const storage=()=>({getItem(k){return this[k]},setItem(k,v){this[k]=v}});
const localStorage=storage();
function tab(){
 const ctx={localStorage,sessionStorage:storage(),session:null,job:null,
  attr:(a)=>'data-act="'+a+'"',btn:a=>a,mini:a=>a,ic:()=>'',img:()=>'',link:(url,name)=>url+' '+name,
  esc:s=>String(s).replaceAll('<','&lt;'),document:{addEventListener(){}},
  location:{calls:0,reload(){this.calls++}},nm:o=>o?.cn,formatNum:String};
 ctx.window=ctx;
 vm.createContext(ctx);
 for(const name of ['strings','profiles','instances','banners','construction','fuel','port','sync_guide']){
  vm.runInContext(read('static/'+name+'.js'),ctx,{filename:name+'.js'})
 }
 return ctx
}
const first=tab(),p=first.Profiles;
assert.equal(p.id(),'legacy-jp');
assert.equal(p.key('harborPlans'),'harborPlans');
first.job={running:true};
p.switchTo('new-CN');
assert.equal(first.location.calls,0);
first.job=null;
p.switchTo('../invalid');
assert.equal(first.location.calls,0);
p.switchTo('new-EN');
assert.equal(first.location.calls,1);
const second=tab();
assert.equal(second.Profiles.id(),'new-EN');
assert.equal(second.Profiles.key('harborPlans'),'harborPlans:new-EN');
second.Profiles.switchTo('new-CN');
assert.equal(first.sessionStorage.harborProfile,'new-EN');
assert.equal(p.id(),'new-EN');
p.reset();
assert.equal(first.location.calls,1);
assert.equal(p.id(),'legacy-jp');
const time='2026-01-01T20:00:00Z';
const checked=[];
for(const [region,date,news] of [['JP','2026-01-02 05:00','azurlane.jp'],['CN','2026-01-02 04:00','bilibili.com'],['EN','2026-01-01 13:00','yo-star.com']]){
 const folder=region==='JP'?'data/':'data/regions/'+region+'/';
 const data=k=>JSON.parse(read(folder+k+'.json'));
 const key=region.toLowerCase()+'-'+'a'.repeat(20);
 first.session={profile:key,region,regions:{[region]:true},profiles:[{name:'<test>',id:key,region,level:33,captured:'2030-01-01T08:50:00'}]};
 assert.equal(p.key('harborPin'),'harborPin:'+key);
 assert.equal(p.clock(time),date);
 assert(p.news().includes(news));
 const missing=['catalog','sources','construction','fuel'].filter(k=>!fs.existsSync(path.join(__dirname,folder,k+'.json')));
 if(region!=='JP'&&missing.length){
  console.log('SKIP '+region+' profile data (missing '+missing.join(', ')+').');
  continue;
 }
 checked.push(region);
 const unlocked=new Set([10101]);
 first.cat=data('catalog');
 first.sources=data('sources');
 first.construction=data('construction');
 first.got=unlocked;
 first.dock={region,capture_end_local:time};
 first.extra={region,groups:[{id:1}],capture_end_local:time};
 const fuel=data('fuel'),tid=Object.keys(fuel.templates)[0],ship={id:2,template_id:+tid,level:50};
 assert.equal(typeof first.HarborFuel.init(fuel,{region,ships:[ship]}).ship({id:2}),'number');
 assert.equal(first.HarborFuel.init({...fuel,region:'XX'},[ship]).ship({id:2}),null);
 const pool={verified:true,id:1,start:'2000-01-01T01:00:00Z',end:'2099-01-01T20:00:00Z',ships:[{group:10101,name:'A'}],sourceKind:region.toLowerCase()+'_config',source:'https://example.org/'+region};
 first.bannerData={region,schema:1,status:'verified',pools:[pool],checkedAt:time};
 assert.equal(first.Banners.evaluate(first.bannerData,unlocked).length,1);
 assert.equal(first.Banners.evaluate({...first.bannerData,region:'XX'},unlocked).length,0);
 assert(first.Construction.evaluate(first.construction,first.cat.ships,unlocked));
 assert.equal(first.Construction.evaluate({...first.construction,region:'XX'},first.cat.ships,unlocked),null);
 for(const lang of ['cn','jp','en']){
  vm.runInContext('lang="'+lang+'"',first);
  const view=p.render(p.start());
  assert(p.button().includes('data-act="profiles"'));
  assert(view.body.includes('2030-01-01 08:50'));
  assert(view.body.includes('&lt;test>'));
  assert(!view.body.includes('<test>'));
  assert(view.body.includes('pf:switch:new-CN'));
  assert(first.Banners.details().includes(date+' '+p.zone()));
  assert(first.Banners.details().includes('https://example.org/'+region));
  assert(first.Construction.render().includes('ct-pool'));
  const panel=first.sourcePanel(first.cat.ships[10102]);
  assert(panel.includes(region+' · '));
  if(region!=='JP')assert(!panel.includes('JP Wiki'));
  assert(first.SyncGuide.empty().includes('profiles'));
  first.session.regions[region]=false;
  assert(first.SyncGuide.empty().includes('update'));
  first.session.regions[region]=true;
  assert(first.Instances.view({instances:[{name:'demo',index:1,region,status:'ready',selectable:true,id:'a'.repeat(32)}]}).includes(region+' · demo'))
 }
}
console.log('Profiles passed: isolated tabs, invalid IDs, busy guard, server time. Public data, acquisition and sync: '+checked.join(', ')+' × 3 languages.');
