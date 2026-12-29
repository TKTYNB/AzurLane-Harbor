/* Offline, synthetic formations. Run with node faction_planner_test.js. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict');
const cat={ships:{},templates:{},equips:{},spweapons:{}};
const byId=new Map();
const ctx={
  cat,byId,structuredClone,document:{addEventListener(){}},localStorage:{},
  research:{ships:[]},clone:structuredClone,slots:()=>Array(6).fill(null),
  ship:s=>byId.get(s?.id),def:s=>cat.ships[s?.group],htype:s=>cat.ships[s.group].type,
  mode:'balanced',page:'fleet',count:(a,f)=>a.filter(f).length,esc:String,
  shipName:s=>'Group '+s.group,ic:String,img:()=>'',looks:()=>false,
  hull:String,btn:String,link:String,item:()=>null,formatNum:String,
  HarborFuel:{ship:()=>10,fleet:()=>({base:60})}
};
ctx.window=ctx;
vm.createContext(ctx);
function load(name){
  const file=path.join(__dirname,'static',name+'.js');
  vm.runInContext(fs.readFileSync(file,'utf8'),ctx,{filename:file});
}
for(const mod of ['strings','engine','planner','siren'])load(mod);
const {Engine,Planner,Siren}=ctx;
function unit(group,type,nation=1,level=125){
  const id=group*10;
  const skills=[{id:group===30505?11310:0,level:10,max_level:10}];
  cat.ships[group]={group,type,nation,rarity:5,slots:[[],[],[],[],[]]};
  byId.set(id,{id,group,skills,level,breakout:3,affinity_display:100});
}
function init(){Engine.init(cat,[...byId.values()],{})}
const groups=list=>Array.from(list,s=>s?.group);
const standard=()=>Planner.build(Planner.start()).list;
unit(201,5,3);unit(202,5,3);unit(203,5);
unit(30505,5,3,124);
unit(301,1);unit(302,1);unit(303,1);unit(304,1,3,124);
init();
const baseline=standard(),original=JSON.stringify([...byId.values()]);
assert.deepEqual(groups(baseline),[201,202,203,301,302,303]);
assert(!Planner.render(Planner.start()).body.includes('fac-summary'));
load('factions');
const {HarborFactions}=ctx;
const selected=standard();
assert.equal(selected[0].group,30505);
assert(groups(selected).includes(304));
assert.equal(HarborFactions.evaluate(selected).score,6);
assert.deepEqual(groups(Engine.recommend()),groups(selected));
assert(Planner.render(Planner.start()).body.includes('fac-summary'));
for(const skip of [30505,304]){
  const skipped=Planner.build({...Planner.start(),skip:[skip]}).list;
  assert(!groups(skipped).includes(skip));
  assert(Engine.valid(skipped));
}
for(const regear of [false,true]){
  const d={...Planner.start('bridge'),baseline:structuredClone(baseline),regear};
  d.baseline[0]=d.baseline[4]=null;
  const before=JSON.stringify(d.baseline),result=Planner.build(d);
  assert(result.valid);
  assert.equal(result.list[0].group,30505);
  assert.equal(result.list[4].group,304);
  for(const i of [1,2,3,5])assert.equal(result.list[i].id,d.baseline[i].id);
  assert.equal(JSON.stringify(d.baseline),before);
  // A filled flagship must stay even if moving Nagato there would score more.
  d.baseline[0]=baseline[0];
  d.baseline[2]=null;
  d.baseline[4]=baseline[4];
  assert.equal(Planner.build(d).list[0].id,baseline[0].id);
}
assert.equal(JSON.stringify([...byId.values()]),original);
const nagato=byId.get(305050);
nagato.skills[0].id=0;
assert.deepEqual(groups(standard()),groups(baseline));
nagato.skills[0].id=11310;
nagato.level=90;
assert.deepEqual(groups(standard()),groups(baseline));
nagato.level=125;
byId.delete(nagato.id);
init();
assert.equal(HarborFactions.evaluate(Engine.recommend('balanced',true)).score,0);
byId.set(nagato.id,nagato);
for(let n=0;n<8;n++){unit(400+n,5);unit(500+n,1)}
for(const ship of byId.values()){
  ship.level=125;
  if(ship.group!==30505)cat.ships[ship.group].nation=1;
}
init();
// With exactly 24 groups, activating this buff requires a cross-fleet swap.
delete ctx.HarborFactions;
const first=Siren.build(0);
assert(first.valid);
const origin=first.teams.findIndex(t=>groups(t.list).includes(30505));
const recipient=first.teams[(origin+1)%4].list[3];
cat.ships[recipient.group].nation=3;
ctx.HarborFactions=HarborFactions;
const result=Siren.build(0);
assert(result.valid);
assert.equal(new Set(groups(result.flat)).size,24);
const active=result.teams.findIndex(t=>HarborFactions.evaluate(t.list).score>0);
assert(active>=0);
assert.equal(result.teams[active].list[0].group,30505);
assert(groups(result.teams[active].list).includes(recipient.group));
for(let i=0;i<4;i++){
  first.teams[i].selected.forEach((pick,j)=>{
    if(pick.match)assert(result.teams[i].selected[j].match);
  });
}
const panel=Siren.render({...Siren.start(),current:result,team:active});
assert(panel.body.includes('fac-summary'));
Engine.init(cat,[],{});
assert.deepEqual(groups(standard()),Array(6).fill(undefined));
assert(!Siren.build().valid);
console.log('Faction planner passed: flagship and recipients, locks, skipped groups, inactive skills, role-preserving swaps, popups, empty dock.');
