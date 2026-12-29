'use strict';
const assert=require('node:assert/strict');
global.window=global;
require('./static/heals.js');
const ship=(group,skills,gear=[],nation=1)=>({group,nation,skills:skills.map(id=>({id,level:10})),gear});
const team=[ship(10706,[],[840]),ship(20603,[3031,15670]),ship(20606,[13410,13430]),
  ship(70701,[15330]),ship(5,[10220],[520]),ship(6,[],[2400,2440,840],2)];
const copies=team.map(s=>s.gear.map(()=>({status:'equipped'})));
const events=[];
for(const [i,t] of [[1,0],[1,22],[2,0],[2,0],[2,38]]){
  for(const slot of [0,1,2])events.push({kind:'air',ship:i,t,slot});
}
const result=Heals.plan(team,copies,events,40);
const from=(i,scope)=>result.heals.filter(h=>h.ship===i&&h.scope===scope).map(h=>[h.t,h.ratio]);
assert.deepEqual(from(1,'front'),[[0,.08],[22,.08]]);
assert.deepEqual(from(1,'back'),[[0,.05]]);
assert.deepEqual(from(1,'lowestBack'),[[0,.03]]);
assert.deepEqual(from(2,'front'),[[0,.07],[0,.07],[38,.07]]);
assert.deepEqual(from(2,'back'),[[0,.035],[0,.035],[38,.035]]);
assert.deepEqual(from(2,'all'),[[20,.01],[40,.01]]);
assert.deepEqual(from(3,'lowest'),[[20,.05],[40,.05]]);
assert.deepEqual(from(3,'random'),[[21,.05],[21,.05]]);
assert(result.heals.filter(h=>h.ship===3).every(h=>h.sourceHp));
assert.deepEqual(from(5,'self'),[[15,.01],[30,.01]]);
assert.equal(result.ships[0].emergency,'damageControl');
assert.equal(result.ships[0].invincible,8);
assert.equal(result.ships[0].firstAidSource,4);
assert(Math.abs(result.ships[0].healRatio-.3)<1e-9);
assert.equal(result.ships[4].emergency,'pearl');
assert.equal(result.ships[5].emergency,undefined);
assert.equal(result.ships[5].healRatio,.2);
assert.deepEqual(result.unknown,[]);
copies[0][0].status=copies[5][1].status='missing';
const noGear=Heals.plan(team,copies,[],15);
assert.equal(noGear.ships[0].emergency,undefined);
assert.deepEqual(noGear.unknown,[15670,13410]);
assert.equal(noGear.heals[0].ratio,.003);
assert.equal(Heals.plan([],[],[],20).heals.length,0);
console.log('Healing schedules, duplicate aircraft rows, rescue items and first aid checks passed.');
