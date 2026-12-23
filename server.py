"""Home dashboard: a dark wall/tablet app that shows and controls Home Assistant.

Python standard library only. The Home Assistant token stays on this server; browsers
only talk to this server. Devices are found automatically (lights by area, media
players, bins, Octopus, solar forecast, calendars, AdGuard), so nothing personal is
kept in the code.
"""
import base64, datetime, json, os, re, subprocess, threading, time, urllib.error, urllib.parse, urllib.request
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse

APP_DIR = os.path.dirname(os.path.abspath(__file__))
STATIC = os.path.join(APP_DIR, 'static')
DATA_DIR = os.environ.get('HOMEDASH_DATA', os.path.join(APP_DIR, 'data'))
# Pictures of the house live with the settings, never in the public repo.
HOUSE_DIR = os.path.join(DATA_DIR, 'house')
HOUSE_NAMES = ('night', 'midday', 'peak')
CONF = os.path.join(DATA_DIR, 'config.json')
PORT = int(os.environ.get('HOMEDASH_PORT', '8090'))
try:
    from zoneinfo import ZoneInfo
    TZ = ZoneInfo(os.environ.get('HOMEDASH_TZ', 'Europe/London'))
except Exception:
    TZ = None

def now():
    return datetime.datetime.now(TZ) if TZ else datetime.datetime.now()

os.makedirs(DATA_DIR, exist_ok=True)
LOCK = threading.Lock()
CFG = {'ha_url': 'http://192.168.0.20', 'token': '', 'timetable_url': os.environ.get('HOMEDASH_TIMETABLE', 'http://192.168.0.37/wall')}
if os.path.exists(CONF):
    try:
        with open(CONF) as f:
            CFG.update(json.load(f))
    except (OSError, ValueError):
        pass

def save_conf():
    tmp = CONF + '.tmp'
    with open(tmp, 'w') as f:
        json.dump(CFG, f, indent=1)
    os.chmod(tmp, 0o600)
    os.replace(tmp, CONF)

# ---------------------------------------------------------------- Home Assistant

