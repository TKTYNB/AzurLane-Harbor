"""Refresh the public, offline Harbor catalog. Requires only Python 3.10+.

Only data tables and wiki page titles are fetched. No user data or media is read.
Remote files are treated as plain text and never executed.
"""
from concurrent.futures import ThreadPoolExecutor
import collections, datetime, json, pathlib, re, sys, time
from urllib.request import Request, urlopen
from urllib.parse import quote, unquote

from build_region import REGION
HERE=pathlib.Path(__file__).resolve().parent
PUBLIC="https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/"
FLEET="https://xyz-alpha.github.io/AzurLaneFleet/"
FLEET_ALT="https://twocanoftuna.github.io/AzurLaneFleet/"
PAINTING="https://raw.githubusercontent.com/iujab/azurlane-images/main/paintings/"
THUMB="https://raw.githubusercontent.com/iujab/azurlane-images/main/thumbnails/"
IMAGE_INDEX="https://api.github.com/repos/iujab/azurlane-images/git/trees/main?recursive=1"
LAYER_PREFS={"xinnong":"_middle","bisimaiz":"_rw1","xinzexi":"_renwu","weineituo":"_renwu"}
LAYER_PREFS.update({k:"_front" for k in ("daqinghuayu_idol","dafeng_idol","luoen_idol","baerdimo_idol",
                                        "edu_idol","baixue","suweiaibeilaluosi","talin")})
WIKI="https://wiki.biligame.com/blhx/"
WIKI_IMG="https://patchwiki.biligame.com/images/blhx/"
# Capitalisation differences of the community thumbnail filenames.
THUMB_CASE={name:name.swapcase() for name in "I19 I26 I58 z19 z20 z21 z23 Z24 Z25 Z26 Z28 Z35 Z36 U37 U47 U96 U410 U557".split()}
THUMB_CASE.update({s.lower():s for s in "Vtuber_Fubuki Vtuber_sora Vtuber_aqua Vtuber_matsuri Vtuber_Ayame Vtuber_shion Vtuber_Mio Z23_g".split()})
# Le Hardi's dadan_rw.webp contains only part of the character. Use the full
# default illustration from https://wiki.biligame.com/blhx/大胆 instead.
WIKI_ART={80105:"c/cd/ggqyactla86zkkzsydv5yjm34qm1zu8.jpg",
          1030001:"9/98/ai9yyzunagmr22wdylvfkilyd9y0vho.jpg",1030006:"b/b2/c42q4j5c5mhk4couni0h18q8eeuw5ed.jpg"}
WIKI_EQ={26560:"4/4b/0wertxd5khkgtnjqxfv2h9gddie604m.jpg",34340:"f/fd/lqf0br593mg5p20uacryocmpftt47bt.jpg",
         95780:"9/9e/0stfefuza7ocbms7x7ilipluz80ca0k.jpg",95860:"c/c6/cjf2fr9k1fowqgxykgq497088rjr6ge.jpg",
         95880:"1/19/55jcxotferyqco4cn3xumqj2fd1t28v.jpg"}
NATIONS={0:"通用",1:"白鹰",2:"皇家",3:"重樱",4:"铁血",5:"东煌",6:"撒丁帝国",7:"北方联合",8:"自由鸢尾",
         9:"维希教廷",10:"其他",11:"郁金王国",12:"晶环联盟",96:"飓风",97:"META",98:"其他",99:"塞壬",
         101:"超次元游戏 海王星",102:"哔哩哔哩",103:"传颂之物",104:"绊爱",105:"Hololive",106:"碧蓝维纳斯",
         107:"偶像大师",108:"SSSS",109:"莱莎的炼金工房",110:"闪乱神乐",111:"出包王女",112:"黑岩射手",
         113:"优米雅的炼金工房",114:"地城邂逅",115:"约会大作战",117:"尼尔：机械纪元",118:"2.5次元的诱惑"}
