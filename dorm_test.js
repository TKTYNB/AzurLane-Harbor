// No network or account needed. Times are milliseconds on a synthetic JP clock.
'use strict';
const assert=require('node:assert/strict');
global.window=global;
require('./static/dorm.js');
const start=Date.parse('2026-01-01T00:00:00Z');
const clock=Morale.clock(new Date(start).toISOString(),246,start);
const first=start+246000;
assert.equal(Morale.nextTick(clock,start),first);
assert.equal(Morale.nextTick(clock,first),first+360000);
assert.equal(Morale.clock('',null,start).first,start+360000);
const test=(floor,energy,married=false,now=first,at=start)=>
 Morale.project({married},{floor,energy,at},clock,now);
for(const floor of [0,1,2]){
 for(const married of [true,false]){
  const gain=[2,4,5][floor]+Number(married);
  assert.equal(test(floor,70,married,first-1).energy,70);
  assert.equal(test(floor,70,married).energy,70+gain);
  assert.equal(test(floor,70,married,first+360000).energy,70+2*gain);
  assert.equal(test(floor,70,married,first,first).energy,70);
 }
}
assert.equal(test(0,118).energy,119);
assert.equal(test(0,138).energy,138);
assert.equal(test(2,149).energy,150);
const row=test(0,119,false,start);
assert.equal(Morale.eta(row,0,121,clock,start),null);
assert.equal(Morale.eta(row,1,121,clock,start),first);
assert.equal(Morale.eta(row,2,150,clock,start),first+6*360000);
assert.equal(Morale.eta(row,1,150,clock,start),first+7*360000);
assert.equal(Morale.eta(row,0,31,clock,start),start);
const rows=[[119,1],[150,1],[150,2],[118,0,true],[10,0],[90,0],[150,0]]
 .map(([energy,floor,inFleet],id)=>({energy,floor,inFleet,ship:{id,level:90}}));
const layout={floors:2,capacity:2};
const moves=Morale.rotation(rows,layout,150);
assert.deepEqual(moves.map(m=>[m.row.ship.id,m.floor]),[[4,2],[2,0],[3,2],[1,0],[5,1]]);
assert.deepEqual(Morale.rotation(rows.slice(0,3),layout,150),[]);
assert.deepEqual(Morale.rotation(rows,{floors:1,capacity:2},31).map(m=>m.row.ship.id),[1,4]);
assert.equal(rows[4].floor,0);
console.log('Dorm passed: shared clock, floors, oath, outside cap, ETA, priority and capacity.');
