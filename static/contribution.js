/* Team damage attribution and expected fire times. See data/CONTRIBUTION.md.
 * Every counterfactual uses the same ships, equipment copies and target. */
(function(root){
  'use strict';
  const say=(cn,en,jp)=>typeof tr==='function'?tr(cn,en,jp):cn;
  const finite=Number.isFinite;
  const pct=[5,6.1,7.2,8.3,9.4,10.5,11.6,12.7,13.8,15];
  const wingsAvi=[4.5,5.3,6.1,7,7.8,8.6,9.5,10.3,11.1,12];
  const wingsRld=[5,5.5,6,6.5,7,7.5,8,8.5,9,10];
  const wingsOpening=[.10,.115,.13,.145,.161,.177,.194,.212,.23,.25];
  const radarChances=[.30,.333,.366,.399,.432,.465,.498,.531,.564,.60];
  const radarBonuses=[.20,.222,.244,.266,.288,.310,.332,.354,.376,.40];
  const commands={
    fp:[1001,1002,1003,1004,1005,1006],
    trp:[1011,1012,1013],
    avi:[1021],
    rld:[1031,1032,1033,1034,1035,1036,1037]
  };
  const commandLabels={
    fp:['炮术指挥','Artillery Command','砲術指揮'],
    trp:['雷击指挥','Torpedo Command','雷撃指揮'],
    avi:['航空指挥','Air Command','航空指揮'],
    rld:['装填指挥','Reload Command','装填指揮']
  };
  const carrier=type=>type===6||type===7;
  const shipType=s=>cat.templates?.[s.template_id]?.type||cat.ships[s.group]?.type;
  function commandApplies(skill,type,to){
    switch(skill){
      case 1001: case 1011: case 1031: return [1,20,21].includes(type);
      case 1002: case 1032: return [2,3,9,11,18].includes(type);
      case 1012: return [2,3,9,11].includes(type);
      case 1003: case 1033: return [4,5,10].includes(type);
      case 1004: case 1013: case 1034: return to>=3;
      case 1005: case 1035: return to<3;
      case 1037: return type===6;
      default: return true;
    }
  }

  function radarRule(effect,gear,copies){
    const sg=effect.skill===13400 && gear?.some((id,i)=>
      [1500,1520,1540].includes(id) && ['borrow','equipped','warehouse'].includes(copies?.[i]?.status));
    const first=sg?16:20, chance=radarChances[effect.level-1], bonus=radarBonuses[effect.level-1];
    const text=say('雷达扫描','Radar Scan','レーダー探知')+' · '+first+'s / 20s · '+
      Number((chance*100).toFixed(1))+'% × +'+Number((bonus*100).toFixed(1))+'%';
    return {...effect,text,radar:{first,chance,bonus},family:'radar'};
  }

  // Offensive branches outside the faction planner. Count only verified ships
  // of this fleet, including the provider when checking Soyuz's BB condition.
  function extraBranches(fleet,rule,effects){
    const {from,skill,level}=rule;
    const group=fleet[from].group;
    const add=(to,attrs,text)=>effects.push({...rule,to,attrs,text});
    if(group===40501&&skill===12140){
      const to=fleet.findIndex(s=>s?.group===40502);
      const damage=[20,22.2,24.4,26.6,28.8,31,33.2,35.4,37.6,40][level-1];
      if(to>=0)add(to,{damage},say('提尔比茨伤害','Tirpitz damage','ティルピッツの与ダメージ')+' +'+damage+'%');
    }
    if(group===30708&&skill===13600){
      const fp=pct[level-1];
      fleet.forEach((s,to)=>{
        if(s&&[1,20,21].includes(shipType(s))){
          add(to,{fp},say('驱逐炮击','Destroyer FP','駆逐艦の火力')+' +'+fp+'%');
        }
      });
    }
    if(group===10517&&skill===14530){
      add(from,{fp:pct[level-1],rld:level},say('自身炮击与装填','Own FP and RLD','自身の火力・装填'));
    }
    if(group===70502&&skill===17600){
      const main=fleet.slice(0,3).map(s=>s&&shipType(s));
      if(main.filter(carrier).length>=2){
        main.forEach((type,to)=>{
          if(!type)return;
          const attrs=carrier(type)?{hit:level,damage:level}:{hit:level};
          const text=say('主力命中、航母和轻航伤害','Main fleet ACC and CV/CVL damage','主力の命中・空母と軽母の与ダメージ');
          add(to,attrs,text+' +'+level+'%');
        });
      }
      if(main.filter(type=>[4,5,10].includes(type)).length>=2){
        add(from,{rate:level,rld:level,damage:level},say('自身暴击率、装填与伤害','Own crit rate, RLD and damage','自身のクリティカル率・装填・与ダメージ'));
      }
    }
  }

  function commonSkills(team,copies){
    const effects=[],seen=new Set();
    const real=team.map(slot=>{
      const s=slot?.id && byId.get(+slot.id);
      if(!s||s.group!==slot.group||s.npc||s.activity_npc||seen.has(s.group))return null;
      seen.add(s.group);
      return s;
    });
    real.forEach((src,from)=>{
      if(!src)return;
      for(const entry of src.skills||[]){
        if(!entry)continue;
        const {id:skill,level}=entry;
        if(!Number.isInteger(level)||level<1||level>10)continue;
        const rank=level-1;
        const rule={kind:'team',from,skill,level};
        extraBranches(real,rule,effects);
        const command=Object.keys(commands).find(key=>commands[key].includes(skill));
        real.forEach((target,to)=>{
          if(!target)return;
          const type=shipType(target);
          const row={...rule,to};
          if(command&&commandApplies(skill,type,to)){
            const text=say(...commandLabels[command])+' +'+pct[rank]+'%';
            effects.push({...row,family:command,text,attrs:{[command]:pct[rank]}});
          }
          if(skill===1081&&carrier(type)){
            const text=say('空袭引导','Air Raid Assistance','空襲先導')+' +'+pct[rank]+'%';
            effects.push({...row,family:'raid',text,attrs:{damage:pct[rank]}});
          }
          if([4161,14630,16510].includes(skill)&&carrier(type)){
            const avi=wingsAvi[rank], rld=wingsRld[rank];
            const text=say('空域辅助','Supporting Wings','航空戦力支援')+' · AVI +'+avi+'% · RLD +'+rld+'%';
            effects.push({...row,family:'wings',text,attrs:{avi,rld}});
            if(from===to)effects.push({...row,text,attrs:{firstAir:wingsOpening[rank]}});
          }
          if(src.group===10205 && (skill===10070||skill===13400)){
            effects.push(radarRule(row,team[from].gear,copies[from]));
          }
        });
      }
    });
    return effects;
  }

  function collect(team,copies,options,cats){
    const effects=commonSkills(team,copies),unmodeled=[];
    for(const row of root.HarborFactions?.evaluate(team)?.effects||[]){
      if(!row.attrs)continue;
      const {provider:from,skill,label:text,level,attrs}=row;
      for(const to of row.targets)effects.push({kind:'team',from,to,skill,text,level,attrs});
    }
    if(cats?.status==='match'){
      const text=say('指挥喵面板','Meowfficer stats','オフニャの能力補正');
      team.forEach((s,to)=>{
        if(s)effects.push({kind:'cats',from:null,to,skill:null,level:null,text});
      });
    }
    if(Array.isArray(options.groupSlots)&&root.CrossFleet?.effects){
      const offset=options.offset||0;
      // Only complete six-ship groups are surface fleets. Exclude appended submarines.
      const all=options.groupSlots;
      const providers=all.slice(0,all.length-all.length%6).map((s,i)=>i>=offset&&i<offset+6?null:s);
      const mode=options.crossMode==='world'||options.crossMode==='siren'?'siren':'event';
      const battle=Number.isInteger(options.battle)&&options.battle>0?options.battle:1;
      for(const row of root.CrossFleet.effects(providers,team,{mode,battle})){
        if(row.status==='inactive'||!['buff','barrage'].includes(row.kind))continue;
        const {slot:from,skill,level,attrs}=row;
        const effect={kind:'cross',from,skill,level,text:row.name+' · '+row.text};
        if(row.status==='unknown')unmodeled.push({...effect,reason:'unknown'});
        else if(row.kind==='barrage')unmodeled.push({...effect,reason:'barrage'});
        else if(!Object.keys(attrs).length)unmodeled.push({...effect,reason:'unsupported'});
        else for(const to of row.targets)effects.push({...effect,to,attrs});
      }
    }
    return {effects,unmodeled};
  }

  function addAttrs(target,attrs){
    for(const [key,value] of Object.entries(attrs||{}))target[key]=(target[key]||0)+value;
  }

  // Pick a single source for non-stacking skills before attribution. If a skill
  // applies several branches to a receiver, test them as one indivisible effect.
  function sources(effects,to){
    const strongest=new Map(),own=new Map(),skills=new Map();
    for(const row of effects){
      if(row.to!==to||!row.family)continue;
      if(row.kind==='team'&&row.from===to&&row.level>(own.get(row.family)?.level||0)){
        own.set(row.family,row);
      }
      const best=strongest.get(row.family);
      if(!best||row.level>best.level||(row.level===best.level&&row.from===to)){
        strongest.set(row.family,row);
      }
    }
    for(let row of effects){
      if(row.to!==to||row.family&&strongest.get(row.family)!==row)continue;
      // Removing a stronger ally's command restores the recipient's own weaker one.
      // Keep the latter in the baseline and credit only the upgrade to the ally.
      const fallback=own.get(row.family);
      if(fallback&&fallback!==row){
        const attrs={...row.attrs};
        for(const [key,value] of Object.entries(fallback.attrs))attrs[key]-=value;
        row={...row,attrs};
      }
      const key=[row.kind,row.from,row.skill].join('/');
      const prior=skills.get(key);
      if(!prior)skills.set(key,{...row,attrs:{...row.attrs}});
      else {
        // New Jersey's personal and faction FP increases share one skill ID.
        addAttrs(prior.attrs,row.attrs);
        if(row.text!==prior.text)prior.text+=' · '+row.text;
      }
    }
    const self=[],external=[];
    for(const [family,effect] of own){
      if(strongest.get(family)!==effect)self.push(effect);
    }
    for(const row of skills.values()){
      if(row.kind==='team'&&row.from===to)self.push(row);
      else external.push(row);
    }
    return {self,external};
  }

  function modifiers(rows){
    const bonus={cats:false};
    for(const row of rows){
      if(row.kind==='cats')bonus.cats=true;
      if(row.radar)bonus.radar=row.radar;
      addAttrs(bonus,row.attrs);
    }
    return bonus;
  }

  function inRadar(t,scan){
    if(!scan||t+1e-9<scan.first)return false;
    return (t+1e-9-scan.first)%20<10;
  }

  // One event is one launch of one weapon slot, including all of its mounts.
  // Take expectation after rounding both scan outcomes, never before.
  function salvos(row,boosted,scan,duration,ship,events){
    if(!finite(row.dps))return 0;
    if(!duration)return boosted?row.dps+(boosted.dps-row.dps)*scan.chance/2:row.dps;
    if(!events&&!boosted)return row.dps;
    let total=0;
    for(const [j,w] of row.weapons.entries()){
      if(!finite(w.dps))continue;
      const bonus=boosted?(boosted.weapons[j].damage-w.damage)*scan.chance:0;
      for(let k=0;k<w.launches;k++){
        const preload=k<w.charges;
        const t=preload?0:Math.min(duration,w.first+(k-w.charges)*w.cycle);
        const radar=inRadar(t,scan);
        const damage=w.damage+(radar?bonus:0);
        total+=damage;
        if(events)events.push({t,ship,slot:w.slot,id:w.id,kind:w.kind,damage,preload,radar,
          hit:w.hit,crit:w.crit,critScale:w.critScale});
      }
    }
    return total/duration;
  }

  // The Shapley weight of a k-member subset is 1 / (n * C(n-1,k)).
  // Evaluate each coalition once, then use its cached result for every member.
  function split(effects,measure){
    const n=effects.length;
    if(!n)return [];
    if(n>9)return sampledSplit(effects,measure);
    const weight=[1/n],shares=Array(n).fill(0),values=[],sizes=[];
    for(let k=1;k<n;k++)weight[k]=weight[k-1]*k/(n-k);
    for(let mask=0;mask<(1<<n);mask++){
      const subset=effects.filter((_,j)=>mask&(1<<j));
      sizes.push(subset.length);
      values.push(measure(subset));
    }
    for(let i=0;i<n;i++){
      const bit=1<<i;
      for(let mask=0;mask<values.length;mask++){
        if(!(mask&bit))shares[i]+=(values[mask|bit]-values[mask])*weight[sizes[mask]];
      }
    }
    return shares;
  }

  // Bound work for unusually large cross-fleet combinations. Paired cyclic
  // orders put each source in each position twice, and each path telescopes.
  function sampledSplit(effects,measure){
    const n=effects.length,shares=Array(n).fill(0);
    for(let start=0;start<n;start++){
      for(const step of [-1,1]){
        const rows=[];
        let previous=measure(rows);
        for(let k=0;k<n;k++){
          const index=(start+step*k+n)%n;
          rows.push(effects[index]);
          const next=measure(rows);
          shares[index]+=(next-previous)/(2*n);
          previous=next;
        }
      }
    }
    return shares;
  }

  function resultFor(team,duration,reason){
    return {
      duration, dps:null, damage:null, count:0, total:0, base:0,
      publicDps:0, externalDps:0, delta:0, approximate:false,
      events:[], windows:[], transfers:[], unmodeled:[],
      ships:team.map(s=>s?{dps:0,rdps:0,received:0,given:0,base:0,publicDps:0,externalDps:0,reason}:null)
    };
  }

  function attribute(out,to,slot,rows,copies,evaluate){
    const result=out.ships[to];
    const {self,external}=sources(rows,to);
    function measure(selected,record=false){
      const bonus=modifiers(self.concat(selected));
      const row=evaluate(slot,to,copies,bonus);
      if(record){
        result.reason=row.reason;
        result.incomplete=!!row.incomplete||row.weapons.some(w=>!finite(w.dps));
        out.total+=row.weapons.length;
        out.count+=row.weapons.filter(w=>finite(w.dps)).length;
      }
      const scan=bonus.radar;
      const boosted=scan?evaluate(slot,to,copies,{...bonus,radarExposure:scan.bonus}):null;
      return salvos(row,boosted,scan,out.duration,to,record?out.events:null);
    }
    result.dps=measure(external,true);
    if(result.reason)return;
    result.base=measure([]);
    out.approximate ||= external.length>9;
    const shares=split(external,measure);
    external.forEach(({kind,from,skill,level,text},index)=>{
      const dps=shares[index];
      out.transfers.push({kind,from,to,skill,level,text,dps});
      if(kind==='team'){
        result.received+=dps;
        out.ships[from].given+=dps;
      }else if(kind==='cross')result.externalDps+=dps;
      else result.publicDps+=dps;
    });
  }

  function estimate(slots,options={}){
    const team=Array.isArray(slots)?Array.from(slots.slice(0,6),s=>s||null):[];
    const duration=finite(options.duration)?Math.max(0,Math.min(600,options.duration)):0;
    const out=resultFor(team,duration,'data');
    if(!root.Combat||!root.Engine||typeof combatData==='undefined'||combatData?.schema!==2||
       typeof byId==='undefined'||!byId?.get||typeof cat==='undefined'||!cat?.equips)return out;
    const offset=options.offset||0;
    const copies=Array.isArray(options.groupSlots)
      ? Engine.allocateMany(options.groupSlots).slice(offset,offset+6)
      : Engine.allocate(team);
    const evaluate=Combat.evaluator(team,{...options,duration});
    const cats=root.HarborCats?.resolve(team,options.pair??'auto');
    const {effects,unmodeled}=collect(team,copies,options,cats);
    out.unmodeled=unmodeled;
    const scan=effects.find(e=>e.radar);
    if(scan){
      const {from,skill,radar:{first,chance,bonus}}=scan;
      for(let start=first;start<=duration;start+=20){
        out.windows.push({from,skill,start,end:Math.min(start+10,duration),chance,bonus});
      }
    }
    team.forEach((slot,to)=>{
      if(slot)attribute(out,to,slot,effects,copies[to],evaluate);
    });
    const active=out.ships.filter(Boolean);
    const sum=key=>active.reduce((n,s)=>n+s[key],0);
    for(const s of active)s.rdps=s.dps-s.received+s.given;
    out.dps=out.count?sum('dps'):null;
    out.base=sum('base');
    out.publicDps=sum('publicDps');
    out.externalDps=sum('externalDps');
    out.delta=sum('rdps')-sum('dps');
    if(duration&&out.count){
      out.events.sort((a,b)=>a.t-b.t||a.ship-b.ship||a.slot-b.slot);
      out.damage=0;
      for(const e of out.events){
        out.damage+=e.damage;
        e.cumulative=out.damage;
      }
    }
    return out;
  }

  root.Contribution={estimate};
})(window);