TYPES={1:"驱逐炮",2:"轻巡炮",3:"重巡炮",4:"战列炮",5:"水面鱼雷",6:"近程防空炮",7:"战斗机",8:"鱼雷机",9:"轰炸机",
       10:"设备",11:"大口径重巡炮",12:"水上机",13:"潜艇鱼雷",14:"反潜设备",15:"反潜机",17:"直升机",18:"货物",20:"导弹",21:"远程防空炮"}
LANG_KEYS=("ship_data_statistics","equip_data_statistics","spweapon_data_statistics")
SHARE_DATA=set(LANG_KEYS)|{"ship_skin_template","equip_data_template","ship_data_template"}
JP_KEYS=("ship_data_group","ship_skin_template","ship_data_template","equip_data_template","spweapon_type","ship_data_trans")
SCALAR=re.compile(r'^\t+(name|type_name|nationality|painting|type|star|star_max|group_type|rarity|skin_id|icon|base|tech|level|equip_limit|unique|code|hide|trans_type|trans_skin|handbook_type|english_name|index_id|group|prev|next|ship_group|group_index|can_get_proficency) = ("(?:[^"\\]|\\.)*"|\d+),?$',re.M)
ARRAY=re.compile(r'^\t+(equip_[1-5]|ship_type_forbidden|usability|ship_type) = \{([\d\s,]*)\}',re.M)

def get(url):
    for attempt in range(3):
        try:
            with urlopen(Request(url,headers={"User-Agent":"Harbor-local-catalog/1.0"}),timeout=16) as resp:
                return resp.read().decode("utf-8").replace("\r","")
        except OSError:
            if attempt==2:raise
            time.sleep(1+attempt)

def config(pair):
    country,key=pair
    directory="sharecfgdata" if key in SHARE_DATA else "sharecfg"
    text=get(f"{PUBLIC}{country}/{directory}/{key}.lua")
    fields=re.split(r"(?m)^\t?(?:_G\.)?pg\.base\."+key+r"\[(\d+)\] = \{\n",text)
    result={}
    for oid,body in zip(fields[1::2],fields[2::2]):
        obj={}
        for k,v in SCALAR.findall(body):
            if v[0]=='"':
                try:obj[k]=json.loads(v).strip()
                except ValueError:obj[k]=v[1:-1].strip()
            else:obj[k]=int(v)
        for k,v in ARRAY.findall(body):
            obj[k]=[int(i) for i in re.findall(r'\d+',v)]
        result[int(oid)]=obj
    if not result:raise ValueError(f"Missing public records in {country}/{key}")
    return pair,result

