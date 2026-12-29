/* Synthetic JP fleets and bundled public data only. Run node crossfleet_test.js. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const load=name=>JSON.parse(fs.readFileSync(__dirname+'/data/'+name+'.json','utf8'));
const cat=load('catalog'),combatData=load('combat');
const known={10517:14520,30510:16050,30129:14870,20513:15690,71801:15310,10655:4161,10722:14630,20606:13430,
  40503:15070,40505:16770,10710:16220,30708:13590,80503:150020,30508:13170,40507:152350,20138:151270,
  70502:17610,30319:17030,20516:151230};
const extra=[20603,10205,30186,19903,49905,11802,89903,10151,10314,10208,10126,30184,29905,30319,30114,20516,19904,30715,30716,39905,20707,10706,60701,40501,40123,10110,20501];
const dock=[...new Set([...Object.keys(known).map(Number),...extra])].map((group,i)=>({
 id:i+1,group,template_id:cat.templates[group*10+4]?group*10+4:cat.ships[group].template_id,
 level:125-i%3,affinity_display:100,breakout:3,skills:known[group]?[{id:known[group],level:10,max_level:10}]:[]
}));
const byId=new Map(dock.map(s=>[s.id,s])),get=group=>dock.find(s=>s.group===group);
get(80503).skills.push({id:150040,level:8,max_level:10});
const ctx={
 cat,combatData,byId,console,localStorage:{},structuredClone,clone:structuredClone,
 def:s=>cat.ships[s.group],shipName:s=>cat.ships[s.group].cn,htype:s=>cat.templates[s.template_id]?.type||cat.ships[s.group].type,
 esc:String,img:()=>'',ic:String,nm:e=>e.cn,link:u=>u,btn:String,hull:String,slots:()=>Array(6).fill(null),
 item:(s,i)=>i===5?cat.spweapons[s.sp]:cat.equips[s.gear[i]],iconItem:e=>e.cn,
 Sortie:{reminder:lists=>`sortie-marker-${lists.length}`},
 dialog:{scrollTop:0,querySelector:()=>({value:ctx.value,focus(){}})},showModal:()=>ctx.Siren.render(ctx.d)
};
ctx.window=ctx;
vm.createContext(ctx);
for(const name of ['strings','engine','combat','factions','crossfleet','siren']){
 vm.runInContext(fs.readFileSync(__dirname+'/static/'+name+'.js','utf8'),ctx,{filename:name+'.js'});
}
const {Engine,CrossFleet:C,Siren}=ctx;
const equipment=[14480,90160,16480,600,620,17420,28420,19300,1440,35340,85800,22280,13180,2640].map(template_id=>({template_id,level:10,idle:40}));
Engine.init(cat,dock,{equipment});
const before=JSON.stringify(dock);
const team=(...ids)=>ids.map(g=>Engine.make(get(g)));
const carrier=team(10706,10710,20603,10126,40123,10314);
carrier[0].gear=[17420,19300,28420,1440,1440];
carrier[3].gear=[90160,35340,16480,2640,2640];
const support=team(10517,30510,20606,30129,71801,10151);
const second=team(10655,10722,40503,0,0,0);
const a=C.effects(support,carrier,'siren');
assert.deepEqual(Array.from(a.find(e=>e.group===10517&&e.kind==='buff').targets),[0,1]);
assert(a.find(e=>e.kind==='heal').text.includes('1.5%'));
assert(C.effects(support,carrier).find(e=>e.kind==='heal').text.includes('3%'));
const switched=carrier.slice();
[switched[0],switched[2]]=[switched[2],switched[0]];
const nj=C.effects(support,switched).filter(e=>e.group===10517);
assert.equal(nj.find(e=>e.kind==='buff').status,'inactive');
assert.equal(nj.find(e=>e.kind==='barrage').status,'active');
const wings=C.effects(second,carrier,'siren').filter(e=>e.attrs.avi);
assert.equal(wings.filter(e=>e.status==='active').length,1);
assert.equal(wings[0].attrs.avi,4);
assert.equal(C.effects(second,carrier).find(e=>e.attrs.avi).attrs.avi,8);
const ops=C.analyze([carrier,support,second]);
const delta=ops.teams[0];
assert.equal(delta.base,ctx.Combat.estimate(carrier,{groupSlots:[...carrier,...support,...second],offset:0,armor:'medium',duration:60}).dps);
assert(delta.buff>0&&delta.barrage>0);
assert.equal(delta.total,delta.base+delta.buff+delta.barrage);
assert(ops.effects.filter(e=>e.to===0&&e.dps>0).length===4);
const bursts=team(70502,80503,20516,30319);
const more=C.analyze([carrier,bursts],{mode:'siren',armor:'heavy'});
assert.equal(more.effects.filter(e=>e.to===0&&e.dps>0).length,4);
assert.equal(more.effects.find(e=>e.skill===150040).level,8);
assert.equal(C.analyze([carrier,team(20513)]).effects.filter(e=>e.to===0&&e.dps>0).length,1);
assert(C.analyze([carrier,bursts],{mode:'siren',battle:4}).effects.some(e=>e.group===20516&&e.status==='inactive'&&!e.dps));
assert(ops.effects.some(e=>e.kind==='defense'&&e.status==='active'&&!e.dps));
assert(!ops.effects.some(e=>e.from===e.to));
assert.equal(C.analyze([carrier,team(20606)]).teams[0].total,delta.base);
const shinano=team(30708);
assert.equal(C.effects(shinano,carrier,{mode:'siren',battle:5})[0].status,'inactive');
assert.equal(C.effects(shinano,carrier,{mode:'event',battle:5})[0].status,'active');
assert.equal(C.score(get(40503),0,carrier,{mode:'siren',battle:6}),0);
assert.equal(C.effects(team(10110),carrier)[0].status,'unknown');
assert.equal(C.effects([{...support[0],id:0}],carrier).length,0);
assert.equal(C.analyze([[],[]]).teams[0].total,null);
const reserved=get(20501),excluded=get(20516);
ctx.FleetPrefs={
 locked:()=>[reserved],excluded:g=>g===excluded.group,
 check:flat=>flat.some(s=>s?.id===reserved.id)&&!flat.some(s=>s?.group===excluded.group)?'':'conflict'
};
const d=ctx.d=Siren.start();
assert.equal(d.preset,3);
for(const lang of ['en','cn','jp']){
 vm.runInContext('lang="'+lang+'"',ctx);
 const ui=Siren.render(d);
 assert(d.current.valid);
 assert(ui.body.includes('sortie-marker-4')&&ui.body.includes('cf-table')&&ui.body.includes('crossFleet'));
 const book=C.render(C.start());
 assert.equal((book.body.match(/class="cf-card"/g)||[]).length,36);
 const carriers=C.render({...C.start(),recipient:'carrier'});
 assert.equal((carriers.body.match(/class="cf-card"/g)||[]).length,5);
 for(const body of [ui.body,book.body])assert(!/undefined|NaN/.test(body));
}
const base=d.current;
assert(base.cross.medium.teams.some(t=>t.score>0));
assert(base.flat.some(s=>s.id===reserved.id));
assert(!base.flat.some(s=>s.group===excluded.group));
Siren.act(d,'cleanup');
assert(d.cleanup&&d.current.preference<base.preference&&d.current.valid);
Siren.act(d,'battle','3');
assert.equal(d.battle,3);
const first=d.current.flat[0].id,other=d.current.flat[6].id;
Siren.act(d,'edit','0');
ctx.value='swap-6';
Siren.act(d,'replace','0');
assert.equal(d.current.flat[0].id,other);
assert.equal(d.current.flat[6].id,first);
assert(d.current.valid);
const bench=dock.find(s=>!d.current.flat.some(v=>v.group===s.group)&&Engine.pool(0).includes(s)&&s!==excluded);
const idx=d.current.flat[0].id===reserved.id?1:0;
Siren.act(d,'edit',String(idx));
ctx.value='dock-'+bench.id;
Siren.act(d,'replace',String(idx));
assert.equal(d.current.flat[idx].id,bench.id);
assert(d.current.valid);
assert.equal(JSON.stringify(dock),before);
console.log('Cross-fleet passed: JP rules, battle counters, flagship, stacking, support delta, 36 ships, CN/EN/JP, locks, exclusion, presets and swaps.');
