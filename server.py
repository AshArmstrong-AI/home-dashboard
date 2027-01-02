"""Home dashboard: a dark wall/tablet app that shows and controls Home Assistant.

Python standard library only. The Home Assistant token stays on this server; browsers
only talk to this server. Devices are found automatically (lights by area, media
players, bins, Octopus, solar forecast, calendars, AdGuard), so nothing personal is
kept in the code.
"""
import base64, datetime, email.utils, gzip, hashlib, json, math, os, re, secrets, shutil, socket, ssl, struct, subprocess, threading, time, urllib.error, urllib.parse, urllib.request
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse

APP_DIR = os.path.dirname(os.path.abspath(__file__))
STATIC = os.path.join(APP_DIR, 'static')
DATA_DIR = os.environ.get('HOMEDASH_DATA', os.path.join(APP_DIR, 'data'))
# Pictures of the house live with the settings, never in the public repo.
HOUSE_DIR = os.path.join(DATA_DIR, 'house')
HOUSE_NAMES = ('night', 'midday', 'peak')
# So do the pictures a camera takes when it sees movement.
PICS_DIR = os.path.join(DATA_DIR, 'camera_pics')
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

NIGHT = {'on': True, 'from': '22:00', 'to': '06:00', 'usual': 160}  # the wall screen's overnight clock
# usual: what the house normally uses at night, in watts, for the bedtime check. 0 works it out from the last two weeks.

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

AREA_TPL = ("{% for d in ['light','media_player','scene','switch','climate','humidifier','fan','vacuum','sensor'] %}"
            # Of the sensors, only the air fryer's (it has nothing else to go by) and those for a room's temperature and humidity.
            "{% for s in (states[d] if d != 'sensor' else (states.sensor | selectattr('entity_id', 'search', 'air_?fryer') | list) + "
            "(states.sensor | rejectattr('entity_id', 'search', 'air_?fryer') | selectattr('attributes.device_class', 'defined') | selectattr('attributes.device_class', 'in', ['temperature', 'humidity']) | list)) %}"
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
             "{% for e in integration_entities('alexa_devices') %}{% if e.startswith('media_player.') %}#ADMP\t{{ e }}\n{% endif %}{% endfor %}"
             # Lights hidden behind a group ("Hide members"), so the group is shown as one light.
             "{% for d in ['light', 'switch'] %}{% for s in states[d] if is_hidden_entity(s.entity_id) %}#HIDE\t{{ s.entity_id }}\n{% endfor %}{% endfor %}"
             # Light groups made in Home Assistant, so one that has lost its power is still known to be a group.
             "{% for e in integration_entities('group') %}{% if e.startswith('light.') %}#GRP\t{{ e }}\n{% endif %}{% endfor %}"
             # The Alexa shopping list, from whichever Alexa integration has one.
             "{% for i in ['alexa_devices', 'alexa_media'] %}{% for e in integration_entities(i) %}{% if e.startswith('todo.') and 'shopping' in e %}#SHOP\t{{ e }}\n{% endif %}{% endfor %}{% endfor %}"
             # Everything that says how strong its signal is, with the name of the device it belongs to.
             "{% for i in ['zha', 'govee_ble', 'matter', 'tplink', 'ring', 'mqtt'] %}{% for e in integration_entities(i) %}"
             "{% if states[e] and (state_attr(e, 'device_class') == 'signal_strength' or e is search('_lqi(_[0-9]+)?$')) %}"
             "#SIG\t{{ e }}\t{{ i }}\t{{ device_attr(e, 'name_by_user') or device_attr(e, 'name') }}\t{{ area_name(e) or '' }}\n{% endif %}{% endfor %}{% endfor %}"
             # Spotify itself, which knows what is playing even when the Echo does not say.
             "{% for e in integration_entities('spotify') %}{% if e.startswith('media_player.') %}#SPOT\t{{ e }}\n{% endif %}{% endfor %}"
             # What can be kept up to date, and what cannot say.
             "{% for s in states.update %}#UPD\t{{ s.entity_id }}\t{{ config_entry_attr(config_entry_id(s.entity_id), 'domain') or '' }}\t{{ device_attr(s.entity_id, 'name_by_user') or device_attr(s.entity_id, 'name') or s.name }}\n{% endfor %}"
             "{% for i in ['tplink_router', 'tplink', 'hue', 'alexa_devices'] %}{% for d in integration_entities(i) | map('device_id') | unique | list %}{% if d and device_attr(d, 'sw_version') %}#SW\t{{ i }}\t{{ device_attr(d, 'name_by_user') or device_attr(d, 'name') }}\t{{ device_attr(d, 'sw_version') }}\n{% endif %}{% endfor %}{% endfor %}"
             "{% for e in integration_entities('homedarts') %}{% if e.endswith('_operating_system') or e.endswith('_local_connection') %}#PI\t{{ e }}\n{% endif %}{% endfor %}")

AREA_TPL_SIMPLE = ("{% for d in ['light','media_player','scene','switch'] %}{% for s in states[d] %}"
                   "{{ s.entity_id }}\t{{ area_name(s.entity_id) or '' }}\n{% endfor %}{% endfor %}")
# Words that mean a floor, whether set as a Home Assistant floor or as a label.
FLOOR_WORD = re.compile(r'down|ground|up|first|1st|loft|attic|basement|outbuilding|garden|outside', re.I)

COND = threading.Condition()       # wakes waiting screens when something changed
POKE = threading.Event()           # asks the poll loop to look now (after a tap, while not live)
STREAM = {'live': False, 'since': 0}

def changed():
    with COND:
        STATE['version'] += 1
        COND.notify_all()

def apply_event(ev):
    """One state change pushed by Home Assistant."""
    d = ev.get('data') or {}
    e, new = d.get('entity_id'), d.get('new_state')
    if ev.get('event_type') != 'state_changed' or not e:
        return
    with LOCK:
        states = dict(STATE['states'])        # a fresh copy, so a page being built never sees it change underneath
        if new is None:
            states.pop(e, None)
        else:
            states[e] = new
        STATE['states'] = states
    b = DART_BASE['base']
    if b and e in (b + 'last_dart', b + 'darts_in_visit'):
        darts_look(states)
    if e == SHOP['entity']:
        SHOP['stale'] = True; POKE.set()
    if e.startswith('event.') and re.search(r'_(ding|doorbell|motion)$', e):
        CAM_LOG['_stale'] = time.time()
    changed()

def stream_loop():
    """Listen to Home Assistant's live event stream, so a change shows within a fraction of a second.
    If it is not available (a token without admin rights, for one) the poll loop simply carries on every 2 seconds."""
    wait = 2
    while True:
        if not CFG.get('token') or not STATE['states']:
            time.sleep(1); continue
        try:
            req = urllib.request.Request(CFG['ha_url'].rstrip('/') + '/api/stream?restrict=state_changed',
                                         headers={'Authorization': 'Bearer ' + CFG['token'], 'Accept': 'text/event-stream'})
            # Home Assistant sends a ping every 50 seconds, so 70 seconds of silence means the line is dead.
            with urllib.request.urlopen(req, timeout=70) as r:
                STREAM.update(live=True, since=time.time()); wait = 2
                POKE.set()                    # one full look, for anything missed while connecting
                print('live updates: connected', flush=True)
                for line in r:
                    if line.startswith(b'data: {'):
                        try:
                            apply_event(json.loads(line[6:]))
                        except Exception as ex:
                            print('live update: %r' % ex, flush=True)
        except urllib.error.HTTPError as ex:
            print('live updates not available (HTTP %d); checking every 2 seconds instead' % ex.code, flush=True)
            wait = 300
        except Exception as ex:
            print('live updates: %r' % ex, flush=True)
        if STREAM['live']:
            STREAM['live'] = False; POKE.set()
        time.sleep(wait); wait = min(300, wait * 2)

# Who is using the internet: the router says how much each device has used so far, so its use over the last few minutes is an honest
# average. The speed it gives for one moment jumps between nothing and a lot while a film fills up in bursts.
NET = {'seen': {}, 'use': {}}
NET_SPAN = 300

def net_note(states, t):
    for e, x in states.items():
        a = x.get('attributes') or {}
        if not e.startswith('device_tracker.') or a.get('source_type') != 'router' or not isinstance(a.get('traffic_usage'), (int, float)): continue
        u = a['traffic_usage']; had = NET['seen'].get(e)
        rows = NET['use'].setdefault(e, [])
        if had is not None and u > had: rows.append((t, u - had))        # a smaller total is the router starting again
        NET['seen'][e] = u
        while rows and rows[0][0] < t - NET_SPAN: rows.pop(0)
    NET.setdefault('since', t); NET['at'] = t

def net_name(n):
    n = re.sub(r'^(?:none|android|espressif|network device)(?:-\d+)?\s+(?=.*\(router\)$)', '', str(n or ''), flags=re.I)   # our own name comes after the router's guess
    n = re.sub(r'\s*\(router\)$', '', n)
    if not n or re.fullmatch(r'(?:[0-9A-Fa-f]{2}[:_ -]?){6}|network device.*', n, re.I): return 'Unknown device'
    n = re.sub(r'[-_][0-9A-F]{6}$', '', n)                # the end of its hardware address
    if n.lower().startswith('cozyla'): return 'Cozyla'
    if n.lower() == 'homeassistant': return 'Home Assistant'
    n = re.sub(r'(?<=[a-z])-s-', "'s ", n) if ' ' not in n else n
    return re.sub(r'[-_]+', ' ', n) if ' ' not in n or "'s " in n else n

LOCAL = {'dashboard', 'home dashboard', 'timetable', 'homepage', 'matter hub', 'uptimekuma', 'hue bridge', 'officeap'}      # these talk inside the house, not to the internet

def net_view(S, wifi=()):
    """The busiest devices, in megabits a second as internet speeds are sold. A phone the router lists several times is one line."""
    span = min(NET_SPAN, NET.get('at', 0) - NET.get('since', 0))
    if span < 60: return {'ready': False, 'rows': [], 'total': 0} if NET['seen'] else None
    by = {}
    for e, rows in NET['use'].items():
        n = net_name(((S.get(e) or {}).get('attributes') or {}).get('friendly_name')); by[n] = by.get(n, 0) + sum(b for _, b in rows) * 8 / 1e6 / span
    by = {n: v for n, v in by.items() if n.lower() not in LOCAL}
    # The router counts everything behind the extender as the extender's. Say what is there and likely to be using it, or leave it out.
    rows = dict(by)
    for n in [n for n in rows if 'extender' in n.lower()]:
        v = rows.pop(n); who = [w['name'] for w in wifi if w['how'].startswith('Through the extender') and 'cozyla' not in w['name'].lower()]
        if who or v >= 1: k = who[0] if len(who) == 1 else 'Things on the extender'; rows[k] = rows.get(k, 0) + v
    top = sorted(((v, n) for n, v in rows.items() if v >= 0.1), reverse=True)
    f = lambda v: round(v) if v >= 10 else round(v, 1)
    return {'ready': True, 'rows': [{'name': n, 'mbps': f(v)} for v, n in top[:5]], 'total': f(sum(by.values()))}

# The wall screen times a download from here now and then: its real speed, extender and all.
SPEED = {'mbps': None, 'at': 0}
SPEED_BLOB = os.urandom(1024 * 1024)

# Device Health: how well each thing is connected. Phones, TVs, consoles and the wall screen also show the speed of their Wi-Fi link.
PROPER = re.compile(r'fold|ultra|galaxy|iphone|ipad|pixel|phone|tablet|laptop|\bps\d|playstation|xbox|\btv\b|cozyla|extender', re.I)
PHONE = re.compile(r'fold|ultra|galaxy|iphone|pixel|phone', re.I)
BANDS = {'2G': '2.4 GHz', '5G': '5 GHz', '6G': '6 GHz', 'MLO': 'Wi-Fi 7'}

def sig_level(v, kind):
    """1 weak, 2 fair, 3 good, 4 strong. Zigbee gives a score up to 255, the rest decibels below nought.
    A bulb or plug sends next to nothing, so it is happy with less than a phone or TV needs."""
    a, b, c = {'zha': (100, 45, 20), 'govee_ble': (-65, -80, -90), 'matter': (-55, -72, -80), 'tplink': (-55, -72, -80)}.get(kind, (-55, -67, -75))
    return 4 if v >= a else 3 if v >= b else 2 if v >= c else 1

def health_view(S, media):
    R = [x for e, x in S.items() if e.startswith('device_tracker.') and (x.get('attributes') or {}).get('source_type') == 'router']
    if not R and not STATE.get('signals'): return None
    at = lambda x, k: (x.get('attributes') or {}).get(k)
    by = {}
    for x in R:
        n = net_name(at(x, 'friendly_name'))
        if PROPER.search(n) and not re.search(r'light|lamp|plug', n, re.I): by.setdefault(n, []).append(x)      # a TV's backlight is not a TV
    # The router lists the extender under whatever is behind it, and now and then misses it for one look. It has to be gone a few minutes to be off.
    exts = [x for n, l in by.items() if 'extender' in n.lower() for x in l]
    ext = next((x for x in exts if x['state'] == 'home'), None) or next(iter(exts), None)
    gone = not ext or (ext['state'] != 'home' and time.time() - (lambda d: d.timestamp() if d else 0)(parse_ts(ext.get('last_changed') or '')) > 300)
    # The extender has a radio for each band, and the router names the second after some device behind it.
    if ext and at(ext, 'mac'):      # true whether it is on or off, or that second radio turns up as a phone
        for n in list(by):
            by[n] = [x for x in by[n] if x is ext or str(at(x, 'mac'))[:14] != str(at(ext, 'mac'))[:14]]
            if not by[n]: del by[n]
    via = {'how': 'Through the extender', 'level': None} if not gone else {'how': 'Not on the Wi-Fi', 'level': 0}
    people = [x for e, x in S.items() if e.startswith('person.')]
    wifi = []
    for n, l in by.items():
        here = [x for x in l if x['state'] == 'home']; x = next((x for x in here if at(x, 'signal')), None); row = {'name': n}
        if n.lower().startswith('iphone') and not here: continue      # a visitor's, long gone
        who = next((q for q in people if PHONE.search(n) and n.lower().startswith(str(at(q, 'friendly_name') or '?').split()[0].lower())), None)
        app = next(iter(at(who, 'device_trackers') or []), '').partition('.')[2] if who else ''
        says = {k: num((S.get('sensor.%s_wi_fi_%s' % (app, k)) or {}).get('state')) for k in ('link_speed', 'signal_strength')} if app else {}
        if ext in l and not here and not gone: x = ext if at(ext, 'signal') else None
        if ext in l and not here and not x: row.update(how='Offline' if gone else 'To the router', level=0 if gone else None)
        elif x:
            row.update(how='To the router, ' + BANDS.get(at(x, 'band'), 'Wi-Fi'), mbps=round(at(x, 'tx_rate') / 1000) if at(x, 'tx_rate') else None, level=sig_level(at(x, 'signal'), 'wifi'))
        elif here:
            row.update(how='Office Wi-Fi', level=None)      # the office has its own Wi-Fi on the end of a cable, so the router calls everything there wired
        elif who and who['state'] != 'home': row.update(how='Out', level=0)
        elif who or re.search('cozyla', n, re.I): row.update(via)
        else: row.update(how='Off', level=0)
        if row['how'] not in ('Out', 'Off') and says.get('link_speed') and says['link_speed'] > 0:      # the phone's own word, wherever it is
            row['mbps'] = round(says['link_speed'])
            if not row['level'] and not here: row['how'] = 'Through the extender' if not gone else 'Wi-Fi'
            if says.get('signal_strength') is not None and says['signal_strength'] < 0: row['level'] = sig_level(says['signal_strength'], 'wifi')
        if re.search('cozyla', n, re.I) and row['how'].startswith('Through') and time.time() - SPEED['at'] < 10800:
            row.update(mbps=SPEED['mbps'], timed=True)      # the router cannot see it there, so it has timed itself
        wifi.append(row)
    for m in media:      # a TV the router cannot see for itself is behind the extender
        if m.get('cat') == 'video' and re.search(r'\btv\b', m['name'], re.I) and not re.search('fire', m['entity'] + m['name'], re.I) and not any(w['name'].lower() == m['name'].lower() for w in wifi):
            wifi.append(dict({'name': m['name']}, **(via if m['state'] not in ('off', 'unavailable', 'unknown', 'standby') else {'how': 'Off', 'level': 0})))
    # Everything else sits with its room, so things side by side in the house are side by side here.
    A, FL, rooms = STATE.get('areas') or {}, STATE.get('floors') or {}, {}
    def add(room, name, level):
        full = re.sub(r' (Sensor|Bulb)$', '', name)
        kind = 0 if name.endswith(' Sensor') and 'washer' not in name.lower() else 1 if re.search(r'light|lamp|pendant', name, re.I) else 2
        if kind == 0: short = 'Sensor'
        else:
            short = full.replace('Wall Display Plug', 'Cozyla Plug').replace('Stairway ', 'Stairs ').replace('Stairs %s ' % room, 'Stairs ').replace('Pendant Light', 'Pendant').replace('Front Door Light', 'Front Door')
            for w in (room, room.split()[0], room.split()[-1], 'Bedroom' if room == 'Our Room' else room):
                if short.lower().startswith(w.lower() + ' '): short = short[len(w) + 1:]; break
        rooms.setdefault(room, []).append((kind, short, {'name': short, 'full': full if kind else room + ' sensor', 'level': level}))
    for e, kind, name, area in STATE.get('signals', []):
        x = S.get(e)
        if not x or (kind == 'mqtt' and not e.endswith('_wireless')): continue
        v = num(x.get('state'))
        add(area.strip() or A.get(e) or 'Other', 'Doorbell' if kind in ('ring', 'mqtt') else name, sig_level(v, kind) if v is not None else 0 if x.get('state') == 'unavailable' else None)
    for x in R:
        n = net_name(at(x, 'friendly_name'))
        if re.search('dehumidifier', n, re.I): add(next((A[e] for e in S if e.startswith('humidifier.') and A.get(e)), 'Other'), n, sig_level(at(x, 'signal'), 'tplink') if x['state'] == 'home' and at(x, 'signal') else 0)
    rank = lambda r: (0 if re.search('down|ground', FL.get(r, ''), re.I) else 1 if re.search('up|first', FL.get(r, ''), re.I) else 2, r == 'Other', len(rooms[r]) == 1, r)
    # The empty lists are for a screen still running the page from before rooms.
    return {'wifi': sorted(wifi, key=lambda w: (w['level'] == 0, 'extender' in w['name'].lower(), w['name'])), 'sensors': [], 'things': [],
            'rooms': [{'name': r, 'things': [t for _, _, t in sorted(rooms[r], key=lambda t: t[:2])]} for r in sorted(rooms, key=rank)]}

# Security: who is new on the Wi-Fi, wrong passwords, and what is waiting for an update.
WIFI_FILE = os.path.join(DATA_DIR, 'wifi_known.json')       # hardware addresses stay on this machine and are never shown
try:
    with open(WIFI_FILE) as f: WIFI = json.load(f)
except Exception:
    WIFI = {}
PW_FILE = os.path.join(DATA_DIR, 'wrong_password.json')
try:
    with open(PW_FILE) as f: PW = {'watch': False, 'last': float(json.load(f)['last'])}
except Exception:
    PW = {'watch': False, 'last': 0}

def pw_note(msg):
    """Home Assistant puts up a notice called http-login when a password is wrong. Remember when."""
    ev = msg.get('event') or {}
    if msg.get('type') != 'event' or ev.get('type') not in ('current', 'added', 'updated'): return False
    n = (ev.get('notifications') or {}).get('http-login')
    d = parse_ts(n.get('created_at')) if n else None
    if not d or d.timestamp() <= PW['last']: return False
    PW['last'] = d.timestamp()
    with open(PW_FILE + '.tmp', 'w') as f: json.dump({'last': PW['last']}, f)
    os.replace(PW_FILE + '.tmp', PW_FILE); return True

def pw_loop():
    wait = 10
    while True:
        ws = None
        try:
            ws = HAWS(); ws.s.settimeout(90); ws.send({'type': 'persistent_notification/subscribe'})
            while True:
                try: m = ws.recv()
                except TimeoutError: raise OSError('quiet')
                if m.get('type') == 'result':
                    if not m.get('success'): raise OSError('not allowed to watch notices')
                    PW['watch'] = True; wait = 10; ws.s.settimeout(None); ws.s.setsockopt(socket.SOL_SOCKET, socket.SO_KEEPALIVE, 1); changed()
                elif pw_note(m): changed()
        except Exception as ex:
            print('wrong passwords: %r' % ex, flush=True)
        if PW['watch']: PW['watch'] = False
        if ws:
            try: ws.close()
            except OSError: pass
        time.sleep(wait); wait = min(300, wait * 2)

def wifi_save():
    with open(WIFI_FILE + '.tmp', 'w') as f: json.dump(WIFI, f)
    os.replace(WIFI_FILE + '.tmp', WIFI_FILE)

