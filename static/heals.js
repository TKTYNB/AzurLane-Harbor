/* JP skill and equipment triggers. All ratios are fractions of maximum HP.
 * Actual healing, over-healing and single-use effects are settled by BattleTrials. */
(function(root){
  'use strict';
  const repairTools={2400:.003,2420:.006,2440:.01};
  const unicornBack=[.01,.014,.018,.022,.026,.03,.035,.04,.045,.05];
  const perseusFront=[.015,.021,.027,.033,.039,.045,.051,.057,.063,.07];
  const perseusBack=[.01,.012,.014,.016,.018,.021,.024,.027,.031,.035];
  const perseusInterval=[40,38,36,34,32,30,28,26,23,20];
  const emergencyRatio=[.10,.111,.122,.133,.144,.155,.166,.177,.188,.20];
  const selfRepair=[.05,.061,.072,.083,.094,.105,.116,.127,.138,.15];
  const rank=(s,id)=>{
    const level=s.skills?.find(k=>k.id===id)?.level;
    return Number.isInteger(level)&&level>=1&&level<=10?level:0;
  };

  // Each plane slot produces an event per launch. Two stored charges at
  // t=0 must count twice, but their fighter and bomber rows only once each.
  function launches(events,index){
    const times=new Map();
    for(const {ship,kind,t,slot} of events){
      if(ship!==index||kind!=='air'||!Number.isFinite(t))continue;
      if(!times.has(t))times.set(t,new Map());
      const counts=times.get(t);
      counts.set(slot,slot==null?1:(counts.get(slot)||0)+1);
    }
    const result=[];
    for(const [t,counts] of times){
      const n=Math.max(...counts.values());
      for(let i=0;i<n;i++)result.push(t);
    }
    return result.sort((a,b)=>a-b);
  }

  function gear(slot,copies){
    const worn=[];
    for(const [i,id] of (slot.gear||[]).entries()){
      const status=copies?.[i]?.status;
      if(!id||!status||status==='empty'||status==='missing')continue;
      worn.push(typeof cat==='undefined'?id:cat.equip_base?.[id]||id);
    }
    return worn;
  }

  function plan(team,copies,events,duration){
    const ships=Array.from({length:6},()=>({})),heals=[],unknown=[];
    const window=Number.isFinite(duration)?Math.max(0,Math.min(duration,600)):60;
    const sources=ships.map((_,i)=>{
      const slot=team[i];
      if(!slot)return null;
      const s=typeof byId==='undefined'?slot:byId.get(slot.id);
      return s?.group===slot.group&&!s.npc&&!s.activity_npc?s:null;
    });
    for(const [ship,s] of sources.entries()){
      if(!s)continue;
      const worn=gear(team[ship],copies[ship]);
      const nation=typeof cat==='undefined'?s.nation:cat.ships?.[s.group]?.nation;
      const add=(t,scope,ratio,sourceHp=false)=>{
        if(t>=0&&t<=window)heals.push({t,ship,scope,ratio,sourceHp});
      };
      const repeat=(seconds,scope,ratio)=>{
        for(let t=seconds;t<=window;t+=seconds)add(t,scope,ratio);
      };
      const repair=Math.max(0,...worn.map(id=>repairTools[id]||0));
      if(repair)repeat(15,'self',repair);
      const control=nation===1&&worn.includes(840);
      if(control){
        Object.assign(ships[ship],{emergency:'damageControl',invincible:8});
        if(worn.includes(520))unknown.push(520);
      }else if(worn.includes(520))ships[ship].emergency='pearl';

      const aid=rank(s,10220);
      if(aid){
        for(const [i,target] of sources.entries()){
          if(!target)continue;
          const ratio=emergencyRatio[aid-1]*(target.group===10706?1.5:1);
          if((ships[i].healRatio||0)>=ratio)continue;
          Object.assign(ships[i],{firstAidSource:ship,healThreshold:.2,healRatio:ratio});
        }
      }
      const own=rank(s,4031);
      if(own)repeat(25,'self',selfRepair[own-1]);
      const styx=rank(s,13430);
      if(styx)repeat(perseusInterval[styx-1],'all',.01);
      const volga=rank(s,15330);
      if(volga){
        const ratio=unicornBack[volga-1];
        for(let t=20;t<=window;t+=20){
          add(t,'lowest',ratio,true);
          add(t+1,'random',ratio,true);
          add(t+1,'random',ratio,true);
        }
      }

      const unicorn=rank(s,15670),carrier=unicorn||rank(s,3031),perseus=rank(s,13410);
      if(!carrier&&!perseus)continue;
      const times=launches(events||[],ship);
      if(!times.length)unknown.push(unicorn?15670:perseus?13410:3031);
      for(const [i,t] of times.entries()){
        if(carrier)add(t,'front',(30+5*carrier)/1000);
        if(unicorn&&!i){
          add(t,'back',unicornBack[unicorn-1]);
          add(t,'lowestBack',(10+2*unicorn)/1000);
        }
        if(perseus){
          add(t,'front',perseusFront[perseus-1]);
          add(t,'back',perseusBack[perseus-1]);
        }
      }
    }
    heals.sort((a,b)=>a.t-b.t);
    return {ships,heals,unknown:[...new Set(unknown)]};
  }
  root.Heals={plan};
})(window);
