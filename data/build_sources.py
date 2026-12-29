"""Refresh the JP acquisition guide using public metadata only. Python 3.10+."""
from __future__ import annotations
import collections, datetime as dt, html, json, pathlib, re, sys, unicodedata, time
from urllib.request import Request,urlopen
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import quote, unquote
from build_catalog import HERE, PUBLIC, get
from build_region import REGION, SERVER_TIME

NOW=dt.datetime.now(dt.timezone(dt.timedelta(hours=9)))
def wiki(name):return "https://azurlane.wikiru.jp/?"+quote(name,safe='')
REFS={"jp":PUBLIC+'JP/sharecfg/ship_data_group.lua',"cn_titles":PUBLIC+'CN/sharecfg/ship_data_group.lua',
      "build":wiki("建造時間早見表"),"drops":wiki("ドロップ一覧"),"ch16":wiki("第十六章"),
      "events":wiki("イベント一覧"),"dewey":wiki("デューイ"),"news779":"https://www.azurlane.jp/news/779",
      "news777":"https://www.azurlane.jp/news/777",
      "news757":"https://www.azurlane.jp/news/757","news771":"https://www.azurlane.jp/news/771",
      "news773":"https://www.azurlane.jp/news/773"}
# Explicit map-by-map observations. Never propagate a node type by rarity,
# another chapter's rules or presence in the recommended maps table.
REFS.update(ch10=wiki("第十章"),ch11=wiki("第十一章"),ch12=wiki("第十二章"),ch15=wiki("第十五章"),
            radford_reports=wiki("コメント/ラドフォード"),houshou_reports=wiki("コメント/鳳翔"),
            isuzu_report="https://ameblo.jp/hitasurarakushite/entry-12811056618.html",
            houshou_guide="https://wikiwiki.jp/onjazurlane/"+quote("海域攻略"))
for slug in ("ijn_jintsuu","uss_bunker_hill","uss_new_orleans","uss_houstonii","ijn_fujinami"):
    REFS[slug]="https://pasokau.com/"+slug
BOSS_ONLY={
    "30213":("10-4","ijn_jintsuu"),"10210":("11-4","ch11"),"30314":("12-4","ch12"),
    "10717":("13-4","uss_bunker_hill"),"10312":("14-4","uss_new_orleans"),
    "10231":("15-4","uss_houstonii","ch15"),"30194":("16-4","ijn_fujinami"),
}
MOB_POSSIBLE={
    "30205":("7-3","isuzu_report"),"30603":("7-4","houshou_guide","houshou_reports"),
    "10129":("9-2","radford_reports"),"10130":("9-2","radford_reports"),
    "10212":("10-2","ch10"),"10213":("10-3","ch10"),
    "30220":("11-2","ch11"),"30212":("11-3","ch11"),
    "30601":("12-2","ch12"),"30602":("12-3","ch12"),"10102":("13-3","dewey"),
}
WAYS={
    "METAショップ交換":("兑换","META 商店兑换"),
    "コアショップ":("兑换","核心商店兑换"),
    "ショップの大艦隊補給にて入手可能":("兑换","大舰队补给商店"),
    "プロトショップ":("兑换","原型商店兑换"),
    "メタラボ・シーズン任務":("META","META 研究室 · 赛季任务"),
    "メタラボ・情報解析":("META","META 研究室 · 情报解析"),
    "ログインスタンプ":("签到","月度签到记录"),
    "一周年のおえかき":("活动","一周年绘图活动"),
    "作戦履歴：紅染の来訪者":("打捞","作战档案《红染的参访者》"),
    "勲章交換":("兑换","勋章兑换"),
    "勲章交換（ランダムで出現）":("兑换","勋章商店随机刷新"),
    "図鑑報酬達成":("任务","达成图鉴收藏奖励条件"),
    "常設UR交換":("兑换","常驻 UR 兑换"),
    "常設任務":("任务","常驻任务"),
    "支援要請（ランダムで出現）":("兑换","勋章支援随机获得"),
    "演習ショップ(ランダム出現)":("兑换","演习商店随机刷新"),
    "演習ショップ（ランダム出現）":("兑换","演习商店随机刷新"),
    "特別補給":("兑换","特别补给"),
    "研究ドック":("科研","科研船坞开发"),
    "隠し任務：明石のお願い":("任务","隐藏任务《明石的委托》"),
    "期間限定ログインイベント":("签到","限时登录活动"),
}
ROUTES={'小型艦建造':'轻型','大型艦建造':'重型','特型艦建造':'特型'}
OVERRIDES={'10207':'ジュノー（軽巡）','20122':'ジュノー（駆逐）','10706':'エンタープライズ（空母）',
           '20232':'エンタープライズ（軽巡）','30507':'加賀（戦艦）','30702':'加賀（空母）',
           '960013':'ライム(風帆)','40307':'アドミラル・ヒッパー（μ兵装）',
           '1180001':'リリエル 天使空挺隊／リリサ','1180002':'ミリエラ 天使空挺隊／美花莉'}