def titles():
    """BWiki reuses some IDs between regular gear and augments. Keep them separate."""
    eq={}
    for piece in get(WIKI+quote("模块:装备数据")+"?action=raw").split("p.equip_data = {")[-1].split("\n};"):
        name=re.search(r'\bname\s*=\s*"([^"]+)"',piece)
        tp=re.search(r'\btype\s*=\s*(\d+)',piece)
        if not (name and tp):continue
        for tech,num in re.findall(r'\btech\s*=\s*(\d+)[^{}]+?\bid\s*=\s*(\d+)',piece):
            eq[int(tp[1])>=100,int(num)]=(name[1],int(tech))
    ships={}
    for name,tid in re.findall(r'\["([^"]+)"\]\s*=\s*\{\s*id\s*=\s*(\d+)',get(WIKI+quote("模块:舰娘数据")+"?action=raw")):
        ships[int(tid) if tid=="970603" else int(tid)//10]=name
    if len(eq)<500 or len(ships)<600:raise ValueError("Unexpected wiki index")
    return eq,ships

def wiki(name):return WIKI+quote(name.replace(" ","_"),safe="()_-")

def cached_titles():
    old=json.loads((HERE/'catalog.json').read_text(encoding='utf8'))
    def title(url):return unquote(url.split('/blhx/',1)[1]).replace('_',' ')
    ships={int(i):title(v['wiki']) for i,v in old['ships'].items() if v['wiki_exact']}
    eq={(kind=="spweapons",int(i)):(title(v["wiki_group"]),int(v["wiki_title"][-1]))
        for kind in ("equips","spweapons") for i,v in old[kind].items() if v["wiki_exact"]}
    return eq,ships

def slot_ids(row):
    return [row.get(f"equip_{n}",[]) for n in range(1,6)]

def portrait_index():
    # A bare painting is often the background plate. Only inspect repository
    # filenames here. The viewer loads each selected image directly on demand.
    try:
        tree=json.loads(get(IMAGE_INDEX))
        if tree.get("truncated"):raise ValueError("Incomplete painting index")
        files={obj["path"][10:-5] for obj in tree["tree"] if obj["path"].startswith("paintings/") and obj["path"].endswith(".webp")}
        if len(files)<2500:raise ValueError("No usable painting index")
        return {original:next((original+suffix for suffix in ("_renwu","_rw","_n_rw","_wjz_rw") if original+suffix in files),original) for original in files}
    except (ValueError,KeyError,OSError):
        path=HERE/"catalog.json"
        if path.exists():return json.loads(path.read_text(encoding="utf8")).get("art_assets",{})
        return {}

def build():
    targets=[(r,k) for r in ("CN","JP","EN") for k in LANG_KEYS]+[(REGION,k) for k in JP_KEYS]+[("CN","ship_data_by_type"),("CN","name_code")]
    with ThreadPoolExecutor(8) as pool:
        wk=pool.submit(titles)
        portraits=pool.submit(portrait_index)
        data=dict(pool.map(config,targets))
        portrait_names=portraits.result()
        try:
            wiki_eq,wiki_ship=wk.result()
            index_source="live"
        except (ValueError,OSError):
            if (HERE/'catalog.json').is_file():
                wiki_eq,wiki_ship=cached_titles()
                index_source="cached"
            else:
                # With no Wiki cache, the per-item logic below uses public names and tech.
                wiki_eq,wiki_ship={},{}
                index_source="names"
            print("Wiki unavailable, using "+index_source,file=sys.stderr)
    jp=lambda key:data[REGION,key]
    def names(key,i):
        def decode(text):
            return re.sub(r'\{namecode:(\d+)\}',lambda m:data["CN","name_code"].get(int(m[1]),{}).get("name",m[0]),text)
        return {c.lower():decode(data[c,key].get(i,{}).get("name","")) for c in ("CN","JP","EN")}
    ship_types={t:row["type_name"] for t,row in data["CN","ship_data_by_type"].items()}
    def nation(num):return dict(nation=num,nation_cn=NATIONS.get(num,"其他"))
    stats=jp("ship_data_statistics")
    templates=jp("ship_data_template")
    variants=collections.defaultdict(list)
    for t,rec in templates.items():
        if not str(t).startswith("900"):variants[rec["group_type"]].append(t)
    ships={}
    assets={}
    def art(key):
        selected=key+LAYER_PREFS[key] if key in LAYER_PREFS else portrait_names.get(key,key)
        assets[key]=selected
        return PAINTING+quote(selected)+".webp"
    for book_id,book in jp("ship_data_group").items():
        group=book["group_type"]
        if book.get("hide") or group*10+1 not in templates:continue
        base=group*10+1
        top=group*10+4 if group*10+4 in templates else base
        item=stats[base]
        nameset=names("ship_data_statistics",base)
        if not nameset["en"]:nameset["en"]=item.get("english_name","")
        can_retrofit=group in jp("ship_data_trans")
        alt=sorted(t for t in variants[group] if t//10!=group and t%10==4)
        trans_type=book.get("trans_type",0) or item["type"]
        retro=next((t for t in alt if stats[t]['type']==trans_type),alt[0] if alt else top)
        sk=jp("ship_skin_template")
        pic=sk.get(item.get("skin_id"),sk.get(group*10,{})).get("painting","")
        trans_skin=jp("ship_data_trans").get(group,{}).get("skin_id",0)
        trans_pic=sk.get(trans_skin,{}).get("painting","")
        def avatar(key):return THUMB+quote(THUMB_CASE.get(key,key))+".png"
        t=item["type"]
        ships[group]=dict(id=group,group=group,book_id=book_id,template_id=base,**nameset,**nation(item["nationality"]),
            type=t,type_cn=ship_types[t],rarity=item["rarity"],star=item["star"],star_max=templates[base]["star_max"],
            retrofit=can_retrofit,slots=slot_ids(templates[top]),retro_slots=slot_ids(templates[retro]),
            retro_type=stats[retro]["type"],retro_type_cn=ship_types[stats[retro]["type"]],
            retro_rarity=min(6,item["rarity"]+1) if can_retrofit else item["rarity"],
            art=WIKI_IMG+WIKI_ART[group] if group in WIKI_ART else art(pic),icon=avatar(pic),
            icon_alt=FLEET+"shipicon/"+quote(pic.lower())+".png",painting=pic,
            retro_icon=avatar(trans_pic) if trans_pic else "",retro_art=art(trans_pic) if trans_pic else "",
            wiki=wiki(wiki_ship.get(group,nameset["cn"] or nameset["jp"])),wiki_exact=group in wiki_ship)
    catalog=dict(region=REGION,ships=ships,ship_types=ship_types,equip_types=TYPES,nations=NATIONS,wiki_index=index_source,art_assets=assets)
    catalog['templates']={t:dict(slots=slot_ids(rec),type=stats[t]['type'],sp=rec.get('can_get_proficency')==1)
                          for t,rec in templates.items() if rec['group_type'] in ships and not str(t).startswith('900')}
    for sp in (False,True):
        kind="spweapon" if sp else "equip"
        key=kind+"_data_statistics"
        source=jp(key)
        table=source if sp else jp("equip_data_template")
        mapping={i:v.get("base",i) for i,v in table.items()}
        levels=collections.defaultdict(int)
        for n,i in mapping.items():levels[i]=max(levels[i],table[n]["level"]-1)
        rows={}
        for i in sorted(levels):
            row=source[i]
            tmp=table[i]
            name=names(key,i)
            icon_file=("spweapon/" if sp else "equips/")+str(row["icon"])+".png"
            title,tech=wiki_eq.get((sp,i),(name["cn"] or name["jp"],row["tech"]))
            page=title+"T"+str(tech)
            tp=row["type"]
            common=dict(id=i,**name,type=tp,tech=row["tech"],rarity=row["rarity"],max_level=levels[i],
                icon=FLEET+icon_file,icon_alt=FLEET_ALT+icon_file,wiki=wiki(page),wiki_group=wiki(title),
                wiki_title=page,wiki_exact=(sp,i) in wiki_eq)
            if not sp and i in WIKI_EQ:common["icon"]=WIKI_IMG+WIKI_EQ[i]
            if sp:
                unique=row.get("unique",0)
                rows[i]=dict(**common,**nation(ships.get(unique,{}).get("nation",0)),type_cn="专属特殊兵装" if unique else "通用特殊兵装",
                    unique=unique,usability=row.get("usability") or jp("spweapon_type")[tp]["ship_type"])
            else:
                rows[i]=dict(**common,**nation(row.get("nationality",0)),type_cn=TYPES[tp],
                    forbidden=tmp["ship_type_forbidden"],equip_limit=tmp.get("equip_limit",0))
        catalog[kind+"s"]=rows
        catalog[kind+"_base"]=mapping
    return catalog

def main():
    result=build()
    for k,count in [("ships",800),("equips",600),("spweapons",200)]:
        values=list(result[k].values())
        if len(values)<count:raise ValueError("Incomplete catalog: "+k)
        print(k,len(values),"wiki unmapped",sum(not x["wiki_exact"] for x in values),"missing translations",sum(not all(x[r] for r in ("jp","cn","en")) for x in values))
    result["updated"]=datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")
    temporary=HERE/"catalog.pending"
    temporary.write_text(json.dumps(result,ensure_ascii=False,separators=(",",":")),encoding="utf8")
    temporary.replace(HERE/"catalog.json")

if __name__=="__main__":main()