def wifi_note(states, t):
    """Remember every device the router has seen. Whatever is there the first time is taken as ours."""
    R = [(x.get('attributes') or {}, x) for e, x in states.items() if e.startswith('device_tracker.') and (x.get('attributes') or {}).get('source_type') == 'router']
    first = not WIFI
    if first and len([1 for a, x in R if x['state'] == 'home']) < 5: return      # the router is not answering yet
    new = False
    for a, x in R:
        mac = str(a.get('mac') or '').upper()
        if not mac or mac in WIFI or not (first or x['state'] == 'home'): continue
        n = net_name(a.get('friendly_name'))
        # Phones make up a new address for each network, so one with a name we know is the same phone.
        ok = first or (n != 'Unknown device' and PHONE.search(n) and ' ' in n and any(w['n'] == n and w['ok'] for w in WIFI.values()))
        WIFI[mac] = {'n': n, 't': int(t), 'ok': bool(ok)}; new = True
    if new:
        try: wifi_save()
        except Exception as ex: print('wifi: %r' % ex, flush=True)

def wifi_id(mac): return hashlib.sha256(mac.encode()).hexdigest()[:10]

def safe_view(S):
    soft = STATE.get('soft') or []
    if not soft: return None
    U = [(e, d, n, S.get(e) or {}) for k, e, d, n in soft if k == '#UPD']
    ver = lambda x: (lambda v: '' if v in ('None', 'unknown') else v)(str((x.get('attributes') or {}).get('installed_version') or ''))
    def row(name, items, note=''):
        """One line for several things: how many, and which are behind."""
        if not items: return None
        behind = [n for _, _, n, x in items if x.get('state') == 'on']; says = [1 for _, _, _, x in items if x.get('state') in ('on', 'off')]
        return {'name': name, 'n': len(says) or len(items), 'ver': ver(items[0][3]) if len(items) == 1 else '', 'state': 'new' if behind else 'ok' if says else 'none', 'behind': [short(b) for b in behind], 'note': note}
    short = lambda n: re.sub(r'[^\w\s&().,\'/+-]', '', str(n)).strip().split('  ')[0]
    of = lambda *ds: [u for u in U if u[1] in ds]
    core = [u for u in U if re.search(r'home_assistant_(core|supervisor|operating_system)', u[0])]
    pi = {e.rsplit('_', 2)[-1]: (S.get(e) or {}).get('state') for k, e, _, _ in soft if k == '#PI'}
    main = row('Home Assistant', core)
    if main: main['ver'] = ver(next((u[3] for u in core if 'core' in u[0]), {})); main['n'] = 1
    darts = row('Darts Raspberry Pi', of('homedarts'))
    if darts:
        os_ = pi.get('system'); darts.update(ver=os_ if os_ not in (None, 'unknown', 'unavailable') else '', note='Autodarts ' + darts['ver'] if darts['ver'] else '')
        if pi.get('connection') == 'off' or darts['state'] == 'none': darts['state'] = 'gone'
    dev = lambda i: [(n, v) for k, d, n, v in soft if k == '#SW' and d == i]
    other = lambda name, i, state, note='': {'name': name, 'n': len(dev(i)), 'ver': dev(i)[0][1].split(' ')[0] if len(dev(i)) == 1 else '', 'state': state, 'behind': [], 'note': note} if dev(i) else None
    groups = [{'name': 'Computers and software', 'rows': [main, row('Home Assistant apps', [u for u in of('hassio') if u not in core]), row('Add-ons', of('marketplace', 'hacs')), row('AdGuard', of('adguard')), darts]},
              {'name': 'Network and devices', 'rows': [other('Router', 'tplink_router', 'none', 'Check in Tether'), row('Zigbee sensors and plug', of('zha')), row('Govee bulbs', of('matter')), row('Air fryer', of('vesync')),
                                                       other('Tapo plugs', 'tplink', 'none', 'Check in Tapo'), other('Hue lights', 'hue', 'none', 'Check in Hue'), other('Echo and Fire TV', 'alexa_devices', 'auto')]}]
    for g in groups: g['rows'] = [x for x in g['rows'] if x]
    new = [{'id': wifi_id(m), 'name': w['n'], 'at': w['t'], 'guest': m[1:2] in '26AE'} for m, w in WIFI.items() if not w['ok'] and time.time() - w['t'] < 14 * 86400]
    ads = next((num(x.get('state')) for e, x in S.items() if e.startswith('sensor.adguard') and e.endswith('blocked_ratio')), None)
    return {'groups': [g for g in groups if g['rows']], 'waiting': sum(len(x['behind']) for g in groups for x in g['rows']), 'new': sorted(new, key=lambda x: -x['at']),
            'pw': {'watch': PW['watch'], 'last': datetime.datetime.fromtimestamp(PW['last'], datetime.timezone.utc).isoformat() if PW['last'] else '', 'recent': time.time() - PW['last'] < 7 * 86400}, 'ads': round(ads) if ads is not None else None}

def poll_loop():
    last_area = last_cal = last_wx = last_hist = last_states = last_cam = 0
    states = {}
    while True:
        if not CFG.get('token'):
            STATE.update(ok=False, error='No Home Assistant token yet. Open /setup on this dashboard.')
            time.sleep(3); continue
        t = time.time()
        try:
            # With live updates on, a full look once a minute is only a safety net.
            if POKE.is_set() or not STREAM['live'] or not STATE['ok'] or t - last_states > 60:
                POKE.clear()
                states = {s['entity_id']: s for s in ha('GET', '/api/states')}
                with LOCK:
                    STATE['states'] = states; STATE['ok'] = True; STATE['error'] = ''; STATE['updated'] = t; net_note(states, t); wifi_note(states, t)
                last_states = t
                changed()
                find_dart_base(states)
                if not STREAM['live']:
                    darts_look(states)
            else:
                states = STATE['states']
                STATE['updated'] = t
            try:
                if STATE.get('echos') and not PLAYED_SEEN['filled']:
                    played_fill()
                played_look(states)
            except Exception as ex:
                print('played: %r' % ex, flush=True)
            try:
                fryer_tick(states)
            except Exception as ex:
                print('fryer: %r' % ex, flush=True)
            if t - last_area > 120:
                try:
                    txt = ha('POST', '/api/template', {'template': AREA_TPL})
                except urllib.error.HTTPError:
                    txt = ha('POST', '/api/template', {'template': AREA_TPL_SIMPLE})
                areas, floors, every_room = {}, {}, []
                for line in str(txt).splitlines():
                    parts = (line + '\t\t\t').split('\t')
                    ent, area, floor, labs = parts[0].strip(), parts[1].strip(), parts[2].strip(), parts[3].strip()
                    if ent == '#AREA':
                        if area and not re.search(r'out|garden', floor, re.I):
                            every_room.append(area)      # indoors, with or without smart lights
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
                with LOCK: STATE['areas'] = areas; STATE['floors'] = floors; STATE['every_room'] = every_room
                last_area = t; changed()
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
                                      'media': amp.get(name.lower()) or p2[4].strip(), 'amp': amp.get(name.lower(), ''), 'own': p2[4].strip(),
                                      'area': p2[5].strip(), 'announce': p2[6].strip(), 'group': 'group' in model.lower()})
                    echos.sort(key=lambda x: (x['group'], x['name']))
                    # Every other Alexa player (a Fire TV stick, for one) stays off the dashboard.
                    STATE['signals'] = [tuple((l + '\t').split('\t')[1:5]) for l in lines if l.startswith('#SIG\t')]
                    STATE['soft'] = [tuple((l + '\t\t\t').split('\t')[:4]) for l in lines if l.startswith(('#UPD\t', '#SW\t', '#PI\t'))]
                    STATE['spotify'] = [l.split('\t')[1].strip() for l in lines if l.startswith('#SPOT\t')]
                    every = set(amp.values()) | set(STATE['spotify']) | {l.split('\t')[1].strip() for l in lines if l.startswith('#ADMP\t')}
                    keep = {x['media'] for x in echos} | {x['amp'] for x in echos}
                    with LOCK: STATE['echos'] = echos; STATE['alexa_skip'] = every - keep; STATE['hidden'] = {l.split('\t')[1].strip() for l in lines if l.startswith('#HIDE\t')}; STATE['groups'] = {l.split('\t')[1].strip() for l in lines if l.startswith('#GRP\t')}
                    shop_use(next((l.split('\t')[1].strip() for l in lines if l.startswith('#SHOP\t')), ''), states)
                except Exception as ex:
                    print('alexa devices: %r' % ex, flush=True)
            if SHOP['entity'] and (SHOP['stale'] or t - SHOP['at'] > 300):
                try:
                    shop_refresh()
                except Exception as ex:
                    SHOP['at'] = t - 240; print('shopping list: %r' % ex, flush=True)
            if PROJ_LIST not in states:
                PROJ.update(items=None, at=0)
            elif t - PROJ['at'] > 60:
                try: proj_refresh()
                except Exception as ex: print('projects: %r' % ex, flush=True)
            up = (states.get(WASHING) or {}); key = up.get('last_changed') if up.get('state') == 'on' else None
            if key != DRY['since']:
                DRY.update(since=key, at=0, word='', pct=None)
            if t - SHAKE['at'] > 20 and not SHAKE['busy'] and SHAKER in states:
                SHAKE['at'] = t; SHAKE['busy'] = True; threading.Thread(target=shake_look, daemon=True).start()
            if key and t - DRY['at'] > 300 and not DRY['busy']:
                DRY['at'] = t; DRY['busy'] = True; threading.Thread(target=dry_look, args=(states,), daemon=True).start()
            if t - USUAL['at'] > 21600:
                USUAL['at'] = t; threading.Thread(target=usual_night, args=(states,), daemon=True).start()
            if t - ENERGY['at'] > 300 and not ENERGY['busy']:
                ENERGY['at'] = t; ENERGY['busy'] = True; threading.Thread(target=energy_look, args=(states, t - ENERGY['full'] > 21600), daemon=True).start()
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
                last_cal = t; changed()
            # Home Assistant writes its history a few seconds behind, so give it time. The visit itself is on screen already.
            if t - last_cam > 600 or CAM_LOG.get('_stale') and t - CAM_LOG['_stale'] > 12:
                CAM_LOG.pop('_stale', None); last_cam = t
                try:
                    refresh_cam_log(states); changed()
                except Exception as ex:
                    print('camera history: %r' % ex, flush=True)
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
                    try:
                        om_forecast(out)
                    except Exception as ex:
                        print('forecast: %r' % ex, flush=True)
                    with LOCK: STATE['weather'] = out
                last_wx = t; changed()
        except urllib.error.HTTPError as e:
            STATE.update(ok=False, error='Home Assistant refused the token (HTTP %d). Open /setup to enter a new one.' % e.code if e.code == 401 else 'Home Assistant error %d' % e.code)
        except Exception as e:
            STATE.update(ok=False, error='Cannot reach Home Assistant at %s (%s)' % (CFG['ha_url'], e.__class__.__name__))
        if not STATE['ok']:
            changed()
        POKE.wait(2)

# ---------------------------------------------------------------- chance of rain

OM = {'at': 0, 'j': None}
OM_KIND = {0: 'sunny', 1: 'sunny', 2: 'partlycloudy', 3: 'cloudy', 45: 'fog', 48: 'fog', 65: 'pouring', 82: 'pouring', 56: 'snowy-rainy', 57: 'snowy-rainy', 66: 'snowy-rainy', 67: 'snowy-rainy', 96: 'lightning-rainy', 99: 'hail'}

def om_kind(c, night=False):
    k = OM_KIND.get(c) or ('snowy' if c in (71, 73, 75, 77, 85, 86) else 'lightning-rainy' if c >= 95 else 'rainy')
    return 'clear-night' if night and k == 'sunny' else k