def title(key,ship):
    return OVERRIDES.get(key,ship['jp']).replace("Ⅱ","II")
STATUS={'permanent':'常驻途径','limited':'限时活动','collab':'联动限定','uncertain':'暂未确认开放',
        'rotation':'轮换或任务','unknown':'未知'}
# Names only. These pairs occur on other ships in the very same JP event.
EVENT_CN={"凛冽なりし冬の王冠":"凛冬王冠","紅染の来訪者":"红染的参访者","鏡写されし異色":"异色格"}
# An event end is historical evidence only. It does not rule out a rerun.
EVENT_WINDOW=("2026-12-16","2027-01-07")
SPECIAL={
    '80110':('任务','完成活动限定任务和小游戏，集齐 200 张 UR 券后办理正式加入。首次正式加入期限为 2027-01-13 23:59（日本时间）。'),
    '80205':('建造','活动限时建造'),
    '80504':('建造','活动限时建造，每累计 200 次可直接领取一次，次数上限详见公告。'),
    '90115':('建造','活动限时建造'),
    '90116':('任务','活动累计积分奖励'),
    '970511':('建造','活动限时建造、活动补给兑换及部分活动海域掉落'),
}
HISTORICAL={
    '10151':('兑换','活动 UR 券兑换','wiki'),
    '40152':('兑换','活动 UR 券兑换','wiki'),
    '70511':('任务','活动累计积分奖励','news773'),
    '1050006':('任务','活动收集数量奖励','wiki'),
    '1100003':('任务','忍术指导场第八阶段奖励','wiki'),
    '1170001':('任务','A2 限时任务奖励','news757'),
    '1170002':('任务','2B 限时任务奖励','news757'),
    '1180001':('任务','天使舞台 L 任务奖励','news771'),
    '1180002':('任务','天使舞台 M 任务奖励','news771'),
}
def jp_groups(text):
    result={}
    for part in text.split("pg.base.ship_data_group[")[1:]:
        gid=re.search(r'\bgroup_type\s*=\s*(\d+)',part)
        if gid:
            desc=part.split("description = ",1)[-1]
            result[gid[1]]=re.findall(r'^\t{4}"([^"]+)",?$',desc,re.M)
    return result

def compact(text):
    return re.sub(r'[\s・·]','',unicodedata.normalize("NFKC",text).casefold())

def clean(raw):return " ".join(html.unescape(re.sub('<[^>]*>',' ',raw)).split())
def links(raw):
    return [unquote(html.unescape(x)) for x in re.findall(r'<a [^>]*?href="(?:\./)?\?([^#&"]+)(?:#[^"]*)?"',raw) if '=' not in x]
def rows(table):return re.findall(r'<tr\b[^>]*>(.*?)</tr>',table,re.S)
def cells(row):return re.findall(r'<t[dh]\b([^>]*)>(.*?)</t[dh]>',row,re.S)
def sections(text):
    heading=""
    for m in re.finditer(r'<h[1-5]\b[^>]*>(.*?)</h[1-5]>|<table\b[^>]*>(.*?)</table>',text,re.S):
        if m[1]:heading=clean(m[1]).strip(" †")
        elif m[2]:yield heading,m[2]

