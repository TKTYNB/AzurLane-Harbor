/* Run with node theory_test.js. Only bundled static tables and synthetic ships. */
'use strict';
const assert=require('node:assert/strict');
global.window=global;
global.cat=require('./data/catalog.json');
global.combatData=require('./data/combat.json');
require('./static/engine.js');
require('./static/combat.js');
require('./static/theory.js');

const dock=[105174,206134,307084,301294,103144,101261].map((template_id,i)=>({
  id:i+1,template_id,group:combatData.ships[template_id].group,
  level:125,affinity_display:100,modernized:i===1,
  skills:i===1?[{id:15670,level:10}]:[]
}));
dock[3].skills=[{id:1034,level:10}];
global.byId=new Map(dock.map(s=>[s.id,s]));
const stock={equipment:[14480,17420,28420,1440].map(template_id=>({template_id,idle:1,level:0}))};
Engine.init(cat,dock,stock);
const plan=dock.map(Engine.make);
plan[0].gear=[14480,90160,16480,600,620];
plan[1].gear=[17420,28420,0,1440,1440];
const snapshot=()=>JSON.stringify([dock,plan,stock,Engine.allocate(plan)]);
const before=snapshot();
const opts={armor:'medium',enemyLevel:128,delay:.25,includeSecondaries:true};
const job=Theory.start(plan,opts);
assert.deepEqual(job.actual,Combat.estimate(plan,opts));
assert.deepEqual(job.actualLevels[1],[0,0,null,0,null,null]);
assert.deepEqual(job.originalLevels[1],[13,13,null,13,13,null]);
assert.equal(job.original.ships[3].aura,.15);
assert.equal(job.optimized.dps,job.original.dps);
assert(job.status.every(k=>k==='pending'));
assert.equal(job.step(1),job);
assert.equal(job.status[1],'done');
assert.equal(job.status[0],'pending');
const once=JSON.stringify(job);
job.step(1);
assert.equal(JSON.stringify(job),once);
for(let i=0;i<6;i++){
  job.step(i);
  assert.equal(job.status[i],'done');
  assert(job.trials[i]>0);
  const row=job.optimized.ships[i],s=job.slots[i];
  assert(row.dps>0&&row.dps>=job.original.ships[i].dps);
  assert(row.weapons.every(w=>Number.isFinite(w.dps)));
  for(const [j,id] of [...s.gear,s.sp].entries()){
    const item=(j===5?cat.spweapons:cat.equips)[id];
    assert.equal(job.levels[i][j],item?.max_level??null);
    assert(Engine.canEquip(s,j,id));
  }
}
assert.equal(snapshot(),before);
assert(Engine.valid(job.slots));
assert.equal(job.slots[5].sp,0); // No augment aptitude on this template.
assert.equal(job.optimized.ships[2].weapons.length,3);
assert.equal(new Set(job.optimized.ships[2].weapons.map(w=>w.cycle)).size,1);
assert(job.optimized.dps>=job.original.dps);
assert(job.slots[1].gear[3]===job.slots[1].gear[4]); // Two copies despite only one in stock.

// Independently run ordinary Combat on a synthetic warehouse of maxed copies.
function unlimited(){
  const copies=table=>Object.values(table).map(d=>({template_id:d.id,level:d.max_level,idle:36}));
  return {equipment:copies(cat.equips),augments:copies(cat.spweapons)};
}
Engine.init(cat,dock,unlimited());
assert.deepEqual(Combat.estimate(job.slots,opts),job.optimized);
assert.deepEqual(Combat.estimate(plan,opts),job.original);
const timed=Theory.optimize(plan,{duration:47,armor:'heavy'});
assert.deepEqual(Combat.estimate(timed.slots,{duration:47,armor:'heavy'}),timed.optimized);
assert(timed.optimized.dps>=timed.original.dps);
const light=Theory.optimize([plan[0]],{...opts,armor:'light'});
assert.notEqual(light.slots[0].gear[0],job.slots[0].gear[0]);

// Joint allocation still matters for actual levels, never for virtual copies.
Engine.init(cat,dock,stock);
const prior=Engine.make(dock[0]);
prior.gear[0]=14480;
const combined=[prior,null,null,null,null,null,...plan];
const shared=Theory.start(plan,{groupSlots:combined,offset:6});
assert.equal(shared.actualLevels[0][0],null);
assert.equal(shared.originalLevels[0][0],13);
assert.equal(shared.actual.ships[0].weapons[0].reason,'missing');

const illegal=structuredClone(plan[0]);
illegal.gear[3]=1260;
illegal.gear[4]=3580; // Both have equip_limit 1260.
assert.equal(Theory.optimize([illegal]).status[0],'invalid');
illegal.gear=[17420,0,0,0,0];
assert.equal(Theory.optimize([illegal]).status[0],'invalid');
assert.deepEqual(Theory.optimize([plan[0],plan[0]]).status,['invalid','invalid']);
const fake={...plan[0],id:0};
assert.deepEqual(Theory.optimize([null,fake]).status,['empty','ship']);
assert.equal(Theory.optimize([]).optimized.dps,null);
const schema=combatData.schema;
combatData.schema=1;
assert.equal(Theory.optimize([plan[0]]).status[0],'data');
combatData.schema=schema;
const repair={id:7,group:11201,template_id:112011,level:125};
byId.set(repair.id,repair);
Engine.init(cat,[...dock,repair],{});
const unarmed=Theory.optimize([Engine.make(repair)]);
assert.equal(unarmed.status[0],'unsupported');
assert.equal(unarmed.optimized.dps,null);

// On this small catalog, compare every legal gun and auxiliary pair against
// the optimizer. An unmodeled gun cannot win via fake high passive stats.
const guns=[14480,14500,96240,34240],aux=[1260,3580,600,620];
const definitions=[...guns,...aux,90160,16480,17420];
const equips=Object.fromEntries(definitions.map(id=>[id,cat.equips[id]]));
equips[999991]={...equips[14480],id:999991,max_level:0};
equips[999992]={...equips[14480],id:999992,max_level:0,forbidden:[5]};
combatData.equipment[999991]={0:{stats:[1e6,0,0,0,0,0],reload:10,shots:null}};
combatData.equipment[999992]={0:{stats:[1e6,0,0,0,0,0],reload:10,shots:[[999,100,100,100,1,1,1]]}};
global.cat={...cat,equips,spweapons:{1060220:cat.spweapons[1060220]}};
const bb={...plan[0],sp:1060220};
const synthetic=unlimited();
synthetic.augments=[{template_id:1060220,level:10,idle:1}];
synthetic.augment_instances=[{template_id:1060220,attr_1:7}];
Engine.init(cat,dock,synthetic);
const small=Theory.optimize([bb],opts);
assert(guns.includes(small.slots[0].gear[0]));
assert.equal(small.original.ships[0].stats.fp,small.actual.ships[0].stats.fp);
assert.deepEqual(small.optimized,Combat.estimate(small.slots,opts));
let best=0;
for(const gun of guns)for(const a of aux)for(const b of aux){
  const trial=[{...bb,gear:[gun,90160,16480,a,b]}];
  if(Engine.valid(trial))best=Math.max(best,Combat.estimate(trial,opts).dps);
}
assert.equal(small.optimized.dps,best);
console.log('Theory passed: 6 ships, full-stock replay, armor, duration, carrier cycle, limits, restricted gear, scarce inventory, augment roll, exhaustive small case.');
