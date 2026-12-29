// Run with Node.js 18+ from the Harbor folder. Local files only. No browser, MuMu or network.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname,file), 'utf8');
const json = file => JSON.parse(read(file+'.json'));
const sandbox = {
  document: { addEventListener(){} }, localStorage: {}, structuredClone, assert,
  cat:json('data/catalog'), research:json('account/research'), dock:json('account/dock'),
  ware:json('account/warehouse'), economy:json('data/economy'), fuelData:json('data/fuel'),
  combatData:json('data/combat'), mode:'balanced', console
};
sandbox.window=sandbox;
vm.createContext(sandbox);
for (const name of ['engine','fuel','combat','research','planner'])
  vm.runInContext(read('static/'+name+'.js'), sandbox, {filename:name+'.js'});
vm.runInContext(`
const six=fn=>Array.from({length:6},(_,i)=>fn(i)), clone=structuredClone, count=(a,f)=>a.filter(f).length;
const byId=new Map(dock.ships.filter(v=>!v.npc&&!v.activity_npc).map(s=>[s.id,s]));
const byGroup=new Map([...byId.values()].map(s=>[s.group,s]));
const ship=s=>byId.get(s?.id), def=s=>cat.ships[s?.group];
const htype=s=>cat.templates?.[ship(s)?.template_id]?.type||(ship(s)?.modernized&&def(s).retro_type)||def(s).type;
Engine.init(cat,dock,ware);
HarborFuel.init(fuelData,dock);
const original=Engine.recommend(),slots=()=>original;
const before=JSON.stringify(original);
for(const style of ['balanced','boss','mob']){
 const v=Planner.build({...Planner.start(),style});
 assert(v.valid&&v.missing===0);
 for(const armor of ['light','medium','heavy']){
  const {count,total,dps}=Combat.estimate(v.list,{armor,enemyLevel:125});
  assert(Number.isFinite(dps)&&dps>0&&count>0&&count<=total)
 }
}
const denied=Object.values(cat.ships).find(o=>o.type===1&&!byGroup.has(o.group));
if(denied) {
 assert(!Engine.candidates(4,'mob',[],false).some(a=>a.s.group===denied.group));
 assert(Engine.candidates(4,'mob',[],true).some(a=>a.s.group===denied.group));
 const d=Planner.start('bridge');
 d.baseline[4]=Engine.make({group:denied.group,id:0});d.baseline[2]=null;
 const v=Planner.build(d);
 assert(v.valid&&v.missing===0&&v.list[2]&&v.list[4]);
 for(const i of [0,1,3,5])assert.strictEqual(JSON.stringify(v.list[i]),JSON.stringify(original[i]));
 assert.strictEqual(Combat.estimate(d.baseline).ships[4].reason,'ship');
 assert.strictEqual(HarborFuel.fleet(d.baseline).base,null)
}
for(const goal of [100,120,125])for(const size of [1,2,3]){
 const d={...Planner.start('train'),size,goal};
 const first=Planner.build(d);
 const ids=first.train.batches.flat().map(s=>s.id);
 assert.strictEqual(new Set(ids).size,ids.length);
 assert.strictEqual(ids.length,first.train.rest.length);
 for(const [i,b] of first.train.batches.entries()){
   const v=Planner.build({...d,batch:i});
   assert(v.valid&&v.missing===0&&b.length<=size);
   for(const s of b){
    assert(s.level<goal&&s.level<s.max_level);
    assert([2,4,5].some(j=>v.list[j]?.id===s.id));
   }
 }
}
const task=Planner.build({...Planner.start('train'),xpFirst:true});
if(task.t&&task.list.some(Boolean))assert(task.list.some((s,i)=>s&&Research.qualifies(s,task.t,i)));
for(const [preset,p] of economy.presets.entries()){
 const v=Planner.build({...Planner.start('economy'),preset});
 assert.strictEqual(v.missing,0);
 assert(Engine.valid(v.list));
 if(v.valid)assert(p.slots.every((a,i)=>!a.length||v.list[i]))
}
for(const stage of fuelData.stages) {
 assert(stage.mob>0&&stage.boss>0&&stage.battles>0);
 const h=HarborFuel.fleet(original,stage.mob);
 assert.strictEqual(h.cost,Math.min(h.base,stage.mob))
}
assert.strictEqual(before,JSON.stringify(original));
console.log('Passed: formation, inventory, owned filter, substitutes, training batches, task matching, event presets, oil and DPS.');
`,sandbox,{filename:'planner-regression'});
