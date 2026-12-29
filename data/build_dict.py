"""Build a compact JP/CN Azur Lane lookup from public configuration only."""
from concurrent.futures import ThreadPoolExecutor
import json, pathlib, time, urllib.request, re, sys

from build_region import REGION
SOURCE="https://raw.githubusercontent.com/AzurLaneTools/AzurLaneData/main/"
LATEST="https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/"
folder=pathlib.Path(__file__).resolve().parent
tables=["ship_data_statistics","equip_data_statistics","skill_data_template","spweapon_data_statistics"]
stats={"ship_data_statistics","ship_data_template","ship_data_breakout","equip_data_statistics","equip_data_template","spweapon_data_statistics"}
other=["ship_data_template","ship_data_breakout","ship_meta_breakout","ship_data_trans","transform_data_template","equip_data_template"]

def static_fields(key,source):
    # Read public static table literals as data. No downloaded code is run.
    out={}
    head=r"(?m)^\t?(?:_G\.)?pg\.base\."+key+r"\[(\d+)\] = \{\n"
    chunks=re.split(head,source.replace('\r',''))
    prefix='\t' if key in stats else '\t\t'
    match=re.compile(r'(?m)^'+prefix+r'(name|type_name|type|star|star_max|rarity|nationality|group_type|max_level|level|pre_id|base|skin_id|tech) = ("(?:[^"\\]|\\.)*"|\d+),?$')
    for i,rec in zip(chunks[1::2],chunks[2::2]):
        row={}
        for field,s in match.findall(rec):
            if s[0]=='"':
                try: row[field]=json.loads(s)
                except ValueError: row[field]=s[1:-1]
            else: row[field]=int(s)
        if key in ("ship_data_trans","transform_data_template"):
            name="transform_list" if key=="ship_data_trans" else "ship_id"
            literal=re.search(r'\b'+name+r' = (\{[\d\s,{}]*\})',rec)
            row[name]=json.JSONDecoder().raw_decode(literal[1].replace('{','[').replace('}',']'))[0] if literal else []
        out[int(i)]=row
    if len(out)<10:raise ValueError("Unexpected public dataset: "+key)
    return out

def load(pair):
    region,key=pair
    old='--legacy' in sys.argv
    url=(SOURCE+region+("/sharecfgdata/" if key in stats else "/ShareCfg/")+key+".json" if old else
         LATEST+region+("/sharecfgdata/" if key in stats else "/sharecfg/")+key+".lua")
    for i in range(3):
        try:
            with urllib.request.urlopen(url,timeout=25) as file:
                if not old:return pair,static_fields(key,file.read().decode("utf-8"))
                return pair,{int(k):v for k,v in json.load(file).items() if k.isdigit() and isinstance(v,dict)}
        except Exception:
            if i==2: raise
            time.sleep(i+1)

def make():
    targets=[(REGION,x) for x in tables+other]+[("JP",x) for x in tables if REGION!="JP"]+[("CN",x) for x in tables+["ship_data_by_type","name_code"]]
    with ThreadPoolExecutor(max_workers=8) as pool:
        data=dict(pool.map(load,dict.fromkeys(targets)))
    def jp(table):return data[REGION,table]
    def lookup(d,i,key,default=None):
        seen=set()
        while i in d and i not in seen:
            seen.add(i)
            row=d[i]
            if key in row and row[key]!="":return row[key]
            i=row.get("base")
        return default
    def names(key,i):
        def expand(m):return data["CN","name_code"].get(int(m[1]),{}).get("name",m[0])
        return {r.lower():re.sub(r"\{namecode:(\d+)\}",expand,lookup(data[r,key],i,"name","").strip()) for r in ("JP","CN")}
    retro={}
    changed=set()
    for gid,tree in jp("ship_data_trans").items():
        for column in tree["transform_list"]:
            for _,node in column:
                step=jp("transform_data_template")[node]
                if step["name"] in ("近代化改修","近代化改造","Modernization") or step.get("skin_id")==tree.get("skin_id") and step.get("skin_id"):
                    retro[gid]=node
                for pair in step.get("ship_id",[]):
                    if len(pair)==2:changed.add(pair[1])
    br=jp("ship_data_breakout")|jp("ship_meta_breakout")
    def breakout(i):
        if i not in br:return None
        cur=i
        for n in range(4):
            if cur not in br:return None
            prev=br[cur].get("pre_id")
            if prev==0:return n
            if prev is None:return None
            cur=prev
        return None
    ships={}
    for i,row in jp("ship_data_template").items():
        s=jp("ship_data_statistics").get(i,{})
        g=row["group_type"]
        tp=s.get("type",row["type"])
        ids=names(tables[0],i)
        ships[i]=dict(**ids,star=row["star"],star_max=row["star_max"],group=g,
            type=tp,type_cn=data["CN","ship_data_by_type"].get(tp,{}).get("type_name","").strip(),
            nation=s.get("nationality"),rarity=s.get("rarity"),breakout=breakout(i),
            retrofit=i in changed or (g in retro and ids["jp"].endswith("改")),
            retrofit_node=retro.get(g))
    equips={}
    for i in jp("equip_data_statistics"):
        lv=jp("equip_data_template").get(i,{}).get("level")
        equips[i]=dict(**names(tables[1],i),level=lv-1 if type(lv)==int else None,
            tech=lookup(jp(tables[1]),i,"tech"),rarity=lookup(jp(tables[1]),i,"rarity"))
    skills={i:dict(**names(tables[2],i),max_level=r.get("max_level")) for i,r in jp(tables[2]).items()}
    spweapons={i:dict(**names(tables[3],i),level=r["level"]-1) for i,r in jp(tables[3]).items()}
    result=dict(ships=ships,equips=equips,skills=skills,spweapons=spweapons)
    for k,v in result.items():print(k,len(v),"no JP",sum(not x["jp"] for x in v.values()),"no CN",sum(not x["cn"] for x in v.values()))
    print("meta",ships.get(9701014), "Laffey",ships[101174],"retrofit count",len(retro))
    print("missing breakout", [i for i,r in ships.items() if r["breakout"] is None and not str(i).startswith("900")][:20])
    assert ships[101174]["breakout"]==3 and ships[101174]["retrofit_node"]==1911
    assert equips[5002]["level"]==2 and equips[5002]["jp"]==equips[5000]["jp"]
    tmp=folder/"dict.pending"
    tmp.write_text(json.dumps(result,ensure_ascii=False,separators=(",",":")),encoding="utf-8")
    tmp.replace(folder/"dict.json")

if __name__=="__main__":make()
