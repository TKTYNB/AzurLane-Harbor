// A local projection of the JP six-minute recovery clock. All times are ms.
(function(root){
 'use strict';
 const STEP=360000;
 const rate=(floor,married)=>[2,4,5][floor]+Number(!!married);
 const limit=floor=>floor?150:119;
 function clock(stamp,seconds,now){
  const parsed=Date.parse(stamp);
  const start=Number.isFinite(parsed)?Math.min(parsed,now):now;
  const synced=Number.isInteger(seconds)&&seconds>0&&seconds<=360;
  return {start,first:start+(synced?seconds*1000:STEP),synced};
 }
 function ticks(clock,time){
  return Math.max(0,1+Math.floor((time-clock.first)/STEP));
 }
 function nextTick(clock,now){
  return clock.first+ticks(clock,now)*STEP;
 }
 function project(ship,room,clock,now){
  const elapsed=Math.max(0,ticks(clock,now)-ticks(clock,room.at));
  const gain=rate(room.floor,ship.married);
  const recovered=Math.min(limit(room.floor),room.energy+elapsed*gain);
  // A ship that leaves with >119 keeps its morale until it spends some.
  return {ship,floor:room.floor,energy:Math.max(room.energy,recovered),gain};
 }
 function eta(row,floor,goal,clock,now){
  if(row.energy>=goal)return now;
  if(goal>limit(floor))return null;
  const jumps=Math.ceil((goal-row.energy)/rate(floor,row.ship.married));
  return nextTick(clock,now)+(jumps-1)*STEP;
 }
 function order(a,b){
  return Number(b.energy<=30)-Number(a.energy<=30)
   || Number(!!b.inFleet)-Number(!!a.inFleet)
   || a.energy-b.energy || b.ship.level-a.ship.level || a.ship.id-b.ship.id;
 }
 function rotation(rows,layout,goal){
  // Keep training ships below the goal. Fill the faster upstairs beds first.
  const waiting=rows.filter(row=>!row.floor&&row.energy<goal).sort(order);
  const moves=[];
  for(let floor=layout.floors;floor>0&&waiting.length;floor--){
   const residents=rows.filter(row=>row.floor===floor);
   const ready=residents.filter(row=>row.energy>=goal).sort((a,b)=>b.energy-a.energy);
   const free=layout.capacity-residents.length;
   const available=Math.min(waiting.length,free+ready.length);
   for(let i=0;i<available;i++){
    if(i>=free)moves.push({row:ready[i-free],floor:0});
    moves.push({row:waiting.shift(),floor});
   }
  }
  return moves;
 }
 root.Morale={clock,nextTick,rate,project,eta,order,rotation};
})(window);
