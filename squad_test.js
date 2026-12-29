/* Source-only tests. Synthetic docks and equipped copies, no player files. */
'use strict';
const assert=require('node:assert/strict');
global.window=global;
global.cat={ships:{},templates:{},equips:{},spweapons:{}};
global.combatData={ships:{}};
global.byId=new Map();
for(const name of ['engine','campaign','factions','squad'])require('./static/'+name+'.js');
const gearTypes={1:4,2:2,3:6,4:14,5:15,6:9,7:7,17420:7};
for(const [id,type] of Object.entries(gearTypes))cat.equips[id]={id:+id,type};
const locks=new Set(),excluded=new Set();
global.FleetPrefs={locked:()=>[...locks].map(id=>byId.get(id)),excluded:g=>excluded.has(g)};
const front=[2,0,3,4,0],rear=[1,2,3,0,0],carrier=[17420,6,0,0,0];
function ship(id,type,gear,aa,group=id){
  const s={id,group,template_id:id,level:125,type,skills:[],equip:gear.map(id=>({id,enhancement:10}))};
  cat.ships[group]={group,nation:1,type};
  cat.templates[id]={type,slots:gear.map(v=>v?[gearTypes[v]]:[])};
  combatData.ships[id]={eff:[1,1,1],mounts:[1,1,1]};
  s.panel={antiaircraft:aa,level:s.level,dps:500,durability:6500,dodge:100};
  byId.set(id,s);
  return s;
}
const flagship=ship(1,5,rear,100,10517);
flagship.skills=[{id:14530,level:10}];
const healer=ship(2,6,carrier,100,20603);
const fleet=[flagship,healer,ship(3,7,carrier,80),ship(4,3,front,100),ship(5,2,front,100),ship(6,1,front,100)];
const second=fleet.map((s,i)=>ship(i+7,s.type,s.equip.map(e=>e.id),100));
const better=ship(13,2,front,600);
combatData.ships[13].mounts[2]=2;
const weaker=ship(14,2,front,400);
const low=ship(15,2,front,1000);
low.panel.level=100;
const defensive=ship(16,2,front,100);
defensive.skills=[{id:14580,level:10}];
const aquila=ship(17,7,[17420,17420,0,0,0],200);
aquila.skills=[{id:14380,level:10}];
Engine.init(cat,[...byId.values()],{});
function verify(flat){
  const teams=[];
  for(let i=0;i<flat.length;i+=6){
    const team=flat.slice(i,i+6);
    teams.push({team,panels:team.map(s=>s?byId.get(s.id).panel:null)});
  }
  return {flat,teams,valid:true,copies:Engine.allocateMany(flat)};
}
const make=ships=>verify(ships.map(Engine.make));
const stage={stage:'15-4',mobLevel:129,bossLevel:130};
const params={goal:'push',solo:false};
const initial=make([...fleet,...second]);
const metric=(row,key)=>row.metrics.find(m=>m.key===key);
const assess=(state=initial,where=stage,d=params)=>Squad.assess(where,d,state);
const [mob,boss]=assess();
assert.equal(metric(mob,'aa').value,8); // four guns on ships with AA 100
assert.equal(metric(mob,'intercept').value,2);
assert.equal(metric(mob,'asw').value,3);
assert.equal(metric(mob,'guard').value,1);
assert.equal(metric(mob,'sustain').value,1);
assert.equal(metric(mob,'faction').value,10);
assert.equal(metric(boss,'faction').value,0);
assert(!metric(boss,'asw')&&!metric(boss,'sustain'));
assert(metric(boss,'dps').weight>metric(mob,'dps').weight);
assert.equal(metric(mob,'level').target,125);
assert.equal(assess(initial,stage,{...params,solo:true}).length,1);
assert.equal(assess(initial,{stage:'1-1',mobLevel:1,bossLevel:2}).length,1);
assert.deepEqual(assess(initial,{}),[]);
for(const row of [mob,boss]){
  assert(row.score>0&&row.score<=100);
  assert(Math.abs(row.metrics.reduce((n,m)=>n+m.weight,0)-100)<.5);
}
for(const hard of [true,false]){
  for(const map of ['10-2','12-1','13-4','14-2','14-3','15-2','15-3','16-1','16-3']){
    const [a,b]=assess(initial,{...stage,stage:map,hard});
    assert.equal(!!metric(a,'asw'),['14-3','15-3','16-1','16-3'].includes(map));
    assert(!metric(b,'asw'));
    assert.equal(!!metric(a,'guard'),['10-2','14-2','14-3','15-2','15-3','16-1'].includes(map));
  }
}