def times(text,lookup):
    # Pool labels share one row below a row of ships. Time cells may span
    # multiple ship rows. Older banners have their own separate section.
    result={}
    for h,table in sections(text):
        when=''
        if '時間' not in h and 'コラボ限定' not in h and '過去常設' not in h:continue
        past='過去常設' in h
        cr=rows(table)
        for j,row in enumerate(cr):
            m=re.match(r'(\d{1,2}:\d\d:\d\d)\b',clean(row))
            if m:when=m[1].zfill(8)
            if not when or not links(row):continue
            pool=[]
            if j+1<len(cr) and not links(cr[j+1]):
                for attrs,txt in cells(cr[j+1]):
                    cs=re.search(r'colspan="(\d+)"',attrs)
                    pool+=[clean(txt)]*(int(cs[1]) if cs else 1)
            current=0
            for attrs,content in cells(row):
                if re.fullmatch(r'\d{1,2}:\d\d:\d\d',clean(content)):continue
                label=pool[current] if current<len(pool) else ""
                current+=1
                for n in links(content):
                    key=lookup.get(compact(n))
                    if key and key not in result:
                        result[key]={"duration":when,"past":past,"limited":("限定" in label or "コラボ限定" in h)}
    return result

def drops(text,lookup):
    result=collections.defaultdict(list)
    for h,t in sections(text):
        if not re.fullmatch(r"\d{1,2}-[1-4]",h):continue
        for n in links(t):
            k=lookup.get(compact(n))
            if k and h not in result[k]:result[k].append(h)
    return dict(result)

def event_dates(text):
    out={}
    for h,t in sections(text):
        for row in rows(t):
            parts=cells(row)
            if len(parts)<3:continue
            name=clean(parts[1][1])
            name=re.sub(r'^[（(][^）)]+[）)]','',name).strip("「」 ")
            dates=re.findall(r'(\d{4})/(\d{1,2})/(\d{1,2})',clean(parts[2][1]))
            if len(dates)!=2:continue
            try:start,end=[dt.date(*map(int,x)).isoformat() for x in dates]
            except ValueError:continue
            if start>end or not name:continue
            k=compact(name)
            if k not in out or out[k]["end"]<end:
                out[k]=dict(start=start,end=end)
    return out

def unique(v):return list(dict.fromkeys(v))

def gear_page(key,ship):
    """Collect acquisition facts only, no article or media is stored."""
    url=wiki(title(key,ship))
    with urlopen(Request(url,headers={"User-Agent":"Harbor-local-catalog/1.0"}),timeout=7) as res:
        body=res.read().decode("utf8")
    block=next((t for _,t in sections(body) if clean(t).startswith('入手方法')),None)
    if not block:return {}
    record={};methods=[]
    for row in rows(block):
        values=[clean(s) for _,s in cells(row)]
        if len(values)<2:continue
        cat,desc=values[0]," ".join(values[1:])
        if cat.startswith("建造"):
            dur=re.search(r'\d{1,2}:\d{2}:\d{2}',cat)
            if dur:record["duration"]=dur[0].zfill(8)
            if "期間限定" in desc or "限定建造" in desc:record["limited"]=True
            if '後' in desc and ('図鑑' in desc or '任務' in desc):
                record['conditional']=[pool for short,pool in (('小型','轻型'),('大型','重型'),('特型','特型')) if short in desc]
        if cat=='ドロップ':
            stages=re.findall(r'(?<![A-Za-z])(?:[ABCD][1-6]|SP[1-6]?)(?![A-Za-z])',desc)
            if '作戦履歴' in desc:record['archive']=True
            if stages or record.get('archive'):
                record['event_drop']=True
                if len(stages)<=10 and not re.search(r'[〜～]',desc):record['stages']=unique(stages)
        if cat=='その他':
            for match,label in (
              (r'UR(?:獲得)?チケット','UR 券兑换'),(r'友好度','友好度奖励'),(r'累計|累積|ポイント報酬','累计奖励'),
              (r'ショップ交換|補給.*交換|ポイント交換|イベントショップ|イベント補給','活动商店兑换'),
              (r'ログイン','登录奖励'),(r'ミニゲーム','小游戏奖励'),(r'任務|ミッション','任务奖励'),
              (r'星3報酬|★3報酬','三星通关奖励'),(r'仮加入|正式加入','活动正式加入')):
                if re.search(match,desc):methods.append(label)
    if methods:record['methods']=unique(methods)
    return record

def supplement(catalog,ships,prior):
    eligible=[k for k,v in ships.items() if (v['pools'] and not v['build_time']) or
              (v['build_time'] and not v['pools']) or
              (v['status'] in ('collab','uncertain') and not v['build_time'])]
    out=dict(prior)
    def page(key):
        time.sleep(.65)
        try:return gear_page(key,catalog[key])
        except (OSError,ValueError):return {}
    with ThreadPoolExecutor(2) as pool:
        for k,item in zip(eligible,pool.map(page,eligible)):
            if item:out[k]=item
    return out

