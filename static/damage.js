/* Fleet DPS inspector. Keeps target, selected fleet and disclosures on the
   individual modal-stack entry so that equipment details can be opened safely. */
(function () {
  'use strict';
  const armors = ['light','medium','heavy'];
  const categories = ['gun','torpedo','air'];
  const finite = Number.isFinite;
  const fmt = (v, digits=1) => finite(v) ? v.toLocaleString('en-US',{
    maximumFractionDigits:digits,minimumFractionDigits:digits
  }) : '—';
  const pct = (x,n) => finite(x)&&n>0 ? fmt(100*x/n)+'%' : '—';
  function named(key) {
    return ({
      light:tr('轻甲','Light','軽装甲'),medium:tr('中甲','Medium','中装甲'),heavy:tr('重甲','Heavy','重装甲'),
      gun:tr('舰炮','Guns','砲撃'),torpedo:tr('鱼雷','Torpedoes','雷撃'),air:tr('航空','Aircraft','航空'),
      hit:tr('命中','HIT','命中'),luck:tr('幸运','LCK','運'),fp:tr('炮击','Firepower','火力'),trp:tr('雷击','Torpedo','雷装'),avi:tr('航空','Aviation','航空'),rld:tr('装填','Reload','装填'),
      plan:tr('当前方案','Current fleet','現在の編成'),preview:tr('预览方案','Preview fleet','変更案'),
      target:tr('目标装甲','Target armor','目標装甲'),level:tr('目标等级','Enemy level','敵レベル'),
      head:tr('舰队 DPS 估算','Fleet DPS estimate','艦隊DPS試算'),
      scope:tr('计算口径','What the estimate covers','計算条件'),
      total:tr('全队合计','Fleet total','艦隊合計'),
      share:tr('占比','Share','割合'),
      slot:tr('已计攻击槽','Slots counted','集計枠'),
      detail:tr('装备明细','Weapon details','装備詳細')
    })[key]||'';
  }
  function why(code) {
    return ({
      ship:tr('未持有此舰','Ship not owned','未所持の艦船'),
      missing:tr('无可用库存','Out of stock','在庫不足'),
      unsupported:tr('此类武器暂未计入','Weapon type excluded','対象外の武器'),
      air:tr('机槽未配齐或舰种不支持','Incomplete air wing or unsupported hull','艦載機不足または対象外の艦種'),
      empty:tr('没有可计算的攻击装备','No eligible weapons','対象の攻撃装備なし'),
      data:tr('缺少计算数据','Calculation data missing','計算データ不足')
    })[code]||tr('未计入','Excluded','集計対象外');
  }
  const defaults={evasion:50,aa:150,luck:0,duration:0,gun:100,torpedo:100,air:100,delay:0,safe:0,defense:0,exposure:0,amp:0};
  function criteria() {
    return `<div class="dmg-notes">
      <p>${tr('按水面单体逐发计算。武器伤害先计属性、效率和修正，对 0、1、2 三个随机加值分别计算。普通与暴击分支分别乘对甲、等级、航空抗性和减伤等倍率，向下取整且至少为 1，按特殊增幅再次取整。最后按命中、暴击、接触率加权。','Each surface hit uses the weapon stat, efficiency and damage correction. Average rolls 0, 1 and 2 after applying armor, level, AA and modifiers separately to ordinary and critical hits. Floor each to at least one, then multiply by the special factor and floor again. Weight by accuracy, critical chance and contact.','水上単体への1発ごとに能力値・装備補正に乱数0～2を足し、装甲・レベル・対空・軽減を反映。通常とクリティカルを別々に切り捨て、最低1とし、特殊倍率後も切り捨て。命中率・クリティカル率・接触率で加重平均します。')}</p>
      <p>${tr('等级差每级 2%，上限 ±50%。安全海域仅调整敌方有效等级。防空倍率为 150 ÷ (150 + 敌防空)。实际射线、散布和飞机被击落的损耗可在接触率中手动折算。','Level difference contributes 2% per level, capped at ±50%. Safe maps lower effective enemy level. Air damage multiplier is 150 / (150 + enemy AA). Adjust contact for spread or aircraft losses.','レベル差は1あたり2%、最大±50%。安全海域は敵の有効レベルを下げます。航空倍率は150÷(150+敵対空)。散布・撃墜は接触率で調整します。')}</p>
      <p>${tr('限时按发射时点计整轮，含模板预装填和独角兽改开幕。归航信标减空袭装填 4%，高性能火控雷达缩短适用首轮主炮 15%，一式或九一式穿甲弹及超重弹修正主炮暴击，装填指挥·先锋按最高技能等级计算。','Timed runs count full launches, including template preloads and Unicorn Retrofit. Includes Homing Beacon, first-salvo High Performance Fire Control Radar, Type 1/91 AP Shells, Super Heavy Shells and the strongest Reload Command: Vanguard.','時間指定時は発射時点で集計。初期装填とユニコーン改、ホーミングビーコン、高性能火器管制レーダー、一式・九一式徹甲弾、SHS、装填指令・前衛の最大レベルを考慮。')}</p>
      <p>${tr('仅计实有装备，机槽未配齐时不计空袭。副炮开关仅影响主力近距副炮伤害。未自动模拟其他技能、弹幕、持续伤害、舰队科技、制空、战斗触发型猫技能、落弹时间与多目标命中。舰炮额外间隔默认为零。','Only real copies count. Airstrikes require a complete air wing. Secondaries refer to close-range backline guns. Other skills, barrages, DoTs, fleet tech, air control, triggered cat effects, travel and multiple targets are excluded. Extra gun delay defaults to zero.','所持装備のみ。航空機枠が不足すると空襲は対象外。副砲は主力近距離砲を指します。その他のスキル、弾幕、持続ダメージ、艦船技術、制空、オフニャの戦闘効果、着弾時間、複数目標は未計算。追加砲撃間隔は初期値0です。')}</p>
      <div class="row wrap">${link('https://wiki.biligame.com/blhx/常规伤害详述',tr('常规伤害','Damage','ダメージ'))}${link('https://wiki.biligame.com/blhx/幸运及命中闪避公式',tr('命中与暴击','Accuracy','命中・会心'))}</div>
    </div>`;
  }
  function scenario(d) {
    const input=(key,label,max=100,min=0,step=1)=>`<label>${label}<input type="number" value="${d[key]}" min="${min}" max="${max}" step="${step}" data-battle="${key}"></label>`;
    return `<div class="dmg-scenario"><div class="dmg-controls">
      <div class="dmg-options">${[false,true].map((v,i)=>`<button data-dmg="ideal:${i}" aria-pressed="${v===d.ideal}">${v?tr('全命中基准','All hits','全弾命中'):tr('期望伤害','Expected','期待値')}</button>`).join('')}</div>
      <select data-battle="duration" aria-label="${tr('战斗时长','Duration','戦闘時間')}">${[0,30,60,90,120,180].filter(t=>t||d.analysis!=='simulation').map(t=>`<option value="${t}" ${d.duration===t?'selected':''}>${t?t+' s':tr('持续输出','Sustained','継続火力')}</option>`).join('')}</select></div>
      <div class="dmg-targetstats" ${d.ideal?'hidden':''}>${input('evasion',tr('敌机动','Enemy EVA','敵回避'),9999)}${input('aa',tr('敌防空','Enemy AA','敵対空'),9999)}${input('luck',tr('敌幸运','Enemy LCK','敵運'),999,-999)}</div></div>
      <p class="dmg-brief">${d.ideal?tr('直接命中，关闭暴击、闪避、航空抗性和接触损失。','No crit, evasion, AA or contact losses.','会心・回避・対空軽減・接触損失なし。'):tr('假想单体目标。命中判定与暴击按舰船属性计算，弹体接触率默认 100%。','Custom single target. Accuracy and crits use ship stats. Physical contact defaults to 100%.','仮想単体。命中と会心は艦の能力値から計算。物理接触は初期値100%。')}</p>
      <details class="dmg-tuning" ${d.tuning?'open':''}><summary>${tr('接触率、增减伤与开火间隔','Contact, damage modifiers and delays','接触率・ダメージ補正・射撃間隔')}</summary>
       <div class="dmg-knobs">
       ${d.ideal?'':categories.map(k=>input(k,named(k)+tr('接触 %',' contact %','接触 %'))).join('')}
       ${input('delay',tr('舰炮额外间隔 s','Extra gun delay s','砲撃追加間隔 s'),10,0,.01)}
       ${input('safe',tr('安全海域降级','Safe level offset','安全海域低下Lv'),20)}
       ${input('defense',tr('目标减伤 %','Damage resist %','敵軽減 %'))}
       ${input('exposure',tr('目标易伤 %','Vulnerability %','敵被ダメ増 %'),300)}
       ${input('amp',tr('特殊增幅 %','Special bonus %','特殊倍率増 %'),300)}
       </div><p>${tr('接触率是弹体实际碰到目标的比例。目标减伤和易伤按独立乘区试算。两支队伍共用以上条件。','Contact measures projectiles reaching the target. Resistance and vulnerability are independent factors. Both fleets use these settings.','接触率は弾が実際に届く割合。軽減と被ダメ増は独立倍率です。両艦隊に共通。')}</p>
       <button data-dmg="reset">${ic('RotateCcw',14)}${L('reset')}</button>
      </details>`;
  }
  function trace(row){
    const rows=row.weapons.filter(w=>w.parts?.length);
    if(!rows.length)return '';
    return `<details class="dmg-trace"><summary>${tr('逐发计算明细','Per-projectile breakdown','1発ごとの計算')}</summary>
    ${rows.map(w=>`<div><b>${esc(nm(cat.equips[w.id]))}</b>　${tr('暴击','Crit','会心')} ${pct(w.crit,1)} ×${fmt(w.critScale,2)}　${tr('接触','Contact','接触')} ${pct(w.contact,1)}
    ${w.kind==='air'?'　'+tr('防空倍率','AA multiplier','対空倍率')+' ×'+fmt(w.aa,3):''}
    ${w.launches==null?'':`　${tr('发射','Launches','発射')} ${w.launches}　${tr('预装填','Preloads','初期装填')} ${w.charges}`}
    ${w.parts.map(p=>`<small>${tr('基础','Base','基礎')} ${p.base} × ${p.count}　${tr('修正','Coeff.','補正')} ${p.corrected}%　${tr('属性','Scaling','属性')} ${p.ratio}%　${tr('对甲','Armor','対甲')} ×${fmt(p.armor,2)}　${tr('单发均值（普通 / 暴击）','Mean per hit (normal / crit)','平均（通常 / 会心）')} ${fmt(p.normal)} / ${fmt(p.critical)}</small>`).join('')}</div>`).join('')}</details>`;
  }
  function target(d) {
    return `<div class="dmg-target">
      <div class="dmg-controls"><span id="dmgArmorLabel">${named('target')}</span>
      <div role="group" aria-labelledby="dmgArmorLabel" class="dmg-options">
        ${armors.map(key=>`<button type="button" data-dmg="armor:${key}" aria-pressed="${d.armor===key}">${named(key)}</button>`).join('')}
      </div></div>
      <label class="dmg-secondary"><input type="checkbox" id="dmgSecondary" ${d.includeSecondaries?'checked':''}>${tr('计入主力近距副炮','Include close-range main-fleet secondaries','主力の近距離副砲を含める')}</label>
      <label class="dmg-controls" for="dmgEnemy">${named('level')}
        <input id="dmgEnemy" inputmode="numeric" type="number" min="1" max="150" step="1" value="${d.enemyLevel}" aria-describedby="dmgRange">
        <span id="dmgRange">1–150</span>
      </label>
    </div>`;
  }
  function metric(result, key, d, compare) {
    const label=compare?named(key):named('total');
    const title=`<span>${label}</span><strong>${fmt(result.dps)} <small>DPS</small></strong>`;
    const coverage=`<span class="dmg-coverage ${result.count<result.total?'dmg-alert':''}">${named('slot')} ${result.count} / ${result.total}</span>`;
    if (!compare) return `<div class="dmg-single">${title}${coverage}</div>`;
    return `<button type="button" class="dmg-metric" data-dmg="mode:${key}" aria-pressed="${d.dmgMode===key}">${title}${coverage}</button>`;
  }
  function delta(active,base) {
    if(!finite(active.dps)||!finite(base.dps)) return `<div class="dmg-diff">${tr('缺少可比较的输出值','No comparable totals','合計を比較できません')}</div>`;
    const diff=active.dps-base.dps;
    const signed=v=>(v>=0?'+':'−')+fmt(Math.abs(v));
    return `<div class="dmg-diff"><span>${tr('预览相对当前','Preview vs current','現在からの変化')}</span>
      <strong class="${Math.abs(diff)<0.05?'':diff>0?'dmg-up':'dmg-down'}">${signed(diff)} DPS</strong>
      ${base.dps>0?`<span>${signed(diff*100/base.dps)}%</span>`:''}</div>`;
  }
  function shipBar(row,peak) {
    const values=categories.map(k=>(row.weapons||[]).filter(w=>w.kind===k && finite(w.dps)).reduce((sum,w)=>sum+w.dps,0));
    const label=values.map((v,i)=>named(categories[i])+' '+fmt(v)+' DPS').join(', ');
    return `<span class="dmg-bar" role="img" aria-label="${esc(label)}" title="${esc(label)}">
      ${values.map((v,i)=>`<span class="dmg-${categories[i]}" style="width:${peak>0?Math.min(100,Math.max(0,100*v/peak)):0}%"></span>`).join('')}
    </span>`;
  }
  function equipment(s,row) {
    const stats=['fp','trp','avi','rld','hit','luck'].filter(k=>finite(row.stats?.[k]));
    const header=`<div class="dmg-stats">${stats.map(k=>`<span>${named(k)} <b>${fmt(row.stats[k],k==='rld'&&row.aura?1:0)}</b></span>`).join('')}${row.chance?`<span>${tr('命中率','Hit rate','命中率')} <b>${pct(row.chance.hit,1)}</b></span><span>${tr('等级倍率','Level','レベル')} <b>×${fmt(row.levelFactor,2)}</b></span>`:''}${row.aura?`<span>${tr('装填指挥','Reload Command','装填指令')} +${pct(row.aura,1)}</span>`:''}</div>`;
    if (!row.weapons?.length) return `${header}<p class="dmg-empty">${why(row.reason||'empty')}</p>`;
    const labels=[L('eq'),tr('数量','Count','数量'),tr('效率','Efficiency','補正'),tr('齐射伤害','Salvo','一斉射'),tr('周期','Cycle','周期'),'DPS'];
    return `${header}<div class="dmg-table" role="table" aria-label="${named('detail')}">
      <div class="dmg-tr dmg-th" role="row">${labels.map(label=>`<span role="columnheader">${label}</span>`).join('')}</div>
      ${row.weapons.map(w=>{
        const gear=cat.equips[w.id]||item(s,w.slot);
        const included=finite(w.dps);
        const icon=iconItem(gear,w.reason==='missing'?null:w.level);
        const text=`<span>${esc(gear?nm(gear):'#'+w.id)}
          <small>${named(w.kind)||esc(gear?eqtype(gear.type):'')}${gear?.tech>0?' T'+gear.tech:''}</small></span>`;
        const name=gear?`<button type="button" class="dmg-gear" data-act="eq:equips:${gear.id}" title="${L('detail')}">${icon}${text}${ic('ChevronRight',14)}</button>`:
          `<span class="dmg-gear">${icon}${text}</span>`;
        const cells=[fmt(w.mounts,0),pct(w.efficiency,1),fmt(w.damage,0),finite(w.cycle)?fmt(w.cycle,2)+' s':'—',fmt(w.dps)];
        return `<div role="row" class="dmg-tr"><div role="cell">${name}</div>
          ${included?cells.map((v,i)=>`<span role="cell"><small>${labels[i+1]}</small>${v}</span>`).join(''):
          `<span role="cell" aria-colspan="5" class="dmg-alert">${why(w.reason)}</span>`}</div>`;
      }).join('')}
    </div>${trace(row)}`;
  }
  function contribution(s,row,r,d,total,peak) {
    if (!s) return '';
    row=row||{reason:'data',dps:null,weapons:[]};
    const vessel=def(s);
    const ident=vessel?shipName(s):'#'+s.group;
    const open=d.dmgOpen===r, excluded=(row.weapons||[]).filter(w=>!finite(w.dps)).length;
    const type=vessel?hull(htype(s)):'';
    const level=row.level??ship(s)?.level;
    const key='dmgWeapons'+r;
    return `<section class="dmg-row"><button type="button" class="dmg-ship" data-dmg="ship:${r}" aria-expanded="${open}" aria-controls="${key}">
      <span class="dmg-avatar rank${vessel?.rarity||0}">${img(vessel,false,looks(s),'',true)}</span>
      <span class="dmg-name"><b>${esc(ident)}</b><small>${esc(type)}${level?'　Lv.'+level:''}
        ${excluded&&finite(row.dps)?`<span class="dmg-alert">${tr('未计 ','Omitted ','除外 ')+excluded}</span>`:''}</small></span>
      ${finite(row.dps)?shipBar(row,peak):`<span class="dmg-nodata">${why(row.reason||'empty')}</span>`}
      <strong>${fmt(row.dps)}</strong><span class="dmg-pct">${pct(row.dps,total.dps)}</span>
      ${ic(open?'ChevronUp':'ChevronDown',16)}
    </button>
    <div class="dmg-detail" id="${key}" ${open?'':'hidden'}>${open?equipment(s,row):''}</div></section>`;
  }
  function report(d) {
    const opts={...d};
    const source=Array.isArray(d.slots)?d.slots:[];
    const hasBase=Array.isArray(d.baseline);
    if (!source.some(Boolean)&&!d.baseline?.some(Boolean)) {
      return `<p class="dmg-empty">${tr('编队为空。请先选择舰船和装备。','Add ships and gear to the fleet first.','艦隊に艦船と装備を追加してください。')}</p>`;
    }
    if(typeof Combat==='undefined'||typeof Combat.estimate!=='function') return `<p class="dmg-empty">${why('data')}</p>`;
    const analysis=d.analysis&&d.analysis!=='weapon';
    const estimate=analysis?Contribution.estimate:Combat.estimate;
    const proposed=estimate(source,opts);
    // Both plans face the exact same target, duration and fight number.
    const before=hasBase?estimate(d.baseline,{...opts,crossMode:d.baselineContext?.crossMode??d.crossMode,
      groupSlots:d.baselineContext?.groupSlots??null,offset:d.baselineContext?.offset??0}):null;
    const baseline=before && d.dmgMode==='plan';
    const selected=baseline?before:proposed, fleet=baseline?d.baseline:source;
    const cats=HarborCats.render(fleet,d.pair);
    const summary=before?`<div class="dmg-compare">${metric(before,'plan',d,true)}${metric(proposed,'preview',d,true)}${delta(proposed,before)}</div>`:
      metric(proposed,'plan',d,false);
    if(analysis){
      const context=baseline?d.baselineContext:d;
      return cats+summary+BattleView.report(d,fleet,selected,context?.groupSlots);
    }
    const peak=Math.max(0,...[...proposed.ships,...(before?.ships||[])].map(s=>s?.dps||0));
    const partial=[proposed,before].some(r=>r&&(r.count<r.total||r.ships.some(x=>x&&(x.reason||x.incomplete))));
    const legend=categories.map(k=>`<span><i class="dmg-${k}"></i>${named(k)}</span>`).join('');
    return `${cats}<div aria-live="polite">${summary}
      ${d.duration?`<div class="dmg-time">${d.duration} s　${tr('预计总伤害','Total damage','合計ダメージ')} <b>${finite(selected.dps)?fmt(selected.dps*d.duration,0):'—'}</b>　${tr('按发射时点计整轮，含已核实预装填。','Counts full salvos at launch with known preloads.','発射時点で集計。確認済み初期装填を含みます。')}</div>`:''}
      ${d.includeSecondaries?`<div class="dmg-partial">${ic('Info',15)}${tr('假定主力副炮始终有近距目标，远距离战斗会高估输出。','Secondary guns assume a constant close-range target. Long-range damage will be overstated.','主力副砲が常に届く前提のため、長距離戦では火力を過大評価します。')}</div>`:''}
      ${partial?`<div class="dmg-partial">${ic('Info',15)}${tr('有舰船或装备未计入，仅汇总可计算部分。','Partial totals exclude ships or weapons without usable data.','一部の艦船・装備を除いた合計です。')}</div>`:''}</div>
      <div class="dmg-chart-title"><h3>${before?named(baseline?'plan':'preview'):tr('分舰输出','Damage by ship','艦船別火力')}</h3>
        <div class="dmg-legend">${legend}</div><b>DPS</b><b>${named('share')}</b></div>
      ${fleet.some(Boolean)?fleet.map((s,i)=>contribution(s,selected.ships[i],i,d,selected,peak)).join(''):
        `<p class="dmg-empty">${tr('编队为空','Empty fleet','空の艦隊')}</p>`}`;
  }
  function render(d) {
    if(!armors.includes(d.armor)) d.armor='medium';
    if(!Number.isInteger(d.enemyLevel)||d.enemyLevel<1||d.enemyLevel>150) d.enemyLevel=125;
    d.dmgMode??=Array.isArray(d.baseline)?'preview':'plan';
    d.dmgOpen??=-1;
    for(const [k,v] of Object.entries(defaults))d[k]??=v;
    if(d.analysis==='simulation'&&!d.duration)d.duration=90;
    d.ideal??=false;d.pair??='auto';
    return {head:named('head'),body:`<div class="dmg-wrap">${BattleView.tabs(d)}${target(d)}${scenario(d)}
      <div id="dmgResult">${report(d)}</div>
      <div class="dmg-scope">
        <span>${tr('水面武器估算，未自动计入弹幕、持续伤害和多数技能。','Surface weapons only. Excludes barrages, DoTs and most skills.','水上への武器火力。弾幕・持続ダメージ・大部分のスキルは除外。')}</span>
        <button type="button" data-dmg="scope" aria-expanded="${!!d.dmgInfo}" aria-controls="dmgDetails">${ic('Info',15)}${named('scope')}${ic(d.dmgInfo?'ChevronUp':'ChevronDown',15)}</button>
      </div><div id="dmgDetails" ${d.dmgInfo?'':'hidden'}>${criteria()}</div>
      </div>`,after:()=>bind(d)};
  }
  function bind(d) {
    const panel=dialog.querySelector('.dmg-wrap');
    if (!panel) return;
    const output=panel.querySelector('#dmgResult');
    const editor=panel.querySelector('#dmgEnemy');
    const secondary=panel.querySelector('#dmgSecondary');
    const redraw=(action)=>{
      const y=dialog.scrollTop;
      output.innerHTML=report(d);
      BattleView.bind(output,d);
      dialog.scrollTop=y;
      if(action)panel.querySelector('[data-dmg="'+action+'"]')?.focus({preventScroll:true});
    };
    BattleView.bind(output,d);
    const tuning=panel.querySelector('.dmg-tuning');
    tuning.ontoggle=()=>{d.tuning=tuning.open};
    panel.querySelectorAll('[data-battle]').forEach(input=>{
      const key=input.dataset.battle,commit=()=>{
        if(input.value===''||!input.validity.valid||+input.value===d[key])return;
        d[key]=+input.value;
        if(key==='duration')delete d.cursor;
        redraw();
      };
      input.addEventListener('input',commit);
      input.addEventListener('change',()=>{commit();input.value=String(d[key])});
      input.addEventListener('keydown',e=>{if(e.key==='Enter')input.blur()})
    });
    const commit=()=>{
      if (!editor.validity.valid||editor.value==='') {
        editor.value=String(d.enemyLevel);
        return;
      }
      const v=editor.valueAsNumber;
      if(v!==d.enemyLevel){d.enemyLevel=v;redraw();}
    };
    editor.addEventListener('input',()=>{
      if(editor.validity.valid&&editor.value!=='') commit();
    });
    editor.addEventListener('change',commit);
    secondary.addEventListener('change',()=>{d.includeSecondaries=secondary.checked;redraw();});
    editor.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();commit();editor.select();}});
    panel.addEventListener('click',e=>{
      const el=e.target.closest('[data-dmg]');
      if(!el) return;
      const [action,value]=el.dataset.dmg.split(':');
      if(action==='scope') {
        d.dmgInfo=!d.dmgInfo;
        panel.querySelector('#dmgDetails').hidden=!d.dmgInfo;
        el.setAttribute('aria-expanded',String(d.dmgInfo));
        el.innerHTML=ic('Info',15)+named('scope')+ic(d.dmgInfo?'ChevronUp':'ChevronDown',15);
        if(d.dmgInfo) panel.querySelector('#dmgDetails').scrollIntoView({block:'nearest'});
        return;
      }
      if(action==='analysis'){
        d.analysis=value;
        d.scroll=0;showModal();return;
      }
      if(action==='ideal'||action==='reset'){
        if(action==='ideal') d.ideal=!!+value;
        else Object.assign(d,defaults,{armor:'medium',enemyLevel:125,includeSecondaries:false,ideal:false,
          targetHP:0,cursor:undefined,battle:1});
        d.scroll=dialog.scrollTop;showModal();return
      }
      if(action==='armor') {
        d.armor=value;
        panel.querySelectorAll('[data-dmg^="armor:"]').forEach(b=>b.setAttribute('aria-pressed',String(b===el)));
      } else if(action==='mode') {
        d.dmgMode=value;
      } else if(action==='ship') {
        d.dmgOpen=d.dmgOpen===+value?-1:+value;
      } else return;
      redraw(el.dataset.dmg);
      if(action==='ship'&&d.dmgOpen>=0) {
        const block=panel.querySelector('#dmgWeapons'+d.dmgOpen).closest('.dmg-row');
        if(block.getBoundingClientRect().bottom>dialog.getBoundingClientRect().bottom) block.scrollIntoView({block:'nearest'});
      }
    });
  }
  window.Damage={render,setCats(pair){
    const d=modalStack.at(-1);if(d?.view!=='damage')return;
    d.pair=pair;const y=dialog.scrollTop;
    const out=dialog.querySelector('#dmgResult');
    out.innerHTML=report(d);BattleView.bind(out,d);dialog.scrollTop=y;
  }};
})();
