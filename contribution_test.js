/* Public data and synthetic crews only. Run with node contribution_test.js. */
'use strict';
const assert=require('node:assert/strict');
global.window=global;
global.cat=require('./data/catalog.json');
global.combatData=require('./data/combat.json');
global.catsData=require('./data/cats.json');
global.byId=new Map();
global.extra={fleets:[],commanders:[{id:1,template_id:10011,level:20,abilities:[]}]};
let language=0;
global.tr=(...values)=>values[language];
for(const script of ['engine','combat','cats','factions','crossfleet','contribution']){
  require('./static/'+script+'.js');
}

const near=(a,b)=>assert(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-7,`${a} != ${b}`);
const grid=entries=>Array.from({length:6},(_,i)=>entries[i]||null);
function slot(template_id,gear=[],ids=[],level=10){
  const group=combatData.ships[template_id].group;
  const id=byId.size+1,skills=ids.map(value=>({id:value,level}));
  byId.set(id,{id,group,template_id,skills,level:125,affinity_display:100});
  return {id,group,gear:Array.from({length:5},(_,i)=>gear[i]||0),sp:0};
}
function stock(exclude=[]){
  const ids=[14500,1260,3680,5000,7000,18000,17420,1540].filter(id=>!exclude.includes(id));
  Engine.init(cat,[...byId.values()],{equipment:ids.map(template_id=>({template_id,idle:6,level:0}))});
}
function score(team,options={}){
  const before=JSON.stringify(team);
  const r=Contribution.estimate(team,options);
  assert.equal(JSON.stringify(team),before);
  assert.equal(r.ships.length,team.length);
  near(r.delta,0);
  if(r.count){
    const crew=r.ships.filter(Boolean);
    near(r.dps,crew.reduce((n,s)=>n+s.rdps,0));
    near(r.dps,r.base+r.transfers.reduce((n,t)=>n+t.dps,0));
    for(const s of crew)near(s.rdps,s.base+s.given+s.publicDps+s.externalDps);
    if(r.duration){
      near(r.dps*r.duration,r.damage);
      near(r.events.at(-1)?.cumulative||0,r.damage);
      assert(r.events.every((e,i)=>e.t>=(r.events[i-1]?.t||0)&&e.t<=r.duration));
    }else assert.equal(r.events.length,0);
  }
  return r;
}

const queen=slot(205014,[],[10300]),union=slot(105014,[14500]);
const unicorn=slot(206134,[17420,18000],[15670]);
const gunner=slot(201384,[3680,5000]),support=slot(206034,[],[1034]);
const radar=slot(102284,[7000,0,0,1540],[13400]);
const slow=slot(102054,[7000],[10070]),foreign=slot(105174,[],[14520]);
const command=slot(101264,[],[1031],4),strong=slot(102084,[],[1034]);
const independence=slot(107984,[],[14630]);
const argus=slot(206024,[],[16510],4);
stock();
assert.equal(score([]).dps,null);
assert.equal(score(grid({})).count,0);
assert.equal(score(grid({0:queen})).dps,null);
const solo=grid({0:union,1:unicorn,4:gunner});
for(const duration of [0,1,60,600]){
  const opts={duration,armor:'heavy',delay:.15,exposure:5,amp:8,defense:10,enemyLevel:114};
  const r=score(solo,opts),reference=Combat.estimate(solo,opts);
  near(r.dps,reference.dps);
  assert.equal(r.count,reference.count);
  assert.equal(r.total,reference.total);
  assert.equal(r.transfers.length,0);
  if(duration){
    assert.equal(r.events.filter(e=>e.preload).length,3);
    assert.equal(r.events.length,reference.ships.flatMap(s=>s?.weapons||[]).reduce((n,w)=>n+w.launches,0));
  }
}

// A supporter can contribute even when no weapon could be counted for it.
const royal=grid({0:queen,1:unicorn,4:gunner});
const onlyQueen=score(royal);
assert(onlyQueen.ships[0].given>0 && onlyQueen.ships[0].dps===0);
near(onlyQueen.ships[0].rdps,onlyQueen.ships[1].received+onlyQueen.ships[4].received);
const mixed=score(grid({0:queen,1:union}));
assert.equal(mixed.transfers.length,0);
assert.equal(score(grid({0:{...queen,id:0},1:unicorn})).transfers.length,0);

