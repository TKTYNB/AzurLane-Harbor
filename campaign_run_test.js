/* Synthetic fleet and enemy templates. No account snapshot, network or DOM. */
'use strict';
const assert=require('node:assert/strict');
global.window=global;
global.cat={equips:{100:{type:7},200:{type:9}},ships:{}};
global.combatData={ships:{1:{armor:2,mounts:[3,2]},2:{armor:1,mounts:[]}}};
global.byId=new Map();
global.htype=s=>s.type;
global.Contribution={
  estimate(team,opts){
    return {count:1,events:[{t:0,ship:0,kind:'air',slot:0,damage:123,hit:.9,crit:.1,critScale:1.5}]};
  }
};
require('./static/combat.js');
require('./static/incoming.js');
require('./static/heals.js');
require('./static/campaign_run.js');
const {sky,conditions,schedule,details,packets,trials}=CampaignRun;
const stage={id:1504,stage:'15-4',mobs:6,bossWaves:[3,2,1],ammo:5,entry:10,
  mobLevel:129,bossLevel:130,risk:{max:10,rate:2,level:10},
  air:2820,ambush:true,recon:172,investigation:40,avoid:25};
const oil={mob:{cost:48},bosses:[{team:1,cost:64},{team:0,cost:58},{team:1,cost:64}]};
const rows=schedule(stage,{},oil);
assert.deepEqual(rows.map(x=>x.boss?x.ordinal:0),[0,0,0,1,0,0,2,0,3]);
assert.deepEqual(rows.map(x=>x.team),[0,0,0,1,0,0,0,0,1]);
assert.deepEqual(rows.map(x=>x.battle),[1,2,3,1,4,5,6,7,2]);
assert.deepEqual(rows.map(x=>x.ammo),[5,4,3,5,2,1,0,0,4]);
assert.deepEqual(rows.map(x=>x.ammoBuff),[10,10,0,10,0,0,-50,-50,10]);
const refill=schedule(stage,{resupply:7},oil);
assert.equal(refill[6].ammo,3);
assert.equal(refill[7].ammoBuff,0);
assert.equal(refill[8].ammo,4);
const ambush=schedule(stage,{incident:'ambush',resupply:1},oil);
assert.equal(ambush.length,10);
assert.equal(ambush[0].extra,true);
assert.equal(ambush[0].ammo,6);
assert.equal(ambush[1].ordinal,1);
assert.equal(ambush[4].battle,1);
const solo=schedule({mobs:2,ammo:5},{startAmmo:0},{...oil,bosses:[{team:0,cost:42}]});
assert.deepEqual(solo.map(x=>x.ammoBuff),[-50,-50,-50]);
assert.equal(solo.at(-1).battle,3);

// Check exact thresholds, including the low-power exceptions.
for(const [ours,theirs,status] of [
  [149,149,'free'],[451,0,'secure'],[450,200,'advantage'],[460,230,'advantage'],
  [260,200,'parity'],[150,200,'disadvantage'],[225,450,'disadvantage'],
  [226,451,'disadvantage'],[250,500,'lost']
])assert.equal(sky(ours,theirs),status);

function fleet(id){
  const cv={id,group:id,type:6,level:120,template_id:1,gear:[100,200],skills:[{id:3031,level:10}]};
  const dd={id:id+1,group:id+1,type:1,level:120,template_id:2,gear:[]};
  byId.set(id,cv);
  byId.set(id+1,dd);
  const panel={level:120,durability:5000,luck:40,dodge:60,antiaircraft:500,air:0};
  return {team:[cv,null,null,dd,null,null],panels:[{...panel,air:400},null,null,panel,null,null]};
}
const copies=Array.from({length:12},(_,i)=>[{status:'equipped',index:i},{status:'missing'}]);
const state={oil,teams:[fleet(1),fleet(3)],copies};
const danger=conditions(stage,state,{steps:5,passes:0});
assert.equal(danger.ours,480); // two carriers, three fighters each, missing bombers excluded
assert.equal(danger.theirs,2256);
assert.equal(danger.next.gap,649); // 480 + 648 is exactly 0.5 and remains lost
assert.deepEqual(danger.fleets.map(f=>f.power),[240,240]);
assert.equal(danger.fleets[0].incomplete,true);
// Slot counts come from the effective blueprint layout. A dive bomber (type 9)
// contributes six points, a torpedo bomber (type 8) five. Swapping gear or
// changing submarine AA must update the automatic status without any override.
const full=copies.map(c=>[c[0],{status:'warehouse'}]);
const refit=structuredClone(state.teams);
refit[0].panels[0].mounts=[4,2];
const armed={...state,teams:refit,copies:full};
const first=conditions({...stage,air:560},armed,{steps:4});
assert.equal(first.ours,752);
assert.equal(first.estimate,'advantage');
cat.equips[300]={type:8};
refit[0].team[0].gear[1]=300;
assert.equal(conditions(stage,armed,{}).ours,736);
const sub={team:[],panels:[{antiaircraft:200}],copies:[]};
const joined=conditions({...stage,air:460},{...armed,submarines:sub},{});
assert.equal(joined.aa,2200);
assert.equal(joined.estimate,'secure');
assert.equal(joined.next,null);
assert.equal(conditions({...stage,air:460},armed,{}).estimate,'advantage');
assert.equal(danger.status,'lost');
assert.equal(danger.dodgePercent,-8);
assert.equal(danger.enemyAirPercent,10);
assert.equal(danger.passes,0);
assert.equal(danger.safe,0);
assert.equal(danger.mitigation,0);
assert(danger.exposed&&danger.chance>0&&danger.evade>0&&danger.evade<1);
const near=conditions(stage,state,{steps:1,passes:9,sky:'secure'});
assert.equal(near.safe,0);
assert.equal(near.mitigation,18);
assert.equal(near.status,'secure');
assert.equal(near.estimate,'lost');
assert.equal(near.chance,0);
const green=conditions({...stage,recon:1},state,{steps:5,passes:15});
assert.equal(green.passes,10);
assert.equal(green.safe,10);
assert.equal(green.mitigation,20);
assert.equal(green.exposed,false);
assert.equal(green.chance,0);

