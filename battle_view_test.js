/* Offline display logic with synthetic, simultaneous salvos. */
'use strict';
const assert=require('node:assert/strict');
global.window=global;
global.esc=String;
global.shipName=s=>s.label;
let lang=0;
global.tr=(...args)=>args[lang];
require('./static/battle_view.js');
const V=BattleView;
const events=[{t:0,cumulative:20},{t:0,cumulative:60},{t:4,cumulative:70},
  {t:5,cumulative:145},{t:11,cumulative:160}];
assert.equal(V.atTime(events,0),2);
assert.equal(V.atTime(events,4.999),3);
assert.equal(V.atTime(events,11),5);
assert.equal(V.atTime([],11),0);
assert.equal(V.crossing(events,40),0);
assert.equal(V.crossing(events,145),5);
assert.equal(V.crossing(events,150),11);
for(const v of [0,-1,NaN,161,Infinity])assert.equal(V.crossing(events,v),null);
assert.deepEqual(V.burst(events),{damage:85,end:5}); // (t-5,t], excluding preloads
assert.deepEqual(V.burst([]),{damage:0,end:0});
const fleet=[{label:'Test A'},null,null,{label:'Test B'},null,null];
const result={dps:160/11,damage:160,events,duration:11,publicDps:0,externalDps:1,delta:0,
  ships:[{dps:10,given:1,received:0,rdps:11},null,null,{dps:6,given:0,received:1,rdps:5}],
  transfers:[{from:0,to:3,kind:'team',skill:1001,dps:1,text:'test'}],unmodeled:[]};
for(lang=0;lang<3;lang++){
  const d={analysis:'rdps',groupSlots:fleet.concat(fleet)};
  assert.match(V.tabs(d),/data-battle="battle"/);
  assert.match(V.report(d,fleet,result),/Test A → Test B/);
  d.analysis='simulation';
  const html=V.report(d,fleet,result);
  assert.match(html,/bv-chart/);
  assert.doesNotMatch(html,/undefined|NaN|Infinity/);
  assert.doesNotMatch(V.report(d,fleet,{dps:null}),/bv-chart/);
}
console.log('OK: time boundaries, threshold, peak window and trilingual battle views.');
