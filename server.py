"""Harbor runs only on this computer. No cloud accounts or remote actions."""
import os, sys, pathlib, json, time, subprocess, threading, secrets, webbrowser
import re, functools, html
from urllib.parse import quote
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit
from urllib.request import urlopen
from mimetypes import guess_type

import profiles
import pilot_bridge
ROOT=pathlib.Path(__file__).resolve().parent
STATIC=ROOT/'static'
ACCOUNT=ROOT/'account'
PORT=int(os.environ.get('HARBOR_PORT','18762'))
HOST='127.0.0.1:'+str(PORT)
URL='http://'+HOST
TOKEN=secrets.token_urlsafe(32)
state={'kind':'','running':False,'message':'','ok':True,'since':0}
mutex=threading.Lock()
flags=getattr(subprocess,'CREATE_NO_WINDOW',0)
files={'/api/catalog':ROOT/'data/catalog.json',**{'/api/'+k:ACCOUNT/(k+'.json') for k in ['dock','warehouse','extra']}}
files['/api/items']=ROOT/'data/items.json'
files['/api/skills']=ROOT/'data/skills_en.json'
files['/api/sources']=ROOT/'data/sources.json'
files['/api/research']=ACCOUNT/'research.json'
for name in ('combat','fuel','economy','gear_lab','cats','construction','banners','event_rules','campaign'):
    files['/api/'+name]=ROOT/'data'/(name+'.json')
VERSION='3.3.0'
last_request=time.monotonic()
@functools.lru_cache(maxsize=128)
def acquisition(category,key,mtime,region='JP'):
    catalog = profiles.data_dir(region) / 'catalog.json'
    item=json.loads(catalog.read_text(encoding='utf8'))[category][key]
    title=item.get('wiki_title')
    if not title:return {}
    with urlopen('https://wiki.biligame.com/blhx/'+quote(title,safe='')+'?action=raw',timeout=8) as resp:
        text=resp.read(300000).decode('utf8')
    result={}
    for field,raw in re.findall(r'^\|[ \t]*(整装获取|其他设计图获取方式|所属科技箱|设计图掉落|获取方式|获得方式|获得途径|获取途径)[ \t]*=[ \t]*([^\r\n]*)',text,re.M):
        s=re.sub(r'\[\[([^|\]]+)\|([^\]]+)\]\]',r'\2',raw)
        s=re.sub(r'\{\{[^{}|]+\|([^{}]+)\}\}',r'\1',s)
        s=re.sub(r'<[^>]+>',' ',s)
        s=re.sub(r"[\[\]{}']",'',s).strip()
        if s and s not in ('无','-','无。'):result[field]=html.unescape(s[:320])
    return result
def run_task(kind, target=None, region='JP'):
    def progress(msg,*args):
        state.update(message=str(msg)[:220])
    try:
        if kind=='sync':
            from sync import sync
            result = sync(progress, target)
            if isinstance(result, dict):
                state.update(profile=result['profile'], region=result['region'])
        elif kind=='enemies':
            from enemy_cache import refresh
            refresh(region, target, progress)
        elif kind in ('events','ships','equipment'):
            from update_static import run
            run(progress, scope=kind, region=region)
        elif kind in ('update','banners'):
            from update_static import run
            run(progress, banners_only=kind=='banners', region=region)
        state.update(ok=True,message='')
    except Exception as exc:
        state.update(ok=False,message=(str(exc) or type(exc).__name__)[:220])
    finally:
        state.update(running=False)
