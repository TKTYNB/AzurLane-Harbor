// node data/test_construction.cjs · public tables and invented collection IDs only.
'use strict';
const assert = require('node:assert/strict');
const cat = require('./catalog.json');
const construction = require('./construction.json');
const sources = require('./sources.json');
const listeners={};
Object.assign(globalThis, {
 cat, construction, window: {}, got:new Map(), extra:{groups:[{id:10117}]},
 document:{addEventListener:(key,fn)=>listeners[key]=fn},
 ic:()=>'', esc:String, formatNum:String, hull:String, rank:String, img:()=>'',
 nm:o=>o.jp, tr:(...words)=>words[globalThis.locale]
});
require('../static/construction.js');
const {render,evaluate}=window.Construction;
const read=()=>evaluate(construction,cat.ships,got);
const {rows}=read();
const labels=['小型艦建造','大型艦建造','特型艦建造'];
assert.deepEqual(rows.map(r=>[r.cubes,r.coins]),[[1,600],[2,1500],[2,1500]]);
rows.forEach((row,i)=>{
 const expected=Object.entries(sources.ships)
   .filter(([,o])=>o.jp.some(t=>t.split(/[、・]/).includes(labels[i])))
   .map(([id])=>+id);
 assert.deepEqual(construction.pools[row.key].groups,expected.sort((a,b)=>a-b));
 assert.equal(row.total,expected.length);
});
const allIds=new Set(rows.flatMap(r=>r.missing.map(o=>o.group)));
assert(allIds.has(10117));
for(const id of [10108,10311,20306,31201,40123,40204]) assert(!allIds.has(id));
assert.equal(read().best[0].key,'light');
for (const id of allIds) got.set(id,{id});
assert.equal(read().best.length,0);
got.delete(30129); // Shimakaze appears in both heavy and special.
assert.deepEqual(read().best.map(r=>r.key),['heavy','special']);
got.delete(10117);
assert.equal(read().best.length,3);
const panel={hidden:true};
const trigger={dataset:{build:'light'},closest:()=>root,setAttribute:()=>{}};
const root={querySelectorAll:()=>[trigger],querySelector:()=>panel};
const click=()=>listeners.click({target:{closest:()=>trigger}});
for(let k=0;k<3;k++){
 globalThis.locale=k;
 assert(render().includes(['每日建造','Daily build','毎日の建造'][k]));
 click();
 assert(!panel.hidden && panel.innerHTML.includes('data-act="ship:10117:0"'));
 assert(!panel.innerHTML.includes('ship:30129'));
 click();
 assert(panel.hidden);
 trigger.dataset.build='info';
 click();
 assert(panel.innerHTML.includes(construction.version));
 assert(panel.innerHTML.includes(construction.revision));
 click();
 trigger.dataset.build='light';
}
extra.groups=[];
assert(!render().includes('ct-pool'));
console.log('Passed',rows.map(r=>r.total),allIds.size,'unique JP standard builds');
