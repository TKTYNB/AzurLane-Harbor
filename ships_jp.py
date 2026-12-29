"""Read only documented ship-list records from a local, uncompressed downstream sample.
Field reference https://github.com/AzurLaneTools/AzurLaneLuaScripts/tree/main/JP/net/protocol
SC_12001.shiplist (p12_pb.lua) and SHIPINFO (common_pb.lua). Offline, no network.
"""
import collections, json, pathlib, re, sys

def uint(data,pos):
    value=0
    for bits in range(0,35,7):
        x=data[pos]
        pos+=1
        value|=(x&127)<<bits
        if x<128:
            if value>0xffffffff: raise ValueError
            return value,pos
    raise ValueError

def field(data,pos):
    tag,pos=uint(data,pos)
    k=tag>>3
    if k==0: raise ValueError
    x,pos=uint(data,pos)
    if tag&7==0: return k,x,pos
    if tag&7!=2 or x>len(data)-pos: raise ValueError
    return k,data[pos:pos+x],pos+x

def message(data):
    pos=0
    out=collections.defaultdict(list)
    while pos<len(data):
        k,v,pos=field(data,pos)
        out[k].append(v)
    return out

def scalar(m,k,default=None):
    if k not in m: return default
    if len(m[k])!=1 or type(m[k][0])!=int: raise ValueError
    return m[k][0]

def unpack_ship(raw):
    m=message(raw)
    row={key:scalar(m,index) for index,key in {
        1:'id',2:'template_id',3:'level',4:'exp',6:'energy',7:'state',8:'is_locked',
        11:'intimacy',12:'proficiency',15:'skin_id',16:'propose',19:'max_level',
        21:'activity_npc'}.items()}
    def nested(k,keys):
        rows=[]
        for v in m.get(k,[]):
            sub=message(v)
            rows.append({key:scalar(sub,j) for j,key in enumerate(keys,1)})
        return rows
    row['equip']=nested(5,['id','skin_id'])
    row['transform']=nested(9,['id','level'])
    row['skills']=nested(10,['id','level','exp'])
    row['strength']=nested(13,['id','exp'])
    row['meta_repair_ids']=[v for v in m.get(22,[]) if type(v) is int]
    row['spweapon']=nested(23,['id','template_id','attr_1','attr_2','attr_temp_1','attr_temp_2','effect','pt'])
    if not (row['id'] and row['template_id'] and row['level'] and 1<=row['level']<=150
            and row['exp'] is not None and row['intimacy'] is not None and row['energy'] is not None
            and row['is_locked'] in (0,1) and len(row['equip'])==5): raise ValueError
    return row
