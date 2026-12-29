/* Additional views in the DPS dialog. Only the selected scenario gets a timeline. */
(function(root){
  'use strict';
  const fmt=(v,n=1)=>Number.isFinite(v)?v.toLocaleString('en-US',{maximumFractionDigits:n,minimumFractionDigits:n}):'—';
  const signed=v=>(v>0?'+':'')+fmt(v);
  const name=s=>s?esc(shipName(s)):'—';
  const time=t=>fmt(t,2)+' s';

  function tabs(d){
    const modes=[
      ['weapon',tr('武器 DPS','Weapon DPS','武器DPS')],
      ['rdps',tr('rDPS 贡献','rDPS credit','rDPS 貢献')],
      ['simulation',tr('战斗模拟','Battle timeline','戦闘シミュレーション')]
    ];
    const battle=d.groupSlots?.length>=12&&d.analysis&&d.analysis!=='weapon'
      ? `<label>${tr('接战次数','Fight number','戦闘回数')}
          <select data-battle="battle">${[1,2,3,4,5,6].map(i=>`<option ${(d.battle||1)===i?'selected':''}>${i}</option>`).join('')}</select></label>`:'';
    return `<div class="bv-tabs"><div class="dmg-options">${modes.map(([id,label])=>
      `<button data-dmg="analysis:${id}" aria-pressed="${(d.analysis||'weapon')===id}">${label}</button>`).join('')}</div>${battle}</div>`;
  }

  function sourceLabel(row,fleet,group){
    if(row.kind==='cats')return tr('指挥喵','Meowfficers','オフニャ');
    if(row.kind==='cross')return tr('跨队','Cross-fleet','別艦隊')+' · '+name(group?.[row.from]);
    return name(fleet[row.from]);
  }

  function ledger(result,fleet,group){
    const records=result.transfers.map(t=>`<li><span>${sourceLabel(t,fleet,group)} → ${name(fleet[t.to])}
      <small>${esc(t.text||'')} ${t.skill?'#'+t.skill:''}${t.level?' Lv.'+t.level:''}</small></span>
      <b>${signed(t.dps)}</b></li>`).join('');
    const unknown=result.unmodeled.map(t=>`<li><span>${sourceLabel(t,fleet,group)}
      <small>${esc(t.text||'')} ${t.skill?'#'+t.skill:''}</small></span>
      <small>${t.reason==='barrage'?tr('支援弹幕未计','Barrage omitted','弾幕除外'):tr('未计入','Excluded','集計外')}</small></li>`).join('');
    if(!records&&!unknown)return `<p class="dmg-brief">${tr('未识别到可归因的外部增益。未建模的技能仍可能贡献伤害。','No attributable effects detected. Unmodeled effects may still contribute.','帰属可能な効果なし。未対応スキルによる貢献はあり得ます。')}</p>`;
    return `<details class="bv-ledger"><summary>${tr('查看增益来源与受益舰船','Sources and recipients','効果の発動元と対象')} · ${result.transfers.length}
      ${unknown?' · '+tr('未计入','Excluded','対象外')+' '+result.unmodeled.length:''}</summary>
      <ul>${records}${unknown}</ul></details>`;
  }

  function credit(r,fleet,group){
    const peak=Math.max(1,...r.ships.map(s=>s?.rdps||0));
    const rows=r.ships.map((s,i)=>{
      if(!s||!fleet[i])return '';
      return `<tr><th scope="row">${name(fleet[i])}${s.reason?`<small>${tr('输出未计','Weapons omitted','火力未集計')}</small>`:''}
        <span><i style="width:${Math.max(0,100*s.rdps/peak)}%"></i></span></th>
        <td>${fmt(s.dps)}</td><td>${fmt(s.received)}</td><td class="${s.given>0?'dmg-up':''}">${fmt(s.given)}</td>
        <td><b>${fmt(s.rdps)}</b></td></tr>`;
    }).join('');
    const total=r.ships.reduce((n,s)=>n+(s?.rdps||0),0);
    return `<p class="dmg-brief">${tr('rDPS = 直接输出 − 从队友获得的增伤 + 为队友提供的增伤。表中单位均为每秒。','rDPS = direct DPS − received from teammates + given to teammates. All values per second.','rDPS = 直接DPS − 味方からの増加分 + 味方への貢献分。すべて秒換算。')}</p>
    <table class="bv-credit"><thead><tr><th>${tr('舰船','Ship','艦船')}</th>
      <th>${tr('直接输出','Direct','直接')}</th><th>${tr('获得','Received','受益')}</th>
      <th>${tr('提供','Given','提供')}</th><th>rDPS</th></tr></thead><tbody>${rows}</tbody>
      <tfoot><tr><th>${tr('合计','Total','合計')}</th><td>${fmt(r.dps)}</td><td colspan="2">${Math.abs(r.delta)<1e-5?tr('总量一致','Balanced','総量一致'):tr('差额','Difference','差分')+' '+fmt(r.delta,4)}</td><td>${fmt(total)}</td></tr></tfoot></table>
    <div class="bv-credit-note">${tr('指挥喵','Meowfficers','オフニャ')} ${signed(r.publicDps)}　${tr('跨队','Cross-fleet','別艦隊')} ${signed(r.externalDps)} DPS
      <small>${tr('这两类增益保留在受益舰的数值里，已包含在合计中。','These gains stay with recipients and are already in the total.','この2種類の効果は対象艦の数値と合計に含まれます。')}</small></div>
    ${ledger(r,fleet,group)}
    <p class="dmg-brief">${r.approximate?
      tr('同一舰船有超过九项外部增益，使用正反顺序抽样估计贡献。','More than nine effects on one ship. Contributions use sampled orders.','外部効果が9個を超えるため順序を抽出して貢献を近似します。'):
      tr('多项增益按不同生效顺序下的平均增量分摊。限时内未多打一轮时，装填加成可能为零。','Effects share credit by average marginal gain over all orders. Faster reload may add no salvo within the time limit.','複数効果は全順列の平均増加分で配分。時間内の発射回数が変わらない場合、装填の貢献は0になることがあります。')}</p>`;
  }

  // A threshold is crossed on the first launch reaching it. It never clips the trace.
  function atTime(events,t){
    let lo=0,hi=events.length;
    while(lo<hi){
      const mid=(lo+hi)>>1;
      if(events[mid].t<=t)lo=mid+1;
      else hi=mid;
    }
    return lo;
  }
  function crossing(events,hp){
    if(!Number.isFinite(hp)||hp<=0)return null;
    return events.find(e=>e.cumulative>=hp)?.t??null;
  }
  function burst(events,seconds=5){
    let start=0,best=0,when=0;
    for(const event of events){
      while(events[start].t<=event.t-seconds)start++;
      const dealt=event.cumulative-(events[start-1]?.cumulative||0);
      if(dealt>best){best=dealt;when=event.t}
    }
    return {damage:best,end:when};
  }
  function chart(r){
    const x=t=>Math.min(1000,1000*t/r.duration);
    const y=v=>158-154*v/Math.max(1,r.damage);
    const points=r.events.map(e=>'H'+x(e.t).toFixed(2)+'V'+y(e.cumulative).toFixed(2)).join('');
    const path='M0 158'+points+'H1000';
    const bands=(r.windows||[]).map(w=>`<rect x="${x(w.start)}" width="${x(w.end)-x(w.start)}" height="160" fill="var(--warn)" opacity=".18"/>`).join('');
    return `<div class="bv-chart"><svg viewBox="0 0 1000 160" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 40H1000 M0 80H1000 M0 120H1000 M250 0V160 M500 0V160 M750 0V160" stroke="var(--line)" fill="none"/>
      ${bands}<path d="${path}V160H0Z" fill="var(--primary)" opacity=".12"/>
      <path d="${path}" fill="none" stroke="var(--primary)" vector-effect="non-scaling-stroke" stroke-width="2"/>
      <path data-bv-goal stroke="var(--ok)" stroke-width="2" stroke-dasharray="7 4"/>
      <line data-bv-line y1="0" y2="160" stroke="var(--text)" vector-effect="non-scaling-stroke" stroke-width="2"/>
      </svg><div class="bv-scale">${[0,.25,.5,.75,1].map(q=>`<span>${q*r.duration}s</span>`).join('')}</div></div>`;
  }
  function timeline(r,d){
    const peak=burst(r.events);
    const label=tr('发射时间','Launch time','発射時間');
    const windows=r.windows||[];
    const chips=windows.map(w=>`${fmt(w.start,1)}–${fmt(Math.min(w.end,r.duration),1)}s · ${fmt(w.chance*100,0)}%`).join(' / ');
    return `<section class="bv-sim">
      <div class="bv-numbers">
       <div>${tr('累计期望伤害','Damage so far','累計期待ダメージ')}<b data-bv-damage></b></div>
       <div>${r.duration}s · ${tr('全程期望','Full duration','全体期待値')}<b>${fmt(r.damage,0)}</b></div>
       <div>${tr('最高 5 秒伤害','Peak 5 s damage','最大5秒ダメージ')}<b>${fmt(peak.damage,0)} <small>@ ${time(peak.end)}</small></b></div>
      </div>
      ${chart(r)}
      <div class="bv-play"><button type="button" data-bv-play></button>
       <input type="range" min="0" max="${r.duration}" step="any" aria-label="${label}" data-bv-slider>
       <output data-bv-time></output>
       <select aria-label="${tr('播放速度','Playback speed','再生速度')}" data-bv-speed>${[1,2,4,8].map(n=>`<option value="${n}" ${(d.speed||4)===n?'selected':''}>${n}×</option>`).join('')}</select>
      </div>
      <div class="bv-hp"><label>${tr('目标耐久','Target HP','目標耐久')}
        <input type="number" min="1" max="999999999" step="1" data-bv-hp value="${d.targetHP||''}" placeholder="${tr('可选','Optional','任意')}"></label>
        <span data-bv-cross></span></div>
      ${chips?`<p class="bv-window">${tr('黄色为雷达扫描判定窗口与触发率','Gold bands show radar windows and proc chance','黄色はレーダーの効果時間と発動率')} · ${chips}</p>`:''}
      <div class="bv-hp"><b>${tr('最近发射','Latest launches','直近の発射')}</b>
        <button data-bv-prev>${tr('上一轮','Previous','前へ')}</button><button data-bv-next>${tr('下一轮','Next','次へ')}</button></div>
      <ol data-bv-log></ol>
      <p class="dmg-brief">${tr('按发射时点计整轮。耐久线只标出累计期望伤害首次达标的时刻，过线后继续统计。未模拟走位、在途时间、受击、换波或沉没。','Full launches count immediately. The HP marker shows the first crossing of expected damage. The trace continues beyond it. No movement, travel, incoming fire, waves or sinking.','発射時点で全弾集計。耐久線は累計期待値の到達時刻を示し、その後も集計します。移動・飛翔・被弾・ウェーブ・撃沈は未計算。')}</p></section>`;
  }

  // Modal state stays serializable. Cache event lists only while the entry is alive.
  const active=new WeakMap();
  function report(d,fleet,r,group){
    active.delete(d);
    if(!Number.isFinite(r.dps))return `<p class="dmg-empty">${tr('没有能计算伤害的实装武器','No equipped weapons can be evaluated','集計可能な装備がありません')}</p>`;
    const note=tr('已计入部分团队技能，总量可能与武器 DPS 页不同。支援弹幕与持续伤害未计入。','Includes some team effects, so totals may differ from Weapon DPS. Excludes support barrages and damage over time.','対応する艦隊効果を含むため武器DPSと合計が異なる場合があります。支援弾幕・継続ダメージは対象外です。');
    let content;
    if(d.analysis==='simulation'){
      active.set(d,{fleet,r});
      content=timeline(r,d);
    }else content=credit(r,fleet,group);
    const omitted=r.ships?.some(s=>s?.reason||s?.incomplete);
    const partial=omitted?tr('部分装备或舰船未计入。','Some weapons or ships are excluded.','一部の装備・艦船は未集計です。'):'';
    return `<p class="dmg-brief">${note} <span class="dmg-alert">${partial}</span></p>`+content;
  }

  function launchRow(e,fleet){
    const kinds={gun:tr('舰炮','Gun','砲撃'),torpedo:tr('鱼雷','Torpedo','魚雷'),air:tr('空袭','Airstrike','空襲')};
    const gear=cat.equips?.[e.id];
    const label=gear?esc(nm(gear)):kinds[e.kind]||'—';
    return `<li><time>${time(e.t)}</time><span>${name(fleet[e.ship])} · ${label}
      ${e.preload?tr('预装填','Preload','初期装填'):''}${e.radar?' · '+tr('雷达窗口','Radar','レーダー'):''}</span><b>+${fmt(e.damage,0)}</b></li>`;
  }
  function bind(out,d){
    const sim=out.querySelector('.bv-sim');
    if(!sim||!active.has(d))return;
    const {fleet,r}=active.get(d),events=r.events;
    const get=k=>sim.querySelector('[data-bv-'+k+']');
    const slider=get('slider'),play=get('play'),hp=get('hp');
    let running=false,previous=-1,frame=0,last=0;
    function draw(t){
      d.cursor=Math.max(0,Math.min(t,r.duration));
      slider.value=d.cursor;
      const n=atTime(events,d.cursor);
      const x=1000*d.cursor/r.duration;
      get('line').setAttribute('x1',x);
      get('line').setAttribute('x2',x);
      get('time').textContent=time(d.cursor);
      play.textContent=running?tr('暂停','Pause','一時停止'):d.cursor>=r.duration?tr('重播','Replay','再生'):tr('播放','Play','再生');
      if(n===previous)return;
      previous=n;
      get('damage').textContent=fmt(events[n-1]?.cumulative||0,0);
      get('prev').disabled=!events.length||events[0].t>=d.cursor;
      get('next').disabled=n>=events.length;
      get('log').innerHTML=events.slice(Math.max(0,n-5),n).reverse().map(e=>launchRow(e,fleet)).join('')||
        `<li>${tr('尚未发射','No launches yet','発射前')}</li>`;
    }
    function jump(t){
      cancelAnimationFrame(frame);
      running=false;
      previous=-1;
      draw(t);
    }
    function tick(now){
      if(!running||!sim.isConnected)return;
      const t=d.cursor+(now-last)*Number(get('speed').value)/1000;
      last=now;
      if(t>=r.duration)return jump(r.duration);
      draw(t);
      frame=requestAnimationFrame(tick);
    }
    play.onclick=()=>{
      if(running)return jump(d.cursor);
      running=true;
      last=performance.now();
      draw(d.cursor>=r.duration?0:d.cursor);
      frame=requestAnimationFrame(tick);
    };
    slider.oninput=()=>jump(slider.valueAsNumber);
    get('speed').onchange=e=>{d.speed=Number(e.target.value)};
    get('next').onclick=()=>jump(events[atTime(events,d.cursor)]?.t??r.duration);
    get('prev').onclick=()=>jump(events.findLast(e=>e.t<d.cursor)?.t??0);
    hp.oninput=()=>{
      d.targetHP=hp.validity.valid?hp.valueAsNumber:0;
      const hit=crossing(events,d.targetHP);
      const y=158-154*d.targetHP/Math.max(1,r.damage);
      get('goal').setAttribute('d',hit==null?'':`M0 ${y}H1000`);
      get('cross').textContent=!d.targetHP?tr('输入耐久查看首次达标时间','Enter HP for time to threshold','耐久を入力して到達時間を確認'):
        hit==null?tr('限时内未达到','Not reached in time','時間内未達'):tr('期望伤害达到耐久','Threshold reached','耐久到達')+' · '+time(hit);
    };
    hp.oninput();
    draw(d.cursor??r.duration);
  }
  root.BattleView={tabs,report,bind,atTime,crossing,burst};
})(window);
