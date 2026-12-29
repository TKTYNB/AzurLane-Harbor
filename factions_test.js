/* Synthetic ships and the public JP catalog. Run from Harbor with node factions_test.js. */
'use strict';
const assert = require('node:assert/strict');
const {performance} = require('node:perf_hooks');
global.window = global;
global.cat = require('./data/catalog.json');
global.byId = new Map();
global.tr = (...terms) => terms[language];
global.shipName = s => tr(cat.ships[s.group].cn, cat.ships[s.group].en, cat.ships[s.group].jp);
global.esc = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
let language = 0;
require('./static/engine.js');
require('./static/factions.js');
const {evaluate, summary} = HarborFactions;
function make(group, ids=[], level=10) {
  assert(cat.ships[group]);
  const skills = [ids].flat().map(id => ({id, level}));
  const ship = {id:byId.size + 1, group, skills};
  byId.set(ship.id, ship);
  return ship;
}
function check(list, targets, score) {
  const before = JSON.stringify(list);
  const actual = evaluate(list);
  assert.deepEqual(actual.effects.map(e => e.targets), targets);
  assert.equal(actual.score, score);
  assert.equal(JSON.stringify(list), before);
  for (const effect of actual.effects) {
    assert(list[effect.provider]?.id);
    assert.equal(effect.active, effect.targets.length > 0);
    assert(effect.targets.every(i => list[i]?.id && i >= 0 && i < 6));
    assert(!/undefined|NaN|Infinity/.test(effect.text));
  }
  return actual;
}
const queen = make(20501, 10300), unicorn = make(20603), nagato = make(30505,11310);
const musashi = make(30510), shinano = make(30708,13600), shouhou = make(30605);
const bismarck = make(40501,[12130,12140]), zwei = make(40505,16770);
const graf = make(40701,10680), weser = make(40601), nurnberg = make(40205,13980);
const jersey = make(10517,14530), helena = make(10205,13380), guam = make(11802);
const anchorage = make(19903), laffey = make(10151), nevada = make(10501);
const yatsen = make(50201,16430), richelieu = make(80501,13240);
const marseillaise = make(90202,16880), baltimore = make(10316,12490);
const u1 = make(10706), yukikaze = make(30116);
check([], [], 0);
check([null, , undefined], [], 0);
check([musashi, shouhou, , yukikaze], [], 0);
check([make(20501,10300,0), unicorn], [], 0);
check([make(20501,10300,11), unicorn], [], 0);
check([make(20501,11310), unicorn], [], 0);
check([make(20501,10300,1), unicorn], [[0,1]], 1);
check([unicorn, queen, , , make(20138)], [[0,1,4]], 4);
check([queen, unicorn, make(20513,15700), make(20138,151270)],
  [[0,1,2,3],[0,1,2,3],[0,1,2,3]], 10);
check([queen, {group:20603,id:0}, {id:unicorn.id,group:20513}, queen], [[0]], 0);
check([nagato, shouhou, musashi, yukikaze], [[0,1,2,3],[1]], 6);
check([musashi, nagato, shouhou], [[],[]], 0);
check([shinano, shouhou], [[],[]], 0);
check([musashi, shinano, shouhou], [[1],[1,2]], 2);
check([musashi, zwei, weser], [[1,2]], 2);
check([bismarck, weser, musashi], [[1],[0,1]], 2);
check([weser, bismarck], [[],[0,1]], 2);
check([graf, weser, , nurnberg], [[0,1,3],[0,1,3]], 8);
check([jersey, musashi], [[],[]], 0);
const sample = [jersey, musashi, make(20516), anchorage, laffey, guam];
Engine.init(cat, [...byId.values()], {});
const plan = sample.map(Engine.make);
const raw = check(sample, [[0,3,4,5],[0]], 6);
assert.deepEqual(evaluate(plan), raw);
assert(raw.effects[0].text.includes('15%'));
assert(raw.effects[1].text.includes('10%'));
check([jersey, nevada], [[0,1],[0,1]], 2);
check([musashi, , , helena, , guam], [[]], 0);
check([musashi, , , helena, guam, laffey], [[5]], 2);
check([musashi, , , guam, laffey, helena], [[]], 0);
check([musashi, , , helena, guam, yukikaze], [[]], 0);
check([musashi, u1, , baltimore, yukikaze], [[0,1,3,4],[1]], 6);
check([musashi, , , baltimore], [[],[]], 0);
check([richelieu, , , make(80101), make(90301)], [[0,3,4],[0,3],[4]], 4);
check([musashi, richelieu, , marseillaise], [[],[],[],[1,3]], 2);
check([make(60501,14320),make(60502), ,make(60102)], [[0,1],[3]], 4);
check([make(70502,17600),make(70505)], [[0,1]], 2);
check([, , ,yatsen, make(50202)], [[3,4]], 2);
assert.equal(summary([musashi]), '');
for (language=0; language<3; language++) {
  const html = summary(plan);
  assert(html.includes(esc(shipName(jersey))));
  assert(html.includes(esc(shipName(guam))));
  assert(html.includes(['白鹰','Eagle Union','ユニオン'][language]));
  assert(html.includes('data-active="true"'));
  assert(summary([musashi,nagato]).includes('data-active="false"'));
}
language = 0;
const start = performance.now();
let sum = 0;
for (let i=0; i<50000; i++) sum += evaluate(plan).score;
assert.equal(sum, 300000);
console.log('Factions passed: 17 providers, sparse slots, real vs plan, trigger and target checks, deduplication, CN/EN/JP.');
console.log('Synthetic NJ fleet, 50,000 evaluations:', Math.round(performance.now() - start), 'ms');
