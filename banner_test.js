// JP time boundaries, historical unlocks, mixed banners and MuMu picker safety.
'use strict';
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const stamp='2030-07-04T00:00:00+09:00';
const start=Date.parse(stamp);
const pool={id:42,name:'test',verified:true,start:stamp,end:'2030-07-10T12:00:00+09:00',
 ships:[{group:101,name:'A',pickup:true},{group:102,name:'B',pickup:false}]};
const data={schema:1,region:'JP',status:'verified',pools:[pool]};
const ctx={Date:class extends Date{static now(){return start}},localStorage:{},
 esc:s=>String(s).replaceAll('<','&lt;'),ic:()=>'',btn:a=>a,url:String,img:()=>'',link:()=>'',nm:o=>o.name,
 extra:{capture_end_local:stamp,groups:[{id:101}]},dock:{capture_end_local:stamp},
 cat:{ships:{101:{name:'A'}}},got:new Map([[101,{}]]),bannerData:data};
ctx.window=ctx;
vm.createContext(ctx);
for(const name of ['strings','banners','instances']){
 vm.runInContext(fs.readFileSync(path.join(__dirname,'static',name+'.js'),'utf8'),ctx)
}
const {Banners,Instances}=ctx;
const check=(test,at=start)=>Banners.evaluate(test,ctx.got,at);
assert.equal(check(data,start-1).length,0);
assert.equal(check(data,Date.parse(pool.end)).length,0);
assert.equal(check(data,start)[0].missing[0].group,102);
assert.equal(check({...data,region:'CN'}).length,0);
assert.equal(check({...data,pools:[{...pool,ships:[]}]}).length,0);
assert.equal(check({...data,pools:[{...pool,verified:false}]}).length,0);
assert.equal(check({...data,pools:[pool,{...pool,id:43}]}).length,2);
assert.equal(Banners.evaluate(data,new Set(),start)[0].complete,false);
for(const code of ['jp','cn','en']){
 vm.runInContext('lang="'+code+'"',ctx);
 assert(Banners.home().includes('NEW'));
 assert(Banners.home().includes('B')); // ship not yet in local catalog
 assert(Banners.details().includes('data-new="true"'));
 ctx.got.set(102,{});
 assert(Banners.home().includes('bn-akashi'));
 data.uncertain=[{id:88}];
 assert(!Banners.home().includes('bn-akashi'));
 data.uncertain=[];
 ctx.extra.capture_end_local='';
 assert(!Banners.home().includes('bn-akashi'));
 ctx.extra.capture_end_local=stamp;
 ctx.got.delete(102);
 const ready={index:1,name:'<name>',status:'ready',selectable:true,id:'a'.repeat(32)};
 const other={...ready,index:2,id:'b'.repeat(32)};
 const multi=Instances.view({instances:[ready,other],selected:null});
 assert(!multi.includes('<name>'));
 assert(multi.includes('disabled selected'));
 assert.equal(Instances.available({instances:[{...ready,id:'path'}]}).length,0);
 assert(!Instances.view({instances:[{...ready,status:'installed'}]}).includes('instanceSelect'));
}
vm.runInContext('lang="cn"',ctx);
// The roster and unlock status can change without the pool ID changing.
const bannerNode={dataset:{},innerHTML:'',querySelector(){return {dataset:{ids:String(pool.id)}}}};
const rosterNode={dataset:{ids:String(pool.id)},outerHTML:''};
ctx.$=id=>id==='jpRoster'?rosterNode:bannerNode;
Banners.refresh();
assert(bannerNode.innerHTML.includes('NEW'));
ctx.got.set(102,{});
Banners.refresh();
assert(bannerNode.innerHTML.includes('bn-akashi'));
ctx.got.delete(102);
Banners.refresh();
assert(bannerNode.innerHTML.includes('NEW'));
bannerNode.innerHTML='unchanged';
Banners.refresh(true);
assert.equal(bannerNode.innerHTML,'unchanged');
const other={...pool,id:77,name:'second-pool',ships:[{group:103,name:'other-ship'}]};
data.pools=[pool,other];
assert(Banners.home().includes('全部活动池合计'));
assert(Banners.home().includes('other-ship'));
assert(!Banners.home().includes('second-pool'));
assert(Banners.details().includes('second-pool'));
assert(Banners.details().includes('other-ship'));
data.pools=[];
Banners.refresh(true);
assert(bannerNode.innerHTML.includes('bn-unknown'));
assert(rosterNode.outerHTML.includes('bn-unknown'));
assert(!rosterNode.outerHTML.includes('bn-member'));
console.log('JP pools and Sync UI passed: expiry, stale snapshot, new ship, all unlocked, mixed rosters, picker.');