// Real copies win over catalogue potential. Two weapons on one hull still
// cover just one ASW position, and the third hull has no further marginal gain.
const changed=structuredClone(initial);
changed.copies[0][1].status='missing';
changed.copies[4][2].status='missing';
changed.copies[1][0].status='missing';
changed.copies[5][3].status='missing';
const [less]=assess(changed);
assert.equal(metric(less,'aa').value,6);
assert.equal(metric(less,'guard').value,0);
const chapter13={...stage,stage:'13-4'};
assert.equal(metric(assess(changed,chapter13)[0],'surface').value,1);
changed.copies[0][0].status='missing';
assert.equal(metric(assess(changed,chapter13)[0],'surface').value,0);
assert.equal(metric(less,'intercept').value,1);
assert.equal(metric(less,'asw').credit,metric(mob,'asw').credit);
changed.copies[4][3].status='missing';
changed.teams[0].team[3].gear[4]=4;
changed.copies[3][4].status='warehouse';
assert.equal(metric(assess(changed)[0],'asw').credit,75);
changed.copies[3][3].status=changed.copies[3][4].status='missing';
assert.equal(metric(assess(changed)[0],'asw').credit,0);
changed.teams[0].panels[4].level=100;
assert.equal(metric(assess(changed)[0],'level').credit,0);
assert(assess(changed)[0].score<mob.score);
assert.equal(Squad.healing(defensive,3,Engine.make(defensive)),0);
assert.equal(Squad.healing(defensive,4,Engine.make(defensive)),.5);
assert.equal(Squad.healing(aquila,1,Engine.make(aquila)),1);
assert.equal(Squad.healing(aquila,1,Engine.make(aquila),[null,{status:'missing'}]),0);

// The preferred AA specialist can lose to a runner-up after gear allocation
// and hard-map checks. No inactive fleet, locked ship or EXP place is sacrificed.
const entry=(ship,rank=100,task=false)=>({ship,rank,values:ship.panel,task});
const options=[...fleet,...second].map(s=>[entry(s)]);
const baseline=structuredClone(initial);
const optimize=(check=verify,d=params)=>Squad.optimize(stage,d,options,initial,check);
options[4].push(entry(better,95),entry(weaker,90));
assert.equal(optimize().flat[4].id,better.id);
let count=0;
const fallback=optimize(flat=>{
  count++;
  return {...verify(flat),valid:flat[4].id!==better.id};
});
assert(count<=6);
assert.equal(fallback.flat[4].id,weaker.id);
assert(assess(fallback)[0].score>mob.score);
assert.deepEqual(initial,baseline);
assert.equal(optimize(()=>({valid:false})),initial);
assert.equal(optimize(verify,{...params,goal:'oil'}),initial);
locks.add(5);
assert.equal(optimize(),initial);
locks.clear();
excluded.add(better.group);
assert.equal(optimize().flat[4].id,weaker.id);
excluded.clear();
options[4][0].task=true;
assert.equal(optimize(),initial);
options[4][1].task=true;
assert.equal(optimize().flat[4].id,better.id);
options[4]=[entry(fleet[4]),entry(low)];
assert.equal(optimize(),initial);
options[4]=[entry(fleet[4]),entry(second[4]),entry(better)];
const solo=optimize(verify,{goal:'push',solo:true});
assert.deepEqual(solo.flat.slice(6),initial.flat.slice(6));
assert.equal(solo.flat[4].id,better.id);
global.CrossFleet={score:(_s,_i,target)=>target[4].id===5?1:0};
assert.equal(optimize(verify,{goal:'push',solo:true}),initial);
assert.deepEqual(initial,baseline);
console.log('Campaign fleet coverage, diminishing returns, roles, inventory, locks, research and support OK.');