class API(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def reply(self,obj,status=200,typ='application/json'):
        b=obj if isinstance(obj,bytes) else json.dumps(obj,ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type',typ+('; charset=utf-8' if typ.startswith('text/') else ''))
        self.send_header('Content-Length',str(len(b)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Cross-Origin-Resource-Policy','same-origin')
        self.send_header('Content-Security-Policy',"default-src 'self'; img-src 'self' https: data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'")
        self.end_headers()
        try:self.wfile.write(b)
        except (BrokenPipeError,ConnectionResetError):pass
    def do_GET(self):
        global last_request
        if self.headers.get('Host')!=HOST or self.headers.get('Sec-Fetch-Site')=='cross-site':return self.reply({},403)
        p=urlsplit(self.path).path
        last_request=time.monotonic()
        if p=='/api/health':return self.reply({'app':'Harbor.JP','version':VERSION})
        if p=='/api/status':return self.reply(state.copy())
        if p.startswith('/api/'):
            try:
                key, region, account = profiles.context(self.headers.get('X-Harbor-Profile'))
                public = profiles.data_dir(region)
            except (ValueError, OSError):
                return self.reply({},404)
        if p=='/api/session':
            catalog = public / 'catalog.json'
            date = time.strftime('%Y-%m-%d %H:%M',time.localtime(catalog.stat().st_mtime)) if catalog.is_file() else None
            return self.reply(dict(token=TOKEN, state=state.copy(), version=VERSION, hasSnapshot=bool(account),
                                   catalogDate=date, profile=key, region=region, profiles=profiles.list_profiles(),
                                   regions={r: profiles.region_ready(r) for r in profiles.REGIONS}))
        if p in ('/api/updates','/api/update_check'):
            if self.headers.get('X-Harbor')!=TOKEN:return self.reply({},403)
            if p=='/api/update_check' and os.getenv('HARBOR_TEST'):return self.reply({},403)
            from update_static import info, check
            try:return self.reply(check(region) if p=='/api/update_check' else info(region))
            except (OSError, ValueError, KeyError, IndexError, TypeError):return self.reply({},502)
        if p=='/api/pilot':
            if self.headers.get('X-Harbor')!=TOKEN:return self.reply({},403)
            try:return self.reply(pilot_bridge.snapshot(region))
            except (ValueError,OSError):return self.reply({},503)
        if p=='/api/instances':
            if self.headers.get('X-Harbor')!=TOKEN:return self.reply({},403)
            if state['running']:return self.reply({},409)
            try:
                from sync import discover
                return self.reply(discover())
            except Exception:
                return self.reply({'instances':[], 'selected':None, 'error':'query_failed'})
        if match:=re.fullmatch(r'/api/how/(equips|spweapons)/(\d{1,10})',p):
            if self.headers.get('X-Harbor')!=TOKEN:return self.reply({},403)
            try:return self.reply(acquisition(*match.groups(),(public / 'catalog.json').stat().st_mtime,region))
            except Exception:return self.reply({},502)
        if match:=re.fullmatch(r'/api/enemies/([1-9][0-9]{2,4})',p):
            if self.headers.get('X-Harbor')!=TOKEN:return self.reply({},403)
            from enemy_cache import read_stage
            try:return self.reply(read_stage(region,int(match[1])))
            except (OSError,TypeError,KeyError,ValueError):return self.reply({})
        if p in files:
            name = files[p].name
            folder = public
            if files[p].parent == ACCOUNT:
                if not account:
                    return self.reply({},404)
                folder = account
            elif p == '/api/economy':
                folder = profiles.data_dir('JP')
            f = folder / name
            return self.reply(f.read_bytes()) if f.is_file() and f.resolve() == f else self.reply({},404)
        name=p[1:] or 'index.html'
        if name in ('index.html','icons.js','engine.js','ui.js','strings.js','style.css','logo.svg','lucide-license.txt','sources.html',
                    'port.js','port.css','research.js','research.css','harbor-day.png','harbor-night.png',
                    'art_viewer.js','art_viewer.css',
                    'combat.js','damage.js','damage.css','fuel.js','planner.js','planner.css',
                    'contribution.js','battle_view.js','battle_view.css','squad.js',
                    'campaign_run.js','campaign_run_view.js','campaign_run.css','incoming.js',
                    'pressure.js','pressure.css','heals.js',
                    'farming.js','farming.css','construction.js','construction.css','gear_lab.js','gear_lab.css','cats.js','cats.css','siren.js','siren.css',
                    'factions.js','dorm.js','dorm_view.js','dorm.css','sync_guide.js','sync_guide.css',
                    'event_teams.js','event_teams.css','crossfleet.js','crossfleet.css','fleet_prefs.js','fleet_prefs.css',
                    'campaign.js','campaign.css','campaign_view.js','campaign_view.css',
                    'fleet_mode.js','fleet_mode.css','dock_plus.js','dock_plus.css','research_plan.js','research_plan.css','updates.js','updates.css',
                    'pilot.js','pilot_export.js','pilot.css','tactics.js','tactics.css','cat_guide.js','sortie.js','sortie.css','profiles.js','profiles.css','instances.js','banners.js','banners.css','theory.js','theory_view.js','theory.css'):
            file=STATIC/name
            if file.is_file():return self.reply(file.read_bytes(),200,{'js':'text/javascript','css':'text/css','svg':'image/svg+xml'}.get(file.suffix[1:],guess_type(name)[0] or 'text/plain'))
        return self.reply({},404)
    def do_POST(self):
        if self.headers.get('Host')!=HOST or self.headers.get('Origin')!=URL or self.headers.get('X-Harbor')!=TOKEN:return self.reply({},403)
        if os.getenv('HARBOR_TEST'):return self.reply({},403)
        if self.path=='/api/trials':
            return self.trials()
        enemy=re.fullmatch(r'/api/enemies/([1-9][0-9]{2,4})',self.path)
        if not enemy and self.path not in ('/api/sync','/api/update','/api/banners','/api/events','/api/ships','/api/equipment','/api/profiles','/api/pilot'):return self.reply({},404)
        try:
            _, region, _ = profiles.context(self.headers.get('X-Harbor-Profile'))
        except (OSError, ValueError):
            return self.reply({},404)
        target=int(enemy[1]) if enemy else self.headers.get('X-Harbor-Instance')
        if self.path=='/api/sync' and not re.fullmatch('[0-9a-f]{32}',target or ''):
            return self.reply({},400)
        if self.path == '/api/pilot':
            return self.update_pilot(region)
        if self.path == '/api/profiles':
            return self.rename_profile()
        with mutex:
            if state['running']:return self.reply(state.copy(),409)
            kind='enemies' if enemy else self.path.split('/')[-1]
            state.update(kind=kind,profile=None,region=region,running=True,ok=None,message='',since=int(time.time()))
            threading.Thread(target=run_task,args=(kind,target,region),daemon=False).start()
        self.reply(state.copy())

    def trials(self):
        import trials
        try:
            size=int(self.headers.get('Content-Length','0'))
            if not 0 < size <= trials.LIMIT or self.headers.get_content_type()!='application/json':
                return self.reply({},400)
            return self.reply(trials.simulate(self.rfile.read(size)))
        except (OSError,ValueError,RuntimeError,subprocess.TimeoutExpired):
            return self.reply({'error':'engine'},503)

    def update_pilot(self,region):
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if not 0 < size <= 16384 or self.headers.get_content_type() != 'application/json':
                return self.reply({},400)
            payload = json.loads(self.rfile.read(size).decode('utf8'))
            with mutex:
                if state['running']:
                    return self.reply({},409)
                result = pilot_bridge.apply(region,payload)
            return self.reply(result)
        except (ValueError,RecursionError):
            return self.reply({},400)
        except RuntimeError:
            return self.reply({},409)
        except OSError:
            return self.reply({},503)

    def rename_profile(self):
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if not 0 < size <= 1024:
                return self.reply({},400)
            payload = json.loads(self.rfile.read(size).decode('utf8'))
            if not isinstance(payload, dict) or set(payload) != {'id','name'}:
                return self.reply({},400)
            with mutex:
                if state['running']:
                    return self.reply(state.copy(),409)
                profiles.rename(payload['id'], payload['name'])
                return self.reply({'profiles': profiles.list_profiles()})
        except (OSError, ValueError):
            return self.reply({},400)


def window():
    for key,app in [('PROGRAMFILES','Google/Chrome/Application/chrome.exe'),('PROGRAMFILES(X86)','Microsoft/Edge/Application/msedge.exe')]:
        exe=pathlib.Path(os.getenv(key,''))/app
        if exe.is_file():
            subprocess.Popen([str(exe),'--app='+URL+'/','--window-size=1480,960'],creationflags=flags)
            return
    webbrowser.open(URL+'/')
class HarborServer(ThreadingHTTPServer):
    # A cold start requests the JS, CSS and snapshot endpoints in a burst.
    request_queue_size = 64


def main(show=True):
    try: server=HarborServer(('127.0.0.1',PORT),API)
    except OSError:
        if json.load(urlopen(URL+'/api/health',timeout=2)).get('app')!='Harbor.JP':raise
        if show:window()
        return
    if show:threading.Timer(.4,window).start()
    server.timeout=3
    try:
        while state['running'] or time.monotonic()-last_request<600:
            server.handle_request()
    finally:
        server.server_close()
if __name__=='__main__': main('--serve' not in sys.argv)