// Same command family uses the strongest per recipient. 1034 is not applied twice.
const conventional=grid({0:support,4:gunner});
const weak=grid({0:support,3:command,4:gunner});
const speeds=score(weak);
near(speeds.dps,Combat.estimate(conventional).dps);
assert.equal(speeds.transfers.length,1);
assert.equal(speeds.transfers[0].from,0);
const first=Combat.estimate(grid({4:gunner})).ships[4].weapons[0].first;
const earlier=Combat.estimate(conventional).ships[4].weapons[0].first;
assert(earlier<first);
const instant=score(conventional,{duration:(first+earlier)/2});
assert(instant.ships[0].given>0);
assert.equal(instant.events.filter(e=>!e.preload).length,1);
near(score(conventional,{duration:earlier/2}).ships[0].given,0);
const ownCommand=slot(101264,[3680],[1031]);
assert.equal(score(grid({0:support,3:ownCommand})).transfers.length,0);
const weakerSelf=slot(101264,[3680],[1031],9);
const wingsThree=slot(107984,[],[14630],3);
stock();
const ownOnly=score(grid({3:weakerSelf}));
const upgraded=score(grid({0:support,3:weakerSelf}));
near(upgraded.base,ownOnly.dps);
near(upgraded.ships[0].given,upgraded.dps-ownOnly.dps);
assert.ok(upgraded.ships[0].given>0);
assert.match(score(grid({0:wingsThree,1:unicorn})).transfers[0].text,/6\.1%/);

// Two effects with a non-linear interaction. Verify both insertion orders by hand.
const both=grid({0:queen,3:strong,4:gunner});
const joined=score(both),q=onlyQueen.ships[4].dps;
const unassisted=onlyQueen.ships[4].base;
near(joined.ships[0].given,((q-unassisted)+(joined.dps-speeds.dps))/2);
near(joined.ships[3].given,((speeds.dps-unassisted)+(joined.dps-q))/2);

// Radar fires every 20 s. SG only advances the retrofit's first check if allocated.
const monitored=grid({0:union,3:radar});
const scan=score(monitored,{duration:60});
assert.deepEqual(scan.windows.map(w=>w.start),[16,36,56]);
assert.equal(scan.windows[0].chance,.6);
assert.equal(scan.windows[0].bonus,.4);
assert(scan.ships[3].given>0);
const plain=score(grid({0:union,3:slow}),{duration:60});
assert.deepEqual(plain.windows.map(w=>w.start),[20,40,60]);
assert.equal(score(monitored,{duration:15.99}).windows.length,0);
assert.equal(score(monitored,{duration:16}).windows.length,1);
near(score(monitored,{duration:15}).ships[3].given,0);
stock([1540]);
assert.equal(score(monitored,{duration:60}).windows[0].start,20);
stock();
const off=Combat.estimate(monitored,{duration:60}),on=Combat.estimate(monitored,{duration:60,exposure:40});
for(const event of scan.events){
  const plain=off.ships[event.ship].weapons[0].damage;
  const boosted=on.ships[event.ship].weapons[0].damage;
  const radar=event.t>=16&&(event.t-16)%20<10;
  assert.equal(event.radar,radar);
  near(event.damage,radar?plain*.4+boosted*.6:plain);
}

// Public and off-team gains are disclosed without a second credit in this fleet.
const receiver=grid({0:unicorn});
const flank=grid({0:independence,1:argus,2:foreign});
const local=score(receiver,{pair:[1,0]});
assert(local.publicDps>0);
near(local.publicDps,local.dps-local.base);
near(local.dps,Combat.estimate(receiver,{pair:[1,0]}).dps);
const groupSlots=[...flank,...receiver];
const remote=score(receiver,{groupSlots,offset:6,crossMode:'event'});
assert(remote.externalDps>0);
assert.equal(remote.transfers.length,1);
assert.equal(remote.transfers[0].skill,14630);
assert.equal(remote.transfers[0].from,0);
assert.equal(remote.unmodeled[0].reason,'barrage');
assert(remote.dps>score(receiver,{groupSlots,offset:6,crossMode:'world'}).dps);
// A borrowed plane is no longer available to the second team when the first
// team owns or reserves the only physical copy.
const other=slot(206024,[17420,18000]);
Engine.init(cat,[...byId.values()],{equipment:[17420,18000].map(template_id=>({template_id,level:0,idle:1}))});
const reserved=score(receiver,{groupSlots:[...grid({0:other}),...receiver],offset:6});
assert.equal(reserved.dps,null);
assert.equal(reserved.total,2);
stock();
const wings=grid({0:unicorn,1:independence});
const localWings=score(wings,{groupSlots:[...wings,...grid({0:argus})]});
near(localWings.externalDps,0);
assert(localWings.ships[1].given>0);
assert(localWings.unmodeled.some(e=>e.reason==='unknown'));
for(language=0;language<3;language++){
  const sample=score(royal,{groupSlots:[...royal,...flank],pair:[1,0],duration:90});
  assert(sample.publicDps>0&&sample.externalDps>0);
  assert(sample.transfers.every(e=>e.text&&!/undefined|NaN/.test(e.text)));
}
language=0;