const gun={type:1,attr:1,reload:9000,first:0,delay:0,preload:true,
  shots:[[20,1,100,100,1,.8,.6]],bullets:[{type:1}]};
const enemy={id:1,hp:100,level:129,weapons:[1],stageIndex:1,wave:1,armor:'light',
  eva:75,luck:42,aa:400,rld:100,fp:100,hit:90};
const mob=[{...enemy,expedition:11},{...enemy,expedition:22,count:2},
  {...enemy,expedition:22,wave:2,weapons:[2],hp:300},{...enemy,expedition:33,hp:600}];
const boss=[{...enemy,battle:1},{...enemy,battle:1},{...enemy,battle:2},
  {...enemy,battle:2,id:2,hp:400},{...enemy,battle:3,level:130,armor:'heavy'}];
const record={stages:{1504:{mob,boss}},weapons:{1:gun,2:{...gun,bullets:[{type:2}]}}};
const d={stage,state,record,steps:5,passes:10,bonusLevel:2,mobSeconds:10,bossSeconds:25,
  selected:6,phase:1,autoPhase:true,contact:40,arcing:100,defender:3,defenderArmor:'light',
  groupSlots:state.teams.flatMap(x=>x.team),exposure:5,exposeStart:1,incident:'raid',raid:7,
  trials:200,seed:1234,front:50,middle:20,rear:30,effective:90,loss:15,torpedoLow:10,torpedoHigh:85};
const run=details(d);
assert.equal(run.oil,10+6*48+2*64+58);
assert.equal(run.rows[0].hp,500);
assert.equal(run.rows[0].target.hp,300);
assert.equal(run.rows[3].hp,100); // duplicate Boss record
assert.equal(run.rows[6].hp,500); // distinct Boss templates
assert.equal(run.rows[6].phase,1);
assert.equal(run.rows[8].phase,0);
assert.equal(run.rows[8].options.enemyLevel,132);
assert.equal(run.rows[8].options.armor,'heavy');
assert.equal(run.rows[8].duration,25);
for(const row of run.rows){
  assert.equal(row.options.offset,row.side*6);
  assert.equal(row.options.battle,row.battle);
  assert.equal(row.copies[0][0].index,row.side*6);
  assert.equal(row.options.ammoBuff,row.ammoBuff);
  assert.equal(row.options.safe,10);
}
assert.equal(details({...d,expedition:33}).rows[0].hp,600);
assert.equal(details({...d,incident:'ambush'}).oil,run.oil+48);
assert.equal(details({...d,state:{...state,oil:{...oil,mob:{cost:null}}}}).oil,null);

const sample=packets(run.rows[0],d);
assert.deepEqual(sample.events.map(e=>e.t),[0,0,4]); // first wave accounts for 200 / 500 HP
assert.deepEqual(sample.events.map(e=>e.back),[false,false,true]);
assert.equal(sample.events[0].targets.length,6);
assert.equal(sample.events[0].targets[1],null);
assert(sample.events[0].targets[0].damage<sample.events[0].targets[3].damage);
assert(sample.events[0].targets[3].hit<sample.events[2].targets[3].hit);
const result=trials(run.rows,d);
assert.equal(result.gaps,0);
assert.equal(result.omitted,0);
assert.equal(result.assumed,false);
const {fights,loss,effective,frontWeights,torpedoLow,torpedoHigh}=result.payload;
assert.deepEqual([loss,effective,torpedoLow,torpedoHigh],[.15,.9,.1,.85]);
assert.deepEqual(frontWeights,[50,20,30]);
assert.deepEqual(fights.map(f=>f.team),rows.map(r=>r.team));
assert.deepEqual(fights[0].incoming,sample.events);
assert.equal(fights[0].ships[0].carrier,true);
assert.equal(fights[0].ships[3].carrier,false);
assert.equal(fights[0].heals[0].ratio,.08);
assert.equal(fights[0].raidMax,.07);
assert.equal(fights[1].raidMax,0);
assert.equal(fights[0].exposeEnd,6);
const noWeapons=trials([{...run.rows[0],weapons:{}}],d);
assert(noWeapons.omitted>0);
assert.equal(noWeapons.gaps,1);
assert.throws(()=>trials(details({...d,record:null}).rows,d),/data/);
assert.throws(()=>trials([{...run.rows[0],report:{count:0}}],d),/data/);
console.log('Campaign route, ammo, air control, danger, enemy waves and trial payload checks passed.');