def collect(catalog):
    lookup={compact(OVERRIDES.get(k,item["jp"])):k for k,item in catalog.items()}
    jobs={'jp':jp_groups,'cn_titles':jp_groups,'build':lambda t:times(t,lookup),
          'drops':lambda t:drops(t,lookup),'ch16':lambda t:drops(t,lookup),'events':event_dates}
    minimums={"jp":800,"cn_titles":750,"build":450,"drops":95,"ch16":25,"events":150}
    old=HERE/"sources.json"
    cache=json.loads(old.read_text(encoding='utf8')).get("tables",{}) if old.exists() else {}
    values={};cached=[]
    def one(k):return jobs[k](get(REFS[k]))
    with ThreadPoolExecutor(4) as pool:
        pending={k:pool.submit(one,k) for k in jobs}
        for k,future in pending.items():
            try:
                records=future.result()
                if len(records)<minimums[k]:raise ValueError(f"Unexpected {k} index length {len(records)}")
                values[k]=records
            except (OSError,ValueError) as exc:
                if not cache.get(k):raise
                values[k]=cache[k]
                cached.append(k)
                print(f"Reusing {k} index after {exc}",file=sys.stderr)
    values["pages"]=cache.get("pages",{})
    return values,cached

def record(key,ship,tables):
    jp=tables["jp"].get(key,[])
    page=tables["pages"].get(key,{})
    event_jp=[x.partition("：")[2].strip() for x in jp if x.startswith('イベント：')]
    event_cn=[x.partition("：")[2] for x in tables["cn_titles"].get(key,[]) if x.startswith('限时活动：')] if event_jp else []
    if not event_cn:event_cn=[EVENT_CN[n] for n in event_jp if n in EVENT_CN]
    pools=[label for raw,label in ROUTES.items() if any(raw in x for x in jp)]
    recommend=[i.replace("推奨入手海域","") for i in jp if i.startswith("推奨入手海域")]
    extra=unique(tables["drops"].get(key,[])+tables["ch16"].get(key,[]))
    maps=unique(recommend+extra)
    extra=[x for x in extra if x not in recommend]
    collab=ship["nation_cn"] if ship['nation']>=101 else ""
    tags=[];details=[];short=[];refs=["jp"]
    if event_cn:refs.append("cn_titles")
    if page:refs.append("wiki")
    if key in tables['drops']:refs.append('drops')
    if key in tables['ch16']:refs.append('ch16')
    boss_maps=[];mob_maps=[]
    if maps:
        tags.append("打捞")
        short.append('主线 '+('、'.join(maps[:2]))+(' 等' if len(maps)>2 else ''))
        if recommend:details.append("日服图鉴推荐海域 "+'、'.join(recommend))
        if extra:details.append("日服 Wiki 补充海域 "+'、'.join(extra))
        for index,targets,note in [(BOSS_ONLY,boss_maps,"仅 Boss 掉落"),(MOB_POSSIBLE,mob_maps,"道中也可掉落")]:
            if key not in index:continue
            stage,*sources=index[key]
            if stage not in maps:continue
            targets.append(stage)
            refs.extend(sources)
            source="日服玩家报告" if sources[0] in ("radford_reports","isuzu_report") else "日服社区攻略"
            details.append(f"{stage} {note}（{source}）")
            if key=="10231":details.append("日服 Wiki 记载 15-4 第一次、第二次中枢战也有掉落机会。")
    if pools:
        tags.append("建造")
        details.append("日服常驻建造池 · "+"、".join(pools))
        short.append('／'.join(pools)+'建造')
    for x in jp:
        if x in WAYS:
            tag,txt=WAYS[x]
            tags.append(tag);details.append(txt);short.append(txt)
            if x.startswith('作戦履歴：'):tags.append('档案')
    stable=any(t in tags for t in ('科研','打捞','建造','兑换')) or any(x in jp for x in ['常設任務','図鑑報酬達成','隠し任務：明石のお願い'])
    if page.get("conditional") and not pools:
        tags.append("建造")
        pools+=page["conditional"]
        details.append("完成相应解锁条件后加入"+"、".join(pools)+"建造池")
        short.append("解锁后"+'／'.join(pools)+'建造')
    events_flag=event_jp or any(x in jp for x in ("期間限定建造","期間限定ログインイベント","一周年のおえかき"))
    if events_flag:tags.append("活动")
    if ship["nation"]==97:tags.append("META")
    if collab:
        tags.append("联动")
        short.append(collab+"联动")
        details.append("联动作品 · "+collab)
    if 'シーズン任務' in event_jp:tags.append('任务')
    if 'ログインボーナス' in event_jp:tags.append('签到')
    if event_jp:
        details.append("日服活动 · "+"、".join(event_jp))
        if event_cn:details.append("国服活动名对照 · "+"、".join(event_cn))
        short.append("《"+(event_cn or event_jp)[0]+"》")
    period=next((tables['events'][compact(t)] for t in event_jp if compact(t) in tables['events']),{})
    if period:refs.append("events")
    timed=key in SPECIAL and "私の主人公へ" in event_jp
    if timed:
        period=dict(start=EVENT_WINDOW[0],end=EVENT_WINDOW[1])
        refs.extend(["news777","news779"])
        tags.append(SPECIAL[key][0])
        details.insert(0,SPECIAL[key][1])
        if key=='970511':tags.extend(["打捞","兑换"])
        if SPECIAL[key][0]=="建造":pools.append("限时")
    # Maintenance days are uncertain at the day level.
    active=bool(timed and period["start"]<NOW.date().isoformat()<period["end"])
    if key in HISTORICAL:
        category,method,ref=HISTORICAL[key]
        refs.append(ref);tags.append(category)
        details.append("历史活动途径 · "+method);short.append(method)
    elif not timed and event_jp and page.get('methods'):
        methods=page["methods"]
        details.append("日服 Wiki 所载活动途径 · "+"、".join(methods))
        if not stable:short.append(methods[0])
        for method in methods:
            if "兑换" in method:tags.append("兑换")
            elif "登录" in method:tags.append("签到")
            else:tags.append("任务")
    if page.get("event_drop"):
        tags.append("打捞")
        archive=page.get("archive")
        if archive:
            stable=True
            tags.append("档案")
            short.insert(0,"作战档案打捞")
        mm="、".join(page.get("stages",[]))
        details.append(("日服 Wiki 记载作战档案掉落" if archive else "日服 Wiki 所载活动海域掉落")+(" · "+mm if mm else ""))
    if period:
        details.append(("日服公告活动期" if timed else "日服 Wiki 所载活动期")+" · "+period["start"]+" 至 "+period["end"])
    if timed and not active:
        details.append("是否已开放、结束或仍可领取奖励，请核对日服维护时间及兑换期限。")
    timing=tables["build"].get(key,{})
    duration=timing.get("duration") or page.get("duration","")
    if timing:refs.append("build")
    former=timing.get("past",False) and not pools
    limited="期間限定建造" in jp or "期間限定建造" in event_jp or timing.get("limited",False) or page.get("limited",False)
    if limited and not pools and not former:
        pools.append("限时")
        tags.append("建造")
    if former:
        details.append("曾在常驻建造池，历史耗时 "+duration+"，不据此认定当前可建造。")
    elif duration:
        details.append(("历史活动建造耗时 " if pools==['限时'] and not active else "日服 Wiki 建造耗时 ")+duration)
    if pools==["限时"]:short.append("限时建造")
    if stable:status="permanent"
    elif collab:status="collab"
    elif active:status="limited"
    elif 'META' in tags or '签到' in tags:status="rotation"
    elif events_flag or limited:status="uncertain"
    else:status="unknown"
    if status=="collab":details.append("仅有联动来源记录，复刻需以日服公告为准。")
    elif status=="uncertain":details.append("未确认常驻途径，请核对当期活动与复刻公告。")
    elif status=="rotation":details.append("奖励可能轮换，请核对当期开放情况。")
    elif status=="unknown":details.append("暂无可核对的获取途径。")
    if not tags:tags=["未知"]
    if not short:short=details[:1]
    if not jp:confidence="待核实"
    elif timed or any(i.startswith("news") for i in refs):confidence="日服配置及官方公告"
    elif any(k in refs for k in ("ch16","drops","events","build","wiki")):confidence="日服配置及日服 Wiki"
    else:confidence="日服图鉴配置"
    return dict(tags=unique(tags),summary=" · ".join(unique(short)),build_time='' if former else duration,
                historical_build_time=duration if former else '',pools=pools,maps=maps,recommended_maps=recommend,
                boss_maps=boss_maps,mob_maps=mob_maps,
                events=event_jp,events_cn=event_cn,period=period,collab=collab,availability=STATUS[status],status=status,
                details=unique(details),jp=jp,region="JP",confidence=confidence,event_maps=page.get("stages",[]),
                wiki=wiki(title(key,ship)),wiki_cn=ship["wiki"],refs=unique(refs))

