/* Home dashboard: pages drawn from /api/view, which the server builds from Home Assistant. */
(function () {
  'use strict';
  var V = null, page = (location.hash || '#home').slice(1), busyUntil = 0, lastJson = '';
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); }
  function f1(n) { return n == null ? '–' : (Math.round(n * 10) / 10).toFixed(1); }
  function pence(s) { return s && s.value != null ? (s.value * 100).toFixed(1) + 'p' : '–'; }
  function pounds(s) { return s && s.value != null ? '£' + s.value.toFixed(2) : '–'; }
  function kwh(s) { return s && s.value != null ? f1(s.value) : '–'; }

  var I = {
    home: 'M3 11l9-7 9 7v9H3zM9 20v-6h6v6',
    lights: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z',
    media: 'M3 5h18v12H3zM8 21h8M12 17v4',
    energy: 'M13 2L4 14h7l-1 8 9-12h-7z',
    solar: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
    battery: 'M3 8h15a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM22 11v2M6 11v2M9 11v2',
    tariff: 'M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8zM7.5 7.5h.01',
    calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
    bins: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
    weather: 'M7 18h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6.1 11.5 3.5 3.5 0 0 0 7 18z',
    system: 'M3 12h4l3-8 4 16 3-8h4',
    power: 'M12 3v9M6.3 6.3a8 8 0 1 0 11.4 0',
    play: 'M7 5l12 7-12 7z', prev: 'M6 5v14M18 5L8 12l10 7z', next: 'M18 5v14M6 5l10 7-10 7z',
    volup: 'M4 9h4l5-4v14l-5-4H4zM17 9v6M14 12h6', voldn: 'M4 9h4l5-4v14l-5-4H4zM15 12h5', mute: 'M4 9h4l5-4v14l-5-4H4zM16 9l5 6M21 9l-5 6',
    pause: 'M8 5v14M16 5v14', music: 'M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM21 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
    off: 'M3 3l18 18M9 18h6M10 21h4M8.2 8.2A6 6 0 0 0 8.5 13.9c.6.5 1 1.2 1 2.1h5c0-.4.1-.8.2-1.1M17.6 13.5A6 6 0 0 0 9.4 3.6'
  };
  function ic(n, s) { return '<svg width="' + (s || 20) + '" height="' + (s || 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + I[n] + '"/></svg>'; }

  function dayName(iso, long) {
    var d = new Date(iso.slice(0, 10) + 'T12:00:00'), t = new Date(); t.setHours(12, 0, 0, 0);
    var diff = Math.round((d - t) / 864e5);
    if (diff === 0) return 'Today'; if (diff === 1) return 'Tomorrow';
    return d.toLocaleDateString('en-GB', long ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' });
  }
  function binWhen(b) { return b.days == null ? (b.text || '') : b.days === 0 ? 'Today' : b.days === 1 ? 'Tomorrow' : dayName(b.date, true); }
  function hhmm(iso) { return iso && iso.length > 10 ? iso.slice(11, 16) : ''; }

  /* ---------------- navigation ---------------- */
  function pages() {
    var b = V.bins[0], bin = b && b.days != null && b.days <= 1 ? (b.days === 0 ? 'bins today' : 'bins tmrw') : '';
    var p = [['home', 'Home', ''], ['lights', 'Lights', V.lights_on ? V.lights_on + ' on' : 'all off'], ['media', 'Media', mediaVal()],
      ['energy', 'Energy', pence(V.elec.current_rate)], ['calendar', 'Calendar', bin || (todayCount() ? todayCount() + ' today' : '')]];
    if (V.weather) p.push(['weather', 'Weather', V.weather.temp != null ? Math.round(V.weather.temp) + '°' : '']);
    p.push(['system', 'System', V.ok ? 'OK' : 'check']);
    return p;
  }
  var OLD_PAGES = { tariff: 'energy', solar: 'energy', battery: 'energy', bins: 'calendar' };
  function inApp(x) { return x.state === 'on' && x.app && x.app !== 'Home screen'; }
  function active(x) { return x.state === 'playing' || inApp(x); }
  function mediaVal() { var n = V.media.filter(active).length; return n ? n + ' on now' : ''; }
  function todayCount() { var t = new Date().toISOString().slice(0, 10); return V.agenda.filter(function (e) { return e.start.slice(0, 10) === localISO() && e.cal !== 'Bins'; }).length; }
  function localISO() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function drawNav() {
    $('nav').innerHTML = pages().map(function (p) {
      return '<button class="nav" data-go="' + p[0] + '"' + (page === p[0] ? ' aria-current="page"' : '') + '>' + ic(p[0]) + '<span class="lab">' + p[1] + '</span><span class="val">' + esc(p[2]) + '</span></button>';
    }).join('');
    $('conn').innerHTML = '<span class="dot' + (V.ok ? '' : ' bad') + '"></span>' + (V.ok ? 'Live from Home Assistant' : 'Not connected');
  }

  /* ---------------- pages ---------------- */
  function header(t, sub) { return '<div class="ptop"><span class="num">' + clockText() + '</span><span class="small">' + esc(dateText()) + '</span></div><header class="pg"><h1 class="num">' + t + '</h1><span class="sub">' + (sub || '') + '</span></header>'; }
  function notConnected() { return V.ok ? '' : '<div class="note" style="border-color:var(--bad);color:var(--ink)">' + esc(V.error) + ' <a href="/setup" style="color:var(--solar)">Set up</a></div>'; }

  function skyFor(h) {
    if (h < 6 || h >= 21) return 'linear-gradient(160deg,#0B1424 0%,#111C33 55%,#1A2540 100%)';
    if (h < 9) return 'linear-gradient(160deg,#2B3A5C 0%,#C9785A 70%,#F2B279 100%)';
    if (h < 17) return 'linear-gradient(160deg,#2E6BB0 0%,#5FA0DA 60%,#A9D2F2 100%)';
    return 'linear-gradient(160deg,#1E2A4A 0%,#7A4A6A 60%,#E08A5A 100%)';
  }
  function houseSvg(lit) {
    var win = lit ? '#F5C66A' : '#26303C';
    return '<svg class="house" viewBox="0 0 320 240" aria-hidden="true">' +
      '<path d="M20 120L120 50l100 70v110H20z" fill="#1A222D"/><path d="M220 120l80-40v120l-80 30z" fill="#141B24"/>' +
      '<path d="M10 124L120 46l110 78" fill="none" stroke="#2C3846" stroke-width="8" stroke-linejoin="round"/><path d="M120 46l70-34 110 68-80 44z" fill="#0F151D"/>' +
      '<rect x="48" y="140" width="40" height="34" rx="3" fill="' + win + '"/><rect x="150" y="140" width="40" height="34" rx="3" fill="' + win + '"/>' +
      '<rect x="98" y="168" width="30" height="62" rx="3" fill="#0D1218"/></svg>';
  }
  /* The house picture from the design, with live energy flows drawn over it. */
  var SCENE_BG = { night: '#080B10', midday: 'linear-gradient(180deg,#76A0C4,#5C7A96)', peak: '#110F15' };
  var FLOWS = {
    sh: ['M309.0 269.6 Q420.8 184.4 532.7 234.4', '#F5B841'], sb: ['M309.0 269.6 Q480.9 219.6 652.9 318.1', '#F5B841'],
    sg: ['M309.0 269.6 Q247.2 219.6 185.4 313.4', '#F5B841'], bh: ['M652.9 318.1 Q592.8 184.4 532.7 234.4', '#4FD18B'],
    bg: ['M652.9 318.1 Q419.1 263.4 185.4 313.4', '#4FD18B'], gh: ['M185.4 313.4 Q359.1 184.4 532.7 234.4', '#5AA9FF'],
    gb: ['M185.4 313.4 Q419.1 263.4 652.9 318.1', '#5AA9FF']
  };
  function sceneMode(h) {
    var want = (h >= 7 && h < 16) ? 'midday' : (V.lights_on > 0 ? 'peak' : 'night');
    var have = V.house || [];
    if (have.indexOf(want) >= 0) return want;
    return have.length ? have[0] : null;
  }
  function livePower() {
    if (V.power) return V.power;
    var d = V.elec && V.elec.current_demand && V.elec.current_demand.value;
    if (d == null) return null;
    return { solar: null, battery: null, home: d / 1000, grid: d / 1000, meterOnly: true };
  }
  function houseScene(mode) {
    var P = livePower(), act = [];
    if (P) {
      var so = P.solar || 0, bt = P.battery || 0, gr = P.grid || 0, on = 0.05;
      if (so > on) act.push('sh');
      if (so > on && bt > on) act.push('sb');
      if (so > on && gr < -on) act.push('sg');
      if (bt < -on) act.push('bh');
      if (bt < -on && gr < -on && so <= on) act.push('bg');
      if (gr > on) act.push('gh');
      if (gr > on && bt > on && so <= on) act.push('gb');
    }
    var k = function (v) { return v == null ? '–' : Math.abs(v).toFixed(1) + ' kW'; };
    var svg = '<svg class="scene-art" viewBox="0 0 1080 542" role="img" aria-label="The house">' +
      '<image href="/house/' + mode + '.jpg" x="0" y="0" width="1080" height="542"/>';
    if (P) {
      svg += '<g transform="translate(0,-130) scale(1.2)">' + act.map(function (a) {
        var f = FLOWS[a];
        return '<path d="' + f[0] + '" fill="none" stroke="' + f[1] + '" stroke-width="2" stroke-opacity=".3"/><path d="' + f[0] + '" class="fl" stroke="' + f[1] + '"/>';
      }).join('') + '</g>' +
        '<g fill="none" stroke="rgba(230,234,240,.45)" stroke-width="1.5"><polyline points="371,194 371,120 200,120 200,96"/><polyline points="639,151 639,96"/>' +
        '<polyline points="783,252 960,252 960,420"/><polyline points="222,246 120,246 120,420"/></g>' +
        '<circle cx="371" cy="194" r="9" fill="#F5B841"/><circle cx="639" cy="151" r="9" fill="#E6EAF0"/><circle cx="783" cy="252" r="9" fill="#4FD18B"/><circle cx="222" cy="246" r="9" fill="#5AA9FF"/>' +
        '<g class="scene-lbl">' +
        '<text x="40" y="66" class="v">' + k(P.solar) + '</text><text x="40" y="90" fill="#F5B841">SOLAR</text>' +
        '<text x="600" y="66" class="v">' + k(P.home) + '</text><text x="600" y="90" fill="#E6EAF0">HOME</text>' +
        '<text x="1040" y="468" class="v" text-anchor="end">' + k(P.battery) + (V.battery && V.battery.soc.value != null ? ' · ' + Math.round(V.battery.soc.value) + '%' : '') + '</text>' +
        '<text x="1040" y="492" fill="#4FD18B" text-anchor="end">BATTERY · ' + ((P.battery || 0) > 0.05 ? 'CHARGING' : (P.battery || 0) < -0.05 ? 'DISCHARGING' : 'IDLE') + '</text>' +
        '<text x="40" y="468" class="v">' + k(P.grid) + '</text><text x="40" y="492" fill="#5AA9FF">GRID · ' + ((P.grid || 0) > 0.05 ? 'IMPORTING' : (P.grid || 0) < -0.05 ? 'EXPORTING' : 'IDLE') + '</text>' +
        '</g>';
    }
    return svg + '</svg>';
  }
  function pgHome() {
    var h = new Date().getHours(), mode = sceneMode(h), greet = h < 5 ? 'Hello' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
    var b = V.bins[0], next = V.agenda.filter(function (e) { return e.cal !== 'Bins' && (e.end || e.start) >= localISO(); }).slice(0, 5);
    var P = livePower(), w = V.weather, np = nowPlaying();
    var chips = [
      ['lights', (V.lights_on ? V.lights_on + ' light' + (V.lights_on > 1 ? 's' : '') + ' on' : 'All lights off'), V.lights_on ? 'var(--solar)' : 'var(--dim)'],
      b ? ['calendar', esc(b.name) + ' · ' + binWhen(b).toLowerCase(), b.colour] : null,
      V.elec.current_rate ? ['energy', pence(V.elec.current_rate) + '/kWh now', 'var(--grid)'] : null
    ].filter(Boolean);
    var onRooms = V.rooms.filter(function (r) { return r.any_on; });
    return header('Home', dateText(true)) + notConnected() +
      '<section class="hero" style="background:' + (mode ? SCENE_BG[mode] : skyFor(h)) + '">' +
      (mode ? '<img class="house-pic" src="/house/' + mode + '.jpg" alt="" data-go="energy">' : houseSvg(V.lights_on > 0)) +
      '<div><h2>' + greet + '</h2><div class="line">' + esc(summaryLine()) + '</div></div>' +
      '<div class="chips">' + chips.map(function (c) { return '<button class="chip" data-go="' + c[0] + '"><i style="background:' + c[2] + '"></i>' + c[1] + '</button>'; }).join('') + '</div></section>' +
      '<div class="grid g4">' +
      tile('lights', 'Lights', V.lights_on ? V.lights_on + ' on' : 'All off', V.lights_on ? 'var(--solar)' : 'var(--ink)', onRooms.map(function (r) { return r.name; }).join(', ') || 'Tap to control') +
      tile('energy', 'Using now', P && P.home != null ? k1(P.home) + '<span class="unit"> kW</span>' : '–', 'var(--ink)', V.elec.current_rate ? pence(V.elec.current_rate) + '/kWh now' : '') +
      tile('calendar', 'Next bins', b ? binWhen(b) : '–', b && b.days <= 1 ? 'var(--solar)' : 'var(--ink)', b ? esc(V.bins.filter(function (x) { return x.date === b.date; }).map(function (x) { return x.name; }).join(' + ')) : 'No dates yet') +
      (w ? tile('weather', 'Outside', Math.round(w.temp) + '°', 'var(--ink)', wxText(w.state)) : tile('energy', 'Solar tomorrow', f1(V.solar.tomorrow) + '<span class="unit"> kWh</span>', 'var(--solar)', 'Forecast')) +
      '</div><div class="grid g2">' +
      '<section class="card"><h2 class="lbl">Coming up</h2>' + (next.length ? next.map(evRow).join('') : '<div class="empty">Nothing in the calendar.</div>') + '</section>' +
      '<div class="stack">' +
      (np ? '<button class="card mini-np" data-go="media" data-sel="' + np.entity + '"><span class="art sm"' + artStyle(np) + '>' + (np.picture ? '' : ic(np.kind === 'music' ? 'music' : 'media', 20)) + '</span><span class="mt"><b>' + esc(np.title || np.app || np.name) + '</b><span class="small">' + esc(np.name) + (np.artist ? ' · ' + esc(np.artist) : '') + '</span></span><span class="ib" data-act="m_play_pause" data-e="' + np.entity + '">' + ic(np.state === 'playing' ? 'pause' : 'play') + '</span></button>' : '') +
      '<section class="card"><h2 class="lbl">Rooms</h2><div class="qrooms">' + V.rooms.map(function (r) {
        return '<button class="qroom' + (r.any_on ? ' on' : '') + '" data-act="room" data-on="' + (r.any_on ? 0 : 1) + '" data-ents="' + esc(r.entities.join(',')) + '">' + ic('lights', 18) + '<span>' + esc(r.name) + '</span></button>';
      }).join('') + '</div><button class="btn pri" data-act="all_off" style="margin-top:10px;width:100%">All lights off</button></section>' +
      '</div></div>';
  }
  var WX = { partlycloudy: 'partly cloudy', clearnight: 'clear', 'clear-night': 'clear', lightningrainy: 'stormy', 'lightning-rainy': 'stormy', snowyrainy: 'sleet', 'snowy-rainy': 'sleet', exceptional: 'unusual weather' };
  function wxText(st) { st = String(st || ''); return WX[st] || st.replace(/-/g, ' '); }
  function summaryLine() {
    var parts = [];
    var b = V.bins[0]; if (b && b.days === 1) parts.push('Bins go out tonight');
    var t = todayCount(); if (t) parts.push(t + ' thing' + (t > 1 ? 's' : '') + ' in the calendar today');
    if (V.weather && V.weather.temp != null) parts.push(Math.round(V.weather.temp) + '° and ' + wxText(V.weather.state));
    return parts.join(' · ') || dateText(true);
  }
  function tile(go, label, value, colour, sub) { return '<button class="card tile" data-go="' + go + '"><span class="lbl">' + label + '</span><span class="num big" style="color:' + colour + '">' + value + '</span><span class="small">' + (sub || '') + '</span></button>'; }
  function evRow(e) {
    var when = e.allday ? 'All day' : hhmm(e.start);
    return '<div style="display:grid;grid-template-columns:4px 90px 1fr;gap:12px;align-items:center;padding:8px 0;border-top:1px solid var(--line)"><span style="width:4px;height:30px;border-radius:2px;background:' + e.colour + '"></span>' +
      '<span class="small" style="color:var(--ink2)">' + dayName(e.start).replace('Tomorrow', 'Tmrw') + '<br>' + when + '</span><span>' + esc(e.summary) + '<br><span class="small">' + esc(e.cal) + '</span></span></div>';
  }

  function pgLights() {
    var html = header('Lights', V.lights_on ? V.lights_on + ' on' : 'All off') + notConnected() +
      '<div class="lbar"><span class="small">Tap a light to switch it. Slide to dim the room.</span><button class="btn pri" data-act="all_off">All lights off</button></div><div class="rooms">';
    V.rooms.forEach(function (r) {
      var list = r.lights.length ? r.lights : (r.group ? [r.group] : []);
      var dimmable = list.filter(function (l) { return l.dim && !l.unavailable; });
      var lit = dimmable.filter(function (l) { return l.on; });
      var bri = lit.length ? Math.round(lit.reduce(function (a, l) { return a + l.brightness; }, 0) / lit.length) : 0;
      var dimEnts = (lit.length ? lit : dimmable).map(function (l) { return l.entity; });
      html += '<section class="card room' + (r.any_on ? ' lit' : '') + '"><div class="room-h"><div style="flex:1"><h2>' + esc(r.name) + '</h2><div class="small">' + (r.any_on ? r.on + ' of ' + r.count + ' on' : 'All off') + '</div></div>' +
        '<button class="sw' + (r.any_on ? ' on' : '') + '" data-act="room" data-on="' + (r.any_on ? 0 : 1) + '" data-ents="' + esc(r.entities.join(',')) + '" aria-label="' + esc(r.name) + ' all lights" aria-pressed="' + r.any_on + '"></button></div>' +
        '<div class="lts">' + list.map(function (l) {
          var st = l.unavailable ? 'Offline' : l.on ? (l.dim ? l.brightness + '%' : 'On') : 'Off';
          return '<button class="lt' + (l.on ? ' on' : '') + '" data-act="toggle" data-e="' + l.entity + '" aria-pressed="' + l.on + '"' + (l.unavailable ? ' disabled' : '') + (l.on && l.dim ? ' style="--b:' + l.brightness + '%"' : '') + '>' +
            '<span class="bulb' + (l.on ? ' on' : '') + '">' + ic('lights', 18) + '</span><span class="ln">' + esc(l.name === 'Whole room' ? r.name : l.name) + '</span><span class="ls">' + st + '</span></button>';
        }).join('') + '</div>' +
        (dimmable.length ? '<div class="rdim">' + ic('solar', 18) + '<input type="range" min="0" max="100" value="' + bri + '" style="--p:' + bri + '%" data-act="room_brightness" data-ents="' + esc(dimEnts.join(',')) + '" aria-label="' + esc(r.name) + ' brightness"><span class="small">' + (bri ? bri + '%' : '') + '</span></div>' : '') +
        (r.scenes.length ? '<div class="scenes">' + r.scenes.map(function (sc) { return '<button class="scene" data-act="scene" data-e="' + sc.entity + '">' + esc(sc.name) + '</button>'; }).join('') + '</div>' : '') +
        '</section>';
    });
    return html + '</div>' + (V.rooms.length ? '' : '<div class="empty">No lights found in Home Assistant yet.</div>');
  }

  var mediaSel = null;
  function isOn(m) { return m.state !== 'off' && m.state !== 'unavailable' && m.state !== 'standby' && m.state !== 'unknown'; }
  function nowPlaying() {
    return V.media.find(function (m) { return m.state === 'playing'; }) || V.media.find(inApp) || V.media.find(function (m) { return m.state === 'paused'; }) || null;
  }
  function artStyle(m) { return m.picture ? ' style="background-image:url(\'/media' + esc(m.picture) + '\')"' : ''; }
  function mmss(sec) { sec = Math.max(0, Math.round(sec || 0)); var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s2 = sec % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s2).padStart(2, '0'); }
  function pgMedia() {
    if (!V.media.length) return header('Media', '') + notConnected() + '<div class="empty">No TVs or speakers found yet.</div>';
    var m = V.media.find(function (x) { return x.entity === mediaSel; }) || nowPlaying() || V.media.find(isOn) || V.media[0];
    mediaSel = m.entity;
    var on = isOn(m), playing = m.state === 'playing';
    var pos = m.position;
    if (pos != null && playing && m.position_at) pos += (Date.now() - new Date(m.position_at).getTime()) / 1000;
    var pct = m.duration ? Math.min(100, (pos || 0) / m.duration * 100) : null;
    var srcs = (m.sources || []).slice(0, 14);
    var html = header('Media', mediaVal() || 'Nothing playing') + notConnected() +
      '<section class="card np"' + (m.picture ? ' style="--art:url(\'/media' + esc(m.picture) + '\')"' : '') + '><div class="np-bg"></div><div class="np-in">' +
      '<div class="art big' + (!m.picture && m.app && m.app !== 'Home screen' ? ' app' : '') + '"' + artStyle(m) + '>' + (m.picture ? '' : (m.app && m.app !== 'Home screen' ? '<span class="app-name">' + esc(m.app) + '</span>' : ic(m.kind === 'music' ? 'music' : 'media', 64))) + '</div>' +
      '<div class="np-main"><div class="np-dev"><span class="small">' + esc(m.name) + (m.area ? ' · ' + esc(m.area) : '') + '</span>' +
      '<button class="ib' + (on ? ' on' : '') + '" data-act="m_toggle" data-e="' + m.entity + '" aria-label="Power">' + ic('power') + '</button></div>' +
      '<div class="np-title">' + esc(on ? (m.title || m.app || (m.state === 'idle' ? 'Ready' : 'On')) : 'Off') + '</div>' +
      '<div class="np-sub">' + esc([m.artist, m.album].filter(Boolean).join(' · ') || (on && m.app && m.app !== m.title ? m.app : on && !m.title && m.app && m.app !== 'Home screen' ? 'Watching on ' + m.name : '')) + '</div>' +
      (pct != null ? '<div class="prog"><i style="width:' + pct + '%"></i></div><div class="prog-t"><span>' + mmss(pos) + '</span><span>' + mmss(m.duration) + '</span></div>' : '') +
      (on ? '<div class="np-ctrls"><button class="ib lg" data-act="m_previous" data-e="' + m.entity + '" aria-label="Previous">' + ic('prev', 24) + '</button>' +
        '<button class="ib xl" data-act="m_play_pause" data-e="' + m.entity + '" aria-label="Play or pause">' + ic(playing ? 'pause' : 'play', 30) + '</button>' +
        '<button class="ib lg" data-act="m_next" data-e="' + m.entity + '" aria-label="Next">' + ic('next', 24) + '</button></div>' +
        (m.volume != null ? '<div class="np-vol"><button class="ib' + (m.muted ? ' on' : '') + '" data-act="m_mute" data-v="' + (m.muted ? 0 : 1) + '" data-e="' + m.entity + '" aria-label="Mute">' + ic('mute') + '</button>' +
          '<input type="range" class="blue" min="0" max="100" value="' + m.volume + '" style="--p:' + m.volume + '%" data-act="volume" data-e="' + m.entity + '" aria-label="Volume"><span class="num">' + m.volume + '</span></div>'
          : '<div class="np-vol"><button class="ib" data-act="m_volume_down" data-e="' + m.entity + '" aria-label="Volume down">' + ic('voldn') + '</button><button class="ib" data-act="m_volume_up" data-e="' + m.entity + '" aria-label="Volume up">' + ic('volup') + '</button></div>')
        : '<button class="btn pri" data-act="m_toggle" data-e="' + m.entity + '" style="align-self:flex-start;margin-top:8px">Turn on</button>') +
      '</div></div>' +
      (on && srcs.length ? '<div class="srcs"><span class="small">Watch or listen on</span><div>' + srcs.map(function (sv) { return '<button class="scene' + (sv === m.source ? ' cur' : '') + '" data-act="m_source" data-e="' + m.entity + '" data-src="' + esc(sv) + '">' + esc(sv) + '</button>'; }).join('') + '</div></div>' : '') +
      '</section>';
    var others = V.media.filter(function (x) { return x.entity !== m.entity; });
    if (others.length) html += '<h2 class="lbl" style="margin:4px 2px 0">Other devices</h2><div class="devs">' + others.map(function (x) {
      var xon = isOn(x);
      return '<div class="card dev' + (x.state === 'playing' ? ' playing' : '') + '" data-sel="' + x.entity + '" role="button" tabindex="0"><span class="art sm"' + artStyle(x) + '>' + (x.picture ? '' : ic('media', 20)) + '</span>' +
        '<span class="mt"><b>' + esc(x.name) + '</b><span class="small">' + esc(xon ? (x.title || x.app || (x.state === 'on' ? 'On' : x.state)) : 'Off') + '</span></span>' +
        (xon && (x.state === 'playing' || x.state === 'paused') ? '<button class="ib" data-act="m_play_pause" data-e="' + x.entity + '" aria-label="Play or pause">' + ic(x.state === 'playing' ? 'pause' : 'play') + '</button>' : '') +
        '<button class="ib' + (xon ? ' on' : '') + '" data-act="m_toggle" data-e="' + x.entity + '" aria-label="Power">' + ic('power') + '</button></div>';
    }).join('') + '</div>';
    return html;
  }

  function binSvg(c) {
    return '<svg class="can" viewBox="0 0 64 76" aria-hidden="true"><rect x="6" y="10" width="52" height="8" rx="3" fill="' + c + '"/><path d="M10 18h44l-4 50H14z" fill="' + c + '" opacity=".85"/>' +
      '<path d="M22 28v30M32 28v30M42 28v30" stroke="rgba(0,0,0,.25)" stroke-width="3" stroke-linecap="round"/><circle cx="16" cy="70" r="5" fill="#2C333C"/><circle cx="48" cy="70" r="5" fill="#2C333C"/></svg>';
  }
  function pgCalendar() {
    var html = header('Calendar', 'Next two weeks') + notConnected();
    if (V.bins.length) html += '<div class="bins-row">' + V.bins.map(function (b) {
      var soon = b.days != null && b.days <= 1;
      return '<section class="card bin' + (soon ? ' soon' : '') + '">' + binSvg(b.colour) + '<div style="flex:1;min-width:0"><div class="small">' + esc(b.name) + '</div>' +
        '<div class="num" style="font-size:22px">' + esc(b.days != null && b.days > 1 ? dayName(b.date) : binWhen(b)) + '</div>' +
        (b.days === 1 ? '<span class="tag">Put out tonight</span>' : b.days === 0 ? '<span class="tag">Collection today</span>' : '<div class="when">' + (b.days != null ? 'in ' + b.days + ' days' : '') + '</div>') + '</div></section>';
    }).join('') + '</div>';
    html += '<div style="display:flex;gap:14px;flex-wrap:wrap">' + V.calendars.map(function (c) { return '<span class="small" style="display:inline-flex;gap:6px;align-items:center"><i style="width:9px;height:9px;border-radius:50%;background:' + c.colour + ';display:inline-block"></i>' + esc(c.name) + '</span>'; }).join('') + '</div>';
    var days = {};
    V.agenda.forEach(function (e) { if (e.cal === 'Bins') return; var d = e.start.slice(0, 10) < localISO() ? localISO() : e.start.slice(0, 10); (days[d] = days[d] || []).push(e); });
    var keys = Object.keys(days).sort();
    if (!keys.length) return html + '<div class="empty">Nothing in the next two weeks.</div>';
    keys.forEach(function (d) {
      html += '<div class="day"><h3>' + dayName(d, true) + '</h3>' + days[d].map(function (e) {
        return '<div class="ev"><span class="bar" style="background:' + e.colour + '"></span><span class="t">' + (e.allday ? 'All day' : hhmm(e.start) + (e.end ? '–' + hhmm(e.end) : '')) + '</span>' +
          '<span><div class="s">' + esc(e.summary) + '</div><div class="c">' + esc(e.cal) + (e.location ? ' · ' + esc(e.location) : '') + '</div></span></div>';
      }).join('') + '</div>';
    });
    return html;
  }

  function pgEnergy() {
    var e = V.elec, g = V.gas, h = new Date().getHours(), mode = sceneMode(h), P = livePower(), so = V.solar;
    var main = !P ? null : P.meterOnly ? 'Grid' : (P.solar || 0) > 0.05 ? 'Solar' : (P.battery || 0) < -0.05 ? 'Battery' : 'Grid';
    var mainCol = { Grid: 'var(--grid)', Solar: 'var(--solar)', Battery: 'var(--batt)' }[main] || 'var(--ink)';
    var rate = e.current_rate, cheap = rate && rate.value != null && rate.value < 0.15;
    var spare = P && !P.meterOnly ? (P.solar || 0) - (P.home || 0) : 0;
    var best = cheapestAhead();
    var tip = spare > 1.5 ? ['Good time for big loads', 'Spare solar now: run the dishwasher or washing.']
      : cheap ? ['Cheap electricity now', 'Good time for the dishwasher or washing.']
      : best ? ['Cheapest time later', 'From ' + hhmm(best.start) + ' at ' + (best.value * 100).toFixed(1) + 'p/kWh.'] : null;
    var dots = [
      V.ok ? ['Home Assistant OK', 'var(--batt)'] : ['Not connected', 'var(--bad)'],
      rate && rate.value != null ? [pence(rate) + '/kWh now', 'var(--grid)'] : null,
      V.battery && V.battery.soc.value != null ? ['Battery ' + Math.round(V.battery.soc.value) + '%', 'var(--batt)'] : null
    ].filter(Boolean);
    var html = header('Energy', 'Now, prices, solar and costs') + notConnected() +
      (mode ? '<section class="card house-full" style="background:' + SCENE_BG[mode] + '">' +
        '<div class="hf-top"><h2>Home</h2><div class="hf-dots">' + dots.map(function (d) { return '<span><i style="background:' + d[1] + '"></i>' + d[0] + '</span>'; }).join('') + '</div></div>' +
        houseScene(mode) +
        (tip ? '<div class="hf-tip"><b>' + tip[0] + '</b><span>' + tip[1] + '</span></div>' : '') +
        (V.power ? '' : '<div class="hf-note">Solar and battery figures appear after the install on 12 January.</div>') +
        '</section>' : '') +
      '<div class="grid g4">' +
      stat('House running on', main || '–', mainCol, P ? k1(P.home) + ' kW being used now' : '') +
      stat('Battery', V.battery && V.battery.soc.value != null ? Math.round(V.battery.soc.value) + '%' : '–', 'var(--batt)', V.battery ? '' : 'From 12 January') +
      stat('Price now', pence(rate), 'var(--grid)', e.next_rate ? 'Next ' + pence(e.next_rate) + ' · gas ' + pence(g.current_rate) : '') +
      stat('Solar today', so.today != null ? f1(so.today) + '<span class="unit"> kWh</span>' : '–', 'var(--solar)', so.remaining != null ? f1(so.remaining) + ' kWh still to come' : 'Forecast') +
      '</div>';
    // Prices today
    if (V.rates.length) {
      var max = Math.max.apply(null, V.rates.map(function (r) { return r.value || 0; })) || 1, nowT = Date.now();
      html += '<section class="card"><div class="sec-h"><h2 class="lbl">Electricity prices today</h2><span class="small"><i class="key" style="background:var(--batt)"></i>cheap <i class="key" style="background:var(--grid)"></i>standard <i class="key" style="background:var(--bad)"></i>peak</span></div><div class="bars">' + V.rates.map(function (r) {
        var cur = new Date(r.start).getTime() <= nowT && nowT < new Date(r.end).getTime(), v = r.value || 0;
        var col = v < 0.15 ? 'var(--batt)' : v > 0.30 ? 'var(--bad)' : 'var(--grid)';
        return '<div class="' + (cur ? 'now' : '') + '" style="height:' + Math.max(2, v / max * 100) + '%;background:' + col + '" title="' + hhmm(r.start) + ' ' + (v * 100).toFixed(1) + 'p"></div>';
      }).join('') + '</div><div class="axis"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span></div></section>';
    }
    // Solar forecast + costs side by side
    html += '<div class="grid g2">';
    if (so.roofs.length) {
      var mx = Math.max.apply(null, so.roofs.map(function (r) { return Math.max(r.today || 0, r.tomorrow || 0); })) || 1;
      html += '<section class="card"><div class="sec-h"><h2 class="lbl">Solar forecast</h2><span class="small">Today ' + f1(so.today) + ' · tomorrow ' + f1(so.tomorrow) + ' kWh</span></div>' + so.roofs.map(function (r) {
        return '<div class="roof"><span>' + esc(r.name.replace(/^Solar\s*/, '')) + '</span><div><div class="track"><i style="width:' + ((r.today || 0) / mx * 100) + '%"></i></div><div class="track" style="margin-top:6px"><i style="width:' + ((r.tomorrow || 0) / mx * 100) + '%;opacity:.5"></i></div></div><span class="num" style="text-align:right">' + f1(r.today) + '<br><span class="small">' + f1(r.tomorrow) + '</span></span></div>';
      }).join('') + (so.roofs[0].peak ? '<div class="small" style="margin-top:6px">Sunniest around ' + new Date(so.roofs[0].peak).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) + ' today</div>' : '') + '</section>';
    }
    html += '<section class="card"><h2 class="lbl">Today so far</h2><table class="costs"><tr><th></th><th>Used</th><th>Cost</th><th>Yesterday</th></tr>' +
      '<tr><td><i class="key" style="background:var(--grid)"></i>Electricity</td><td>' + kwh(e.current_accumulative_consumption) + ' kWh</td><td>' + pounds(e.current_accumulative_cost) + '</td><td>' + pounds(e.previous_accumulative_cost) + '</td></tr>' +
      '<tr><td><i class="key" style="background:var(--warm)"></i>Gas</td><td>' + kwh(g.current_accumulative_consumption_kwh) + ' kWh</td><td>' + pounds(g.current_accumulative_cost) + '</td><td>' + pounds(g.previous_accumulative_cost) + '</td></tr></table>' +
      '<div class="small" style="margin-top:8px">Standing charges ' + pounds({ value: ((e.current_standing_charge || {}).value || 0) + ((g.current_standing_charge || {}).value || 0) }) + ' a day' +
      (V.points && V.points.value != null ? ' · Octoplus ' + Math.round(V.points.value) + ' points' : '') + '</div></section></div>';
    return html;
  }
  function cheapestAhead() {
    var nowT = Date.now(), ahead = V.rates.filter(function (r) { return new Date(r.start).getTime() > nowT && r.value != null; });
    if (!ahead.length) return null;
    var b = ahead.reduce(function (a, r) { return r.value < a.value ? r : a; });
    return V.elec.current_rate && V.elec.current_rate.value != null && b.value < V.elec.current_rate.value - 0.03 ? b : null;
  }
  function k1(v) { return v == null ? '–' : (Math.round(Math.abs(v) * 10) / 10).toFixed(1); }
  function stat(label, value, colour, sub) { return '<section class="card"><h2 class="lbl">' + label + '</h2><div class="num big" style="color:' + colour + '">' + value + '</div><div class="small">' + (sub || '') + '</div></section>'; }

  function pgWeather() {
    var w = V.weather, html = header('Weather', '') + '<div class="grid g3">' + stat('Now', Math.round(w.temp) + '°', 'var(--ink)', wxText(w.state)) +
      stat('Wind', w.wind != null ? Math.round(w.wind) + '<span class="unit"> km/h</span>' : '–', 'var(--ink)', '') + stat('Humidity', w.humidity != null ? w.humidity + '%' : '–', 'var(--ink)', '') + '</div>';
    if (w.hourly && w.hourly.length) html += '<section class="card"><h2 class="lbl">Next 12 hours</h2><div class="grid" style="grid-template-columns:repeat(12,1fr);text-align:center">' + w.hourly.map(function (f) {
      return '<div><div class="small">' + hhmm(f.datetime) + '</div><div class="num" style="font-size:20px">' + Math.round(f.temperature) + '°</div><div class="small">' + (f.precipitation_probability != null ? f.precipitation_probability + '%' : '') + '</div></div>'; }).join('') + '</div></section>';
    return html;
  }

  function pgSystem() {
    var html = header('System', '') + '<section class="card"><div class="room-h"><span class="dot' + (V.ok ? '' : ' bad') + '"></span><h2>' + (V.ok ? 'Connected to Home Assistant' : 'Not connected') + '</h2></div><div class="small" style="margin-top:6px">' + esc(V.error || 'Updated ' + new Date(V.updated * 1000).toLocaleTimeString('en-GB')) + '</div>' +
      '<div style="display:flex;gap:10px;margin-top:12px;flex-wrap:wrap"><a class="btn" href="/setup" style="display:inline-flex;align-items:center;text-decoration:none;color:var(--ink)">Change token</a><button class="btn" data-act="update">Check for app update</button></div></section>';
    if (V.system.length) html += '<section class="card"><h2 class="lbl">Ad blocking (AdGuard)</h2>' + V.system.map(function (s) {
      return '<div class="light" style="grid-template-columns:1fr auto"><span class="nm">' + esc(s.name) + '</span><button class="sw blue' + (s.on ? ' on' : '') + '" data-act="toggle" data-e="' + s.entity + '" aria-label="' + esc(s.name) + '" aria-pressed="' + s.on + '"></button></div>'; }).join('') + '</section>';
    return html;
  }

  var PAGES = { home: pgHome, lights: pgLights, media: pgMedia, calendar: pgCalendar, energy: pgEnergy, weather: pgWeather, system: pgSystem };

  /* ---------------- drawing and data ---------------- */
  function clockText() { return new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); }
  function dateText(long) { return new Date().toLocaleDateString('en-GB', long ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' }); }
  function draw() {
    if (!V) return;
    if (OLD_PAGES[page]) page = OLD_PAGES[page];
    if (!PAGES[page] || (page === 'weather' && !V.weather)) page = 'home';
    drawNav();
    var st = $('main').scrollTop;
    $('main').innerHTML = PAGES[page]();
    $('main').scrollTop = st;
  }
  function tick() { $('time').textContent = clockText(); $('date').textContent = dateText(); var p = document.querySelector('.ptop .num'); if (p) p.textContent = clockText(); }
  function load() {
    fetch('/api/view', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
      var s = JSON.stringify(j); if (s === lastJson) return; lastJson = s;
      V = j; if (Date.now() > busyUntil) draw();
    }).catch(function () { if (V) { V.ok = false; V.error = 'The dashboard server is not responding.'; drawNav(); } });
  }
  function toast(t) { var el = $('toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(function () { el.classList.remove('show'); }, 2400); }
  function act(body) {
    busyUntil = Date.now() + 1200;
    return fetch('/api/do', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'That did not work'); }); })
      .then(function () { setTimeout(load, 400); setTimeout(load, 1500); }).catch(function (e) { toast(e.message); busyUntil = 0; load(); });
  }

  document.addEventListener('click', function (ev) {
    var sel = ev.target.closest('[data-sel]');
    if (sel && !ev.target.closest('[data-act]')) { mediaSel = sel.dataset.sel; if (!sel.dataset.go) { $('main').scrollTop = 0; draw(); return; } }
    var g = ev.target.closest('[data-go]');
    if (g && !ev.target.closest('[data-act]')) { page = g.dataset.go; history.replaceState(null, '', '#' + page); $('main').scrollTop = 0; draw(); $('main').focus(); return; }
    var b = ev.target.closest('[data-act]'); if (!b || b.tagName === 'INPUT' || b.tagName === 'SELECT') return;
    var a = b.dataset.act, e = b.dataset.e;
    if (a === 'toggle') { b.classList.toggle('on'); act({ entity: e, action: 'toggle' }); }
    else if (a === 'room') { b.classList.toggle('on'); act({ action: 'room', on: b.dataset.on === '1', entities: b.dataset.ents.split(',') }); }
    else if (a === 'all_off') { act({ action: 'all_lights_off' }); toast('Turning every light off'); }
    else if (a === 'scene') { act({ entity: e, action: 'on' }); toast(b.textContent + ' on'); }
    else if (a === 'm_source') { act({ entity: e, action: 'source', value: b.dataset.src }); toast(b.dataset.src); }
    else if (a.indexOf('m_') === 0) { act({ entity: e, action: a.slice(2), value: b.dataset.v === '1' }); }
    else if (a === 'update') { fetch('/api/admin/update', { method: 'POST', body: '{}' }).then(function () { toast('Checking for an update. The page reloads if there is one.'); setTimeout(function () { location.reload(); }, 20000); }); }
  });
  document.addEventListener('input', function (ev) { var t = ev.target; if (t.type === 'range') { t.style.setProperty('--p', t.value + '%'); busyUntil = Date.now() + 3000; } });
  document.addEventListener('change', function (ev) {
    var t = ev.target; if (!t.dataset || !t.dataset.act) return;
    if (t.dataset.act === 'brightness') act({ entity: t.dataset.e, action: 'brightness', value: +t.value });
    if (t.dataset.act === 'room_brightness') act({ action: 'room_brightness', entities: t.dataset.ents.split(','), value: +t.value });
    if (t.dataset.act === 'volume') act({ entity: t.dataset.e, action: 'volume', value: +t.value });
    if (t.dataset.act === 'source') act({ entity: t.dataset.e, action: 'source', value: t.value });
  });
  window.addEventListener('hashchange', function () { page = (location.hash || '#home').slice(1); draw(); });

  tick(); setInterval(tick, 1000);
  load(); setInterval(load, 2000);
  /* Pick up a new version after the nightly update without anyone touching the screen. */
  var ver = null; setInterval(function () { fetch('/api/version').then(function (r) { return r.json(); }).then(function (j) { if (ver && j.commit && j.commit !== ver) location.reload(); ver = j.commit || ver; }).catch(function () {}); }, 600000);
})();