// Stress the bounded approximation with ten distinct synthetic supporting skills.
const original=CrossFleet.effects;
CrossFleet.effects=()=>Array.from({length:10},(_,i)=>({
  slot:6+i,skill:900+i,level:1,status:'active',kind:'buff',attrs:{avi:1},
  targets:[0],name:'test',text:'avi'
}));
const crowded=score(receiver,{groupSlots:[...receiver,...flank,...grid({})],duration:60});
assert(crowded.approximate);
assert.equal(crowded.transfers.length,10);
for(const row of crowded.transfers)near(row.dps,(crowded.dps-crowded.base)/10);
CrossFleet.effects=original;

// Compare the combined branches against explicit weapon modifiers, without
// asking either the skill collector or the attribution code for expected values.
function expected(team,index,modifiers){
  const weapon=Combat.evaluator(team,{pair:'off'});
  return weapon(team[index],index,Engine.allocate(team)[index],modifiers).dps;
}
const bismarck=slot(405014,[],[12140],3),tirpitz=slot(405024,[14500]);
const ulrich=slot(405034,[14500]),shinano=slot(307084,[],[13600],4);
const jersey=slot(105174,[14500],[14530]),soyuz=slot(705024,[14500],[17600],7);
const secondCarrier=slot(206024,[17420,18000]),cruiser=slot(102054,[7000]);
stock();
const iron=grid({0:bismarck,1:tirpitz,2:ulrich}),ironScore=score(iron);
near(ironScore.ships[1].dps,expected(iron,1,{rate:7.2,rld:6,damage:24.4}));
near(ironScore.ships[2].dps,expected(iron,2,{rate:7.2,rld:6}));
assert.equal(ironScore.transfers.filter(t=>t.to===1&&t.skill===12140).length,1);

const destroyer=grid({0:shinano,3:gunner,4:cruiser}),ddScore=score(destroyer);
near(ddScore.ships[3].dps,expected(destroyer,3,{fp:8.3}));
assert.deepEqual(ddScore.transfers.map(t=>t.to),[3]);

const alone=grid({0:jersey}),eagle=grid({0:jersey,1:union});
near(score(alone).ships[0].base,expected(alone,0,{fp:15,rld:10}));
const eagleScore=score(eagle);
near(eagleScore.ships[0].base,expected(eagle,0,{fp:25,rld:10}));
near(eagleScore.ships[1].dps,expected(eagle,1,{fp:10}));
assert.deepEqual(eagleScore.transfers.map(t=>t.to),[1]);

const oneCV=grid({0:soyuz,1:unicorn}),twoCV=grid({0:soyuz,1:unicorn,2:secondCarrier});
const oneScore=score(oneCV),airScore=score(twoCV);
near(oneScore.ships[0].base,expected(oneCV,0,{fp:11.6}));
assert.equal(oneScore.transfers.length,0);
near(airScore.ships[0].base,expected(twoCV,0,{fp:11.6,hit:7}));
for(const i of [1,2])near(airScore.ships[i].dps,expected(twoCV,i,{hit:7,damage:7}));
assert.equal(airScore.transfers.length,2);
const twoBB=grid({0:soyuz,1:union,2:unicorn}),gunScore=score(twoBB);
near(gunScore.ships[0].base,expected(twoBB,0,{fp:11.6,rate:7,rld:7,damage:7}));
assert.equal(gunScore.transfers.length,0);
assert.equal(score(grid({0:soyuz,1:unicorn,2:{...secondCarrier,id:0}})).transfers.length,0);

console.log('Contribution passed: timed launches, radar/SG, stacking, Shapley shares, cats, cross-fleet rules and conservation.');