def regional_sources(catalog):
    # Only use the selected server's own visible routes. The JP wiki's
    # event calendar and node-specific drop information cannot be transferred.
    from build_construction import parse_routes
    url = PUBLIC + REGION + '/sharecfg/ship_data_group.lua'
    text = get(url)
    groups, pools = jp_groups(text), parse_routes(text)
    if len(groups) < 700:
        raise ValueError('Incomplete group data')
    ships = {}
    for key, ship in catalog.items():
        labels = groups.get(key, [])
        routes = [label for pool, label in [('light','轻型'),('heavy','重型'),('special','特型')]
                  if int(key) in pools[pool]]
        names = [re.sub(r'^(限时活动|活动|Event)[:：]\s*','',s) for s in labels
                 if re.match(r'^(限时活动|活动|Event)[:：]',s)]
        maps = sorted(set(re.findall(r'(?:推荐探索关卡|Explore Chapter )(\d+-[1-4])', ' '.join(labels))))
        tags = []
        if routes: tags.append('建造')
        if names: tags.append('活动')
        if maps: tags.append('打捞')
        if ship['nation'] >= 100: tags.append('联动')
        for rule, tag in [('科研开发|Research and Development','科研'),('兑换|Shop','兑换'),
                          ('签到|Sign-in','签到'),('任务|Mission','任务'),('META','META')]:
            if any(re.search(rule,s,re.I) for s in labels):
                tags.append(tag)
        state = 'permanent' if routes or maps or '科研' in tags else 'collab' if '联动' in tags else 'uncertain' if names else 'unknown'
        ships[key] = dict(tags=tags or ['未知'], summary=' / '.join(labels[:2]), build_time='',
            historical_build_time='', pools=routes, maps=maps, recommended_maps=maps, boss_maps=[],
            mob_maps=[], events=names, events_cn=[], event_maps=[], period=None, collab='',
            availability=STATUS[state], status=state, details=labels, jp=labels, region=REGION,
            confidence=REGION+' 图鉴配置', wiki=url, wiki_cn=ship['wiki'], refs=[])
    return dict(updated=dt.datetime.now(SERVER_TIME).isoformat(timespec='seconds'),
                references={'config':url}, tables={'groups':groups},cached=[], ships=ships)


