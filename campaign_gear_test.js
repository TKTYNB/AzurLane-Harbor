/* Synthetic fleets and inventory. Only the public hull/slot catalog is read. */
'use strict';
const assert=require('node:assert/strict');
const cat=require('./data/catalog.json');
global.window=global;
require('./static/engine.js');
const groups=[20501,10706,20603,10314,10208,10151,10517,10703,20606,10311,10205,10126];
const dock=groups.map((group,i)=>({group,id:i+1,level:125,equip:[],spweapon:[]}));
const presets=['mob','boss'];
const stage=(chapter,node=4,hard=false)=>({id:chapter*100+node,stage:chapter+'-'+node,chapter,hard});
const row=(template_id,idle=1,level=10)=>({template_id,idle,level});
const sorted=arr=>arr.slice().sort((a,b)=>a-b);
const inventory=[
  row(17420),row(17260),row(85600,4,13),row(17440,2,13),row(28400),row(91240),row(28420,4,13),
  row(16480),row(26540),row(16460,2,13),row(26140,10),row(1160,2),row(1440,10),
  row(25800,1,0),row(4140,2,10),row(4260),row(3040,2),row(2440,12),row(1760,12),row(620,4),
  row(1260,2),row(2540,5),row(22280,3),row(11240,5),row(11260,4),row(19140,3),row(14500,2)
];
function init(items=inventory){
  Engine.init(cat,dock,{equipment:items});
  return dock.map(Engine.make);
}
function check(slots){
  for(let i=0;i<slots.length;i+=6)assert.ok(Engine.valid(slots.slice(i,i+6)));
  assert.ok(Engine.allocateMany(slots).flat().every(x=>x.status!=='missing'));
}
const gear=slots=>slots.filter(Boolean).flatMap(s=>s.gear.filter(Boolean));
const asw=slots=>gear(slots).filter(id=>[14,15].includes(cat.equips[id].type));
const n=(slots,id)=>gear(slots).filter(x=>x===id).length;
const slots=init();
for(const id of [17420,17430,17260,28400,91240,37440])assert.equal(Engine.intercepts(id),true);
for(const id of [17440,17450,47160,85600,85880,28420,49080,0,undefined])assert.equal(Engine.intercepts(id),false);
const source=structuredClone(slots);
const ordinary=Engine.optimizeMany(slots,presets);
const run=(c,node=4,hard=false)=>Engine.optimizeMany(slots,presets,[],stage(c,node,hard));
const airborne=run(13);
check(airborne);
assert.deepEqual(airborne,run(13));
assert.deepEqual(slots,source);
assert.equal(asw(airborne).length,0);
assert.equal(run(10)[0].gear[1],22280,'BB can mount a cruiser secondary');
assert.ok(run(10)[0].gear.includes(2540),'Flagship fire protection');
assert.ok(!run(14,2)[0].gear.includes(1160),'Low-AA stages need no forced radar');
assert.ok(!run(13)[0].gear.includes(2540),'Air raids preserve gunboat output');
for(const team of [airborne.slice(0,6),airborne.slice(6)]){
  assert.equal(gear(team).filter(x=>[17420,17260].includes(x)).length,1,'Fair fighter distribution');
  assert.equal(gear(team).filter(x=>[28400,91240].includes(x)).length,1,'Intercepting torpedo bombers');
  assert.equal(gear(team).filter(x=>[16480,26540].includes(x)).length,1,'Long-range AA allocation');
  assert.equal(n(team,1160),1);
  assert.ok(n(team,1440)>0);
  assert.ok(team.slice(3).every(s=>s.gear.some(id=>[2440,1760].includes(id))));
}
for(let chapter=1;chapter<=16;chapter++)for(const node of [1,3,4])for(const hard of [false,true]){
  const result=run(chapter,node,hard);
  check(result);
  const needs=chapter===16||[14,15].includes(chapter)&&node>=3;
  assert.deepEqual(sorted(asw(result.slice(0,6))),needs?[4140,25800]:[]);
  assert.deepEqual(asw(result.slice(6)),[]);
  if(needs)for(const s of result.filter(s=>asw([s]).length)){
    assert.equal(asw([s]).length,1);
    assert.ok(s.gear.some(id=>[2440,1760].includes(id)));
  }
}
assert.deepEqual(ordinary,Engine.optimizeMany(slots,presets,[],null));
assert.deepEqual(ordinary,Engine.optimizeMany(slots,presets));
const reversed=Engine.optimizeMany(slots,['boss','mob'],[],stage(15));
assert.deepEqual(asw(reversed.slice(0,6)),[]);
assert.deepEqual(sorted(asw(reversed.slice(6))),[4140,25800]);
const single=init([row(25800),row(4260),row(2440,6),row(1160,1)]);
single[4]=null;
const fallback=Engine.optimizeMany(single,presets,[],stage(16));
check(fallback);
assert.deepEqual(sorted(asw(fallback.slice(0,6))),[4260,25800]);
const locked=init();
locked[4].gear[3]=25800;
locked[7].gear[0]=17420;
locked[7].gear[3]=1160;
const copy=structuredClone(locked);
const keep=locked.map((_,i)=>[4,7].includes(i));
const reserved=Engine.optimizeMany(locked,presets,keep,stage(15));
check(reserved);
assert.deepEqual(locked,copy);
for(const i of [4,7])assert.deepEqual(reserved[i],locked[i]);
assert.equal(n(reserved,17420),1);
assert.equal(n(reserved,25800),1);
assert.equal(n(reserved,1160),2);
assert.deepEqual(sorted(asw(reserved)),[4140,25800]);
const empty=init([]);
assert.deepEqual(Engine.optimizeMany(empty,presets,[],stage(14)),empty);
let called=false;
global.Campaign={describe(input){called=true;assert.equal(input.chapter,1);return {aa:3,asw:true}}};
init();
assert.deepEqual(Engine.optimizeMany(slots,presets),ordinary);
assert.equal(called,false);
assert.deepEqual(sorted(asw(run(1))),[4140,25800]);
assert.equal(called,true);
require('./static/campaign.js');
assert.deepEqual(run(13),airborne);
assert.deepEqual(asw(run(15,2)),[]);
assert.deepEqual(sorted(asw(run(16,1))),[4140,25800]);
console.log('Campaign gear passed: chapter profile, shared stock, auto-interception, ASW reserves, legal mounts, locks and unchanged default.');
