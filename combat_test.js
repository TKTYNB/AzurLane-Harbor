// Run with node combat_test.js. Uses bundled public data and synthetic equipment.
'use strict';
const assert = require('node:assert/strict');
const load = name => require('./data/'+name+'.json');
global.window=global;
global.cat=load('catalog');
global.combatData=load('combat');
global.catsData=load('cats');
global.extra={commanders:[],fleets:[]};
require('./static/engine.js');
require('./static/cats.js');
require('./static/combat.js');
const near=(a,b)=>assert(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const projectile=Combat.projectile(10,.91,.25,1.5,1.2);
// floor after base, then after amplification, before averaging or multiplying by shot count
near(projectile.normal,(10+12+12)/3);
near(projectile.critical,(15+18+19)/3);
near(projectile.mean,projectile.normal*.75+projectile.critical*.25);
near(Combat.projectile(0,0,.5,1.5).mean,1);
const chance=Combat.rates({hit:100,luck:20},5,{evasion:98,luck:25});
near(chance.hit,.6);
near(chance.crit,.05+100/2198);
near(Combat.rates({hit:0,luck:0},-10,{evasion:200,luck:80}).hit,.1);
near(Combat.rates({hit:400,luck:100},50,{evasion:0,luck:0}).hit,1);
for(const [i,t] of [199061,199062,199063,199064].entries()){
  assert.equal(combatData.ships[t].waves,[2,3,3,4][i]);
}
const aircraft=Object.keys(cat.equips).find(k=>cat.equips[k].type===8&&combatData.equipment[k]?.[0]?.shots?.length);
const carrier={id:1,group:20603,template_id:206134,affinity_display:100,level:125,modernized:true,skills:[{id:15670,level:10}]};
global.byId=new Map([[1,carrier]]);
const team=[{id:1,group:20603,gear:[17420,+aircraft,0,680,0],sp:0}];
const stock=[17420,+aircraft,680].map(template_id=>({template_id,level:0,idle:1}));
Engine.init(cat,[carrier],{equipment:stock});
const calc=opts=>Combat.estimate(team,opts);
const air=calc({aa:0});
assert.equal(air.count,2);
near(air.ships[0].weapons[0].cycle,air.ships[0].weapons[1].cycle);
assert(calc({aa:150}).dps<air.dps);
assert.equal(calc({air:0}).dps,0);
assert.equal(calc({duration:1}).ships[0].weapons[0].launches,1);
const clone=structuredClone(team);
clone[0].gear[3]=0;
near(air.ships[0].weapons[0].cycle,Combat.estimate(clone).ships[0].weapons[0].cycle*.96);
Engine.init(cat,[carrier],{equipment:stock.slice(1)});
const absent=calc({});
assert.equal(absent.dps,null);
assert.equal(absent.ships[0].weapons[0].reason,'missing');
assert.equal(absent.ships[0].weapons[1].reason,'air');
console.log('Combat passed: per-shot floors, expected hit/crit, Kansas, preloads, AA, air cycle and stock.');