def main():
    catalog=json.loads((HERE/'catalog.json').read_text(encoding='utf8'))["ships"]
    if REGION != 'JP':
        result=regional_sources(catalog)
        temp=HERE/"sources.pending"
        temp.write_text(json.dumps(result,ensure_ascii=False,separators=(",",":")),encoding='utf8')
        temp.replace(HERE/"sources.json")
        return
    tables,cached=collect(catalog)
    ships={k:record(k,v,tables) for k,v in catalog.items()}
    if "--refresh-pages" in sys.argv:
        tables["pages"]=supplement(catalog,ships,tables["pages"])
        ships={k:record(k,v,tables) for k,v in catalog.items()}
    result=dict(updated=NOW.isoformat(timespec='seconds'),references=REFS,cached=cached,ships=ships,tables=tables)
    print("tables",{k:len(v) for k,v in tables.items()})
    print("status",dict(collections.Counter(v["status"] for v in ships.values())))
    print("tags",dict(collections.Counter(x for v in ships.values() for x in v["tags"])))
    if '13-3' not in ships["10102"]["maps"] or ships["10117"]["build_time"]!="00:27:00":
        raise ValueError("Failed to validate JP build time or drop table")
    temp=HERE/"sources.pending"
    temp.write_text(json.dumps(result,ensure_ascii=False,separators=(",",":")),encoding='utf8')
    temp.replace(HERE/"sources.json")

if __name__=="__main__":main()