def om_forecast(out):
    """The whole forecast from Open-Meteo, so the pictures, the rain and its chance all agree. Met.no, which never says how likely rain is,
    is only the stand-in. The place is rounded to about a kilometre."""
    if time.time() - OM['at'] > 1700:
        try:
            c = ha('GET', '/api/config')
            q = urllib.parse.urlencode({'latitude': round(c['latitude'], 2), 'longitude': round(c['longitude'], 2), 'timezone': str(TZ), 'forecast_days': 8,
                                        'current': 'apparent_temperature,wind_gusts_10m', 'hourly': 'temperature_2m,weather_code,is_day,precipitation,precipitation_probability,uv_index',
                                        'daily': 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,uv_index_max'})
            with urllib.request.urlopen('https://api.open-meteo.com/v1/forecast?' + q, timeout=10) as r:
                OM.update(j=json.load(r), at=time.time())
        except Exception as ex:
            print('forecast: %r' % ex, flush=True)
    j = OM['j']
    if not j or time.time() - OM['at'] > 6 * 3600:
        return
    H, D, n = j['hourly'], j['daily'], now(); hour, day = n.strftime('%Y-%m-%dT%H:00'), n.date().isoformat()
    iso = lambda t: datetime.datetime.fromisoformat(t).replace(tzinfo=TZ).isoformat(); whole = lambda v: None if v is None else round(v)
    hours = [{'datetime': iso(t), 'condition': om_kind(H['weather_code'][i], not H['is_day'][i]), 'temperature': H['temperature_2m'][i], 'precipitation': H['precipitation'][i], 'precipitation_probability': whole(H['precipitation_probability'][i]), 'uv_index': (H.get('uv_index') or {i: None})[i]}
             for i, t in enumerate(H['time']) if t >= hour and H['temperature_2m'][i] is not None and H['weather_code'][i] is not None][:24]
    days = [{'datetime': iso(t + 'T12:00'), 'condition': om_kind(D['weather_code'][i]), 'temperature': D['temperature_2m_max'][i], 'templow': D['temperature_2m_min'][i], 'precipitation': D['precipitation_sum'][i], 'precipitation_probability': whole(D['precipitation_probability_max'][i]), 'uv_index': D['uv_index_max'][i]}
            for i, t in enumerate(D['time']) if t >= day and D['temperature_2m_max'][i] is not None and D['weather_code'][i] is not None][:7]
    if len(hours) > 11 and len(days) > 3:
        cur = j.get('current') or {}; fresh = time.time() - OM['at'] < 5400
        out.update(hourly=hours, daily=days, uv=next((u for t, u in zip(D['time'], D['uv_index_max']) if t == day), None), feels=cur.get('apparent_temperature') if fresh else None, gust=cur.get('wind_gusts_10m') if fresh else None)

# ---------------------------------------------------------------- shopping list

CAM_SHOT = {}       # camera -> when a new still was last asked for
SHOP = {'entity': '', 'items': [], 'stale': True, 'at': 0, 'gone': {}}
SHOP_KEEP = 8       # seconds a ticked item stays on the screen, so a slip can be put back

def shop_use(e, states):
    e = e or ('todo.shopping_list' if 'todo.shopping_list' in states else '')
    if e != SHOP['entity']:
        with LOCK: SHOP.update(entity=e, items=[], stale=True, gone={})
        POKE.set()

def shop_refresh():
    e = SHOP['entity']; SHOP['stale'] = False; SHOP['at'] = time.time()
    r = ha('POST', '/api/services/todo/get_items?return_response', {'entity_id': e, 'status': ['needs_action']})
    rows = ((r.get('service_response') or {}).get(e) or {}).get('items') or []
    fresh = {str(i.get('uid') or i['summary']): str(i['summary']).strip()[:80] for i in rows if i.get('summary')}
    with LOCK:
        t = time.time()
        # Alexa can be slow to notice a tick, so a ticked item is not brought back for a minute and a half.
        SHOP['gone'] = {u: w for u, w in SHOP['gone'].items() if t - w < 90}
        old = [dict(i, name=fresh.get(i['uid'], i['name'])) for i in SHOP['items']
               if (t - SHOP['gone'][i['uid']] < SHOP_KEEP if i['uid'] in SHOP['gone'] else i['uid'] in fresh)]
        have = {i['uid'] for i in old}
        items = [{'uid': u, 'name': n, 'done': False} for u, n in fresh.items() if u not in have and u not in SHOP['gone']] + old
        same = items == SHOP['items']; SHOP['items'] = items
    if not same:
        changed()

def shop_tidy():
    with LOCK:
        t = time.time()
        SHOP['items'] = [i for i in SHOP['items'] if not i['done'] or t - SHOP['gone'].get(i['uid'], 0) < SHOP_KEEP]
    changed()

def shop_mark(uid, done):
    with LOCK:
        SHOP['items'] = [dict(i, done=done) if i['uid'] == uid else i for i in SHOP['items']]
        if done: SHOP['gone'][uid] = time.time()
        else: SHOP['gone'].pop(uid, None)
    changed()

def shop_tick(uid, done):
    if uid not in [i['uid'] for i in SHOP['items']]:
        raise ValueError('That is no longer on the list')
    shop_mark(uid, done)
    try:
        r = ha('POST', '/api/services/todo/update_item', {'entity_id': SHOP['entity'], 'item': uid, 'status': 'completed' if done else 'needs_action'})
    except Exception:
        shop_mark(uid, not done); raise
    if done:
        t = threading.Timer(SHOP_KEEP + .3, shop_tidy); t.daemon = True; t.start()
    return r

# ---------------------------------------------------------------- projects

# The jobs themselves live in a Home Assistant to-do list called Projects, never in this code. Each item is one step,
# and the lines of its description say the rest: Project, Aim, Who, Wait (why it cannot start yet), Buy, Cost, Link, Note.
PROJ_LIST = 'todo.projects'
PROJ = {'items': None, 'at': 0, 'sent': {}}
PROJ_KEYS = ('project', 'aim', 'who', 'wait', 'buy', 'cost', 'link', 'note')

def proj_item(i):
    x = {'uid': str(i.get('uid') or i['summary']), 'name': str(i['summary']).strip()[:120], 'done': i.get('status') == 'completed', 'due': str(i.get('due') or '')[:10]}
    for line in str(i.get('description') or '').splitlines():
        k, _, v = line.partition(':'); k = k.strip().lower(); v = v.strip()[:300]
        if k in PROJ_KEYS and v: x[k] = v
    try: x['cost'] = round(float(x['cost'].lstrip('\u00a3')), 2)
    except (KeyError, ValueError): x.pop('cost', None)
    if not re.match(r'https?://', x.get('link', '')): x.pop('link', None)
    x['buy'] = x.get('buy', '').lower() == 'yes'; x.setdefault('project', 'Ideas')
    return x

def proj_refresh():
    PROJ['at'] = time.time()
    r = ha('POST', '/api/services/todo/get_items?return_response', {'entity_id': PROJ_LIST, 'status': ['needs_action', 'completed']})
    rows = [proj_item(i) for i in ((r.get('service_response') or {}).get(PROJ_LIST) or {}).get('items') or [] if i.get('summary')]
    with LOCK:
        # What was just ticked here stays as tapped until Home Assistant has caught up.
        t = time.time(); PROJ['sent'] = {u: w for u, w in PROJ['sent'].items() if t - w[1] < 10}
        rows = [dict(x, done=PROJ['sent'][x['uid']][0]) if x['uid'] in PROJ['sent'] else x for x in rows]
        same = rows == PROJ['items']; PROJ['items'] = rows
    if not same: changed()

def proj_mark(uid, done):
    with LOCK:
        PROJ['items'] = [dict(x, done=done) if x['uid'] == uid else x for x in PROJ['items'] or []]; PROJ['sent'][uid] = (done, time.time())
    changed()

def proj_tick(uid, done):
    if uid not in [x['uid'] for x in PROJ['items'] or []]:
        raise ValueError('That is no longer on the list')
    proj_mark(uid, done)
    try:
        return ha('POST', '/api/services/todo/update_item', {'entity_id': PROJ_LIST, 'item': uid, 'status': 'completed' if done else 'needs_action'})
    except Exception:
        proj_mark(uid, not done); raise

# ---------------------------------------------------------------- what the house usually uses at night

USUAL = {'watts': None, 'at': 0}

def usual_night(S):
    """The quietest hour between midnight and 5am, taking the middle night of the last two weeks."""
    ents = [e for e in sorted(S) if re.match(r'^sensor\..*sigen.*(consumed|load|consumption).*power$', e)] + \
           [e for e in sorted(S) if re.match(r'^sensor\.octopus_energy_electricity_.*_current_demand$', e)]
    if not ents:
        return
    try:
        ws = HAWS(); start = now().replace(hour=0, minute=0, second=0, microsecond=0) - datetime.timedelta(days=14)
        try:
            i = ws.send({'type': 'recorder/statistics_during_period', 'start_time': start.isoformat(), 'statistic_ids': ents[:1],
                         'period': 'hour', 'types': ['mean'], 'units': {'power': 'W'}})
            m = ws.recv()
            while m.get('id') != i:
                m = ws.recv()
        finally:
            ws.close()
        USUAL['watts'] = quiet_night((m.get('result') or {}).get(ents[0], [])); changed()
    except Exception as ex:
        USUAL['at'] = time.time() - 21000; print('night use: %r' % ex, flush=True)

def quiet_night(rows):
    nights = {}
    for r in rows:
        t = datetime.datetime.fromtimestamp(r['start'] / 1000, datetime.timezone.utc).astimezone(TZ)
        if t.hour < 5 and r.get('mean') is not None:
            nights.setdefault(t.date(), []).append(r['mean'])
    low = sorted(min(v) for v in nights.values() if len(v) >= 4)
    return int(round(low[(len(low) - 1) // 2], -1)) if len(low) >= 3 else None

# ---------------------------------------------------------------- energy used: today by the hour, then days and months

ENERGY_FILE = os.path.join(DATA_DIR, 'energy.json')
ENERGY = {'at': 0, 'full': 0, 'hours': {}, 'days': {}, 'view': None, 'keep': {'rates': {}, 'free': {}, 'freed': {}, 'sold': {}, 'saved': {}}, 'busy': False}
try:
    with open(ENERGY_FILE) as f:
        ENERGY['keep'].update(json.load(f))
except (OSError, ValueError):
    pass
OE, OG = r'^sensor\.octopus_energy_electricity_.*(?<!_export)_', r'^sensor\.octopus_energy_gas_.*_'      # never the export meter
OX = r'^sensor\.octopus_energy_electricity_.*_export_'

def sig(*names):
    """Patterns for one Sigenergy reading: the whole system first, then anything that looks like it."""
    return ['^sensor\\.sigen_plant_(%s)$' % '|'.join(names), '^sensor\\..*sigen.*plant_(%s)$' % '|'.join(names), '^sensor\\..*sigen.*_(%s)$' % '|'.join(names)]
SIG_TOTALS = {'used': sig('total_load_consumption', 'accumulated_consumed_energy'), 'made': sig('total_pv_generation', 'accumulated_pv_energy'),
              'bought': sig('total_imported_energy', 'accumulated_grid_import_energy'), 'sold': sig('total_exported_energy', 'accumulated_grid_export_energy')}
SIG_TODAY = {'used': sig('daily_load_consumption', 'daily_consumed_energy'), 'made': sig('daily_pv_energy', 'daily_pv_generation'),
             'bought': sig('daily_grid_import_energy'), 'sold': sig('daily_grid_export_energy')}

def first_of(S, patterns):
    for p in patterns:
        s = find(S, p)
        if s:
            return s
    return None

def in_kwh(s):
    v = num(s['state']) if s else None
    return None if v is None else v * {'MWh': 1000.0, 'Wh': .001}.get(s['attributes'].get('unit_of_measurement'), 1.0)

def local_dt(iso):
    return datetime.datetime.fromisoformat(str(iso).replace('Z', '+00:00')).astimezone(TZ)

def free_times(events):
    """Hours Octopus gives away, from its own calendar invitations."""
    out = []
    for ev in events:
        text = '%s %s' % (ev.get('summary') or '', ev.get('description') or '')
        a, b = (ev.get('start') or {}).get('dateTime'), (ev.get('end') or {}).get('dateTime')
        if a and b and re.search('octopus', text, re.I) and re.search(r'happy hour|free electricity|is free', text, re.I):
            out.append((local_dt(a).timestamp(), local_dt(b).timestamp()))
    return out

def energy_ids(S):
    e = lambda p: (find(S, p) or {}).get('entity_id')
    ids = {'grid': e(OE + 'current_total_consumption$'), 'grid_cost': e(OE + 'current_total_consumption_cost$'),
           'gas': e(OG + 'current_total_consumption_kwh$'), 'gas_cost': e(OG + 'current_total_consumption_kwh_cost$')}
    for k, p in SIG_TOTALS.items():
        ids[k] = (first_of(S, p) or {}).get('entity_id')
    # Octopus's own record of each finished day. It can be filled back to before Home Assistant was set up, so it covers the time before ours starts.
    for k, tail in (('grid', 'consumption'), ('grid_cost', 'cost'), ('gas', 'consumption_kwh'), ('gas_cost', 'cost')):
        m = re.match(r'sensor\.octopus_energy_((?:electricity|gas)_.+)_current_total_consumption', ids.get(k) or '')
        if m:
            ids['old_' + k] = 'octopus_energy:%s_previous_accumulative_%s' % (m.group(1), tail)
    return {k: v for k, v in ids.items() if v}

def energy_join(box, days):
    """Our own readings, with Octopus's record for the days before the first whole day of ours. The empty days before a meter was running are left out."""
    out = {}
    began = [min(t for t, v in days['old_' + k].items() if v) for k in ('grid', 'gas') if any((days.get('old_' + k) or {}).values())]; began = day_of(min(began)) if began else None
    for k in {k[4:] if k.startswith('old_') else k for k in box}:
        mine = days.get(k) or {}; first = day_of(min(mine)) if mine else None; old = {t: v for t, v in (box.get('old_' + k) or {}).items() if began and day_of(t) >= began}; new = box.get(k) or {}
        out[k] = {**{t: v for t, v in old.items() if first is None or day_of(t) <= first}, **{t: v for t, v in new.items() if not old or day_of(t) > first}}
    return out

def energy_stats(ids, start, period):
    """{reading: {timestamp: amount in that hour or day}} from Home Assistant's long-term statistics."""
    ws = HAWS()
    try:
        i = ws.send({'type': 'recorder/statistics_during_period', 'start_time': start.isoformat(), 'statistic_ids': list(ids.values()),
                     'period': period, 'types': ['change'], 'units': {'energy': 'kWh'}})
        m = ws.recv()
        while m.get('id') != i:
            m = ws.recv()
    finally:
        ws.close()
    if not m.get('success', True):
        raise ValueError(str(m.get('error'))[:200])
    res = m.get('result') or {}
    return {k: {r['start'] / 1000: max(0.0, r['change']) for r in res.get(e, []) if r.get('change') is not None} for k, e in ids.items()}

def energy_rates(S, day):
    """Remembers each day's prices, so days before a new deal keep the old ones."""
    val = lambda p: (sensor(S, p) or {}).get('value')
    # Fifth: the price for most of the day. On a deal with cheap and dear hours that is the one to measure solar savings by.
    ev = find(S, r'^event\.octopus_energy_electricity_.*(?<!_export)_current_day_rates$'); L = sorted(x['value_inc_vat'] for x in (ev['attributes'].get('rates') or [] if ev else []) if x.get('value_inc_vat') is not None)
    r = [val(OE + 'current_rate$'), val(OE + 'current_standing_charge$'), val(OG + 'current_rate$'), val(OG + 'current_standing_charge$')]
    r.append(L[len(L) // 2] if L else r[0])
    K = ENERGY['keep']['rates']; days = sorted(K); last = K[days[-1]] if days else None
    if any(v is not None for v in r):
        r = [v if v is not None else (last[i] if last and i < len(last) else None) for i, v in enumerate(r)]
        if last != r:
            K[day] = r; return True
    return False

def rate_on(day):
    K = ENERGY['keep']['rates']; days = sorted(K)
    if not days:
        return [None] * 5
    return (K[max([d for d in days if d <= day] or days[:1])] + [None])[:5]

def day_of(ts):
    return datetime.datetime.fromtimestamp(ts, TZ).date().isoformat()

def free_part(ts, spans):
    return min(1.0, sum(max(0, min(ts + 3600, b) - max(ts, a)) for a, b in spans) / 3600)

TEMPS = {'at': 0, 'days': {}}       # the average temperature outside on each day of the last year

def temps_look():
    """Last year's weather from Open-Meteo, a day at a time. Its archive runs a few days late, so the newest days come from its forecast. The place is rounded."""
    if time.time() - TEMPS['at'] < 20000:
        return
    try:
        c = ha('GET', '/api/config'); n = now().date(); got = {}
        place = {'latitude': round(c['latitude'], 2), 'longitude': round(c['longitude'], 2), 'timezone': str(TZ), 'daily': 'temperature_2m_mean'}
        for url, q in (('https://api.open-meteo.com/v1/forecast?', {'past_days': 14, 'forecast_days': 1}),
                       ('https://archive-api.open-meteo.com/v1/archive?', {'start_date': (n - datetime.timedelta(days=366)).isoformat(), 'end_date': (n - datetime.timedelta(days=1)).isoformat()})):
            with urllib.request.urlopen(url + urllib.parse.urlencode({**place, **q}), timeout=20) as r:
                D = json.load(r)['daily']
            got.update({d: v for d, v in zip(D['time'], D['temperature_2m_mean']) if v is not None})
        TEMPS.update(at=time.time(), days=got)
    except Exception as ex:
        TEMPS['at'] = time.time() - 18200; print('past weather: %r' % ex, flush=True)

def gas_by_cold(gas, temps):
    """How much gas a day takes at any temperature outside: some whatever the weather, and so much for each degree below the point where the heating
    starts to matter, which is found too. None when there are too few days, or when gas does not follow the weather."""
    L = [(temps[d], g) for d, g in gas.items() if d in temps]; n = len(L); best = None
    if n < 60:
        return None
    my = sum(g for t, g in L) / n; syy = sum((g - my) ** 2 for t, g in L)
    for half in range(20, 35):
        X = [max(0.0, half / 2 - t) for t, g in L]; mx = sum(X) / n; sxx = sum((x - mx) ** 2 for x in X)
        if sxx < n:
            continue
        k = sum((x - mx) * (g - my) for x, (t, g) in zip(X, L)) / sxx; miss = syy - k * k * sxx
        if k > 0 and (best is None or miss < best[0]):
            best = (miss, half / 2, my - k * mx, k)
    if not best or best[0] > syy * .5:
        return None
    return lambda t: max(0.0, best[2] + best[3] * max(0.0, best[1] - t))

def energy_build(S, t=None):
    """What the Energy page shows. Money includes the standing charges and leaves out free hours."""
    t = t or time.time(); H, D, K = energy_join(ENERGY['hours'], ENERGY['days']), energy_join(ENERGY['days'], ENERGY['days']), ENERGY['keep']
    today = day_of(t); yday = (datetime.date.fromisoformat(today) - datetime.timedelta(days=1)).isoformat()
    spans = [tuple(x) for v in K['free'].values() for x in v]; solar = bool(D.get('used') or H.get('used'))
    # Free hours, kept per day because the hourly figures are only read for the last few weeks.
    seen = {}
    for ts, k in H.get('grid', {}).items():
        p = free_part(ts, spans)
        if p:
            d = day_of(ts); c = H.get('grid_cost', {}).get(ts); r = rate_on(d)[0]
            c = c if c else k * (r or 0); f = seen.setdefault(d, [0, 0]); f[0] += k * p; f[1] += c * p
    kept = dict(K['freed'])
    for d, f in seen.items():
        kept[d] = [round(f[0], 3), round(f[1], 4)]
    days = {}
    by = {k: {day_of(ts): v for ts, v in rows.items()} for k, rows in D.items()}
    dates = sorted(set(by.get('grid', {})) | set(by.get('gas', {})))
    first_c = {k: min(by[k]) if by.get(k) else None for k in ('grid_cost', 'gas_cost')}
    for i, d in enumerate(dates):
        if i == 0 and d != today:
            continue                     # the day the readings began is only part of a day
        r = rate_on(d); b, g = by.get('grid', {}).get(d, 0.0), by.get('gas', {}).get(d, 0.0)
        cost = lambda k, kwh, rate: by[k][d] if first_c[k] and first_c[k] < d and d in by[k] else kwh * (rate or 0)
        used = by.get('used', {}).get(d); fr = kept.get(d, [0, 0])
        days[d] = {'d': d, 'e': used if used is not None else b, 'ec': max(0, cost('grid_cost', b, r[0]) - fr[1]) + (r[1] or 0), 'g': g, 'gc': cost('gas_cost', g, r[2]) + (r[3] or 0),
                   'b': b, 'f': fr[0], 'fc': fr[1], 'made': by.get('made', {}).get(d), 'sold': by.get('sold', {}).get(d), 'sc': K['sold'].get(d)}
    # Today, from the live totals. After midnight they can still be yesterday's, so check the date on them.
    def live(p):
        s = find(S, p)
        try:
            return num(s['state']) if s and local_dt(s['attributes'].get('last_reset')).date().isoformat() == today else None
        except (ValueError, TypeError):
            return None
    r = rate_on(today); x = days.get(today) or {'d': today, 'e': 0, 'ec': r[1] or 0, 'g': 0, 'gc': r[3] or 0, 'b': 0, 'f': 0, 'fc': 0, 'made': None, 'sold': None, 'sc': None}
    b, c = live(OE + 'current_accumulative_consumption$'), live(OE + 'current_accumulative_cost$')
    if b is not None and b >= x['b'] - .05:
        x['b'] = b; now_h = max(0, b - sum(v for ts, v in H.get('grid', {}).items() if day_of(ts) == today)); p = free_part(t - t % 3600, spans)
        if p and now_h:
            x['f'] += now_h; x['fc'] += now_h * (r[0] or 0)
        if c is not None:
            x['ec'] = max(r[1] or 0, c - x['fc'])
        if not solar:
            x['e'] = b
    g, c = live(OG + 'current_accumulative_consumption_kwh$'), live(OG + 'current_accumulative_cost$')
    if g is not None and g >= x['g'] - .05:
        x['g'] = g; x['gc'] = c if c is not None else x['gc']
    for k, f in (('used', 'e'), ('made', 'made'), ('sold', 'sold')):
        v = in_kwh(first_of(S, SIG_TODAY[k])) if solar else None
        if v is not None and v >= (x[f] or 0) - .05:
            x[f] = v
    sc = live(OX + 'current_accumulative_cost$')
    if sc is not None:
        x['sc'] = abs(sc); K['sold'][today] = round(abs(sc), 4)
    days[today] = x
    for d, v in days.items():
        q = rate_on(d); v['st'] = min((q[1] or 0) + (q[3] or 0), v['ec'] + v['gc']); v['eu'] = max(0, v['ec'] - (q[1] or 0)); v['gu'] = max(0, v['gc'] - (q[3] or 0))      # the standing charges, and the rest
    # What solar has saved: the same use at the usual price, less what was bought, plus what was sold.
    for d, v in days.items():
        if v['made'] is None and v['sold'] is None:
            continue
        q = rate_on(d); p = q[4] or q[0] or 0; xr = (sensor(S, OX + 'current_rate$') or {}).get('value') or 0
        # Three ways it pays: use that never came from the grid, buying at a cheaper time, and what was sold. A free hour is not down to solar.
        sun = max(0.0, v['e'] - v['b']) * p; total = v['e'] * p - v['fc'] - (v['ec'] - (q[1] or 0))
        K['saved'][d] = [round(sun, 4), round(total - sun, 4), round(v['sc'] if v['sc'] is not None else (v['sold'] or 0) * xr, 4)]
    # The hours of today and yesterday. The hour being used now is what is left over from the live total.
    key = 'used' if H.get('used') else 'grid'; hrs = {today: [None] * 24, yday: [0.0] * 24}; free = []; n = datetime.datetime.fromtimestamp(t, TZ)
    for ts, v in H.get(key, {}).items():
        d = day_of(ts)
        if d in hrs:
            h = datetime.datetime.fromtimestamp(ts, TZ).hour; hrs[d][h] = round((hrs[d][h] or 0) + v, 3)
    done = sum(v or 0 for v in hrs[today]); hrs[today][n.hour] = round((hrs[today][n.hour] or 0) + max(0, x['e'] - done), 3)
    for h in range(24):
        if free_part(n.replace(hour=h, minute=0, second=0, microsecond=0).timestamp(), spans):
            free.append(h)
    part = n.minute / 60.0
    # An ordinary day: the average of each hour over the last four weeks, without today and without free hours, when everything is switched on.
    seenh = [[0.0, 0] for _ in range(24)]; first_day = (datetime.date.fromisoformat(today) - datetime.timedelta(days=28)).isoformat()
    ub, gb = {day_of(ts) for ts in H.get('used', {})}, H.get('grid', {})
    for ts, v in list(H.get('used', {}).items()) + [(ts, v) for ts, v in gb.items() if day_of(ts) not in ub]:
        if first_day <= day_of(ts) < today and not free_part(ts, spans):
            a = seenh[datetime.datetime.fromtimestamp(ts, TZ).hour]; a[0] += v; a[1] += 1
    usual = [round(a / c, 3) if c else 0 for a, c in seenh]; week = min(c for a, c in seenh) >= 3
    by_usual = sum(usual[:n.hour]) + usual[n.hour] * part
    # The same two things for gas.
    gas_h, ga = [None] * 24, [[0.0, 0] for _ in range(24)]
    for ts, v in H.get('gas', {}).items():
        d, h = day_of(ts), datetime.datetime.fromtimestamp(ts, TZ).hour
        if d == today:
            gas_h[h] = round((gas_h[h] or 0) + v, 3)
        elif first_day <= d < today:
            ga[h][0] += v; ga[h][1] += 1
    # What gas usually is for the weather, a fairer test than an average because it holds in any season.
    temps = TEMPS['days']; year = (datetime.date.fromisoformat(today) - datetime.timedelta(days=365)).isoformat()
    fit = gas_by_cold({d: v['g'] for d, v in days.items() if year <= d < today}, temps); gas_cold = None
    if fit:
        for d, v in days.items():
            if d != today and d in temps:
                v['gy'], v['gx'] = v['g'], fit(temps[d])       # whole days only, so the two can be added up and compared
        if today in temps:
            gas_cold = {'out': round(temps[today]), 'due': round(fit(temps[today]), 1)}
    gas_h[n.hour] = round((gas_h[n.hour] or 0) + max(0, x['g'] - sum(v or 0 for v in gas_h)), 3)
    usual_g = [round(a / c, 3) for a, c in ga] if min(c for a, c in ga) >= 3 else None
    by_usual_g = round(sum(usual_g[:n.hour]) + usual_g[n.hour] * part, 2) if usual_g else None
    rnd = lambda o: {k: round(v, 3) if isinstance(v, float) else v for k, v in o.items()}
    months = {}
    for d in sorted(days):
        m = months.setdefault(d[:7], {'d': d[:7], 'n': 0})
        m['n'] += 1
        for k, v in days[d].items():
            if k != 'd' and v is not None:
                m[k] = m.get(k, 0) + v
    return {'days': [rnd(days[d]) for d in sorted(days)][-28:], 'months': [rnd(months[m]) for m in sorted(months)][-12:], 'hours': hrs[today], 'usual': usual if week else None,
            'saved': [round(sum(x[n] for x in K['saved'].values()), 2) for n in range(3)] if K['saved'] else None, 'since': min(K['saved']) if K['saved'] else None, 'free': free, 'by_usual': round(by_usual, 2) if week else None, 'gas_hours': gas_h if H.get('gas') else None, 'gas_usual': usual_g, 'gas_by_usual': by_usual_g, 'gas_cold': gas_cold, 'solar': solar, 'gas_at': (find(S, OG + 'current_total_consumption_kwh$') or {}).get('last_changed')}

def energy_look(S, full):
    """Reads the statistics. The last two days every five minutes, everything four times a day."""
    try:
        ids = energy_ids(S)
        if 'grid' not in ids and 'used' not in ids:
            return
        K = ENERGY['keep']; mid = now().replace(hour=0, minute=0, second=0, microsecond=0); was = json.dumps(K, sort_keys=True)
        energy_rates(S, mid.date().isoformat())
        if full or not ENERGY['days']:
            back = mid - datetime.timedelta(days=30); q = '?' + urllib.parse.urlencode({'start': back.isoformat(), 'end': (mid + datetime.timedelta(days=8)).isoformat()})
            for e in [e for e in S if e.startswith('calendar.')]:
                try: found = free_times(ha('GET', '/api/calendars/' + e + q))
                except Exception: continue
                for a, b in found:
                    L = K['free'].setdefault(day_of(a), [])
                    if [a, b] not in L: L.append([a, b])
            ENERGY['days'] = energy_stats(ids, mid - datetime.timedelta(days=400), 'day'); ENERGY['hours'] = energy_stats(ids, back, 'hour'); ENERGY['full'] = time.time()
        else:
            y = mid - datetime.timedelta(days=1)
            for box, period in (('days', 'day'), ('hours', 'hour')):
                new = energy_stats(ids, y, period); old = ENERGY[box]
                ENERGY[box] = {k: {**old.get(k, {}), **new.get(k, {})} for k in set(old) | set(new)}
        temps_look(); v = energy_build(S)
        for d in v['days']:
            if d['f'] and d['d'] != mid.date().isoformat(): K['freed'][d['d']] = [d['f'], d['fc']]
        if json.dumps(K, sort_keys=True) != was:
            with open(ENERGY_FILE + '.tmp', 'w') as f: json.dump(K, f)
            os.replace(ENERGY_FILE + '.tmp', ENERGY_FILE)
        if v != ENERGY['view']:
            ENERGY['view'] = v; changed()
    except Exception as ex:
        ENERGY['at'] = time.time() - 240; print('energy: %r' % ex, flush=True)
    finally:
        ENERGY['busy'] = False

# ---------------------------------------------------------------- the timetable's current step, for Home

TT = {'now': None}

def timetable_loop():
    """Asks the timetable app what is happening now, so Home can say so. Quiet when that app is off."""
    while True:
        fresh = None; url = CFG.get('timetable_url') or ''
        if url:
            try:
                with urllib.request.urlopen(urllib.parse.urljoin(url, '/api/current'), timeout=4) as r:
                    j = json.loads(r.read(200000))
                lab = lambda k: str((j.get(k) or {}).get('label') or '')[:60]
                nr = j.get('next_routine') or {}
                fresh = {'routine': str(j.get('routine') or '')[:60], 'now': lab('now'), 'next': lab('next'), 'done': bool(j.get('all_done')),
                         'then': {'name': str(nr.get('name') or '')[:60], 'start': str(nr.get('start') or '')[:5], 'date': str(nr.get('date') or '')[:10]} if nr.get('name') else None}
            except Exception:
                fresh = None
        if fresh != TT['now']:
            TT['now'] = fresh; changed()
        time.sleep(15)

def place(e):
    """The floor something is on, from its room."""
    F = STATE.get('floors') or {}
    return F.get(STATE.get('areas', {}).get(e, ''), '') or F.get(e, '')

def air_sensors(S):
    """Every room's own temperature and humidity sensors: (entity, room, 't' or 'h')."""
    A = STATE.get('areas') or {}
    for e in sorted(S):
        if e.startswith('sensor.') and A.get(e) and not re.search(r'air_?fryer|humidifier|processor|cpu|_set_|target|battery|phone', e):
            k = {'temperature': 't', 'humidity': 'h'}.get((S[e].get('attributes') or {}).get('device_class'))
            if k: yield e, A[e], k

# The Govee sensors show their calibration on their own screens but send out the uncorrected figures. These were measured
# against a room sensor overnight, 28 to 29 December 2026, and match what is set in the Govee app: (degrees, per cent).
TRIM = {'hallway_sensor': (-0.2, -2.4), 'landing_sensor': (-0.3, -2.4), 'h5075_fbfe': (-0.1, -2.7), 'outdoor_office_sensor': (-0.1, -2.7)}

def room_air(S):
    """Temperature and humidity for each room with a sensor of its own. Appliances that only mention theirs are left out."""
    out = {}
    for e, room, k in air_sensors(S):
        a = S[e].get('attributes') or {}
        r = out.setdefault(room, {'room': room, 't': None, 'h': None, 'floor': place(e), 'low': None}); v = num(S[e].get('state'))
        if v is None or r[k] is not None:
            continue
        v = (v - 32) / 1.8 if a.get('unit_of_measurement') == '\u00b0F' else v
        r[k] = round(v + TRIM.get(re.sub(r'^sensor\.|_(temperature|humidity)$', '', e), (0, 0))['th'.index(k)], 1)
        b = num((S.get(re.sub(r'_(temperature|humidity)(_\d+)?$', r'_battery\2', e)) or {}).get('state'))
        if b is not None and b <= 15:
            r['low'] = round(b)
    return sorted(out.values(), key=lambda r: r['room'])

# How dry the washing is, judged by the water it still adds to its room. Humidity in per cent moves with the heating, so this
# compares grams of water in the air with the other rooms on the same floor: well above them while wet, then level once it is dry.
DRY = {'at': 0, 'busy': False, 'since': None, 'word': '', 'pct': None}
DRY_LEVEL, DRY_BACK, DRY_LEAST = 0.45, 0.7, 3 * 3600      # g/m3 above the rest that counts as level; back to damp; never before this long

DRY_AUTO = 'automation.laundry_turn_off_when_dry'

def water(temp, hum):
    return 216.7 * (hum / 100 * 6.112 * math.exp(17.62 * temp / (243.12 + temp))) / (273.15 + temp)

def dry_judge(since, end, rooms, me, again=()):
    """Walk through the hours since the washing went up. rooms: {name: {'t': [(time, value)], 'h': [...]}}. Returns (word, per cent).
    Clothes do not get wet again: once probably dry, it stays so, whatever people breathing or a cooling room do to the air. Only the airer going back on (again: those times) starts it over."""
    def at(rows, t):
        v = None
        for u, x in rows:
            if u > t: break
            v = x
        return v
    def grams(r, t):
        a, b = at(rooms[r]['t'], t), at(rooms[r]['h'], t)
        return None if a is None or b is None else water(a, b)
    peak = 0.0; level = None; word = 'Damp'; pct = 0.0; seen = False; t = since
    while t <= end:
        if word == 'Probably dry':
            on = next((a for a in again if t - 300 < a <= t), None)
            if on is None:
                t += 300; continue
            since = on; peak = 0.0; level = None; word = 'Damp'; pct = 0.0
        mine = grams(me, t); rest = sorted(g for g in (grams(r, t) for r in rooms if r != me) if g is not None)
        if mine is not None and rest:
            seen = True; n = len(rest); over = mine - (rest[n // 2] if n % 2 else (rest[n // 2 - 1] + rest[n // 2]) / 2)
            peak = max(peak, over)
            # One steady climb: with time alone at first, ever slower and never past 60; to 85 as the extra water goes; on to 99
            # while the room stays level; and 100 once that has lasted.
            slow = 60 * (1 - math.exp(-(t - since) / 18000))
            if t - since >= DRY_LEAST:
                if over <= DRY_LEVEL: level = level or t
                elif over > DRY_BACK or word == 'Damp': level = None
                held = t - level if level else 0
                word = 'Probably dry' if held >= 5400 else 'Nearly dry' if held >= 1200 else 'Damp'
                gone = max(0.0, min(1.0, (peak - over) / (peak - DRY_LEVEL))) if peak > DRY_BACK else 1.0 if held else 0.0
                pct = 100.0 if word == 'Probably dry' else max(pct, slow, 85 * gone + 14 * min(1.0, held / 5400))
            else:
                pct = max(pct, slow)
        t += 300
    return (word, round(pct)) if seen else ('', None)

def dry_off(began):
    """Dry, with the airer still going: Home Assistant's own laundry automation turns it and the dehumidifier off and tells the phone.
    Once for each drying, so a plug that does not answer brings one message and not one every five minutes. An airer only just
    turned back on is left alone: it has its three hours first, as any load does."""
    if abs((DRY.get('off') or 0) - began) < 60 or time.time() - began < DRY_LEAST:
        return
    ha('POST', '/api/services/automation/trigger', {'entity_id': DRY_AUTO, 'skip_condition': True})
    DRY['off'] = began
    print('washing: probably dry, so the airer and dehumidifier are being turned off', flush=True)

def dry_look(S):
    try:
        A = STATE.get('areas') or {}; F = STATE.get('floors') or {}; me = next((g['area'] for g in gear(S) if g['kind'] == 'wash'), '')
        ents = {}
        for e, r, k in air_sensors(S):
            # Not the hallway: its sensor is another make, and a few per cent between makes is as much as this has to tell apart.
            if F.get(r) == F.get(me) and not re.search(r'hall|landing|porch', r, re.I): ents.setdefault(r, {}).setdefault(k, e)
        ents = {r: x for r, x in ents.items() if 't' in x and 'h' in x}
        if me not in ents or len(ents) < 2:
            DRY.update(word='', pct=None); return
        def rows(e, start):
            q = '/api/history/period/' + urllib.parse.quote(start.isoformat(timespec='seconds')) + '?' + urllib.parse.urlencode({'filter_entity_id': e, 'end_time': now().isoformat(timespec='seconds'), 'minimal_response': '', 'no_attributes': ''})
            got = ha('GET', q, timeout=30) or []
            return [(parse_ts(r.get('last_changed') or r.get('last_updated')), r.get('state')) for r in (got[0] if got and isinstance(got[0], list) else got)]
        since = None; was = None
        for at, st in rows(WASHING, now() - datetime.timedelta(days=3)):
            if st not in ('on', 'off'): continue        # a restart of Home Assistant is not a new load
            if st == 'on' and was != 'on': since = at
            was = st
        if was != 'on' or not since:
            DRY.update(word='', pct=None); return
        since = max(since, datetime.datetime.fromtimestamp(CFG.get('dry_from') or 0, datetime.timezone.utc))      # a second load put up with the first
        airer = next((g['airer'] for g in gear(S) if g['kind'] == 'wash' and g.get('airer')), None); again = []; was = 'on'
        for at, st in rows(airer, since) if airer else []:
            if st not in ('on', 'off'): continue
            if at and st == 'on' and was == 'off': again.append(at.timestamp())
            was = st
        R = {r: {k: [(u.timestamp(), num(v)) for u, v in rows(e, since) if u and num(v) is not None] for k, e in x.items()} for r, x in ents.items()}
        word, pct = dry_judge(since.timestamp(), time.time(), R, me, again)
        if (word, pct) != (DRY['word'], DRY['pct']):
            DRY.update(word=word, pct=pct); changed()
        if word == 'Probably dry' and was == 'on' and (S.get(airer) or {}).get('state') == 'on':
            dry_off(max([since.timestamp()] + again))
    except Exception as ex:
        print('drying: %r' % ex, flush=True)
    finally:
        DRY['busy'] = False

# Machines with nothing smart about them: someone taps Start on the dashboard, and they count down from their usual length in minutes.
MACHINES = {'washer': ('Washing machine', 60), 'dishwasher': ('Dishwasher', 160)}
MACHINE_ROOM = 'Kitchen'
COFFEE = '/coffee/'      # our copy of Luxe, David Marinangeli's free guide for the Ninja Luxe Cafe (MIT). See coffee/README.md
COFFEE_FAVS = ['recipe_latte', 'recipe_flat_white']      # until somebody changes the stars
MACHINE_FILE = os.path.join(DATA_DIR, 'machines.json')      # kept on disk, so a restart does not lose the count
try:
    with open(MACHINE_FILE) as f:
        RUNNING = {k: float(v) for k, v in json.load(f).items() if k in MACHINES}
except (OSError, ValueError, TypeError, AttributeError):
    RUNNING = {}
MACHINE_LOCK = threading.Lock()

def machine_set(k, start):
    """Start a machine's countdown, or clear it. Starting one that is already going (tapped on two screens) changes nothing."""
    with MACHINE_LOCK:
        t = time.time()
        if start and k in RUNNING and t < RUNNING[k] + MACHINES[k][1] * 60:
            return
        if start: RUNNING[k] = t
        else: RUNNING.pop(k, None)
        with open(MACHINE_FILE + '.tmp', 'w') as f:
            json.dump(RUNNING, f)
        os.replace(MACHINE_FILE + '.tmp', MACHINE_FILE)
    changed()

# A vibration sensor on the washing machine starts and finishes its countdown. Measured on 29 December 2026: the start is nine short
# shakes in two minutes (filling it is three in five), the wash can be still for half an hour, and only the last spin shakes without a
# break (over three minutes; on 30 December the same spin came as eleven bursts a few seconds apart, so those are joined). The door unlocks about 100 seconds after that. A tap still works, and is all there is without the sensor.
SHAKER = 'binary_sensor.washer_vibration'
SHAKE = {'at': 0, 'busy': False}

def wash_events(shakes, now_, tapped=None):
    """shakes: [(from, to or None while it is still shaking)], oldest first. Returns (when the last wash began, when it finished), each None if not seen."""
    run = began = done = None; near = []; spins = []
    for a, b in shakes:
        if spins and spins[-1][1] is not None and a - spins[-1][1] <= 5: spins[-1][1] = b; spins[-1][2] += (b or now_) - a
        else: spins.append([a, b, (b or now_) - a])
    spins = [(a, b) for a, b, shook in spins if (b or now_) - a >= 90 and shook >= .75 * ((b or now_) - a)]
    rest = [(a, b) for a, b in shakes if not any(x <= a and (y is None or a <= y) for x, y in spins)]
    for a, b in sorted(rest + spins):
        so_far = run if run is not None else tapped if tapped and tapped < a < tapped + 10800 else None
        if (b or now_) - a >= 90:
            # A spin part of the way through a long programme is not the end. Straight after a "start", it was the start that was wrong.
            if b and now_ - b >= 120 and (so_far is None or a - so_far >= 2400 or a - so_far < 600):
                done = b + 100; run = None; near = []
            continue
        near = [x for x in near if a - x <= 120] + [a]
        if len(near) >= 6 and (run is None or a - run > 10800) and (done is None or near[0] > done + 300):
            run = began = near[0] - 20
    return began, done

def shake_look():
    try:
        q = '/api/history/period/' + urllib.parse.quote((now() - datetime.timedelta(hours=3)).isoformat(timespec='seconds')) + '?' + urllib.parse.urlencode({'filter_entity_id': SHAKER, 'end_time': now().isoformat(timespec='seconds'), 'minimal_response': '', 'no_attributes': ''})
        got = ha('GET', q, timeout=30) or []; got = got[0] if got and isinstance(got[0], list) else got
        shakes = []; a = None
        for x in got:
            at = parse_ts(x.get('last_changed') or x.get('last_updated')); on = x.get('state') == 'on'
            if not at: continue
            if on and a is None: a = at.timestamp()
            elif not on and a is not None: shakes.append((a, at.timestamp())); a = None
        if a is not None: shakes.append((a, None))
        shake_apply(shakes, time.time())
    except Exception as ex:
        print('washer: %r' % ex, flush=True)
    finally:
        SHAKE['busy'] = False

def shake_apply(shakes, t):
    W = CFG.get('washer') or {}
    if not W:      # the first time: nothing that has already happened counts
        CFG['washer'] = {'seen': t, 'track': None}; save_conf(); return
    began, done = wash_events(shakes, t, RUNNING.get('washer')); mins = MACHINES['washer'][1] * 60; put = None
    # Only the last three hours are read, so once the real start slips out of sight a later shuffle can look like one. A true start is always recent.
    if began and began > W['seen'] and began > t - 5400:
        tap = RUNNING.get('washer'); W = {'seen': began, 'track': began}
        # Counting already, from a tap long before: leave it. A tap within a few minutes is this same wash, so the sensor's time is used.
        if tap and t < tap + mins and tap < began - 900: W['track'] = None
        else: put = began
    if done and done > W['seen']:
        W = {'seen': done, 'track': None}; put = done - mins
    if W != CFG['washer']:
        CFG['washer'] = W; save_conf()
    if put:
        machine_put('washer', put)

def machine_put(k, began):
    with MACHINE_LOCK:
        if began is None: RUNNING.pop(k, None)
        else: RUNNING[k] = began
        with open(MACHINE_FILE + '.tmp', 'w') as f:
            json.dump(RUNNING, f)
        os.replace(MACHINE_FILE + '.tmp', MACHINE_FILE)
    changed()

def machine_end(k, mins):
    if k not in RUNNING: return None
    end = RUNNING[k] + mins * 60; t = time.time()
    # Started by the sensor, and no last spin yet: it is not finished just because the time is up. Given half an hour more.
    if k == 'washer' and (CFG.get('washer') or {}).get('track') == RUNNING[k] and end < t + 60 and t < end + 1800: end = (t // 60 + 2) * 60
    return round(end)

def machines():
    fl = (STATE.get('floors') or {}).get(MACHINE_ROOM, '')
    room = MACHINE_ROOM if MACHINE_ROOM in (STATE.get('every_room') or []) else ''
    return [{'entity': k, 'kind': 'machine', 'name': n, 'area': room, 'floor': fl if room else '', 'mins': m, 'end': machine_end(k, m)} for k, (n, m) in MACHINES.items()]

WASHING = 'input_boolean.washing'
AIRER = re.compile(r'airer|clothes|dryer', re.I)

def gear(S):
    """Heating, plugs, fans, dehumidifiers and vacuums. Empty until there are some, so Devices shows no empty boxes."""
    out = []
    for e in sorted(S):
        d = e.split('.')[0]; a = S[e].get('attributes') or {}
        if d not in ('climate', 'humidifier', 'fan', 'vacuum') and not (d == 'switch' and a.get('device_class') == 'outlet'):
            continue
        if d == 'fan' and 'humidifier.' + e.split('.')[1] in S:
            continue        # one dehumidifier that Home Assistant also lists as a fan
        if e in (STATE.get('hidden') or ()):
            continue        # hidden in Home Assistant, such as the plug this screen itself runs from
        st = S[e].get('state')
        out.append({'entity': e, 'kind': 'plug' if d == 'switch' else d, 'name': a.get('friendly_name') or e, 'area': STATE.get('areas', {}).get(e, ''), 'floor': place(e), 'on': st not in ('off', 'unavailable', 'unknown', 'docked', 'idle', None),
                    'state': st, 'offline': st in ('unavailable', None), 'target': a.get('temperature') if d == 'climate' else a.get('humidity') if d == 'humidifier' else None,
                    'current': a.get('current_temperature') if d == 'climate' else a.get('current_humidity') if d == 'humidifier' else None})
    for g in out:      # a dehumidifier that says its tank is full (it also says so while the tank is out)
        if g['kind'] == 'humidifier': g['full'] = (S.get('binary_sensor.' + g['entity'].split('.')[1] + '_tank_full') or {}).get('state') == 'on'
    # The airer and the dehumidifier are devices. Whether washing is up is a status of its own, kept by a switch in Home Assistant.
    w = S.get(WASHING)
    airer = next((g for g in out if g['kind'] == 'plug' and AIRER.search(g['name'])), None)
    if airer:
        since = parse_ts(S[airer['entity']].get('last_changed') or '') if airer['on'] else None
        airer.update(kind='airer', name='Airer', since=round(since.timestamp()) if since else None)
        if w:
            out.insert(out.index(min((g for g in out if g['area'] == airer['area']), key=out.index)),
                       {'entity': WASHING, 'kind': 'wash', 'name': 'Washing', 'area': airer['area'], 'floor': airer['floor'], 'on': w.get('state') == 'on', 'state': w.get('state'), 'offline': w.get('state') not in ('on', 'off'), 'gone': airer['offline'], 'airer': airer['entity'], 'heat': airer['on'], 'dry': {'word': DRY['word'], 'pct': DRY['pct']} if w.get('state') == 'on' and DRY['word'] else None,
                        'drying': any(x['kind'] == 'humidifier' and x['area'] == airer['area'] and x['on'] for x in out)})
    return out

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

SOLAR_COST = 17345      # what the panels and battery cost, in pounds, for the payback on the Energy page
# Your bins: recycling is grey, rubbish is green.
BIN_COLOURS = [('food', '#7A5233'), ('garden', '#6B4E2E'), ('recycl', '#8E959E'), ('glass', '#4FD1C5'), ('rubbish', '#2F7A47'), ('refuse', '#2F7A47'), ('general', '#2F7A47')]
# Android/Google TV only reports the app's package name: show the app's real name.
APP_NAMES = {
    'com.amazon.amazonvideo.livingroom': 'Prime Video', 'com.netflix.ninja': 'Netflix', 'com.wbd.stream': 'HBO Max', 'com.disney.disneyplus': 'Disney+',
    'com.google.android.youtube.tv': 'YouTube', 'com.google.android.youtube.tvkids': 'YouTube Kids', 'bbc.iplayer.android': 'BBC iPlayer', 'uk.co.bbc.iplayer': 'BBC iPlayer',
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
    x = (x or '').strip().replace(' (FireTV)', '')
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

# ---------------------------------------------------------------- songs the Echos have played

PLAYED_FILE = os.path.join(DATA_DIR, 'played.json')
try:
    with open(PLAYED_FILE) as f:
        PLAYED = [x for x in json.load(f) if isinstance(x, dict) and x.get('t')][:30]
except (OSError, ValueError):
    PLAYED = []
SONG = {}           # speaker -> (what it is playing, when that began)
PLAYED_SEEN = {'filled': False}

def is_song(a):
    """A real song: it has a performer, and is not one of Spotify's adverts."""
    t, who = (a.get('media_title') or '').strip(), (a.get('media_artist') or '').strip()
    return len(t) > 1 and bool(who) and who.lower() != 'spotify' and not re.match(r'(advert|spotify)', t, re.I)

def played_add(a, at):
    t, who = a['media_title'].strip()[:120], a['media_artist'].strip()[:120]
    old = next((x for x in PLAYED if x['t'] == t and x['a'] == who), None)
    if old:
        PLAYED.remove(old)
    pic = a.get('entity_picture') or ''
    # Only a full web address still works tomorrow; Home Assistant's own links expire.
    PLAYED.insert(0, {'t': t, 'a': who, 'p': pic if pic.startswith('https://') else (old or {}).get('p', ''), 'at': int(at)})
    del PLAYED[30:]

def played_save():
    try:
        with open(PLAYED_FILE + '.tmp', 'w') as f:
            json.dump(PLAYED, f)
        os.replace(PLAYED_FILE + '.tmp', PLAYED_FILE)
    except OSError as ex:
        print('played save: %r' % ex, flush=True)

def played_look(states):
    """Notes each new song. Called whenever something changes."""
    for x in STATE.get('echos', []) + [{'media': e, 'group': False} for e in STATE.get('spotify', [])]:
        st = states.get(x['media'])
        if x['group'] or not st:
            continue
        a = st.get('attributes', {}); key = (st.get('state') == 'playing' and a.get('media_title'), a.get('media_artist'))
        if SONG.get(x['media'], (None,))[0] == key:
            continue
        first = x['media'] not in SONG
        SONG[x['media']] = (key, 0 if first else time.time())
        if key[0] and is_song(a) and not (first and PLAYED and PLAYED[0]['t'] == a['media_title'].strip()):
            played_add(a, time.time()); played_save()

def played_fill():
    """The first time, starts the list from what Home Assistant remembers of the last day."""
    PLAYED_SEEN['filled'] = True
    ents = [x['media'] for x in STATE.get('echos', []) if x['media'] and not x['group']]
    if len(PLAYED) > 3 or not ents:
        return
    PLAYED.clear()
    start = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=1)).strftime('%Y-%m-%dT%H:%M:%S+00:00')
    rows = ha('GET', '/api/history/period/%s?significant_changes_only=0&filter_entity_id=%s' % (urllib.parse.quote(start), ','.join(ents)))
    songs = [(parse_ts(r['last_updated']).timestamp(), r['attributes']) for one in rows for r in one
             if r.get('state') == 'playing' and r.get('attributes') and is_song(r['attributes'])]
    for at, a in sorted(songs, key=lambda q: q[0]):
        played_add(a, at)
    if songs:
        played_save(); changed()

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

def kitchen_echo():
    E = [x for x in STATE.get('echos', []) if x.get('announce') and not x['group']]
    return next((x for x in E if 'kitchen' in (x['area'] or '').lower()), None) or next(iter(E), None)

# ---------------------------------------------------------------- a big meal, step by step
# The plan is static/dinner.json: what to do so many minutes before eating. What has been done, the running timers and the
# time to eat are kept here, so every screen shows the same and a restart loses nothing.

DINNER_FILE = os.path.join(DATA_DIR, 'dinner.json')
DINNER_LOCK = threading.RLock()
DINNER = {'plan': None, 'st': None}

def dinner_load():
    try:
        with open(os.path.join(STATIC, 'dinner.json')) as f:
            p = DINNER['plan'] = json.load(f)
    except Exception:
        return
    st = {}
    try:
        with open(DINNER_FILE) as f:
            st = json.load(f)
    except Exception:
        pass
    if st.get('date') != p['date']:
        st = {'date': p['date']}
    if not isinstance(st.get('serve'), dict):
        # An older file kept one time to eat, for the first meal.
        st['serve'] = {p['meals'][0]['id']: st['serve']} if st.get('serve') else {}
    for m in p['meals']:
        st['serve'].setdefault(m['id'], at_local(p['date'], m['serve']))
    for k, v in (('done', {}), ('start', {}), ('extra', {}), ('timers', []), ('said', []), ('voice', True)):
        st.setdefault(k, v)
    DINNER['st'] = st

def at_local(day, hm):
    h, m = map(int, hm.split(':'))
    d = datetime.date.fromisoformat(day)
    return now().replace(year=d.year, month=d.month, day=d.day, hour=h, minute=m, second=0, microsecond=0).isoformat(timespec='seconds')

def dinner_save():
    tmp = DINNER_FILE + '.tmp'
    with open(tmp, 'w') as f:
        json.dump(DINNER['st'], f)
    os.replace(tmp, DINNER_FILE); changed()

def dinner_end(s, st):
    """When something put on to cook is ready, in seconds: from when it really went on, or None if it has not."""
    t = st['start'].get(s['id'])
    return t + (s.get('mins', 0) + st['extra'].get(s['id'], 0)) * 60 if t else None

def dinner_serves(p, st):
    return {m['id']: parse_ts(st['serve'][m['id']]).timestamp() for m in p['meals']}

def dinner_meal(p, st, t, serves):
    """The meal being made: the first with anything left to do, until the next one has to start."""
    M = p['meals']
    for i, m in enumerate(M[:-1]):
        nxt = max(s['at'] for s in p['steps'] if s.get('meal', M[0]['id']) == M[i + 1]['id'])
        if t < serves[M[i + 1]['id']] - nxt * 60 and any(s['id'] not in st['done'] for s in p['steps'] if s.get('meal', M[0]['id']) == m['id']):
            return m
    return M[-1]

def dinner_due(s, st, by, serves):
    if s.get('after'):
        on = [st['start'].get(a) for a in s['after']]
        if all(on):
            return on[0] + s['plus'] * 60 if s.get('plus') else max(dinner_end(by[a], st) for a in s['after'])
    return serves[s.get('meal', 'dinner')] - s['at'] * 60

def dinner_view(t=None):
    p, st = DINNER['plan'], DINNER['st']
    if not p or not st:
        return None
    t = t or time.time()
    with DINNER_LOCK:
        by = {s['id']: s for s in p['steps']}; serves = dinner_serves(p, st); meal = dinner_meal(p, st, t, serves); serve = serves[meal['id']]; out = []; late = 0
        for s in p['steps']:
            due, end, done = dinner_due(s, st, by, serves), dinner_end(s, st), st['done'].get(s['id'])
            off = s['id'] in st['done'] and any(s['id'] in x.get('after', []) and not x.get('plus') and x['id'] in st['done'] for x in p['steps'])
            out.append({**{k: s[k] for k in ('id', 'title', 'how', 'place', 'mins', 'bar', 'check', 'who', 'probe') if k in s},
                        'meal': s.get('meal', 'dinner'), 'due': round(due), 'done': done, 'start': st['start'].get(s['id']), 'end': round(end) if end else None, 'off': off})
            # Only the slow things decide whether dinner itself is late.
            if s.get('key') and s.get('meal', 'dinner') == meal['id']:
                plan = serve - s['at'] * 60
                late = max(late, (end - plan - s['mins'] * 60) if end and not off else (t - plan) if not done else 0)
        return {'name': p['name'], 'serve': round(serve), 'meal': meal['id'], 'label': meal['label'], 'eat': meal['eat'], 'span': meal['span'],
                'meals': [{'id': m['id'], 'label': m['label'], 'title': m.get('title', m['label']), 'serve': round(serves[m['id']])} for m in p['meals']], 'places': p['places'], 'steps': out, 'timers': st['timers'], 'voice': st['voice'],
                'before': [{**b, 'done': st['done'].get(b['id'])} for b in p.get('before', [])],
                'late': int(-(-late // 300) * 5) if late > 480 else 0, 'near': min(serves.values()) - 36 * 3600 < t < max(serves.values()) + 3 * 3600}

def dinner_do(b):
    act, k, t = b.get('action'), str(b.get('id', '')), time.time()
    with DINNER_LOCK:
        p, st = DINNER['plan'], DINNER['st']
        if not p:
            raise ValueError('no meal planned')
        s = next((x for x in p['steps'] + p.get('before', []) if x['id'] == k), None)
        if act == 'dinner_done' and s:
            if k not in st['done']:
                st['done'][k] = t
                if s.get('mins'): st['start'][k] = t
        elif act == 'dinner_undo' and s:
            st['done'].pop(k, None); st['start'].pop(k, None); st['extra'].pop(k, None)
        elif act == 'dinner_more':
            m = max(-30, min(60, int(b.get('mins', 5))))
            tm = next((x for x in st['timers'] if x['id'] == k), None)
            if tm:
                tm['end'] = max(t, tm['end']) + m * 60 if m > 0 else tm['end'] + m * 60; tm['mins'] = max(1, tm['mins'] + m); tm.pop('rung', None)
            elif s and k in st['start']:
                # "Another ten minutes" counts from now when its time is already up.
                over = max(0, t - dinner_end(s, st)) / 60 if m > 0 else 0
                st['extra'][k] = st['extra'].get(k, 0) + m + over
            else:
                raise ValueError('that is not cooking')
        elif act == 'dinner_move':
            m = dinner_meal(p, st, t, dinner_serves(p, st))['id']
            st['serve'][m] = (parse_ts(st['serve'][m]) + datetime.timedelta(minutes=max(-120, min(180, int(b.get('mins', 0)))))).isoformat(timespec='seconds')
        elif act == 'dinner_timer':
            m = max(1, min(240, int(b.get('mins', 5))))
            st['timers'] = st['timers'][-7:] + [{'id': 'x%d' % int(t * 10), 'label': str(b.get('label') or '%d minutes' % m)[:40], 'mins': m, 'end': t + m * 60}]
        elif act == 'dinner_timer_stop':
            st['timers'] = [x for x in st['timers'] if x['id'] != k]
        elif act == 'dinner_voice':
            st['voice'] = bool(b.get('on'))
        elif act == 'dinner_reset':
            st.update(done={x: v for x, v in st['done'].items() if x.startswith('b_')}, start={}, extra={}, timers=[], said=[])
        else:
            raise ValueError('not allowed')
        dinner_save()

def dinner_talk(t):
    """What to announce this moment. Each thing once for each time it is due; nothing for a plan nobody is following."""
    p, st = DINNER['plan'], DINNER['st']; out = []
    with DINNER_LOCK:
        by = {s['id']: s for s in p['steps']}; serves = dinner_serves(p, st); order = [s['id'] for s in p['steps']]
        going = any(x in by for x in st['done'])
        for s in p['steps']:
            if s['id'] in st['done'] or not s.get('say') or not going and order.index(s['id']) > 2:
                continue
            due = dinner_due(s, st, by, serves); key = '%s@%d' % (s['id'], due // 60)
            if 0 <= t - due < 150 and key not in st['said']:
                st['said'].append(key); out.append(s['say'])
        for x in st['timers']:
            if t >= x['end'] and not x.get('rung'):
                x['rung'] = True; out.append('Timer done: %s.' % x['label'])
        if out:
            dinner_save()
    return out if st['voice'] else []

def dinner_loop():
    while True:
        try:
            say = dinner_talk(time.time()) if DINNER['plan'] else []
            echo = kitchen_echo() if say else None
            if echo:
                ha('POST', '/api/services/notify/send_message', {'entity_id': echo['announce'], 'message': ' '.join(say)})
        except Exception as ex:
            print('dinner: %r' % ex, flush=True)
        time.sleep(2)

def ring_light(S):
    return next((e for e in sorted(S) if e.startswith('light.') and re.search(r'\bdart(board|s)? ?light\b|\bring light\b', (S[e].get('attributes') or {}).get('friendly_name') or '', re.I)), '')

def dart_board(S):
    """The board itself: whether its cameras are watching, and its ring light."""
    b = DART_BASE.get('base'); st = (S.get(b + 'detection_status') or {}).get('state') if b else None; e = ring_light(S)
    if not st and not e:
        return None
    return {'state': 'offline' if st in ('unavailable', 'unknown') else st, 'light_e': e, 'light': S[e]['state'] == 'on' if e else None, 'light_off': bool(e) and S[e]['state'] == 'unavailable'}

def find_dart_base(states):
    last = next((e for e in states if e.startswith('sensor.') and e.endswith('_last_dart')), None)
    DART_BASE['base'] = last[:-len('last_dart')] if last else None

def seg_score(seg):
    """Points for a segment name such as T20, D5, S1, 7, 25 or Bull; None when it is not one of those."""
    g = str(seg or '').upper().replace(' ', '')
    if re.match(r'^(BULL|DB|D25|50|BULLSEYE|INNERBULL)$', g): return 50
    if re.match(r'^(25|SB|S25|OUTERBULL)$', g): return 25
    if re.match(r'^(M\d*|MISS|OUT|OUTSIDE|NONE|0)$', g): return 0
    m = re.match(r'^([TDS]?)(\d{1,2})$', g)
    return int(m.group(2)) * {'T': 3, 'D': 2}.get(m.group(1), 1) if m and 1 <= int(m.group(2)) <= 20 else None

DLOCK = threading.Lock()
HELD = []          # a dart's name that arrived before the count went up: [{'seg', 'score', 't'}]

def darts_look(states):
    b = DART_BASE['base']
    if b and b + 'last_dart' in states:
        with DLOCK:
            track_darts(states[b + 'last_dart'], states.get(b + 'last_dart_score', {}), states.get(b + 'darts_in_visit', {}))

def track_darts(last, score_s, visit_s, t=None):
    """Build up each visit from the board's 'last dart' and 'darts in visit'. The two arrive separately, in either
    order. Two darts in the same bed give no second 'last dart' update, so a dart still unnamed after a second
    is the same as the one before it."""
    global DARTS
    t = t or time.time()
    if DARTS.get('date') != now().date().isoformat():
        DARTS = _darts_blank()
    n = int(num(visit_s.get('state'), 0) or 0)
    seg = last.get('state'); lu = last.get('last_updated') or ''
    named = seg not in (None, 'unknown', 'unavailable', '')
    prev = DARTS.get('n'); DARTS['n'] = n
    if prev is None:
        DARTS['lu'] = lu; return
    v = DARTS['visit']; did = False
    def name(d, r):
        d.update(seg=r['seg'], score=r['score']); d.pop('t', None); count_dart(r['seg'])
    def reading():
        pts = seg_score(seg)
        return {'seg': seg, 'score': pts if pts is not None else int(num(score_s.get('state'), 0) or 0), 't': t}
    if named and lu and lu != DARTS.get('lu'):
        DARTS['lu'] = lu; did = True
        gap = next((d for d in v if d['seg'] == '?'), None)
        if gap: name(gap, reading())
        else: HELD.append(reading())
    def add(k):
        for _ in range(k):
            d = {'seg': '?', 'score': 0, 't': t}; v.append(d)
            if HELD: name(d, HELD.pop(0))
    if n < prev:                                   # darts taken out: finish this visit
        while HELD and v and len(v) < 3:           # the third dart, when the board cleared the count at once
            d = {'seg': '?', 'score': 0}; v.append(d); name(d, HELD.pop(0))
        for d in v:
            if d['seg'] == '?' and named: name(d, reading())
        close_visit(); v = DARTS['visit']; add(n); did = True
    elif n > prev:
        add(n - prev); did = True
    for d in v:
        if d['seg'] == '?' and named and t - d.get('t', t) > 1.0:
            name(d, reading()); did = True
    if HELD and t - HELD[0]['t'] > 1.0:            # never claimed by a count
        r = HELD.pop(0); lv = DARTS.get('last_visit')
        if v and len(v) < 3:
            d = {'seg': '?', 'score': 0}; v.append(d); name(d, r); did = True
        elif not v and n == 0 and lv and len(lv['darts']) < 3 and r['t'] - lv.get('at', 0) < 2:
            lv['darts'].append({'seg': r['seg'], 'score': r['score']}); count_dart(r['seg'])
            lv['total'] += r['score']; DARTS['visits'][-1] = lv['total']; did = True
    if len(v) >= 3 and not any(d['seg'] == '?' for d in v):
        close_visit(); did = True
    if did:
        save_darts(); changed()

def darts_loop():
    """Names the darts that need a moment, and watches the board closely when updates are not live."""
    while True:
        b = DART_BASE['base']
        try:
            if b and CFG.get('token'):
                if STREAM['live']:
                    if HELD or any(d.get('t') for d in DARTS.get('visit', [])):
                        darts_look(STATE['states'])
                else:
                    darts_look({b + x: ha('GET', '/api/states/' + b + x, timeout=3) for x in ('last_dart', 'last_dart_score', 'darts_in_visit')})
        except Exception as ex:
            print('darts watch: %r' % ex, flush=True)
            time.sleep(5)
        time.sleep(0.4)

def close_visit():
    v = DARTS['visit']
    if v:
        tot = sum(d['score'] for d in v)
        DARTS['visits'].append(tot); DARTS['last_visit'] = {'darts': v, 'total': tot, 'at': time.time()}
    DARTS['visit'] = []

def save_darts():
    try:
        with open(DARTS_FILE + '.tmp', 'w') as f:
            json.dump(DARTS, f)
        os.replace(DARTS_FILE + '.tmp', DARTS_FILE)
    except OSError:
        pass

def bin_days(S, today):
    """Rubbish and recycling days, from Home Assistant's own date boxes ("Rubbish day", "Recycling day"). Home Assistant moves each one on after its collection."""
    bins = []
    for e, st in S.items():
        m = re.match(r'input_datetime\.(\w+)_day$', e); name = m and m.group(1).replace('_', ' ').capitalize()
        if not m or not re.search('recycl|rubbish|refuse', name, re.I):
            continue
        try:
            d = datetime.date.fromisoformat((st.get('state') or '')[:10])
        except ValueError:
            continue
        if d >= today:
            bins.append({'name': name, 'date': d.isoformat(), 'days': (d - today).days, 'mine': True, 'colour': next((c for k, c in BIN_COLOURS if k in name.lower()), '#9AA4B2')})
    return sorted(bins, key=lambda b: b['days'])

def build():
    with LOCK:
        S = dict(STATE['states']); A = dict(STATE['areas']); FL = dict(STATE.get('floors', {})); EV = dict(STATE['events']); WX = STATE['weather']
        ok, err, upd = STATE['ok'], STATE['error'], STATE['updated']
    today = now().date()

    # Lights, grouped into rooms by area. Light groups (Hue rooms, HA groups) become the room's master switch.
    rooms = {}
    ring = ring_light(S)            # the dartboard's own light belongs to the board on the Gaming page, not to a room
    lights = [s for e, s in S.items() if e.startswith('light.') and e != ring]
    members, home_of = set(), {}
    for s in lights:
        m = s['attributes'].get('entity_id')
        if isinstance(m, list) and m:
            members.update(m)
            for x in m:                       # a bulb with no room of its own belongs to its group's room
                if A.get(s['entity_id']): home_of.setdefault(x, A[s['entity_id']])
    # A group made in Home Assistant with its members hidden is one light: a pair that always goes on together.
    hidden = STATE.get('hidden', set())
    pairs = {s['entity_id']: s['attributes']['entity_id'] for s in lights
             if not s['attributes'].get('is_hue_group') and isinstance(s['attributes'].get('entity_id'), list) and s['attributes']['entity_id']
             and all(m in S and m in hidden for m in s['attributes']['entity_id'])}
    inside = {m for ms in pairs.values() for m in ms}
    # With no power, a group no longer says which lights are its members. They are still hidden, so its room shows the group alone.
    lost = {A.get(s['entity_id']) for s in lights if s['state'] == 'unavailable' and s['entity_id'] not in hidden and not s['attributes'].get('entity_id') and not s['attributes'].get('is_hue_group')} - {None, ''}
    inside |= {s['entity_id'] for s in lights if s['entity_id'] in hidden and A.get(s['entity_id']) in lost}
    lost_hidden = {A.get(s['entity_id']) for s in lights if s['entity_id'] in hidden}
    for s in sorted(lights, key=lambda s: s['attributes'].get('friendly_name', s['entity_id'])):
        e = s['entity_id']; a = s['attributes']; area = A.get(e) or home_of.get(e) or 'Other'
        if e in inside:
            continue
        # A group that only gathers lights already shown (for Alexa, say) stays out of sight when it loses its power too.
        if e in STATE.get('groups', ()) and e not in pairs and not a.get('entity_id') and area not in lost_hidden:
            continue
        r = rooms.setdefault(area, {'name': area, 'grouped': False, 'lights': [], 'scenes': []})
        modes = a.get('supported_color_modes') or []
        item = {'entity': e, 'name': a.get('friendly_name', e), 'extra': bool(re.search('backlight', a.get('friendly_name', e), re.I)), 'on': s['state'] == 'on', 'unavailable': s['state'] == 'unavailable',
                'dim': any(m not in ('onoff',) for m in modes), 'brightness': round((a.get('brightness') or 0) / 2.55)}
        if e in pairs:
            each = [S[m] for m in pairs[e]]; lit = [m for m in each if m['state'] == 'on']
            item.update(on=bool(lit), unavailable=all(m['state'] == 'unavailable' for m in each),
                        brightness=round(max([m['attributes'].get('brightness') or 0 for m in lit] or [0]) / 2.55))
        elif isinstance(a.get('entity_id'), list) and a.get('entity_id') or a.get('is_hue_group'):
            # A group (a Hue room, say) only repeats what its bulbs do, and can still say "on" when they are all off.
            # Use its bulbs, never the group; keep it only if Home Assistant has none of the bulbs themselves.
            r['grouped'] = True
            if not any(m in S for m in (a.get('entity_id') or [])):
                r['lights'].append(item)
            continue
        r['lights'].append(item)
    for e, s in S.items():
        if e.startswith('scene.') and A.get(e) in rooms and not SKIP_SCENES.search(e + ' ' + s['attributes'].get('friendly_name', '')):
            rooms[A[e]]['scenes'].append({'entity': e, 'name': tidy_name(s['attributes'].get('friendly_name', e)).replace(A[e], '').strip() or 'Scene'})
    for r in rooms.values():
        # A lamp beside a main light works on its own, so it gets its own tile. The only light in a room is that room's light.
        lamps = [l for l in r['lights'] if re.search(r'\blamps?\b', l['name'], re.I)]
        if len(lamps) < sum(1 for l in r['lights'] if not l['extra']):
            for l in lamps: l['extra'] = True
        for l in r['lights']:
            if l['name'].lower().startswith(r['name'].lower() + ' '):
                l['name'] = l['name'][len(r['name']) + 1:]
        r['on'] = sum(1 for l in r['lights'] if l['on'])
        r['count'] = len(r['lights']) or 1
        r['any_on'] = r['on'] > 0
        r['entities'] = [l['entity'] for l in r['lights']]
    rooms = {k: r for k, r in rooms.items() if r['lights']}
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
                      'volume': round((a.get('volume_level') or 0) * 100) if a.get('volume_level') is not None else None,  # a stick has its own level for a Bluetooth headset, so its slider is real too
                      'muted': bool(a.get('is_volume_muted')), 'source': a.get('source'), 'sources': (a.get('source_list') or [])[:30],
                      # A Fire TV's picture is a screenshot, black in most apps: the app's name says more.
                      'adb': 'adb_response' in a, 'picture': '' if 'adb_response' in a else a.get('entity_picture') or '', 'app': app, 'album': a.get('media_album_name') or '',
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
    # The living room's TV is the main one, so any other TV comes after it.
    media = sorted(merged, key=lambda m: m['cat'] == 'video' and not re.search(r'living|lounge', m['area'], re.I))

    # The Echos say one thing everywhere: Home and the menu use the same details as the Media page.
    echos = echo_list(S)
    for was, x in zip(STATE.get('echos', []), echos):
        m = next((q for q in media if q['entity'] == was['media']), None)
        if m and not was['group']:
            m.update({k: x.get(k) or '' for k in ('state', 'title', 'artist', 'album', 'picture')})
            m.update({k: x.get(k) for k in ('duration', 'position', 'position_at')})
            m.update(entity=x.get('amp') or was['media'], volume=x.get('volume'), muted=bool(x.get('muted')), vol_to=x.get('vol_to') or '', echo=True,
                     name=x['name'] + (' \u00b7 ' + x['area'] if x.get('area') else ''))

    # Consoles: remember the last game, so the card has something to show when it's off.
    for m in media:
        if m['cat'] == 'game':
            # Many consoles can only be looked at, so the power button shows only when something can really switch them.
            m['power'] = next((e for e in S if GAME_POWER.search(e)), '') or (m['entity'] if int(m.get('features') or 0) & 384 else '')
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

    bins = bin_days(S, today)

    # Calendars
    cals = []; i = 0
    for e in sorted(S):
        if not e.startswith('calendar.') or 'octopus' in e:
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
        if b.get('date') and not b.get('guess'):
            agenda.append({'cal': 'Bins', 'colour': b['colour'], 'summary': 'Bins: ' + b['name'], 'start': b['date'], 'end': b['date'], 'allday': True, 'location': ''})
    agenda.sort(key=lambda v: (v['start'][:10], not v['allday'], v['start']))
    agenda = [v for v in agenda if v['start'][:10] <= (today + datetime.timedelta(days=13)).isoformat() and (v['end'] or v['start'])[:10] >= today.isoformat()]

    # Energy (Octopus)
    elec = {k: sensor(S, OE + k + '$') for k in ('current_rate', 'current_accumulative_cost', 'current_accumulative_consumption', 'current_demand')}
    gas = {k: sensor(S, OG + k + '$') for k in ('current_rate', 'current_accumulative_cost', 'current_accumulative_consumption_kwh')}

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
    soc = first_of(S, sig('battery_state_of_charge', 'ess_soc')); soc = sensor(S, '^' + re.escape(soc['entity_id']) + '$') if soc else None
    battery = {'soc': soc} if soc else None

    # Live power for the house picture (kW). Sigenergy names are matched loosely;
    # taken from its Home Assistant integration (battery: + charging, grid: + buying).
    def kw(*names):
        x = first_of(S, sig(*names)); v = num(x['state']) if x else None
        return None if v is None else round(v / 1000.0 if x['attributes'].get('unit_of_measurement') == 'W' else v, 2)
    power = {'solar': kw('pv_power', 'photovoltaic_power'), 'home': kw('consumed_power', 'load_power'),
             'battery': kw('battery_power', 'ess_power'), 'grid': kw('grid_active_power', 'grid_sensor_active_power')}
    if all(v is None for v in power.values()):
        power = None
    house = [n for n in HOUSE_NAMES if os.path.isfile(os.path.join(HOUSE_DIR, n + '.jpg'))]
    # Changes with the pictures, so a screen knows when the artwork it has kept is out of date.
    house_v = '-'.join('%x' % int(os.path.getmtime(os.path.join(HOUSE_DIR, n + '.jpg'))) for n in house)

    # System
    system = []
    for e, s in sorted(S.items()):
        if e.startswith('switch.') and 'adguard' in e and 'dhcp' not in e and 'query_log' not in e:
            system.append({'entity': e, 'name': s['attributes'].get('friendly_name', e).replace('AdGuard Home ', ''), 'on': s['state'] == 'on'})

    weather = None
    if WX and WX['entity'] in S:
        w = S[WX['entity']]; wa = w['attributes']; sun = S.get('sun.sun', {}).get('attributes', {})
        weather = {'state': w['state'], 'temp': wa.get('temperature'), 'unit': wa.get('temperature_unit', '°C'),
                   'feels': wa.get('apparent_temperature', WX.get('feels')), 'wind': wa.get('wind_speed'), 'gust': wa.get('wind_gust_speed', WX.get('gust')),
                   'bearing': wa.get('wind_bearing'), 'humidity': wa.get('humidity'), 'pressure': wa.get('pressure'),
                   'uv': WX['uv'] if WX.get('uv') is not None else wa.get('uv_index'), 'dew': wa.get('dew_point'), 'cloud': wa.get('cloud_coverage'),
                   'wind_unit': wa.get('wind_speed_unit', 'km/h'), 'sunrise': sun.get('next_rising'), 'sunset': sun.get('next_setting'),
                   'sun_up': S.get('sun.sun', {}).get('state') == 'above_horizon', 'sun_el': None if sun.get('elevation') is None else round(sun['elevation']),
                   'hourly': WX.get('hourly', []), 'daily': WX.get('daily', [])}

    health = health_view(S, media)
    return {'ok': ok, 'error': err, 'updated': upd, 'now': now().isoformat(timespec='seconds'), 'rooms': room_list, 'lights_on': lights_on,
            'media': media, 'bins': bins, 'calendars': cals, 'agenda': agenda, 'elec': elec, 'gas': gas, 'energy': ENERGY['view'], 'payback': {'cost': SOLAR_COST},
            'solar': solar, 'battery': battery, 'system': system, 'net': net_view(S, (health or {}).get('wifi') or ()), 'health': health, 'safe': safe_view(S), 'weather': weather, 'power': power, 'home3d': bool(H3D['data']), 'house': house, 'house_v': house_v, 'windows': CFG.get('windows') or [], 'every_room': STATE.get('every_room', []), 'room_floors': {r: (STATE.get('floors') or {}).get(r, '') for r in set(STATE.get('every_room', [])) | set((STATE.get('areas') or {}).values()) if r}, 'night': dict(NIGHT, **(CFG.get('night') or {})), 'darts': darts, 'coffee': CFG.get('coffee_url', COFFEE), 'timetable': CFG.get('timetable_url') or '',
            'dinner': dinner_view(), 'echo_recent': ECHO_RECENT, 'played': PLAYED[:12], 'night_usual': dict(NIGHT, **(CFG.get('night') or {}))['usual'] or USUAL['watts'], 'night_auto': USUAL['watts'],
            'shopping': {'items': SHOP['items']} if SHOP['entity'] else None,
            'projects': PROJ['items'],
            'cameras': cameras(S), 'gear': gear(S) + machines(), 'air': room_air(S), 'boys': TT['now'],
            'fryer': {'baskets': sorted(FRYER['baskets'].values(), key=lambda b: b['n']), 'sync': FRYER['sync'], 'floor': next((f for f in (place(e) for e in S if 'air_fryer' in e or 'airfryer' in e) if f), ''), 'area': next((STATE['areas'][e] for e in S if re.search('air_?fryer', e) and STATE['areas'].get(e)), '')} if FRYER['seen'] else None,
            'echos': echos,
            'board': dart_board(S) if darts else None,
            'dart_day': {'visit': DARTS.get('visit', []), 'last': DARTS.get('last_visit'), 'visits': len(DARTS.get('visits', [])),
                         'best': max(DARTS.get('visits') or [0]), 'counts': DARTS.get('counts', {}), 'avg': round(sum(DARTS['visits']) / len(DARTS['visits']), 1) if DARTS.get('visits') else None,
                         'tons': sum(1 for v in DARTS.get('visits', []) if v >= 100), 'max': sum(1 for v in DARTS.get('visits', []) if v == 180)} if darts else None}

VIEW = {'version': None, 'at': 0, 'hash': '', 'body': b''}
VLOCK = threading.Lock()

def view():
    """The page's data and a fingerprint of it. Rebuilt only after a change (or every 30 s, for things that depend on the time)."""
    with VLOCK:
        ver = STATE['version']
        if VIEW['version'] != ver or time.time() - VIEW['at'] > 30:
            v = build()
            stamp = {k: v.pop(k) for k in ('now', 'updated')}
            h = hashlib.md5(json.dumps(v, sort_keys=True).encode()).hexdigest()[:16]
            v.update(stamp, v=h)
            VIEW.update(version=ver, at=time.time(), hash=h, body=json.dumps(v).encode())
        return VIEW['hash'], VIEW['body']

def view_when_changed(have, wait=25):
    """Hold the request until there is something new to show, so screens update at once without asking over and over."""
    end = time.time() + wait
    while True:
        seen = STATE['version']
        h, body = view()
        if h != have:
            return body
        left = end - time.time()
        if left <= 0:
            return json.dumps({'same': True, 'updated': STATE['updated']}).encode()
        with COND:
            if STATE['version'] == seen:
                COND.wait(left)
        time.sleep(0.08)                      # gather changes that arrive together (a whole room switching off)

def echo_state(st, own=None, media=''):
    if not st:
        return {'state': '', 'title': '', 'artist': '', 'picture': ''}
    a = st.get('attributes', {}); state = st.get('state', '')
    # Alexa Media Player can go on saying "playing" after the music stops. The other Alexa integration notices, so when it
    # went quiet after this song began, the music has stopped.
    if state == 'playing' and own and own.get('state') == 'idle':
        quiet, began = parse_ts(own.get('last_changed') or ''), parse_ts(st.get('last_changed') or '')
        if quiet and began and quiet.timestamp() > max(began.timestamp(), SONG.get(media, (0, 0))[1]) + 5:
            return {'state': 'idle', 'title': '', 'artist': '', 'picture': '', 'volume': round(a['volume_level'] * 100) if a.get('volume_level') is not None else None, 'muted': bool(a.get('is_volume_muted'))}
    # How far through the song it is. Alexa Media Player does not say, but the other Alexa integration does.
    t = a if a.get('media_duration') else (own or {}).get('attributes', {}) if (own or {}).get('state') == state else {}
    return {'duration': t.get('media_duration') or None, 'position': t.get('media_position'), 'position_at': t.get('media_position_updated_at') or '',
            'state': state, 'album': a.get('media_album_name') or '', 'shuffle': a.get('shuffle'), 'repeat': a.get('repeat'), 'title': a.get('media_title') or '', 'artist': a.get('media_artist') or '',
            'picture': a.get('entity_picture') or '', 'volume': round(a['volume_level'] * 100) if a.get('volume_level') is not None else None,
            'muted': bool(a.get('is_volume_muted')), 'source_app': a.get('source') or a.get('media_content_provider') or ''}

def echo_list(S):
    out = [dict(x, **echo_state(S.get(x['media']), S.get(x['own']) if x.get('own') and x['own'] != x['media'] else None, x['media'])) for x in STATE.get('echos', [])]
    sp = next((S[e] for e in STATE.get('spotify', []) if e in S and S[e].get('state') in ('playing', 'paused') and S[e]['attributes'].get('media_title')), None)
    one = [x for x in out if not x['group']]
    if not sp or not one or (sp['state'] == 'paused' and any(x['state'] == 'playing' for x in one)):
        return out
    # Music started from the Spotify app: Spotify says what and where, so the card shows that and its buttons go to Spotify.
    plain = lambda t: re.sub(r"^\w+['\u2019]s ", '', str(t or '')).strip().lower()
    where = sp['attributes'].get('source') or ''
    x = next((q for q in one if plain(q['name']) == plain(where)), None)
    here = x is not None; x = x or one[0]; vol = x.get('volume'); name = x['name']; area = x['area']
    speaker = next((e for e in (x.get('amp'), x['media'], x.get('own')) if e and S.get(e, {}).get('state') not in (None, 'unavailable') and S[e]['attributes'].get('volume_level') is not None), '') if here else ''
    x.update(echo_state(sp), amp=sp['entity_id'], spotify=True)
    if speaker:
        # The speaker's own volume and mute. Spotify hears of a change made on the Echo late, sometimes refuses one, and cannot mute.
        a = S[speaker]['attributes']; x.update(vol_to=speaker, volume=round(a['volume_level'] * 100), muted=bool(a.get('is_volume_muted')))
    elif x.get('volume') is None:
        x['volume'] = vol
    x.update(name=name if here else (where or 'Spotify'), area=area if here else '')
    return out

# ---------------------------------------------------------------- cameras

CAM_PART = re.compile(r'_(live_view|last_recording|live|snapshot)$')
SKIP_CAMS = re.compile(r'birdseye|_map$|vacuum|^camera\.test(_|$)', re.I)
# Words that say which view of a camera this is. Without them, "Front Door Stream" and "Front Door Snapshot" are one camera.
CAM_VIEW = re.compile(r'[\s_-]*\b(live ?view|last recording|snapshots?|stream|fluent|clear|main|sub|hd|sd)$', re.I)
CAM_LOG = {}        # camera -> [[iso time, 'ding' or 'motion'], ...] newest first, last two days

def cam_base(e):
    return CAM_PART.sub('', e.split('.', 1)[1])

def cam_name(S, e):
    n = (S[e]['attributes'].get('friendly_name') or cam_base(e).replace('_', ' ')).strip()
    while CAM_VIEW.sub('', n) not in ('', n):
        n = CAM_VIEW.sub('', n).strip()
    return n

def cam_groups(S):
    """Every way of seeing one camera, together: {id: [entities]}. The same doorbell can arrive through Ring, an add-on and Frigate."""
    out = {}
    for e in sorted(S):
        if e.startswith('camera.') and not SKIP_CAMS.search(e):
            out.setdefault(re.sub(r'[^a-z0-9]+', '_', cam_name(S, e).lower()).strip('_') or cam_base(e), []).append(e)
    return out

def cam_events(S, b, ents=()):
    """The entities that say when this camera's bell was pressed or saw movement."""
    out = {}
    bases = [b] + [cam_base(e) for e in ents if cam_base(e) != b]
    for kind, names in (('ding', ('event.%s_ding', 'event.%s_doorbell', 'sensor.%s_last_ding')), ('motion', ('event.%s_motion', 'sensor.%s_last_motion', 'sensor.%s_last_activity'))):
        out[kind] = next((n % x for x in bases for n in names if n % x in S), None)
    return out

def cameras(S):
    """One entry per camera, however many entities it has: the best live view and the freshest still picture."""
    cams = []
    for b, ents in cam_groups(S).items():
        c = {'id': b, 'live': '', 'pic': '', 'name': cam_name(S, ents[0]), 'key': '', 'online': False, 'bell': False, 'recorded': False, 'snap': ''}
        up = [e for e in ents if S[e]['state'] not in ('unavailable', 'unknown')]
        c['online'] = bool(up); at = lambda e: S[e]['attributes']
        # Ring's own live view first: it needs nothing else to be running.
        live = [e for e in up if int(at(e).get('supported_features') or 0) & 2 and not e.endswith('_last_recording')]
        c['live'] = next(iter(sorted(live, key=lambda e: (not e.endswith('_live_view'), e))), '')
        # A snapshot is a recent picture; Ring's own still is only the last recording, and needs a Ring plan.
        pics = sorted(up, key=lambda e: (not e.endswith('_snapshot'), not e.endswith('_last_recording'), 'last_video_id' in at(e), e))
        if pics:
            e = c['pic'] = pics[0]
            if 'last_video_id' in at(e):
                c['recorded'] = True; c['key'] = str(at(e).get('last_video_id') or '')
            elif e.endswith('_snapshot') and num(at(e).get('timestamp')):
                t = num(at(e)['timestamp']); t = t / 1000 if t > 1e11 else t
                c['snap'] = datetime.datetime.fromtimestamp(t, datetime.timezone.utc).isoformat(timespec='seconds'); c['key'] = str(int(t))
        c['shot'] = next((k for k in ['button.%s_take_snapshot' % x for x in [b] + [cam_base(e) for e in ents]] if k in S), '')
        ev = cam_events(S, b, ents)
        for kind, e in ev.items():
            t = parse_ts(S[e]['state']) if e else None
            c[kind] = t.isoformat(timespec='seconds') if t else ''
        c['bell'] = bool(ev['ding'])
        bat = next((S[k]['state'] for k in ['sensor.%s_battery' % x for x in [b] + [cam_base(e) for e in ents]] if k in S), None)
        c['battery'] = num(bat, None)
        pics = PICS.get(b, [])
        c['log'] = visits(cam_seen(b, c, pics), pics)[:30]
        c['pics'] = len(pics); c['clips'] = [x['id'] for x in pics[:40] if x['clip']]
        cams.append(c)
    return sorted(cams, key=lambda c: (not c['bell'], c['name']))

def cam_seen(b, c, pics):
    """Everything to list for a camera: its history, what it reports this moment, and any recent picture that neither accounts for."""
    log = {tuple(x) for x in CAM_LOG.get(b, [])}
    log |= {(c[k], k) for k in ('motion', 'ding') if c[k]}
    since = now() - datetime.timedelta(days=2)
    log = {x for x in log if parse_ts(x[0]) >= since}
    used = {pic_for(pics, t) for t, _ in log}
    at = [parse_ts(t) for t, _ in log]
    for x in pics:
        t = parse_ts(x['t'])
        if t >= since and x['id'] not in used and not any(-3 <= (t - a).total_seconds() <= PIC_WAIT for a in at):
            log.add((x['t'], x['kind']))
    return log

def visits(log, pics):
    """One line for each visit, newest first. A doorbell can report movement, the bell and movement again for the same person."""
    out = []
    for t, kind in sorted(log):
        at = parse_ts(t)
        if out and (at - out[-1]['last']).total_seconds() <= PIC_WAIT:
            v = out[-1]; v['last'] = at; v['all'].append(t)
            if kind == 'ding': v['kind'] = kind
        else:
            out.append({'t': t, 'last': at, 'kind': kind, 'all': [t]})
    clips = {x['id'] for x in pics if x['clip']}
    for v in out:
        found = [i for i in (pic_for(pics, t) for t in v['all']) if i]
        v['pic'] = next((i for i in found if i in clips), found[0] if found else '')
    return [[v['t'], v['kind'], v['pic']] for v in reversed(out)]

def refresh_cam_log(S):
    start = now() - datetime.timedelta(days=2)
    for b, ents in cam_groups(S).items():
        got = set()
        for kind, e in cam_events(S, b, ents).items():
            if not e:
                continue
            q = '/api/history/period/' + urllib.parse.quote(start.isoformat(timespec='seconds')) + '?' + urllib.parse.urlencode(
                {'filter_entity_id': e, 'end_time': now().isoformat(timespec='seconds'), 'minimal_response': '', 'no_attributes': ''})
            rows = ha('GET', q, timeout=20) or []
            for r in (rows[0] if rows and isinstance(rows[0], list) else rows):
                t = parse_ts(r.get('state'))
                if t and t >= start:
                    got.add((t.isoformat(timespec='seconds'), kind))
        CAM_LOG[b] = [list(x) for x in sorted(got, reverse=True)[:40]]

# ---------------------------------------------------------------- saved camera pictures
# Home Assistant keeps only a camera's newest still. The ones taken for movement or the bell are saved here for a week,
# and for good once someone marks them to keep.

PICS = {}           # camera -> [{'id', 't', 'kind', 'keep'}] newest first
PIC_DAYS = 7
PIC_MAX = 1500      # for each camera, in case something sets it off all day
PIC_FREE = 500 * 1024 * 1024    # leave at least this much of the disk alone
PIC_WAIT = 90       # a still taken up to this many seconds after the movement belongs to it
# An automation in Home Assistant may record each movement as clip_00 to clip_19 (.jpg and .mp4), numbered by the time in
# steps of two minutes and written over in turn. They are copied from there, and used instead of a still from the camera.
CLIP_SRC = os.environ.get('HOMEDASH_CLIPS', '/media/local/doorbell/clip_%02d')
CLIP_MAX = 60 * 1024 * 1024
CLIPS_MAX = 2 * 1024 * 1024 * 1024     # all of them together, for each camera
PIC_FILE = re.compile(r'^(\d{8}T\d{6}Z-(motion|ding))(\.keep)?\.jpg$')
PIC_LOCK = threading.Lock()

def pics_load():
    out = {}
    for b in (os.listdir(PICS_DIR) if os.path.isdir(PICS_DIR) else []):
        d = os.path.join(PICS_DIR, b)
        if re.fullmatch(r'[a-z0-9_]+', b) and os.path.isdir(d):
            rows = []
            for f in os.listdir(d):
                if f.endswith('.tmp'): os.remove(os.path.join(d, f))      # left by a restart half way through
            for m in filter(None, map(PIC_FILE.match, os.listdir(d))):
                t = datetime.datetime.strptime(m.group(1)[:16], '%Y%m%dT%H%M%SZ').replace(tzinfo=datetime.timezone.utc)
                rows.append({'id': m.group(1), 't': t.isoformat(timespec='seconds'), 'kind': m.group(2), 'keep': bool(m.group(3)),
                             'clip': os.path.isfile(os.path.join(d, m.group(0)[:-4] + '.mp4')), 'rang': os.path.isfile(os.path.join(d, m.group(1) + '.rang'))})
            out[b] = sorted(rows, key=lambda x: x['id'], reverse=True)
    PICS.clear(); PICS.update(out)

def pic_path(b, i, ext='.jpg'):
    """The file for one saved picture or clip, or None. Only names this program made are ever looked up."""
    x = next((x for x in PICS.get(b, []) if x['id'] == i), None)
    return os.path.join(PICS_DIR, b, i + ('.keep' if x['keep'] else '') + ext) if x and (ext == '.jpg' or x['clip']) else None

def pic_for(pics, t):
    """The picture that goes with one line of the camera's history."""
    t = parse_ts(t)
    near = [(abs((parse_ts(x['t']) - t).total_seconds()), x['id']) for x in pics if -3 <= (parse_ts(x['t']) - t).total_seconds() <= PIC_WAIT]
    return min(near)[1] if near else ''

def pics_tidy():
    old = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=PIC_DAYS)).isoformat(timespec='seconds')
    with PIC_LOCK:
        for b in list(PICS):
            loose = [x for x in PICS[b] if not x['keep']]
            gone = {x['id'] for x in loose if x['t'] < old} | {x['id'] for x in loose[PIC_MAX:]}
            total = 0
            for x in PICS[b]:
                if x['clip']:
                    try: total += os.path.getsize(pic_path(b, x['id'], '.mp4'))
                    except OSError: pass
                    if total > CLIPS_MAX and not x['keep']: gone.add(x['id'])
            for i in gone:
                for ext in ('.jpg', '.mp4', '.rang'):
                    try: os.remove(os.path.join(PICS_DIR, b, i + ext))
                    except FileNotFoundError: pass
            if gone:
                PICS[b] = [x for x in PICS[b] if x['id'] not in gone]; changed()

def pic_keep(b, i, keep):
    with PIC_LOCK:
        path = pic_path(b, i)
        if not path:
            raise ValueError('That picture has gone')
        for ext in ('.mp4', '.jpg'):
            old = pic_path(b, i, ext)
            if old: os.replace(old, os.path.join(PICS_DIR, b, i + ('.keep' if keep else '') + ext))
        PICS[b] = [dict(x, keep=keep) if x['id'] == i else x for x in PICS[b]]

def pic_fetch(c):
    req = urllib.request.Request(CFG['ha_url'].rstrip('/') + '/api/camera_proxy/' + c['pic'], headers={'Authorization': 'Bearer ' + CFG['token']})
    with urllib.request.urlopen(req, timeout=10) as r:
        data = r.read()
    return data, hashlib.sha256(data).hexdigest()

def pic_store(b, t, kind, data):
    d = os.path.join(PICS_DIR, b); os.makedirs(d, exist_ok=True)
    if shutil.disk_usage(d).free < PIC_FREE:
        print('camera pictures: the disk is nearly full, so this one was not saved', flush=True); return
    i = pic_id(t, kind)
    with PIC_LOCK:
        if not any(x['id'] == i for x in PICS.get(b, [])):
            with open(os.path.join(d, i + '.tmp'), 'wb') as f:
                f.write(data)
            os.replace(os.path.join(d, i + '.tmp'), os.path.join(d, i + '.jpg'))
            x = {'id': i, 't': t.isoformat(timespec='seconds'), 'kind': kind, 'keep': False, 'clip': False, 'rang': kind == 'ding'}
            PICS[b] = sorted(PICS.get(b, []) + [x], key=lambda x: x['id'], reverse=True)
    changed()

def pic_id(t, kind):
    return t.astimezone(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ-') + kind

def clip_get(t, ext, out=None):
    """One of Home Assistant's recordings, if it was made for the movement at time t. The names are used again, so its date decides."""
    req = urllib.request.Request(CFG['ha_url'].rstrip('/') + CLIP_SRC % (int(t.timestamp()) // 120 % 20) + ext, headers={'Authorization': 'Bearer ' + CFG['token']})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            made = email.utils.parsedate_to_datetime(r.headers['Last-Modified']).timestamp(); there = email.utils.parsedate_to_datetime(r.headers['Date']).timestamp()
            size = int(r.headers.get('Content-Length') or 0)
            if made < int(t.timestamp()) or made > t.timestamp() + 180 or there - made < (3 if out else 1) or not 0 < size <= CLIP_MAX:
                return None
            if not out:
                return r.read()
            with open(out, 'wb') as f:
                shutil.copyfileobj(r, f)
            if os.path.getsize(out) == size:
                return True
            os.remove(out)
    except urllib.error.HTTPError as e:
        if e.code != 404: raise
    except (TypeError, ValueError):
        pass
    return None

def clip_look(c, t, age, mem):
    """Copy the picture and then the recording Home Assistant made for this movement. True once there is a picture from it."""
    b = c['id']; i = pic_id(t, 'motion'); have = next((x for x in PICS.get(b, []) if x['id'] == i), None)
    if age < 5 or age > 240 or (have and have['clip']) or time.time() - mem.get('tried', 0) < 5:
        return bool(have)
    mem['tried'] = time.time()
    if not have:
        data = clip_get(t, '.jpg')
        if data and data.startswith(b'\xff\xd8'):
            pic_store(b, t, 'motion', data)
        have = next((x for x in PICS.get(b, []) if x['id'] == i), None)
    elif age >= 36 and shutil.disk_usage(PICS_DIR).free > PIC_FREE + CLIP_MAX:
        tmp = os.path.join(PICS_DIR, b, i + '.mp4.tmp')
        if clip_get(t, '.mp4', tmp):
            with PIC_LOCK:
                x = next((x for x in PICS.get(b, []) if x['id'] == i), None)
                if x:
                    os.replace(tmp, os.path.join(PICS_DIR, b, i + ('.keep' if x['keep'] else '') + '.mp4'))
                    PICS[b] = [dict(y, clip=True) if y['id'] == i else y for y in PICS[b]]
            changed()
    return bool(have)

def pic_save(c, t, kind, last):
    """Fetch the still and save it. The picture can reach Home Assistant a moment after its time does, so an unchanged one is asked for again."""
    for wait in (1, 2, 3):
        time.sleep(wait)
        data, h = pic_fetch(c)
        if data.startswith(b'\xff\xd8') and h != last:
            break
    else:
        return last
    pic_store(c['id'], t, kind, data)
    return h

def pic_rang(b, t):
    """Remember that the bell was pressed during this recording, for after the history has gone."""
    for x in PICS.get(b, []):
        if not x['rang'] and -5 <= (t - parse_ts(x['t'])).total_seconds() <= PIC_WAIT:
            with PIC_LOCK:
                open(os.path.join(PICS_DIR, b, x['id'] + '.rang'), 'w').close()
                PICS[b] = [dict(y, rang=True) if y['id'] == x['id'] else y for y in PICS[b]]
            changed()

def pic_look(c, mem):
    """Save this camera's still if it was taken for movement or the bell; ask for one if none has come."""
    ev = sorted((parse_ts(c[k]), k) for k in ('motion', 'ding') if c[k])
    snap = parse_ts(c['snap']) if c['snap'] and not c['recorded'] else None
    clip = False
    if c['bell'] and c['motion']:
        # Someone may set it off again while the last one is still being recorded, so follow each for a few minutes.
        at = parse_ts(c['motion']); recent = mem.setdefault('recent', {}); recent.setdefault(at, {})
        for t in [t for t in recent if t != at and (now() - t).total_seconds() > 240]:
            del recent[t]
        for t, m in sorted(recent.items()):
            got = clip_look(c, t, (now() - t).total_seconds(), m)
            if t == at: clip = got
    if c['ding']:
        pic_rang(c['id'], parse_ts(c['ding']))
    since = lambda t: (snap - t).total_seconds() if snap else -1e9
    if snap and c['key'] != mem.get('key'):
        mine = [k for t, k in ev if -3 <= since(t) <= PIC_WAIT and not (clip and k == 'motion')]
        if mine:
            mem['hash'] = pic_save(c, snap, 'ding' if 'ding' in mine else 'motion', mem.get('hash'))
        else:
            time.sleep(1); mem['hash'] = pic_fetch(c)[1]     # not one to save, but the next one must differ from it
        mem['key'] = c['key']
    if ev and c['shot'] and c['online']:
        t = ev[-1][0]; age = (now() - t).total_seconds()
        # Home Assistant may be asking already, and a battery doorbell answers only once it stops filming (about 17 seconds).
        if 30 <= age <= 60 and since(t) < -3 and not (clip and abs((t - parse_ts(c['motion'])).total_seconds()) < 60) and mem.get('asked') != t:
            mem['asked'] = t; CAM_SHOT[c['id']] = time.time()
            ha('POST', '/api/services/button/press', {'entity_id': c['shot']})

def pics_loop():
    mem = {}; tidied = 0
    while True:
        try:
            if time.time() - tidied > 3600:
                tidied = time.time(); pics_tidy()
            for c in cameras(STATE['states']) if STATE['ok'] else []:
                try:
                    pic_look(c, mem.setdefault(c['id'], {}))
                except Exception as ex:
                    print('camera picture: %r' % ex, flush=True)
        except Exception as ex:
            print('camera pictures: %r' % ex, flush=True)
        time.sleep(2)

class HAWS:
    """A small WebSocket client for Home Assistant (live camera video can only be set up that way)."""
    def __init__(self):
        u = urlparse(CFG['ha_url']); tls = u.scheme == 'https'
        self.s = socket.create_connection((u.hostname, u.port or (443 if tls else 80)), timeout=10)
        if tls:
            self.s = ssl.create_default_context().wrap_socket(self.s, server_hostname=u.hostname)
        key = base64.b64encode(os.urandom(16)).decode()
        self.s.sendall(('GET /api/websocket HTTP/1.1\r\nHost: %s\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: %s\r\nSec-WebSocket-Version: 13\r\n\r\n' % (u.netloc, key)).encode())
        self.f = self.s.makefile('rb'); self.n = 0; self.wl = threading.Lock()
        if b' 101 ' not in self.f.readline():
            raise OSError('Home Assistant refused the connection')
        while self.f.readline().strip():
            pass
        self.recv(); self.send({'type': 'auth', 'access_token': CFG['token']}, False)
        if self.recv().get('type') != 'auth_ok':
            raise OSError('Home Assistant refused the token')

    def frame(self, op, data):
        mask = os.urandom(4); n = len(data)
        head = bytes([0x80 | op]) + (bytes([0x80 | n]) if n < 126 else bytes([0x80 | 126]) + struct.pack('>H', n) if n < 65536 else bytes([0x80 | 127]) + struct.pack('>Q', n))
        with self.wl:
            self.s.sendall(head + mask + bytes(c ^ mask[i & 3] for i, c in enumerate(data)))

    def send(self, msg, number=True):
        if number:
            self.n += 1; msg = dict(msg, id=self.n)
        self.frame(1, json.dumps(msg).encode()); return self.n

    def recv(self):
        buf = b''
        while True:
            h = self.f.read(2)
            if len(h) < 2:
                raise OSError('closed')
            n = h[1] & 127
            if n == 126: n = struct.unpack('>H', self.f.read(2))[0]
            elif n == 127: n = struct.unpack('>Q', self.f.read(8))[0]
            data = self.f.read(n); op = h[0] & 15
            if op == 9: self.frame(10, data)
            elif op == 8: raise OSError('closed')
            elif op in (0, 1):
                buf += data
                if h[0] & 0x80:
                    return json.loads(buf)

    def close(self):
        try: self.s.shutdown(socket.SHUT_RDWR)
        except OSError: pass
        self.s.close()

LIVE = {}           # one entry per live view being watched
LIVE_MAX = 180      # seconds; a battery doorbell should not be left streaming

# ---------------------------------------------------------------- the house in 3D
# Home 3D (a Home Assistant integration) draws the house. This server hands its page the plan, the program files and the
# states of what is in the house, so no screen needs to sign in to Home Assistant. The plan is only ever kept in memory.
H3D = {'rev': None, 'data': None, 'ids': (), 'at': 0}
H3D_FILES = {}
H3D_ID = re.compile(r'"((?:light|media_player|climate|humidifier|switch|sensor|binary_sensor|cover|fan)\.[a-z0-9_]+)"')
H3D_ROOM = re.compile(r'^(light|media_player|climate|humidifier|sensor)\.')
H3D_DO = {'light': ('turn_on', 'turn_off', 'toggle'), 'humidifier': ('turn_on', 'turn_off', 'toggle'), 'climate': ('set_temperature', 'set_hvac_mode'),
          'media_player': ('turn_on', 'turn_off', 'toggle', 'media_play', 'media_pause', 'media_play_pause', 'media_stop', 'media_next_track', 'media_previous_track', 'volume_set', 'volume_mute', 'volume_up', 'volume_down')}
H3D_WITH = ('brightness', 'brightness_pct', 'color_temp_kelvin', 'rgb_color', 'hs_color', 'xy_color', 'transition', 'volume_level', 'is_volume_muted', 'temperature', 'hvac_mode')

def h3d_look():
    """Fetch the plan when it has changed."""
    ws = HAWS()
    try:
        def ask(kind):
            n = ws.send({'type': kind})
            while True:
                m = ws.recv()
                if m.get('id') == n and m.get('type') == 'result':
                    if not m.get('success'):
                        raise LookupError((m.get('error') or {}).get('code'))
                    return m['result']
        homes = ask('home_3d/homes/list'); home = next((h for h in homes['homes'] if h['id'] == homes['active']), None)
        if not home: raise LookupError('no home')
        if H3D['data'] and home['revision'] == H3D['rev'] and time.time() - H3D['at'] < 3600: return
        got = ask('home_3d/building/get'); areas = {a['area_id']: a['name'] for a in ask('config/area_registry/list')}
    finally:
        ws.close()
    plan = got['building']
    if not any(f.get('rooms') for f in plan.get('floors', [])): raise LookupError('nothing drawn')
    used = {r.get('area_id') for f in plan['floors'] for r in f['rooms']} - {None}
    named = set(H3D_ID.findall(json.dumps({k: v for k, v in plan.items() if k != 'recipes'})))
    fresh = got['revision'] != H3D['rev']
    H3D.update(rev=got['revision'], at=time.time(), named=named, areas={k: v for k, v in areas.items() if k in used},
               data={k: got.get(k) for k in ('building', 'revision', 'version', 'build', 'protocol', 'home_id', 'home_name', 'pack_styles')})
    if fresh: print('house in 3D: plan %s' % got['revision'], flush=True)
    changed()

def h3d_loop():
    while True:
        try:
            if STATE['ok']: h3d_look()
        except LookupError:                   # not installed, or nothing drawn yet
            if H3D['data']: H3D.update(rev=None, data=None); changed()
        except Exception as ex:
            print('house in 3D: %r' % ex, flush=True)
        time.sleep(30 if STATE['ok'] else 3)

def h3d_ids(S):
    """What the house may show and switch: what is placed in the plan, and what is in its rooms. Lights that are only a group of others stay out."""
    if not H3D['data']: return {}
    by = {v: k for k, v in H3D['areas'].items()}; where = STATE.get('areas', {}); skip = set(STATE.get('hidden', ())) | set(STATE.get('groups', ()))
    out = {}
    for e in S:
        a = by.get(where.get(e))
        if e in H3D['named'] or (a and H3D_ROOM.match(e) and e not in skip and 'entity_id' not in S[e]['attributes']):
            out[e] = a
    return out

def h3d_state(have, wait=25):
    """The states of those, held back until one of them changes."""
    end = time.time() + wait
    while True:
        seen = STATE['version']; S = STATE['states']; ids = h3d_ids(S)
        st = {e: {'entity_id': e, 'state': S[e]['state'], 'last_changed': S[e].get('last_changed'), 'last_updated': S[e].get('last_changed'),
                  'attributes': {k: v for k, v in S[e]['attributes'].items() if 'token' not in k and 'picture' not in k}} for e in ids}
        if 'sun.sun' in S:
            u = S['sun.sun']; st['sun.sun'] = {'entity_id': 'sun.sun', 'state': u['state'], 'last_changed': u.get('last_changed'), 'last_updated': u.get('last_changed'),
                                               'attributes': {k: round(v) if isinstance(v, float) else v for k, v in u['attributes'].items() if k in ('elevation', 'azimuth', 'rising')}}
        out = {'rev': H3D['rev'], 'states': st, 'where': ids}
        h = hashlib.md5(json.dumps(out, sort_keys=True).encode()).hexdigest()[:16]; left = end - time.time()
        if h != have: return dict(out, v=h)
        if left <= 0: return {'same': True}
        with COND:
            if STATE['version'] == seen: COND.wait(left)
        time.sleep(0.08)

def h3d_do(b):
    """A press in the house: only on what the house shows, and only the plain things a light, a speaker or a heater does."""
    d, s = str(b.get('domain', '')), str(b.get('service', '')); data = b.get('data') if isinstance(b.get('data'), dict) else {}
    t = b.get('target') if isinstance(b.get('target'), dict) else {}
    es = data.get('entity_id') or t.get('entity_id') or []; es = [es] if isinstance(es, str) else es
    ids = h3d_ids(STATE['states'])
    if not isinstance(es, list) or not es or not all(isinstance(e, str) and e in ids for e in es): raise ValueError('That cannot be switched from here')
    for k in {e.split('.')[0] for e in es}:
        if d not in (k, 'homeassistant') or s not in H3D_DO.get(k, ()): raise ValueError('That cannot be switched from here')
    send = {k: data[k] for k in H3D_WITH if k in data}
    for k in sorted({e.split('.')[0] for e in es}):
        ha('POST', '/api/services/%s/%s' % (k, s), dict(send, entity_id=[e for e in es if e.split('.')[0] == k]))
    return {'ok': True}

def h3d_file(path, query):
    """One of Home 3D's program files. Those named after their content are kept, packed, so a second screen gets them at once."""
    keep = bool(re.search(r'-[A-Z0-9]{8}\.js$', path)) or 'v=' in query
    if (path, query) in H3D_FILES: return H3D_FILES[(path, query)]
    with urllib.request.urlopen(CFG['ha_url'].rstrip('/') + '/api/home_3d/files/' + path + ('?' + query if query else ''), timeout=15) as r:
        raw, kind, cache = r.read(), r.headers.get('Content-Type', 'application/octet-stream'), r.headers.get('Cache-Control', 'no-store')
    pack = re.search(r'\.(js|json|css|svg)$', path) is not None
    out = (gzip.compress(raw, 6) if pack else raw, kind, cache, pack)
    if keep:
        if len(H3D_FILES) > 250: H3D_FILES.clear()
        H3D_FILES[(path, query)] = out
    return out

class LiveView(threading.Thread):
    """Passes a browser's video set-up messages to Home Assistant and back. The video itself does not go through here."""
    def __init__(self, entity):
        super().__init__(daemon=True)
        self.id = secrets.token_hex(8); self.entity = entity; self.out = []; self.cv = threading.Condition()
        self.session = None; self.waiting = []; self.seen = self.start_at = time.time(); self.ws = HAWS(); self.ws.s.settimeout(LIVE_MAX + 30)

    def ice(self):
        i = self.ws.send({'type': 'camera/webrtc/get_client_config', 'entity_id': self.entity})
        while True:
            m = self.ws.recv()
            if m.get('id') == i:
                return (m.get('result') or {}) if m.get('success') else {}

    def offer(self, sdp):
        self.sub = self.ws.send({'type': 'camera/webrtc/offer', 'entity_id': self.entity, 'offer': sdp}); self.start()

    def put(self, m):
        with self.cv:
            self.out.append(m); self.cv.notify_all()

    def candidate(self, c):
        if self.session: self.ws.send({'type': 'camera/webrtc/candidate', 'entity_id': self.entity, 'session_id': self.session, 'candidate': c})
        else: self.waiting.append(c)

    def run(self):
        try:
            while True:
                m = self.ws.recv()
                if m.get('id') != self.sub:
                    continue
                if m.get('type') == 'result' and not m.get('success'):
                    self.put({'type': 'error', 'message': (m.get('error') or {}).get('message', 'No live view')}); break
                ev = m.get('event')
                if ev:
                    if ev.get('type') == 'session':
                        self.session = ev.get('session_id')
                        for c in self.waiting: self.candidate(c)
                        self.waiting = []
                    else:
                        self.put(ev)
        except Exception as ex:
            self.put({'type': 'error', 'message': 'The live view ended', 'why': repr(ex)[:80]})

    def after(self, n, wait=20):
        self.seen = time.time(); end = self.seen + wait
        with self.cv:
            while len(self.out) <= n and time.time() < end:
                self.cv.wait(end - time.time())
            return self.out[n:]

    def stop(self):
        LIVE.pop(self.id, None); self.ws.close()

def live_sweeper():
    """Ends a live view that was left running, or whose screen went away."""
    while True:
        time.sleep(5)
        for v in list(LIVE.values()):
            if time.time() - v.start_at > LIVE_MAX or time.time() - v.seen > 40:
                v.put({'type': 'error', 'message': 'Stopped after 3 minutes to save the battery' if time.time() - v.start_at > LIVE_MAX else 'Stopped'})
                v.stop()

# ---------------------------------------------------------------- actions

GAME_POWER = re.compile(r'^switch\.(\w*(ps5|ps4|playstation|xbox)\w*)_power$')     # from an add-on such as PS5-MQTT

def do_action(b):
    e = str(b.get('entity', '')); act = b.get('action'); S = STATE['states']
    if str(act).startswith('dinner_'):
        return dinner_do(b)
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
    if act == 'cam_shot':
        c = next((x for x in cameras(S) if x['id'] == str(b.get('id', ''))), None)
        if not c or not c['shot']:
            raise ValueError('This camera cannot take a picture')
        if time.time() - CAM_SHOT.get(c['id'], 0) < 60:      # easy on the doorbell's battery, however many screens ask
            return {'ok': True}
        CAM_SHOT[c['id']] = time.time()
        return call('button', 'press', {'entity_id': c['shot']})
    if act == 'pic_keep':
        return pic_keep(str(b.get('id', '')), str(b.get('pic', '')), bool(b.get('keep')))
    if act == 'shop_tick':
        return shop_tick(str(b.get('uid', '')), bool(b.get('done')))
    if act == 'shop_add':
        text = re.sub(r'\s+', ' ', str(b.get('text', ''))).strip()[:80]
        if not text or not SHOP['entity']:
            raise ValueError('Nothing to add')
        r = call('todo', 'add_item', {'entity_id': SHOP['entity'], 'item': text}); SHOP['stale'] = True; POKE.set()
        return r
    if act == 'proj_tick':
        return proj_tick(str(b.get('uid', '')), bool(b.get('done')))
    if act == 'proj_add':
        text = re.sub(r'\s+', ' ', str(b.get('text', ''))).strip()[:120]
        if not text or PROJ['items'] is None:
            raise ValueError('Nothing to add')
        r = call('todo', 'add_item', {'entity_id': PROJ_LIST, 'item': text, 'description': 'Project: Ideas'}); PROJ['at'] = 0; POKE.set()
        return r
    if act in ('machine_start', 'machine_clear'):
        if e not in MACHINES:
            raise ValueError('unknown machine')
        return machine_set(e, act == 'machine_start')
    if act == 'machine_dry' and e == 'washer':
        # Emptied and going on the airer. Marking the washing as up starts the airer, and the dehumidifier with it (Home Assistant does both).
        # With an earlier load still up, the airer is started by itself, unless it is already going.
        g = next((g for g in gear(S) if g['kind'] == 'wash'), None)
        if not g or g['offline'] or g['gone']:
            raise ValueError('The airer is offline')
        if not g['on']: call('input_boolean', 'turn_on', {'entity_id': WASHING})
        else: CFG['dry_from'] = time.time(); save_conf()
        if g['on'] and not g['heat']: call('switch', 'turn_on', {'entity_id': g['airer']})
        # A light to hang it by. Should that fail, the drying has still started.
        lamps = [x for x in S if x.startswith('light.') and g.get('area') and STATE.get('areas', {}).get(x) == g['area'] and S[x]['state'] == 'off']
        try:
            if lamps: call('light', 'turn_on', {'entity_id': lamps})
        except Exception as ex:
            print('light for the washing: %r' % ex, flush=True)
        return machine_set(e, False)        # only once Home Assistant has taken it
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
        if act == 'toggle' and (S.get(e) or {}).get('state') == 'idle' and 'adb_response' in S[e]['attributes']:
            return call('media_player', 'turn_off', {'entity_id': e})  # Home Assistant's own toggle takes idle for off; a Fire TV is awake.
        if act in simple: return call('media_player', simple[act], {'entity_id': e})
        if act == 'mute': return call('media_player', 'volume_mute', {'entity_id': e, 'is_volume_muted': bool(b.get('value'))})
        if act == 'volume': return call('media_player', 'volume_set', {'entity_id': e, 'volume_level': max(0, min(100, int(b.get('value', 0)))) / 100})
        if act == 'shuffle': return call('media_player', 'shuffle_set', {'entity_id': e, 'shuffle': bool(b.get('value'))})
        if act == 'repeat': return call('media_player', 'repeat_set', {'entity_id': e, 'repeat': 'all' if b.get('value') else 'off'})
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
    if e == WASHING and e in S and act in ('wash_up', 'wash_down'):
        return call('input_boolean', 'turn_on' if act == 'wash_up' else 'turn_off', {'entity_id': e})
    outlet = d == 'switch' and ((S.get(e) or {}).get('attributes') or {}).get('device_class') == 'outlet'
    if act == 'toggle' and (outlet or d in ('fan', 'humidifier') and e in S):
        return call(d, 'toggle', {'entity_id': e})
    if d == 'climate' and act == 'target' and e in S:
        return call('climate', 'set_temperature', {'entity_id': e, 'temperature': max(5.0, min(25.0, float(b.get('value', 18))))})
    if act == 'toggle' and e in S and GAME_POWER.search(e):
        return call('switch', 'toggle', {'entity_id': e})
    if d == 'switch' and 'adguard' in e and 'dhcp' not in e and act == 'toggle':
        return call('switch', 'toggle', {'entity_id': e})
    raise ValueError('not allowed')

# ---------------------------------------------------------------- web

MIME = {'.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
        '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.mp3': 'audio/mpeg', '.ttf': 'font/ttf'}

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
        try:
            self.reply(code, body, ctype, extra)
        except (BrokenPipeError, ConnectionResetError):
            pass                              # the screen went away while waiting

    def reply(self, code, body, ctype, extra):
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
        m = re.match(r'^/static/fonts/([a-z-]+\.woff2)$', p)
        if m and os.path.isfile(os.path.join(STATIC, 'fonts', m.group(1))):
            with open(os.path.join(STATIC, 'fonts', m.group(1)), 'rb') as f:
                return self.send(200, f.read(), 'font/woff2', {'Cache-Control': 'max-age=31536000'})
        m = re.match(r'^/static/wx/([a-z-]+)\.svg$', p)
        if m:
            # name-still.svg is the same icon without movement: only the big one on a page needs to animate.
            still = m.group(1).endswith('-still')
            path = os.path.join(STATIC, 'wx', re.sub(r'-still$', '', m.group(1)) + '.svg')
            if not os.path.isfile(path):
                return self.send(404, {'error': 'not found'})
            with open(path) as f:
                svg = f.read()
            if still:
                svg = re.sub(r'<(animate\w*)\b[^>]*?/>', '', svg)
                svg = re.sub(r'<(animate\w*)\b.*?</\1>', '', svg, flags=re.S)
            return self.send(200, svg, MIME['.svg'], {'Cache-Control': 'max-age=604800'})
        if p.startswith('/static/'):
            return self.static(os.path.basename(p))
        if p == '/api/coffee':
            return self.send(200, {'favourites': CFG.get('coffee_favs', COFFEE_FAVS)})
        if p == '/coffee':
            return self.send(302, '', extra={'Location': '/coffee/'})
        m = re.match(r'^/coffee/((?:assets/|art/)?[A-Za-z0-9_-][A-Za-z0-9_.-]*)?$', p)
        if m:
            path = os.path.join(STATIC, 'coffee', m.group(1) or 'index.html')
            if not os.path.isfile(path):
                return self.send(404, {'error': 'not found'})
            with open(path, 'rb') as f:
                # Files under assets carry their version in their name.
                return self.send(200, f.read(), MIME.get(os.path.splitext(path)[1], 'application/octet-stream'),
                                 {'Cache-Control': 'max-age=31536000, immutable'} if p.startswith('/coffee/assets/') else None)
        if p == '/house':
            return self.send(200, house_page(), MIME['.html'])
        m = re.match(r'^/house/(night|midday|peak)\.jpg$', p)
        if m:
            path = os.path.join(HOUSE_DIR, m.group(1) + '.jpg')
            if not os.path.isfile(path):
                return self.send(404, {'error': 'no picture'})
            with open(path, 'rb') as f:
                return self.send(200, f.read(), 'image/jpeg', {'Cache-Control': 'max-age=86400'})
        m = re.match(r'^/api/pics/([a-z0-9_]+)$', p)
        if m:
            return self.send(200, {'pics': PICS.get(m.group(1), []), 'days': PIC_DAYS})
        m = re.match(r'^/pics/([a-z0-9_]+)/([0-9TZ]+-[a-z]+)(\.jpg|\.mp4)$', p)
        if m:
            return self.pic(*m.groups())
        m = re.match(r'^/api/speed/([1-8])$', p)
        if m:
            return self.send(200, SPEED_BLOB * int(m.group(1)), 'application/octet-stream')
        if p == '/api/view':
            q = urllib.parse.parse_qs(urlparse(self.path).query)
            have = (q.get('v') or [''])[0]
            return self.send(200, view_when_changed(have) if have else view()[1])
        if p == '/health':
            return self.send(200, {'ok': True, 'ha': STATE['ok']})
        if p == '/home3d':
            return self.static('home3d.html')
        if p == '/api/home3d/plan':
            if not H3D['data']: return self.send(404, {'error': 'no plan'})
            return self.send(200, dict(H3D['data'], areas=H3D['areas']))
        if p == '/api/home3d/state':
            return self.send(200, h3d_state((urllib.parse.parse_qs(urlparse(self.path).query).get('v') or [''])[0]))
        m = re.match(r'^/api/home_3d/files/((?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_-][A-Za-z0-9_.-]*)$', p)
        if m:
            q = urlparse(self.path).query
            if not re.fullmatch(r'[A-Za-z0-9_=&.%-]{0,200}', q): return self.send(404, {'error': 'not found'})
            try:
                body, kind, cache, packed = h3d_file(m.group(1), q)
            except Exception:
                return self.send(404, {'error': 'not found'})
            if packed and 'gzip' not in self.headers.get('Accept-Encoding', ''): body, packed = gzip.decompress(body), False
            return self.send(200, body, kind, dict({'Cache-Control': cache}, **({'Content-Encoding': 'gzip'} if packed else {})))
        m = re.match(r'^/api/live/([0-9a-f]{16})$', p)
        if m:
            v = LIVE.get(m.group(1)); q = urllib.parse.parse_qs(urlparse(self.path).query)
            return self.send(200, {'messages': v.after(int((q.get('n') or ['0'])[0])), 'open': v.id in LIVE}) if v else self.send(404, {'error': 'ended'})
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
            # Pictures only: this uses the dashboard's own token, so nothing else in Home Assistant may be reached.
            if not re.match(r'^/api/(media_player_proxy|image_proxy|camera_proxy)/[a-z_]+\.[a-z0-9_]+(/[^/?.]+)?(\?|$)', q):
                return self.send(404, {'error': 'not found'})
            try:
                req = urllib.request.Request(CFG['ha_url'].rstrip('/') + q, headers={'Authorization': 'Bearer ' + CFG['token']})
                with urllib.request.urlopen(req, timeout=8) as r:
                    return self.send(200, r.read(), r.headers.get('Content-Type', 'image/jpeg'))
            except Exception:
                return self.send(404, {'error': 'no picture'})
        self.send(404, {'error': 'not found'})

    def pic(self, b, i, ext):
        try:
            f = open(pic_path(b, i, ext) or '', 'rb')
        except OSError:
            return self.send(404, {'error': 'no picture'})
        with f:
            size = os.fstat(f.fileno()).st_size; a, z, code = 0, size - 1, 200
            extra = {'Cache-Control': 'private, max-age=86400', 'Accept-Ranges': 'bytes'}
            if urlparse(self.path).query == 'save':
                t = datetime.datetime.strptime(i[:16], '%Y%m%dT%H%M%SZ').replace(tzinfo=datetime.timezone.utc).astimezone(TZ)
                extra['Content-Disposition'] = 'attachment; filename="%s %s%s"' % (b.replace('_', ' ').title(), t.strftime('%Y-%m-%d %H-%M-%S'), ext)
            # Phones ask for a video piece by piece.
            r = re.fullmatch(r'bytes=(\d*)-(\d*)', self.headers.get('Range') or '')
            if r and (r.group(1) or r.group(2)):
                a = int(r.group(1)) if r.group(1) else max(0, size - int(r.group(2)))
                z = min(size - 1, int(r.group(2))) if r.group(1) and r.group(2) else size - 1
                if a > z:
                    return self.send(416, '', extra={'Content-Range': 'bytes */%d' % size})
                code = 206; extra['Content-Range'] = 'bytes %d-%d/%d' % (a, z, size)
            try:
                self.send_response(code)
                for k, v in dict(extra, **{'Content-Type': 'video/mp4' if ext == '.mp4' else 'image/jpeg', 'Content-Length': str(z - a + 1)}).items():
                    self.send_header(k, v)
                self.end_headers(); f.seek(a); left = z - a + 1
                while left > 0:
                    d = f.read(min(65536, left))
                    if not d: break
                    self.wfile.write(d); left -= len(d)
            except (BrokenPipeError, ConnectionResetError):
                pass                          # the viewer was closed

    def static(self, name):
        path = os.path.join(STATIC, name)
        if not os.path.isfile(path):
            return self.send(404, {'error': 'not found'})
        with open(path, 'rb') as f:
            self.send(200, f.read(), MIME.get(os.path.splitext(name)[1], 'application/octet-stream'))

    def do_POST(self):
        p = urlparse(self.path).path
        n = int(self.headers.get('Content-Length') or 0)
        if n > 8 * 1024 * 1024:
            return self.send(413, {'error': 'too big'})
        raw = self.rfile.read(n) if n else b''
        # A page on another web site must not be able to press buttons here.
        origin = self.headers.get('Origin')
        if origin and origin != 'null' and urlparse(origin).netloc != self.headers.get('Host'):
            return self.send(403, {'error': 'not allowed'})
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
        if p == '/api/known':
            mac = next((m for m in WIFI if wifi_id(m) == b.get('id')), None)
            if not mac: return self.send(404, {'error': 'not found'})
            WIFI[mac]['ok'] = True; wifi_save(); changed()
            return self.send(200, {'ok': True})
        if p == '/api/speed':
            v = b.get('mbps')
            if isinstance(v, bool) or not isinstance(v, (int, float)) or not 0.1 <= v <= 10000:
                return self.send(400, {'error': 'bad request'})
            SPEED.update(mbps=round(v) if v >= 1 else 1, at=time.time()); changed()
            return self.send(200, {'ok': True})
        if p == '/api/windows':
            # Which room is behind each window of the house picture. Kept with the settings, never in the code.
            out = []
            for w in (b.get('windows') or [])[:60]:
                try:
                    out.append({'x': round(float(w['x']), 1), 'y': round(float(w['y']), 1), 'room': str(w['room'])[:60]})
                except (KeyError, TypeError, ValueError):
                    return self.send(400, {'error': 'bad request'})
            CFG['windows'] = out; save_conf(); changed()
            return self.send(200, {'ok': True})
        if p == '/api/coffee':
            i, on = b.get('id'), b.get('on')
            if not isinstance(i, str) or not re.fullmatch(r'[\w.-]{1,80}', i) or not isinstance(on, bool):
                return self.send(400, {'error': 'bad request'})
            CFG['coffee_favs'] = ([x for x in CFG.get('coffee_favs', COFFEE_FAVS) if x != i] + ([i] if on else []))[-40:]; save_conf()
            return self.send(200, {'favourites': CFG['coffee_favs']})
        if p == '/api/night':
            t = r'([01]\d|2[0-3]):[0-5]\d'
            if not isinstance(b.get('on'), bool) or not all(isinstance(b.get(k), str) and re.fullmatch(t, b[k]) for k in ('from', 'to')):
                return self.send(400, {'error': 'Please give both times'})
            u = b.get('usual', dict(NIGHT, **(CFG.get('night') or {}))['usual'])
            if isinstance(u, bool) or not isinstance(u, int) or not (u == 0 or 20 <= u <= 5000):
                return self.send(400, {'error': 'Please give a number of watts'})
            CFG['night'] = {**{k: b[k] for k in ('on', 'from', 'to')}, 'usual': u}; save_conf(); changed()
            return self.send(200, {'ok': True})
        if p == '/api/bin':
            # A collection day changed by hand. Home Assistant keeps it.
            n, d = b.get('name'), b.get('date') or ''
            if not isinstance(n, str) or not 0 < len(n) <= 40 or not isinstance(d, str):
                return self.send(400, {'error': 'Which bin, and which day?'})
            try:
                if d: d = datetime.date.fromisoformat(d).isoformat()
            except ValueError:
                return self.send(400, {'error': 'That is not a date'})
            box = 'input_datetime.%s_day' % re.sub(r'\W+', '_', n.lower())
            if box not in (STATE.get('states') or {}):
                return self.send(400, {'error': 'Which bin, and which day?'})
            try:
                ha('POST', '/api/services/input_datetime/set_datetime', {'entity_id': box, 'date': d or '2000-01-01'}); POKE.set()
                return self.send(200, {'ok': True})
            except Exception:
                return self.send(502, {'error': 'Home Assistant did not take it'})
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
        if p == '/api/home3d/do':
            try:
                h3d_do(b)
                if not STREAM['live']: threading.Timer(0.4, POKE.set).start()
                return self.send(200, {'ok': True})
            except ValueError as e:
                return self.send(400, {'error': str(e)})
            except Exception as e:
                return self.send(502, {'error': 'Home Assistant did not accept that (%s)' % e.__class__.__name__})
        if p == '/api/do':
            try:
                do_action(b)
                if not STREAM['live']:
                    threading.Timer(0.4, POKE.set).start()
                changed()
                return self.send(200, {'ok': True})
            except ValueError as e:
                return self.send(400, {'error': str(e)})
            except Exception as e:
                return self.send(502, {'error': 'Home Assistant did not accept that (%s)' % e.__class__.__name__})
        if p == '/api/live':
            e = str(b.get('entity', ''))
            if e not in [c['live'] for c in cameras(STATE['states']) if c['live']]:
                return self.send(400, {'error': 'This camera has no live view'})
            try:
                v = LiveView(e); conf = v.ice(); LIVE[v.id] = v
                return self.send(200, {'id': v.id, 'config': conf})
            except Exception as ex:
                print('live view: %r' % ex, flush=True)
                return self.send(502, {'error': 'Could not start the live view'})
        m = re.match(r'^/api/live/([0-9a-f]{16})/(offer|candidate|stop)$', p)
        if m:
            v = LIVE.get(m.group(1))
            if not v:
                return self.send(404, {'error': 'ended'})
            if m.group(2) == 'offer': v.offer(str(b.get('sdp', '')))
            elif m.group(2) == 'candidate': v.candidate(b.get('candidate') or {})
            else: v.stop()
            return self.send(200, {'ok': True})
        if p == '/api/admin/update':
            subprocess.Popen(['systemctl', 'start', '--no-block', 'homedash-update.service'])
            return self.send(200, {'ok': True, 'started': True})
        self.send(404, {'error': 'not found'})

if __name__ == '__main__':
    pics_load()
    dinner_load(); threading.Thread(target=dinner_loop, daemon=True).start()
    threading.Thread(target=pics_loop, daemon=True).start()
    threading.Thread(target=poll_loop, daemon=True).start()
    threading.Thread(target=darts_loop, daemon=True).start()
    threading.Thread(target=timetable_loop, daemon=True).start()
    threading.Thread(target=stream_loop, daemon=True).start()
    threading.Thread(target=live_sweeper, daemon=True).start()
    threading.Thread(target=h3d_loop, daemon=True).start()
    print('Home dashboard on port %d, data in %s' % (PORT, DATA_DIR), flush=True)
    ThreadingHTTPServer(('0.0.0.0', PORT), H).serve_forever()