def ha(method, path, body=None, timeout=10):
    url = CFG['ha_url'].rstrip('/') + path
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers={
        'Authorization': 'Bearer ' + CFG['token'], 'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        raw = r.read()
        ctype = r.headers.get('Content-Type', '')
    return json.loads(raw) if 'json' in ctype else raw.decode()

STATE = {'states': {}, 'areas': {}, 'floors': {}, 'events': {}, 'weather': None, 'ok': False, 'error': 'not connected yet',
         'updated': 0, 'version': 0}

AREA_TPL = ("{% for d in ['light','media_player','scene','switch'] %}{% for s in states[d] %}"
            "{% set e = s.entity_id %}{% set a = area_id(e) %}{% set dv = device_id(e) %}"
            "{% set ls = (labels(e) + (labels(dv) if dv else []) + (labels(a) if a else [])) | map('label_name') | join('|') %}"
            "{{ e }}\t{{ area_name(e) or '' }}\t{{ (floor_name(a) if a else '') or '' }}\t{{ ls }}\n{% endfor %}{% endfor %}"
            # Straight from the floor list: every area on every floor.
            "{% for f in floors() %}{% for a in floor_areas(f) %}#AREA\t{{ area_name(a) }}\t{{ floor_name(f) }}\n{% endfor %}{% endfor %}")
# Echo speakers from the Alexa Devices integration: one line per device, with its media player if it has one.
ALEXA_TPL = ("{% set ns = namespace(d=[]) %}{% for e in integration_entities('alexa_devices') %}"
             "{% set i = device_id(e) %}{% if i and i not in ns.d %}{% set ns.d = ns.d + [i] %}"
             "{% set mp = device_entities(i) | select('match', 'media_player') | list %}"
             "{% set an = device_entities(i) | select('match', 'notify') | select('search', 'announce') | list %}"
             "{% if device_entities(i) | select('match', 'notify') | list %}#ECHO\t{{ i }}\t{{ device_attr(i, 'name_by_user') or device_attr(i, 'name') }}\t{{ device_attr(i, 'model') or '' }}\t{{ mp[0] if mp else '' }}\t{{ area_name(i) or '' }}\t{{ an[0] if an else '' }}\n{% endif %}"
             "{% endif %}{% endfor %}"
             # Alexa Media Player's speakers, which report what is playing with artwork.
             "{% for e in integration_entities('alexa_media') %}{% if e.startswith('media_player.') %}"
             "#AMP\t{{ e }}\t{{ state_attr(e, 'friendly_name') or '' }}\n{% endif %}{% endfor %}"
             "{% for e in integration_entities('alexa_devices') %}{% if e.startswith('media_player.') %}#ADMP\t{{ e }}\n{% endif %}{% endfor %}")

AREA_TPL_SIMPLE = ("{% for d in ['light','media_player','scene','switch'] %}{% for s in states[d] %}"
                   "{{ s.entity_id }}\t{{ area_name(s.entity_id) or '' }}\n{% endfor %}{% endfor %}")
# Words that mean a floor, whether set as a Home Assistant floor or as a label.
FLOOR_WORD = re.compile(r'down|ground|up|first|1st|loft|attic|basement|outbuilding|garden|outside', re.I)

def poll_loop():
    last_area = last_cal = last_wx = last_hist = 0
    while True:
        if not CFG.get('token'):
            STATE.update(ok=False, error='No Home Assistant token yet. Open /setup on this dashboard.')
            time.sleep(3); continue
        t = time.time()
        try:
            states = {s['entity_id']: s for s in ha('GET', '/api/states')}
            with LOCK:
                STATE['states'] = states; STATE['ok'] = True; STATE['error'] = ''; STATE['updated'] = t
                STATE['version'] += 1
            find_dart_base(states)
            try:
                fryer_tick(states)
            except Exception as ex:
                print('fryer: %r' % ex, flush=True)
            if t - last_area > 120:
                try:
                    txt = ha('POST', '/api/template', {'template': AREA_TPL})
                except urllib.error.HTTPError:
                    txt = ha('POST', '/api/template', {'template': AREA_TPL_SIMPLE})
                areas, floors = {}, {}
                for line in str(txt).splitlines():
                    parts = (line + '\t\t\t').split('\t')
                    ent, area, floor, labs = parts[0].strip(), parts[1].strip(), parts[2].strip(), parts[3].strip()
                    if ent == '#AREA':
                        if area and floor:
                            floors[area] = floor
                        continue
                    if not ent:
                        continue
                    areas[ent] = area
                    if not floor:
                        floor = next((l for l in labs.split('|') if l and FLOOR_WORD.search(l)), '')
                    if floor:
                        floors[ent] = floor
                        if area and area not in floors:
                            floors[area] = floor
                with LOCK: STATE['areas'] = areas; STATE['floors'] = floors
                last_area = t
                try:
                    echos, amp = [], {}
                    lines = str(ha('POST', '/api/template', {'template': ALEXA_TPL})).splitlines()
                    for line in lines:
                        p2 = (line + '\t' * 6).split('\t')
                        if p2[0] == '#AMP' and p2[1]:
                            amp[p2[2].strip().lower()] = p2[1].strip()
                    for line in lines:
                        p2 = (line + '\t' * 7).split('\t')
                        if p2[0] != '#ECHO' or not p2[1]:
                            continue
                        name, model = p2[2].strip(), p2[3].strip()
                        # Speakers only: leave out Fire TV sticks and app registrations.
                        if re.search(r'fire ?tv|voice service|app$', model + ' ' + name, re.I):
                            continue
                        echos.append({'id': p2[1].strip(), 'name': re.sub(r"^\w+'s ", '', name), 'model': model,
                                      'media': amp.get(name.lower()) or p2[4].strip(), 'amp': amp.get(name.lower(), ''),
                                      'area': p2[5].strip(), 'announce': p2[6].strip(), 'group': 'group' in model.lower()})
                    echos.sort(key=lambda x: (x['group'], x['name']))
                    # Every other Alexa player (a Fire TV stick, for one) stays off the dashboard.
                    every = set(amp.values()) | {l.split('\t')[1].strip() for l in lines if l.startswith('#ADMP\t')}
                    keep = {x['media'] for x in echos} | {x['amp'] for x in echos}
                    with LOCK: STATE['echos'] = echos; STATE['alexa_skip'] = every - keep
                except Exception as ex:
                    print('alexa devices: %r' % ex, flush=True)
            if t - last_cal > 300:
                start = now().replace(hour=0, minute=0, second=0, microsecond=0)
                end = start + datetime.timedelta(days=35)
                q = '?' + urllib.parse.urlencode({'start': start.isoformat(), 'end': end.isoformat()})
                ev = {}
                for e in states:
                    if e.startswith('calendar.'):
                        try: ev[e] = ha('GET', '/api/calendars/' + e + q)
                        except Exception: ev[e] = []
                with LOCK: STATE['events'] = ev
                last_cal = t
            if t - last_hist > 1800:
                for e, st in states.items():
                    if e.startswith('media_player.') and re.search(r'playstation|ps5|ps4|xbox|nintendo|switch_|steam', (e + ' ' + st['attributes'].get('friendly_name', '')).lower()):
                        try:
                            history_last_game(e, states)
                        except Exception as ex:
                            print('last game lookup failed for %s: %r' % (e, ex), flush=True)
                last_hist = t
            if t - last_wx > 900:
                wx = sorted((e for e in states if e.startswith('weather.')), key=lambda e: e != 'weather.home')
                if wx:
                    out = {'entity': wx[0], 'hourly': [], 'daily': []}
                    for kind, n in (('hourly', 24), ('daily', 7)):
                        try:
                            r = ha('POST', '/api/services/weather/get_forecasts?return_response', {'entity_id': wx[0], 'type': kind})
                            out[kind] = ((r.get('service_response') or {}).get(wx[0], {}).get('forecast', []))[:n]
                        except Exception:
                            pass
                    with LOCK: STATE['weather'] = out
                last_wx = t
        except urllib.error.HTTPError as e:
            STATE.update(ok=False, error='Home Assistant refused the token (HTTP %d). Open /setup to enter a new one.' % e.code if e.code == 401 else 'Home Assistant error %d' % e.code)
        except Exception as e:
            STATE.update(ok=False, error='Cannot reach Home Assistant at %s (%s)' % (CFG['ha_url'], e.__class__.__name__))
        time.sleep(2)

# ---------------------------------------------------------------- building the view

def num(s, default=None):
    try:
        return float(s)
    except (TypeError, ValueError):
        return default

def tidy_name(n):
    return re.sub(r'\s*\([^)]*\)\s*$', '', n or '').strip()

def find(states, pattern):
    for e in sorted(states):
        if re.search(pattern, e):
            return states[e]
    return None

def sensor(states, pattern):
    s = find(states, pattern)
    if not s:
        return None
    return {'entity': s['entity_id'], 'value': num(s['state']), 'raw': s['state'], 'unit': s['attributes'].get('unit_of_measurement', '')}

# Your bins: recycling is grey, rubbish is green.
BIN_COLOURS = [('food', '#7A5233'), ('garden', '#6B4E2E'), ('recycl', '#8E959E'), ('glass', '#4FD1C5'), ('rubbish', '#2F7A47'), ('refuse', '#2F7A47'), ('general', '#2F7A47')]
# Bins that are not tracked (food waste goes out every week anyway; no garden bin).
# Android/Google TV only reports the app's package name: show the app's real name.
APP_NAMES = {
    'com.amazon.amazonvideo.livingroom': 'Prime Video', 'com.netflix.ninja': 'Netflix', 'com.disney.disneyplus': 'Disney+',
    'com.google.android.youtube.tv': 'YouTube', 'com.google.android.youtube.tvkids': 'YouTube Kids', 'bbc.iplayer.android': 'BBC iPlayer',
    'air.ITVMobilePlayer': 'ITVX', 'com.itv.hub': 'ITVX', 'com.channel4.ondemand': 'Channel 4', 'com.spotify.tv.android': 'Spotify',
    'com.plexapp.android': 'Plex', 'com.apple.atve.androidtv.appletv': 'Apple TV', 'com.nowtv.nowtv': 'NOW', 'com.bskyb.nowtv': 'NOW',
    'uk.co.uktv.dave': 'U', 'com.google.android.apps.youtube.music': 'YouTube Music', 'com.amazon.avod.thirdpartyclient': 'Prime Video',
    'com.tcl.tv': 'TV', 'com.tcl.tvinput': 'Live TV', 'com.google.android.tv': 'Live TV',
}
APP_LINKS = {
    'com.netflix.ninja': 'netflix://', 'com.amazon.amazonvideo.livingroom': 'https://app.primevideo.com',
    'com.disney.disneyplus': 'https://www.disneyplus.com', 'com.google.android.youtube.tv': 'https://www.youtube.com',
    'com.spotify.tv.android': 'spotify://', 'com.google.android.apps.youtube.music': 'https://music.youtube.com',
}
LAUNCHERS = ('launcher', 'tvlauncher', 'launcherx', 'settings', 'screensaver', 'backdrop')

def app_label(x):
    x = (x or '').strip()
    if not x or '.' not in x or ' ' in x:
        return x
    if x in APP_NAMES:
        return APP_NAMES[x]
    if any(k in x.lower() for k in LAUNCHERS):
        return 'Home screen'
    parts = [p for p in x.split('.') if p.lower() not in ('com', 'android', 'tv', 'app', 'uk', 'co', 'livingroom', 'ninja', 'mobile', 'player')]
    return (parts[-1] if parts else x.split('.')[-1]).replace('_', ' ').title()

# Calendars not shown on the dashboard.
SKIP_CALS = re.compile(os.environ.get('HOMEDASH_SKIP_CALENDARS', 'kingswood'), re.I)
# Scenes not shown on the dashboard (Harry's room has no nightlight).
SKIP_SCENES = re.compile(os.environ.get('HOMEDASH_SKIP_SCENES', 'nightlight'), re.I)
SKIP_BINS = re.compile(os.environ.get('HOMEDASH_SKIP_BINS', 'food|garden'), re.I)
CAL_COLOURS = ['#5AA9FF', '#FF9F5A', '#4FD18B', '#C792EA', '#F5B841', '#FF8A9A']

def ev_date(v):
    if isinstance(v, dict):
        v = v.get('dateTime') or v.get('date')
    return str(v or '')

ECHO_RECENT_FILE = os.path.join(DATA_DIR, 'echo_recent.json')
try:
    with open(ECHO_RECENT_FILE) as f:
        ECHO_RECENT = [str(x) for x in json.load(f)][:8]
except (OSError, ValueError):
    ECHO_RECENT = []

def echo_remember(text, forget=False):
    """The last 8 things asked for in the Play box, newest first."""
    global ECHO_RECENT
    t = re.sub(r'\s+', ' ', str(text or '')).strip()[:80]
    if not t:
        return
    ECHO_RECENT = [x for x in ECHO_RECENT if x.lower() != t.lower()]
    if not forget:
        ECHO_RECENT = ([t] + ECHO_RECENT)[:8]
    try:
        with open(ECHO_RECENT_FILE + '.tmp', 'w') as f:
            json.dump(ECHO_RECENT, f)
        os.replace(ECHO_RECENT_FILE + '.tmp', ECHO_RECENT_FILE)
    except OSError as ex:
        print('echo recent save: %r' % ex, flush=True)

LAST_FILE = os.path.join(DATA_DIR, 'last_games.json')
try:
    with open(LAST_FILE) as f:
        LAST_GAMES = json.load(f)
except (OSError, ValueError):
    LAST_GAMES = {}

def fetch_picture(pic):
    url = pic if pic.startswith('http') else CFG['ha_url'].rstrip('/') + pic
    req = urllib.request.Request(url, headers={} if pic.startswith('http') else {'Authorization': 'Bearer ' + CFG['token']})
    with urllib.request.urlopen(req, timeout=8) as r:
        data = r.read()
    if len(data) < 500:
        raise ValueError('picture too small')
    return data

def remember_game(m, when=None):
    """Keep the game and its cover. Tries the PlayStation Network cover first, then the console's own picture."""
    rec = {'title': m['title'], 'when': (when or now().isoformat())[:16], 't': time.time(), 'file': '', 'tried': time.time()}
    old = LAST_GAMES.get(m['entity'], {})
    if old.get('title') == m['title']:
        rec['file'] = old.get('file', '')
    if not rec['file']:
        for pic in [x for x in (m.get('cover'), m.get('picture')) if x]:
            try:
                data = fetch_picture(pic)
                name = re.sub(r'[^a-z0-9]+', '_', m['entity'].lower()) + '.jpg'
                os.makedirs(os.path.join(DATA_DIR, 'lastgame'), exist_ok=True)
                with open(os.path.join(DATA_DIR, 'lastgame', name), 'wb') as f:
                    f.write(data)
                rec['file'] = name + '?v=' + str(int(time.time()))
                break
            except Exception as ex:
                print('game picture failed (%s): %r' % (pic[:60], ex), flush=True)
    LAST_GAMES[m['entity']] = rec
    try:
        with open(LAST_FILE + '.tmp', 'w') as f:
            json.dump(LAST_GAMES, f)
        os.replace(LAST_FILE + '.tmp', LAST_FILE)
    except OSError:
        pass

def history_last_game(e, states):
    """Find the last game played: the console's own history, plus the PlayStation Network "Now playing" sensor.
    Home Assistant keeps about 10 days of history."""
    start = (now() - datetime.timedelta(days=10)).isoformat(timespec='seconds')
    sensors = [x for x in states if x.startswith('sensor.') and x.endswith('_now_playing')]
    best = None
    for ent in [e] + sensors:
        # Without end_time Home Assistant returns only the first day after start.
        q = '/api/history/period/' + urllib.parse.quote(start) + '?' + urllib.parse.urlencode({'filter_entity_id': ent, 'end_time': now().isoformat(timespec='seconds')})
        rows = ha('GET', q, timeout=40) or []
        rows = rows[0] if rows and isinstance(rows[0], list) else rows
        print('last game: %s has %d history rows' % (ent, len(rows)), flush=True)
        for r in reversed(rows):
            a = r.get('attributes') or {}
            title = a.get('media_title') if ent == e else r.get('state')
            if title and title not in ('unavailable', 'unknown', '') and r.get('state') not in ('unavailable', 'unknown'):
                when = r.get('last_changed') or r.get('last_updated') or ''
                pic = a.get('entity_picture') or ''
                if ent != e:
                    img = states.get('image.' + ent.split('.', 1)[1], {})
                    pic = img.get('attributes', {}).get('entity_picture', '') or pic
                if not best or when > best[1]:
                    best = (title, when, pic)
                break
    if not best:
        return
    old = LAST_GAMES.get(e)
    if old and old.get('when', '') >= best[1][:16]:
        return
    remember_game({'entity': e, 'title': best[0], 'picture': best[2]}, best[1])

DARTS_FILE = os.path.join(DATA_DIR, 'darts_today.json')
def _darts_blank():
    return {'date': now().date().isoformat(), 'visit': [], 'visits': [], 'last_visit': None, 'n': None}
try:
    with open(DARTS_FILE) as f:
        DARTS = json.load(f)
except (OSError, ValueError):
    DARTS = _darts_blank()

DART_BASE = {'base': None}

def dart_kind(seg):
    """'T' for a treble, 'B' for either bull, 'D' for a double, else 'S'."""
    g = str(seg or '').upper().replace(' ', '')
    if re.match(r'^(BULL|DB|D25|50|BULLSEYE|INNERBULL|25|SB|S25|OUTERBULL)$', g):
        return 'B'
    return g[0] if g[:1] in ('T', 'D') and g[1:].isdigit() else 'S'

def count_dart(seg):
    k = dart_kind(seg); c = DARTS.setdefault('counts', {})
    c[k] = c.get(k, 0) + 1

FRYER = {'baskets': {}, 'sync': False, 'seen': False}
FRY_DONE_WORDS = re.compile(r'end|finish|done|complete|standby|idle|stop|off|pull', re.I)

def parse_ts(v):
    try:
        d = datetime.datetime.fromisoformat(str(v).replace('Z', '+00:00'))
        return d if d.tzinfo else d.replace(tzinfo=datetime.timezone.utc)
    except (TypeError, ValueError):
        return None

def fryer_tick(states):
    """Follow the air fryer's baskets. When one finishes on time, announce it on the kitchen Echo."""
    nowt = datetime.datetime.now(datetime.timezone.utc)
    finished = []
    for e, st in states.items():
        m = re.match(r'^sensor\.(.+)_basket_(\d)_cooking_status$', e)
        if not m:
            continue
        pre, n = 'sensor.' + m.group(1) + '_basket_', m.group(2)
        FRYER['seen'] = True
        g = lambda k: (states.get(pre + n + '_' + k) or {}).get('state')
        status = st.get('state') or ''
        end = parse_ts(g('cooking_end'))
        cooking = bool(end and end > nowt - datetime.timedelta(seconds=5) and not FRY_DONE_WORDS.search(status))
        b = FRYER['baskets'].get(n, {})
        if b.get('cooking') and not cooking and b.get('end'):
            prev_end = parse_ts(b['end'])
            # Finished on time (not stopped early): its end time has come.
            if prev_end and abs((nowt - prev_end).total_seconds()) < 120:
                finished.append(n)
                b['done_at'] = nowt.isoformat()
        FRYER['baskets'][n] = {'n': n, 'status': status, 'cooking': cooking, 'end': end.isoformat() if end else (b.get('end') if not cooking else ''),
                               'set_temp': num(g('cooking_set_temperature'), None), 'temp': num(g('current_temperature'), None),
                               'done_at': b.get('done_at', '')}
        sync = next((v for k, v in states.items() if re.match(r'^binary_sensor\..+_sync_baskets$', k)), None)
        FRYER['sync'] = bool(sync and sync.get('state') == 'on')
    if finished:
        echo = next((x for x in STATE.get('echos', []) if x.get('announce') and not x['group'] and 'kitchen' in (x['area'] or '').lower()), None) \
            or next((x for x in STATE.get('echos', []) if x.get('announce') and not x['group']), None)
        if echo:
            still = [b['n'] for b in FRYER['baskets'].values() if b['cooking']]
            msg = ("Air fryer basket %s is done. Basket %s is still cooking." % (finished[0], still[0])) if still else "The air fryer's done."
            try:
                ha('POST', '/api/services/notify/send_message', {'entity_id': echo['announce'], 'message': msg})
            except Exception as ex:
                print('fryer announce: %r' % ex, flush=True)

def find_dart_base(states):
    last = next((e for e in states if e.startswith('sensor.') and e.endswith('_last_dart')), None)
    DART_BASE['base'] = last[:-len('last_dart')] if last else None

def track_darts(st):
    """st: the board's 'last_dart', 'last_dart_score' and 'darts_in_visit' states, read every half second.
    A dart counts when 'Darts in visit' goes up, or when 'Last dart' changes even if the count was missed
    (the third dart is often followed at once by the board resetting the count)."""
    global DARTS
    last, score_s, visit_s = st
    if DARTS.get('date') != now().date().isoformat():
        DARTS = _darts_blank()
    n = int(num(visit_s.get('state'), 0) or 0)
    seg = last.get('state'); lu = last.get('last_updated') or ''
    ok = seg not in (None, 'unknown', 'unavailable', '')
    fresh = ok and lu and lu != DARTS.get('lu')
    reading = {'seg': seg, 'score': int(num(score_s.get('state'), 0) or 0)}
    prev = DARTS.get('n'); DARTS['n'] = n
    if prev is None:
        DARTS['lu'] = lu; return
    changed = False
    v = DARTS['visit']
    if n > prev:
        for k in range(n - prev):
            newest = k == n - prev - 1
            if newest and fresh:
                v.append(dict(reading)); count_dart(seg); DARTS['lu'] = lu
            else:
                v.append({'seg': '?', 'score': 0})
        changed = True
    elif fresh:
        pend = next((d for d in v if d['seg'] == '?'), None)
        if pend:                                   # the reading arrived just after the count
            pend.update(reading); count_dart(seg)
        elif len(v) < 3 and (v or n < prev):       # a dart the count never showed (often the third)
            v.append(dict(reading)); count_dart(seg)
        DARTS['lu'] = lu; changed = True
    if n < prev or len(v) >= 3:                    # darts taken out, or three thrown: the visit is over
        close_visit(); changed = True
    if changed:
        save_darts()

def darts_loop():
    """Watch the dartboard closely: the main poll (every 2 s) is too slow to see every dart."""
    while True:
        b = DART_BASE['base']
        if b and CFG.get('token'):
            try:
                st = [ha('GET', '/api/states/' + b + x, timeout=3) for x in ('last_dart', 'last_dart_score', 'darts_in_visit')]
                with LOCK:
                    track_darts(st)
            except Exception as ex:
                print('darts watch: %r' % ex, flush=True)
                time.sleep(5)
        time.sleep(0.4)

def close_visit():
    v = DARTS['visit']
    if v:
        tot = sum(d['score'] for d in v)
        DARTS['visits'].append(tot); DARTS['last_visit'] = {'darts': v, 'total': tot}
    DARTS['visit'] = []

def save_darts():
    try:
        with open(DARTS_FILE + '.tmp', 'w') as f:
            json.dump(DARTS, f)
        os.replace(DARTS_FILE + '.tmp', DARTS_FILE)
    except OSError:
        pass

def build():
    with LOCK:
        S = dict(STATE['states']); A = dict(STATE['areas']); FL = dict(STATE.get('floors', {})); EV = dict(STATE['events']); WX = STATE['weather']
        ok, err, upd = STATE['ok'], STATE['error'], STATE['updated']
    today = now().date()

    # Lights, grouped into rooms by area. Light groups (Hue rooms, HA groups) become the room's master switch.
    rooms = {}
    lights = [s for e, s in S.items() if e.startswith('light.')]
    members = set()
    for s in lights:
        m = s['attributes'].get('entity_id')
        if isinstance(m, list) and m:
            members.update(m)
    for s in sorted(lights, key=lambda s: s['attributes'].get('friendly_name', s['entity_id'])):
        e = s['entity_id']; a = s['attributes']; area = A.get(e) or 'Other'
        r = rooms.setdefault(area, {'name': area, 'group': None, 'lights': [], 'scenes': []})
        modes = a.get('supported_color_modes') or []
        item = {'entity': e, 'name': a.get('friendly_name', e), 'on': s['state'] == 'on', 'unavailable': s['state'] == 'unavailable',
                'dim': any(m not in ('onoff',) for m in modes), 'brightness': round((a.get('brightness') or 0) / 2.55)}
        if isinstance(a.get('entity_id'), list) and a.get('entity_id') or a.get('is_hue_group'):
            # A group is a switch for other lights, not a light itself: never count it.
            if not r['group']:
                r['group'] = item
            continue
        r['lights'].append(item)
    for e, s in S.items():
        if e.startswith('scene.') and A.get(e) in rooms and not SKIP_SCENES.search(e + ' ' + s['attributes'].get('friendly_name', '')):
            rooms[A[e]]['scenes'].append({'entity': e, 'name': tidy_name(s['attributes'].get('friendly_name', e)).replace(A[e], '').strip() or 'Scene'})
    for r in rooms.values():
        r['name'] = r['name']
        if r['group']:
            r['group']['name'] = 'Whole room'
        for l in r['lights']:
            if l['name'].lower().startswith(r['name'].lower() + ' '):
                l['name'] = l['name'][len(r['name']) + 1:]
        all_l = r['lights'] + ([r['group']] if r['group'] else [])
        r['on'] = sum(1 for l in r['lights'] if l['on']) or (1 if r['group'] and r['group']['on'] else 0)
        r['count'] = len(r['lights']) or 1
        r['any_on'] = r['on'] > 0
        r['entities'] = [l['entity'] for l in all_l]
    # Floors come from Home Assistant (Settings > Areas: give each area a floor). Downstairs first.
    def floor_rank(f):
        f = (f or '').lower()
        return 0 if re.search(r'down|ground', f) else 1 if re.search(r'up|first|1st', f) else 2 if f else 3
    for r in rooms.values():
        r['floor'] = FL.get(r['name'], '') or next((FL[x] for x in r['entities'] if FL.get(x)), '')
    room_list = sorted(rooms.values(), key=lambda r: (floor_rank(r['floor']), r['floor'], r['name'] == 'Other', r['name']))
    # Same numbers everywhere: the count is the sum of what each room shows.
    lights_on = sum(r['on'] for r in room_list)

    # Media players
    media = []
    skip = STATE.get('alexa_skip', set())
    for e, s in sorted(S.items()):
        if not e.startswith('media_player.') or e in skip:
            continue
        a = s['attributes']
        app = app_label(a.get('app_name') or a.get('app_id') or '')
        title = a.get('media_title') or ''
        if title and '.' in title and ' ' not in title:
            title = app_label(title)
        nm = (e + ' ' + a.get('friendly_name', '')).lower()
        cat = 'game' if re.search(r'playstation|ps5|ps4|xbox|nintendo|switch_|steam', nm) else \
              'video' if ('app_id' in a or re.search(r'\btv\b|_tv|television|chromecast|fire|roku|apple_tv|shield', nm)) else 'music'
        media.append({'entity': e, 'name': a.get('friendly_name', e), 'state': s['state'], 'area': A.get(e, ''), 'remote': 'app_id' in a, 'cat': cat,
                      'title': title, 'artist': a.get('media_artist') or a.get('media_series_title') or '',
                      'volume': round((a.get('volume_level') or 0) * 100) if a.get('volume_level') is not None else None,
                      'muted': bool(a.get('is_volume_muted')), 'source': a.get('source'), 'sources': (a.get('source_list') or [])[:30],
                      'picture': a.get('entity_picture') or '', 'app': app, 'album': a.get('media_album_name') or '',
                      'kind': a.get('media_content_type') or '', 'duration': a.get('media_duration'), 'position': a.get('media_position'),
                      'position_at': a.get('media_position_updated_at'), 'features': a.get('supported_features') or 0})

    # A Google TV shows up twice: Android TV Remote (power, volume, keys) and Google Cast
    # (title and artwork, for apps that share them). Same name = same TV: show one card.
    merged, by_name = [], {}
    for m in media:
        k = m['name'].strip().lower()
        if k not in by_name:
            by_name[k] = m
            merged.append(m)
            continue
        a = by_name[k]
        # The remote (it reports app_id) keeps the controls; Cast only adds what it knows.
        ctl, info = (m, a) if m.get('remote') and not a.get('remote') else (a, m)
        for f in ('title', 'artist', 'album', 'picture', 'duration', 'position', 'position_at', 'kind', 'app'):
            if info.get(f) and not ctl.get(f):
                ctl[f] = info[f]
        if info['state'] in ('playing', 'paused'):
            ctl['state'] = info['state']
        ctl['info_entity'] = info['entity']
        merged[merged.index(a)] = ctl
        by_name[k] = ctl
    media = merged

    # Consoles: remember the last game, so the card has something to show when it's off.
    for m in media:
        if m['cat'] != 'game':
            continue
        last = LAST_GAMES.get(m['entity'])
        cover = next((st['attributes'].get('entity_picture') for e2, st in S.items() if e2.startswith('image.') and e2.endswith('_now_playing') and st['attributes'].get('entity_picture')), '')
        m['cover'] = cover
        if m['state'] in ('playing', 'on', 'paused') and m['title']:
            same = last and last.get('title') == m['title']
            # A new game, or no cover saved yet (try again each minute), or refresh the time every 5 minutes.
            if not same or (not last.get('file') and time.time() - last.get('tried', 0) > 60) or time.time() - last.get('t', 0) > 300:
                remember_game(m)
                last = LAST_GAMES.get(m['entity'])
            # Show the saved cover: it is known to load, unlike the console's live picture link.
            m['now_picture'] = '/lastgame/' + last['file'] if last and last.get('title') == m['title'] and last.get('file') else ''
        if last:
            m['last_title'] = last.get('title'); m['last_when'] = last.get('when')
            m['last_picture'] = '/lastgame/' + last['file'] if last.get('file') else ''

    # Autodarts board (HomeDarts integration). Its sensors are named after the board, e.g. "Kingswood Last dart":
    # find any sensor with "dart" as a word, then take every sensor of that board.
    darts, prefixes = [], set()
    for e, st in S.items():
        if e.split('.')[0] in ('sensor', 'binary_sensor') and re.search(r'\bdarts?\b|autodarts|homedarts', st['attributes'].get('friendly_name', ''), re.I):
            obj = e.split('.', 1)[1]
            m = re.match(r'^(.*?_)(last_dart|darts?_|board|status|game|throw|player|score|checkout|connect)', obj)
            prefixes.add(m.group(1) if m else obj)
    for e, st in sorted(S.items()):
        if e.split('.')[0] in ('sensor', 'binary_sensor') and any(e.split('.', 1)[1].startswith(p) for p in prefixes):
            darts.append({'entity': e, 'name': tidy_name(st['attributes'].get('friendly_name', e)), 'state': st['state'],
                          'unit': st['attributes'].get('unit_of_measurement', '')})

    # Bins: from the waste collection calendar, else its sensors.
    bins = []
    bincal = next((e for e in S if e.startswith('calendar.') and 'waste' in e), None)
    seen = set()
    for ev in sorted(EV.get(bincal, []) if bincal else [], key=lambda v: ev_date(v.get('start'))):
        d = ev_date(ev.get('start'))[:10]; name = ev.get('summary', 'Bin')
        try:
            dd = datetime.date.fromisoformat(d)
        except ValueError:
            continue
        if dd < today or name in seen or SKIP_BINS.search(name):
            continue
        seen.add(name)
        bins.append({'name': name, 'date': d, 'days': (dd - today).days})
    if not bins:
        for e, s in S.items():
            if e.startswith('sensor.waste_collection_schedule_') and not SKIP_BINS.search(e):
                bins.append({'name': tidy_name(s['attributes'].get('friendly_name', e)).replace('Waste Collection Schedule ', ''), 'date': '', 'days': None, 'text': s['state']})
    for b in bins:
        b['colour'] = next((c for k, c in BIN_COLOURS if k in b['name'].lower()), '#9AA4B2')
    bins.sort(key=lambda b: (b['days'] is None, b['days'] or 0))

    # Calendars
    cals = []; i = 0
    for e in sorted(S):
        if not e.startswith('calendar.') or 'octopus' in e or e == bincal:
            continue
        name = tidy_name(S[e]['attributes'].get('friendly_name', e))
        if SKIP_CALS.search(e + ' ' + name):
            continue
        if name.lower().startswith('holidays in'):
            name = 'Bank holidays'
        cals.append({'entity': e, 'name': name, 'colour': CAL_COLOURS[i % len(CAL_COLOURS)]}); i += 1
    agenda = []
    for c in cals:
        for ev in EV.get(c['entity'], []):
            st, en = ev_date(ev.get('start')), ev_date(ev.get('end'))
            agenda.append({'cal': c['name'], 'colour': c['colour'], 'summary': ev.get('summary', ''), 'start': st, 'end': en,
                           'allday': len(st) == 10, 'location': ev.get('location') or ''})
    for b in bins:
        if b.get('date'):
            agenda.append({'cal': 'Bins', 'colour': b['colour'], 'summary': 'Bins: ' + b['name'], 'start': b['date'], 'end': b['date'], 'allday': True, 'location': ''})
    agenda.sort(key=lambda v: (v['start'][:10], not v['allday'], v['start']))
    agenda = [v for v in agenda if v['start'][:10] <= (today + datetime.timedelta(days=13)).isoformat() and (v['end'] or v['start'])[:10] >= today.isoformat()]

    # Energy (Octopus)
    E = 'octopus_energy_electricity_'; G = 'octopus_energy_gas_'
    elec = {k: sensor(S, '^sensor\\.' + E + '.*_' + k + '$') for k in ('current_rate', 'next_rate', 'previous_rate', 'current_standing_charge',
            'current_accumulative_consumption', 'current_accumulative_cost', 'previous_accumulative_consumption', 'previous_accumulative_cost', 'current_demand')}
    gas = {k: sensor(S, '^sensor\\.' + G + '.*_' + k + '$') for k in ('current_rate', 'current_standing_charge', 'current_accumulative_consumption_kwh',
           'current_accumulative_cost', 'previous_accumulative_consumption_kwh', 'previous_accumulative_cost')}
    rates = []
    ev_rates = find(S, '^event\\.' + E + '.*_current_day_rates$')
    if ev_rates:
        for r in ev_rates['attributes'].get('rates', []) or []:
            rates.append({'start': r.get('start'), 'end': r.get('end'), 'value': r.get('value_inc_vat')})
    points = sensor(S, 'octoplus_points$')

    # Solar forecast (Forecast.Solar), one entry per roof.
    roofs = []
    for e, s in sorted(S.items()):
        m = re.match(r'^sensor\.(.+)_estimated_energy_production_today$', e)
        if not m:
            continue
        p = m.group(1)
        name = re.sub(r'\s*Estimated energy production.*$', '', s['attributes'].get('friendly_name', p)).strip() or p
        g = lambda k: num(S.get('sensor.%s_%s' % (p, k), {}).get('state'))
        roofs.append({'name': name, 'today': g('estimated_energy_production_today'), 'remaining': g('estimated_energy_production_remaining_today'),
                      'tomorrow': g('estimated_energy_production_tomorrow'), 'now': g('estimated_power_production_now'),
                      'peak': S.get('sensor.%s_highest_power_peak_time_today' % p, {}).get('state'),
                      'peak_tomorrow': S.get('sensor.%s_highest_power_peak_time_tomorrow' % p, {}).get('state')})
    tot = lambda k: round(sum((r[k] or 0) for r in roofs), 1) if roofs else None
    solar = {'roofs': roofs, 'today': tot('today'), 'tomorrow': tot('tomorrow'), 'remaining': tot('remaining'),
             'now': round(sum((r['now'] or 0) for r in roofs)) if roofs else None}

    # Battery: appears automatically once a Sigenergy integration is added.
    soc = sensor(S, '^sensor\\..*(sigen|battery).*(state_of_charge|_soc)$')
    battery = {'soc': soc} if soc else None

    # Live power for the house picture (kW). Sigenergy names are matched loosely;
    # check them once the integration is added after the install.
    def kw(pattern):
        x = sensor(S, pattern)
        if not x or x['value'] is None:
            return None
        v = x['value'] / 1000.0 if x['unit'] == 'W' else x['value']
        return round(v, 2)
    power = {'solar': kw(r'^sensor\..*sigen.*(pv|photovoltaic).*power$'),
             'home': kw(r'^sensor\..*sigen.*(consumed|load|consumption).*power$'),
             'battery': kw(r'^sensor\..*sigen.*(battery|ess).*(charge_discharge_)?power$'),
             'grid': kw(r'^sensor\..*sigen.*grid.*(active_)?power$')}
    if all(v is None for v in power.values()):
        power = None
    house = [n for n in HOUSE_NAMES if os.path.isfile(os.path.join(HOUSE_DIR, n + '.jpg'))]

    # System
    system = []
    for e, s in sorted(S.items()):
        if e.startswith('switch.') and 'adguard' in e and 'dhcp' not in e and 'query_log' not in e:
            system.append({'entity': e, 'name': s['attributes'].get('friendly_name', e).replace('AdGuard Home ', ''), 'on': s['state'] == 'on'})

    weather = None
    if WX and WX['entity'] in S:
        w = S[WX['entity']]; wa = w['attributes']; sun = S.get('sun.sun', {}).get('attributes', {})
        weather = {'state': w['state'], 'temp': wa.get('temperature'), 'unit': wa.get('temperature_unit', '°C'),
                   'feels': wa.get('apparent_temperature'), 'wind': wa.get('wind_speed'), 'gust': wa.get('wind_gust_speed'),
                   'bearing': wa.get('wind_bearing'), 'humidity': wa.get('humidity'), 'pressure': wa.get('pressure'),
                   'uv': wa.get('uv_index'), 'dew': wa.get('dew_point'), 'cloud': wa.get('cloud_coverage'),
                   'wind_unit': wa.get('wind_speed_unit', 'km/h'), 'sunrise': sun.get('next_rising'), 'sunset': sun.get('next_setting'),
                   'sun_up': S.get('sun.sun', {}).get('state') == 'above_horizon',
                   'hourly': WX.get('hourly', []), 'daily': WX.get('daily', [])}

    return {'ok': ok, 'error': err, 'updated': upd, 'now': now().isoformat(timespec='seconds'), 'rooms': room_list, 'lights_on': lights_on,
            'media': media, 'bins': bins, 'calendars': cals, 'agenda': agenda, 'elec': elec, 'gas': gas, 'rates': rates, 'points': points,
            'solar': solar, 'battery': battery, 'system': system, 'weather': weather, 'power': power, 'house': house, 'darts': darts, 'timetable': CFG.get('timetable_url') or '',
            'echo_recent': ECHO_RECENT,
            'fryer': {'baskets': sorted(FRYER['baskets'].values(), key=lambda b: b['n']), 'sync': FRYER['sync']} if FRYER['seen'] else None,
            'echos': [dict(x, **echo_state(S.get(x['media']))) for x in STATE.get('echos', [])],
            'dart_day': {'visit': DARTS.get('visit', []), 'last': DARTS.get('last_visit'), 'visits': len(DARTS.get('visits', [])),
                         'best': max(DARTS.get('visits') or [0]), 'counts': DARTS.get('counts', {}), 'avg': round(sum(DARTS['visits']) / len(DARTS['visits']), 1) if DARTS.get('visits') else None,
                         'tons': sum(1 for v in DARTS.get('visits', []) if v >= 100), 'max': sum(1 for v in DARTS.get('visits', []) if v == 180)} if darts else None}

def echo_state(st):
    if not st:
        return {'state': '', 'title': '', 'artist': '', 'picture': ''}
    a = st.get('attributes', {})
    return {'state': st.get('state', ''), 'title': a.get('media_title') or '', 'artist': a.get('media_artist') or '',
            'picture': a.get('entity_picture') or '', 'volume': round(a['volume_level'] * 100) if a.get('volume_level') is not None else None,
            'muted': bool(a.get('is_volume_muted')), 'source_app': a.get('source') or a.get('media_content_provider') or ''}

# ---------------------------------------------------------------- actions

def do_action(b):
    e = str(b.get('entity', '')); act = b.get('action'); S = STATE['states']
    def call(domain, service, data):
        return ha('POST', '/api/services/%s/%s' % (domain, service), data)
    if act == 'echo_forget':
        echo_remember(b.get('text'), forget=True)
        return {'ok': True}
    if act == 'alexa':
        # Ask an Echo something, as if said out loud ("play my liked songs on Spotify", "pause", "volume 4").
        dev = str(b.get('device', '')); cmd = str(b.get('command', '')).strip()[:200]
        if not cmd or dev not in [x['id'] for x in STATE.get('echos', [])]:
            raise ValueError('unknown Echo')
        if b.get('remember'):
            echo_remember(b['remember'])
        return call('alexa_devices', 'send_text_command', {'device_id': dev, 'text_command': cmd})
    if act == 'all_lights_off':
        return call('light', 'turn_off', {'entity_id': 'all'})
    if act == 'room':
        ents = [x for x in b.get('entities', []) if str(x).startswith('light.') and x in S]
        return call('light', 'turn_on' if b.get('on') else 'turn_off', {'entity_id': ents})
    if act == 'room_brightness':
        ents = [x for x in b.get('entities', []) if str(x).startswith('light.') and x in S]
        v = max(0, min(100, int(b.get('value', 0))))
        if not ents:
            raise ValueError('no lights')
        return call('light', 'turn_off', {'entity_id': ents}) if v == 0 else call('light', 'turn_on', {'entity_id': ents, 'brightness_pct': v})
    if e not in S:
        raise ValueError('unknown device')
    d = e.split('.')[0]
    if d == 'light':
        if act == 'toggle': return call('light', 'toggle', {'entity_id': e})
        if act == 'brightness':
            v = max(0, min(100, int(b.get('value', 0))))
            return call('light', 'turn_off', {'entity_id': e}) if v == 0 else call('light', 'turn_on', {'entity_id': e, 'brightness_pct': v})
    if d == 'scene' and act == 'on':
        return call('scene', 'turn_on', {'entity_id': e})
    if d == 'media_player':
        simple = {'toggle': 'toggle', 'play_pause': 'media_play_pause', 'next': 'media_next_track', 'previous': 'media_previous_track',
                  'volume_up': 'volume_up', 'volume_down': 'volume_down'}
        if act in simple: return call('media_player', simple[act], {'entity_id': e})
        if act == 'mute': return call('media_player', 'volume_mute', {'entity_id': e, 'is_volume_muted': bool(b.get('value'))})
        if act == 'volume': return call('media_player', 'volume_set', {'entity_id': e, 'volume_level': max(0, min(100, int(b.get('value', 0)))) / 100})
        if act == 'source': return call('media_player', 'select_source', {'entity_id': e, 'source': str(b.get('value', ''))})
        if act == 'launch':
            app = str(b.get('value', ''))
            if app not in APP_NAMES or 'app_id' not in S[e]['attributes']:
                raise ValueError('not allowed')
            # Open apps by their web link: launching by package name sent the TV to the Play Store page instead.
            link = APP_LINKS.get(app)
            if link:
                return call('media_player', 'play_media', {'entity_id': e, 'media_content_type': 'url', 'media_content_id': link})
            return call('media_player', 'play_media', {'entity_id': e, 'media_content_type': 'app', 'media_content_id': app})
    if d == 'switch' and 'adguard' in e and 'dhcp' not in e and act == 'toggle':
        return call('switch', 'toggle', {'entity_id': e})
    raise ValueError('not allowed')

# ---------------------------------------------------------------- web

MIME = {'.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
        '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json'}

SETUP = '''<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Dashboard setup</title>
<body style="background:#07090C;color:#E6EAF0;font:16px system-ui;max-width:560px;margin:40px auto;padding:0 20px">
<h1 style="font-weight:600">Connect to Home Assistant</h1>
<p style="color:#8D97A5">In Home Assistant open your <b>profile</b> (bottom left) &rarr; <b>Security</b> &rarr; <b>Long-lived access tokens</b> &rarr; <b>Create token</b>. Call it <i>Dashboard</i>, copy it, and paste it here.</p>
<form method="post" action="/setup">
<label>Home Assistant address<br><input name="ha_url" value="%s" style="width:100%%;padding:12px;margin:6px 0 16px;border-radius:10px;border:1px solid #2C333C;background:#12161C;color:#E6EAF0"></label>
<label>Token<br><textarea name="token" rows="5" style="width:100%%;padding:12px;margin:6px 0 16px;border-radius:10px;border:1px solid #2C333C;background:#12161C;color:#E6EAF0"></textarea></label>
<button style="padding:14px 22px;border-radius:12px;border:0;background:#4FD18B;color:#07090C;font-weight:600">Save and connect</button></form>%s</body>'''

HOUSE_PAGE = '''<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>House pictures</title>
<body style="background:#07090C;color:#E6EAF0;font:16px system-ui;max-width:560px;margin:40px auto;padding:0 20px">
<h1 style="font-weight:600">House pictures</h1>
<p style="color:#8D97A5">Pick each picture from your phone. They stay on this dashboard only.</p>
%s
<p><a href="/" style="color:#4FD18B">Back to the dashboard</a></p>
<script>
document.querySelectorAll('input[type=file]').forEach(function (inp) {
  inp.onchange = function () {
    var f = inp.files[0], out = document.getElementById('m-' + inp.name); if (!f) return;
    out.textContent = 'Uploading...';
    var r = new FileReader();
    r.onload = function () {
      fetch('/api/house', {method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({name: inp.name, data: r.result.split(',')[1]})})
        .then(function (x) { return x.json(); })
        .then(function (j) { out.textContent = j.ok ? 'Saved' : (j.error || 'Failed'); if (j.ok) location.reload(); })
        .catch(function () { out.textContent = 'Failed'; });
    };
    r.readAsDataURL(f);
  };
});
</script></body>'''
HOUSE_LABELS = {'night': 'Night (dark windows)', 'midday': 'Daytime', 'peak': 'Evening (lit windows)'}

def house_page():
    rows = ''
    for n in HOUSE_NAMES:
        have = os.path.isfile(os.path.join(HOUSE_DIR, n + '.jpg'))
        rows += ('<div style="margin:18px 0;padding:16px;border:1px solid #2C333C;border-radius:14px">'
                 '<b>%s</b> <span id="m-%s" style="color:%s">%s</span><br>%s'
                 '<input type="file" accept="image/*" name="%s" style="margin-top:10px"></div>') % (
            HOUSE_LABELS[n], n, '#4FD18B' if have else '#8D97A5', 'Saved' if have else 'Not added yet',
            '<img src="/house/%s.jpg?t=%d" style="width:100%%;border-radius:10px;margin-top:10px">' % (n, int(time.time())) if have else '', n)
    return HOUSE_PAGE % rows

class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def send(self, code, body, ctype='application/json', extra=None):
        if isinstance(body, (dict, list)):
            body = json.dumps(body).encode()
        elif isinstance(body, str):
            body = body.encode()
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        if 'Cache-Control' not in (extra or {}):
            self.send_header('Cache-Control', 'no-store')
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        p = urlparse(self.path).path
        if p in ('/', '/index.html'):
            if not CFG.get('token'):
                return self.send(302, '', extra={'Location': '/setup'})
            return self.static('index.html')
        if p == '/setup':
            if CFG.get('token'):
                return self.send(200, SETUP % (CFG['ha_url'], '<p style="color:#F5B841">A token is already saved. Saving a new one replaces it.</p>'), MIME['.html'])
            return self.send(200, SETUP % (CFG['ha_url'], ''), MIME['.html'])
        m = re.match(r'^/lastgame/([a-z0-9_]+\.jpg)$', p)
        if m:
            path = os.path.join(DATA_DIR, 'lastgame', m.group(1))
            if not os.path.isfile(path):
                return self.send(404, {'error': 'no picture'})
            with open(path, 'rb') as f:
                return self.send(200, f.read(), 'image/jpeg', {'Cache-Control': 'max-age=86400'})
        m = re.match(r'^/static/wx/([a-z-]+)\.svg$', p)
        if m:
            path = os.path.join(STATIC, 'wx', m.group(1) + '.svg')
            if not os.path.isfile(path):
                return self.send(404, {'error': 'not found'})
            with open(path, 'rb') as f:
                return self.send(200, f.read(), MIME['.svg'], {'Cache-Control': 'max-age=604800'})
        if p.startswith('/static/'):
            return self.static(os.path.basename(p))
        if p == '/house':
            return self.send(200, house_page(), MIME['.html'])
        m = re.match(r'^/house/(night|midday|peak)\.jpg$', p)
        if m:
            path = os.path.join(HOUSE_DIR, m.group(1) + '.jpg')
            if not os.path.isfile(path):
                return self.send(404, {'error': 'no picture'})
            with open(path, 'rb') as f:
                return self.send(200, f.read(), 'image/jpeg', {'Cache-Control': 'max-age=86400'})
        if p == '/api/view':
            return self.send(200, build())
        if p == '/health':
            return self.send(200, {'ok': True, 'ha': STATE['ok']})
        if p == '/api/version':
            info = {}
            try:
                with open(os.path.join(APP_DIR, 'VERSION')) as f:
                    info = dict(l.strip().split('=', 1) for l in f if '=' in l)
            except OSError:
                pass
            return self.send(200, info)
        if p.startswith('/media/'):
            # Album art and TV pictures come from Home Assistant; fetch them with the token.
            q = self.path[len('/media'):]
            if not q.startswith('/api/'):
                return self.send(404, {'error': 'not found'})
            try:
                req = urllib.request.Request(CFG['ha_url'].rstrip('/') + q, headers={'Authorization': 'Bearer ' + CFG['token']})
                with urllib.request.urlopen(req, timeout=8) as r:
                    return self.send(200, r.read(), r.headers.get('Content-Type', 'image/jpeg'))
            except Exception:
                return self.send(404, {'error': 'no picture'})
        self.send(404, {'error': 'not found'})

    def static(self, name):
        path = os.path.join(STATIC, name)
        if not os.path.isfile(path):
            return self.send(404, {'error': 'not found'})
        with open(path, 'rb') as f:
            self.send(200, f.read(), MIME.get(os.path.splitext(name)[1], 'application/octet-stream'))

    def do_POST(self):
        p = urlparse(self.path).path
        n = int(self.headers.get('Content-Length') or 0)
        raw = self.rfile.read(n) if n else b''
        if p == '/setup':
            f = urllib.parse.parse_qs(raw.decode())
            tok = (f.get('token') or [''])[0].strip(); url = (f.get('ha_url') or [CFG['ha_url']])[0].strip()
            if not tok:
                return self.send(400, SETUP % (url, '<p style="color:#FF8A65">Paste the token first.</p>'), MIME['.html'])
            CFG['token'] = tok; CFG['ha_url'] = url.rstrip('/') or CFG['ha_url']; save_conf()
            return self.send(302, '', extra={'Location': '/'})
        try:
            b = json.loads(raw or b'{}')
        except ValueError:
            return self.send(400, {'error': 'bad request'})
        if p == '/api/house':
            name = b.get('name')
            if name not in HOUSE_NAMES:
                return self.send(400, {'error': 'Unknown picture'})
            try:
                data = base64.b64decode(b.get('data') or '', validate=True)
            except (ValueError, TypeError):
                return self.send(400, {'error': 'Could not read that picture'})
            if not data.startswith(b'\xff\xd8') or len(data) > 5 * 1024 * 1024:
                return self.send(400, {'error': 'Please pick a JPEG picture under 5 MB'})
            os.makedirs(HOUSE_DIR, exist_ok=True)
            tmp = os.path.join(HOUSE_DIR, name + '.tmp')
            with open(tmp, 'wb') as f:
                f.write(data)
            os.replace(tmp, os.path.join(HOUSE_DIR, name + '.jpg'))
            return self.send(200, {'ok': True})
        if p == '/api/do':
            try:
                do_action(b)
                return self.send(200, {'ok': True})
            except ValueError as e:
                return self.send(400, {'error': str(e)})
            except Exception as e:
                return self.send(502, {'error': 'Home Assistant did not accept that (%s)' % e.__class__.__name__})
        if p == '/api/admin/update':
            subprocess.Popen(['systemctl', 'start', '--no-block', 'homedash-update.service'])
            return self.send(200, {'ok': True, 'started': True})
        self.send(404, {'error': 'not found'})

if __name__ == '__main__':
    threading.Thread(target=poll_loop, daemon=True).start()
    threading.Thread(target=darts_loop, daemon=True).start()
    print('Home dashboard on port %d, data in %s' % (PORT, DATA_DIR), flush=True)
    ThreadingHTTPServer(('0.0.0.0', PORT), H).serve_forever()
