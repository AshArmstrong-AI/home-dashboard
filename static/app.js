/* Home dashboard: pages drawn from /api/view, which the server builds from Home Assistant. */
(function () {
  'use strict';
  var V = null, page = (location.hash || '#home').slice(1), busyUntil = 0, lastMin = new Date().getMinutes();
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); }
  function f1(n) { return n == null ? '–' : (Math.round(n * 10) / 10).toFixed(1); }
  function pence(s) { return s && s.value != null ? (s.value * 100).toFixed(1) + 'p' : '–'; }
  function pounds(s) { return s && s.value != null ? '£' + s.value.toFixed(2) : '–'; }
  function kwh(s) { return s && s.value != null ? f1(s.value) : '–'; }

  var I = {
    projects: 'M9 6h11M9 12h11M9 18h11M3.5 6l1.2 1.2L7 5M3.5 12l1.2 1.2L7 11M3.5 18l1.2 1.2L7 17', health: 'M3 12h4l2.5-6 4 12 2.5-6h5', home: 'M3 11l9-7 9 7v9H3zM9 20v-6h6v6', devices: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4', gaming: 'M6 9h12a4 4 0 0 1 3.9 4.9l-.8 3.4a2.3 2.3 0 0 1-4 1L15 16H9l-2.1 2.3a2.3 2.3 0 0 1-4-1l-.8-3.4A4 4 0 0 1 6 9zM8 11v4M6 13h4M15.5 12.5h.01M17.5 14.5h.01', cog: 'M9.9 5.3L10.2 2.8L13.8 2.8L14.1 5.3L15.3 5.8L17.3 4.2L19.8 6.7L18.2 8.7L18.7 9.9L21.2 10.2L21.2 13.8L18.7 14.1L18.2 15.3L19.8 17.3L17.3 19.8L15.3 18.2L14.1 18.7L13.8 21.2L10.2 21.2L9.9 18.7L8.7 18.2L6.7 19.8L4.2 17.3L5.8 15.3L5.3 14.1L2.8 13.8L2.8 10.2L5.3 9.9L5.8 8.7L4.2 6.7L6.7 4.2L8.7 5.8zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', plug: 'M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4',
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
    washer: 'M5 3h14v18H5zM5 7.5h14M8 5.2h1M16 5.2h.5M12 18a3.8 3.8 0 1 0 0-7.6 3.8 3.8 0 0 0 0 7.6M8.6 14.6c1.2-1 2.2 1 3.4 0s2.200-1 3.400 0', dishes: 'M5 3h14v18H5zM5 7.500h14M8 5.200h1M14.500 5.200h2M8 18.500h8M9.500 18.500a2.500 3.800 0 0 1 0-7.500M12.300 18.500a2.500 3.800 0 0 1 0-7.500M15.100 18.500a2.500 3.800 0 0 1 0-7.500',
    airer: 'M7 3l10 17M17 3L7 20M4 7h16M6 11h12M3.500 7v2.500M20.500 7v2.500', shirt: 'M8 4l-5 3 2 4 2-1v10h10V10l2 1 2-4-5-3a4 4 0 0 1-8 0z', sofa: 'M5 11V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3M3 13a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3zM6 18v2M18 18v2', pan: 'M12 3v5M6 14a6 6 0 0 1 12 0zM10 14a2 2 0 0 0 4 0', door: 'M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M3 21h18M14.5 12h.01', stairs: 'M3 20h5v-4h4v-4h4V8h5', bed: 'M3 19V6M3 16h18v3M21 16v-3a3 3 0 0 0-3-3h-8v6M6.5 12.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z', desk: 'M3 9h18M5 9v11M19 9v11M14 9v5h5M8 5h6v4H8z', shower: 'M4 12h16v2a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM6 12V6a2 2 0 0 1 4 0M7 19l-1 2M17 19l1 2', bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.8 10.6c.7.6 1.1 1.4 1.3 2.4h5c.2-1 .6-1.8 1.3-2.4A6 6 0 0 0 12 3z', plug: 'M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4', drop: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z', heat: 'M10 13.500V5a2 2 0 0 1 4 0v8.500a4 4 0 1 1-4 0zM12 10v6', fan: 'M12 12a2 2 0 1 0 0-.01M12 10c-2-5 1-7 3-6s2 4-1.500 6.500M14 12.500c5-1.500 6.500 1.500 5.300 3.300s-4 1.200-6-2.300M10.500 13.500c-3.500 4-6.500 2.500-6.800.300s2-3.800 6.300-2.800', robot: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8.500a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM6 15h12', fryer: 'M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM5 10h14M10 14h4v3h-4zM9 6.500h6', again: 'M20 11a8 8 0 1 0-2.3 6.3M20 5v6h-6', keep: 'M6 4h12v17l-6-4.5L6 21z', save: 'M12 4v11M7 11l5 5 5-5M5 20h14', cameras: 'M4 8h11a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM16 11.5l5-2.5v7l-5-2.5', bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5h4', search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 20 20', close: 'M6 6l12 12M18 6 6 18', flame: 'M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-5 1-8.5z', check: 'M5 12.5l4.5 4.5L19 7.5', play: 'M7 5l12 7-12 7z', prev: 'M6 5v14M18 5L8 12l10 7z', next: 'M18 5v14M6 5l10 7-10 7z',
    volup: 'M4 9h4l5-4v14l-5-4H4zM17 9v6M14 12h6', voldn: 'M4 9h4l5-4v14l-5-4H4zM15 12h5', mute: 'M4 9h4l5-4v14l-5-4H4zM16 9l5 6M21 9l-5 6', shuffle: 'M3 7h4l10 10h4M3 17h4l3-3M14 10l3-3h4M18 4l3 3-3 3M18 14l3 3-3 3', repeat: 'M4 12V9a3 3 0 0 1 3-3h13M17 3l3 3-3 3M20 12v3a3 3 0 0 1-3 3H4M7 21l-3-3 3-3', moon: 'M20 14.5A8.5 8.5 0 1 1 9.5 4 7 7 0 0 0 20 14.5z', radio: 'M4 9h16v11H4zM7 9l10-5M8.5 14.5m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M14 13h3M14 16h3',
    more: 'M5 12h.01M12 12h.01M19 12h.01', coffee: 'M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9zM17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 3v2.5M12.5 3v2.5', pause: 'M8 5v14M16 5v14', dinner: 'M12 7a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM12 10a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM3 5v5a1.5 1.5 0 0 0 3 0V5M4.5 11.5V21M21 5c-2 1-2.5 4-2.5 7H21V5zM21 12v9', timetable: 'M4 5h16v15H4zM4 9h16M9 13h2M9 16h2M13 13h4M13 16h4M8 3v4M16 3v4', darts: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2zM14 10l7-7M18 3h3v3', game: 'M6 9h12a4 4 0 0 1 3.9 4.9l-.8 3.4a2.3 2.3 0 0 1-4 1L15 16H9l-2.1 2.3a2.3 2.3 0 0 1-4-1l-.8-3.4A4 4 0 0 1 6 9zM8 11v4M6 13h4M15.5 12.5h.01M17.5 14.5h.01', music: 'M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM21 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
    off: 'M3 3l18 18M9 18h6M10 21h4M8.2 8.2A6 6 0 0 0 8.5 13.9c.6.5 1 1.2 1 2.1h5c0-.4.1-.8.2-1.1M17.6 13.5A6 6 0 0 0 9.4 3.6'
  };
  // Artwork is either a Home Assistant link (fetched through this server) or a full web address.
  function picUrl(p) { return !p ? '' : /^https?:/.test(p) ? p : '/media' + p; }
  function ic(n, s) { return '<svg width="' + (s || 20) + '" height="' + (s || 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + I[n] + '"/></svg>'; }

  function dayName(iso, long) {
    var d = new Date(iso.slice(0, 10) + 'T12:00:00'), t = new Date(); t.setHours(12, 0, 0, 0);
    var diff = Math.round((d - t) / 864e5);
    if (diff === 0) return 'Today'; if (diff === 1) return 'Tomorrow';
    return d.toLocaleDateString('en-GB', long ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' });
  }
  function binWhen(b) { return b.days == null ? (b.text || '') : b.days === 0 ? 'Today' : b.days === 1 ? 'Tomorrow' : dayName(b.date, true); }
  /* When something is on, as seen from the day it is listed under. */
  function evWhen(e, d) {
    if (e.allday) return isSpan(e) ? 'Until ' + new Date(lastDay(e) + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : 'All day';
    var a = e.start.slice(0, 10), b = (e.end || e.start).slice(0, 10); if (a === b) return hhmm(e.start) + (e.end && e.end !== e.start ? '\u2013' + hhmm(e.end) : '');
    return d <= a ? 'From ' + hhmm(e.start) : d >= b ? 'Until ' + hhmm(e.end) : 'All day';
  }
  function isSpan(e) { return e.allday && (new Date(e.end || e.start) - new Date(e.start)) / 864e5 >= 4; }
  function underWay(e) { return isSpan(e) && e.start.slice(0, 10) < localISO(); }
  function lastDay(e) { var z = new Date((e.end || e.start).slice(0, 10) + 'T12:00'); z.setDate(z.getDate() - 1); return z.getFullYear() + '-' + ('0' + (z.getMonth() + 1)).slice(-2) + '-' + ('0' + z.getDate()).slice(-2); }
  function evNext(e) {
    if (e.start.slice(0, 10) >= localISO()) return dayName(e.start, true) + (e.allday ? '' : ' at ' + hhmm(e.start));
    var z = new Date((e.end || e.start).slice(0, 10) + 'T12:00'); if (e.allday) z.setDate(z.getDate() - 1);
    var iso = z.getFullYear() + '-' + ('0' + (z.getMonth() + 1)).slice(-2) + '-' + ('0' + z.getDate()).slice(-2); return iso <= localISO() ? 'Today' : 'Until ' + dayName(iso, true);
  }
  function hhmm(iso) { return iso && iso.length > 10 ? iso.slice(11, 16) : ''; }

  /* ---------------- navigation ---------------- */
  function pages() {
    var b = V.bins[0], bin = b && b.days != null && b.days <= 1 ? (b.days === 0 ? 'bins today' : 'bins tmrw') : '';
    var p = [['home', 'Home', '']]; if (V.dinner && (V.dinner.near || page === 'dinner')) p.push(['dinner', 'Dinner', cT(V.dinner.serve)]);
    p.push(['devices', 'Devices', V.lights_on ? lightsOn() + ' on' : 'all off'], ['media', 'Media', mediaVal()]);
    if (V.media.some(function (x) { return x.cat === 'game'; }) || (V.darts || []).length) p.push(['gaming', 'Gaming', V.media.some(function (x) { return x.cat === 'game' && isOn(x); }) ? 'on' : '']);
    if (V.cameras && V.cameras.length) p.push(['cameras', 'Cameras', '']);
    p.push(['energy', 'Energy', gbp(spentToday())], ['calendar', 'Calendar', bin || (todayCount() ? todayCount() + ' today' : '')]);
    if (V.projects) p.push(['projects', 'Projects', projNow().length ? projNow().length + ' to do' : '']);
    if (V.health) p.push(['health', 'Health', weakOnes().length ? weakOnes().length + ' weak' : '']);
    if (V.timetable) p.push(['timetable', 'Timetable', V.boys && V.boys.now && !V.boys.done ? V.boys.now : '']);
    if (V.coffee) p.push(['coffee', 'Coffee', '']);
    return p;
  }
  var OLD_PAGES = { tariff: 'energy', solar: 'energy', battery: 'energy', bins: 'calendar', lights: 'devices' };
  function inApp(x) { return x.state === 'on' && x.app && x.app !== 'Home screen'; }
  function active(x) { return x.state === 'playing' || inApp(x); }
  function mediaVal() { var n = V.media.filter(function (x) { return x.cat !== 'game' && active(x); }).length; return n ? n + ' on now' : ''; }
  function todayCount() { var t = new Date().toISOString().slice(0, 10); return V.agenda.filter(function (e) { return e.start.slice(0, 10) === localISO() && e.cal !== 'Bins'; }).length; }
  function localISO() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  /* On a narrow phone four pages sit along the bottom and the rest open from More. */
  function firstFour() {
    var has = pages().map(function (p) { return p[0]; });
    return ['home', 'dinner', 'devices', 'media', 'cameras', 'energy'].filter(function (p) { return has.indexOf(p) >= 0; }).slice(0, 4);
  }
  function drawNav() {
    var four = firstFour(), here = page === 'weather' || page === 'house3d' ? 'home' : page === 'safe' ? 'health' : page, rest = four.indexOf(here) < 0;
    $('nav').innerHTML = pages().map(function (p) {
      return '<button class="nav' + (four.indexOf(p[0]) < 0 ? ' rest' : '') + '" data-go="' + p[0] + '"' + (here === p[0] ? ' aria-current="page"' : '') + '>' + ic(p[0]) + '<span class="lab">' + p[1] + '</span><span class="val">' + esc(p[2]) + '</span></button>';
    }).join('') + '<button class="nav nav-more" data-act="more" aria-haspopup="dialog"' + (rest ? ' aria-current="page"' : '') + '>' + ic('more') + '<span class="lab">More</span></button>' +
      '<button class="cog' + (V.ok ? '' : ' bad') + '" data-go="system" aria-label="System' + (V.ok ? '' : ': not connected') + '"' + (page === 'system' ? ' aria-current="page"' : '') + '>' + ic('cog', 20) + '</button>';
    moreFill();
    $('conn').innerHTML = '<span class="dot' + (V.ok ? '' : ' bad') + '"></span>' + (V.ok ? 'Live from Home Assistant' : 'Not connected');
  }

  function moreFill() {
    var m = $('more'); if (!m) return; var four = firstFour();
    m.firstChild.lastChild.innerHTML = pages().filter(function (p) { return four.indexOf(p[0]) < 0; }).map(function (p) {
      return '<button data-go="' + p[0] + '"' + (page === p[0] ? ' aria-current="page"' : '') + '>' + ic(p[0], 24) + '<b>' + p[1] + '</b>' + (p[2] ? '<span>' + esc(p[2]) + '</span>' : '') + '</button>';
    }).join('') + '<button data-go="system"' + (page === 'system' ? ' aria-current="page"' : '') + '>' + ic('cog', 24) + '<b>System</b>' + (V.ok ? '' : '<span>Not connected</span>') + '</button>';
  }
  /* The phone's back gesture closes this, and from any page it goes back Home before it leaves the dashboard. */
  function moreOpen() {
    if ($('more')) return;
    var el = document.createElement('div'); el.id = 'more'; el.innerHTML = '<div class="more-in" role="dialog" aria-label="More pages"><div class="more-g"></div></div>';
    el.addEventListener('click', function (ev) { if (!ev.target.closest('[data-go]')) moreShut(); });
    document.body.appendChild(el); if (!(history.state || {}).sub) history.pushState({ more: 1 }, '', '#' + page); moreFill();
  }
  function moreClose() { var m = $('more'); if (m) m.remove(); }
  function moreShut() { if ((history.state || {}).more) history.back(); else moreClose(); }
  /* On a phone the browser remembers at most two places: Home, and the page being looked at. The Home button always shows Home:
     stepping back only tidies that memory, and wherever it lands (the timetable keeps steps of its own) Home stays on screen. */
  var homeUntil = 0;
  function goPage(to) {
    var st = history.state || {}, was = page; moreClose(); page = to; homeUntil = 0;
    if (!SMALL.matches) return history.replaceState(null, '', '#' + to);
    if (to === 'home') {
      history.replaceState(null, '', '#home');
      if (st.sub || st.more) { homeUntil = Date.now() + 1000; history.back(); }
    } else if (st.sub || st.more || was === to) history.replaceState({ sub: 1 }, '', '#' + to);
    else history.pushState({ sub: 1 }, '', '#' + to);
  }
  function landed() {
    moreClose(); picsClose();
    if (Date.now() < homeUntil) { page = 'home'; if (location.hash !== '#home') history.replaceState(null, '', '#home'); }
    else page = (location.hash || '#home').slice(1);
    draw();
  }
  var SMALL = window.matchMedia('(max-width: 600px), (max-width: 1100px) and (min-aspect-ratio: 4/5) and (max-aspect-ratio: 3/2)');
  window.addEventListener('popstate', landed);
  SMALL.addEventListener('change', function () { if ($('more')) moreShut(); if (V) draw(); });

  /* ---------------- pages ---------------- */
  function header(t, sub) { return '<div class="ptop"><span class="num">' + clockText() + '</span><span class="small"><b>' + esc(dateText(true)) + '</b><i>' + esc(dateText()) + '</i></span>' + (V.weather && V.weather.temp != null ? '<button class="pt-b" data-go="weather">' + ic('weather', 22) + Math.round(V.weather.temp) + '\u00b0</button>' : '') + '</div><header class="pg"><h1 class="num">' + t + '</h1><span class="sub">' + (sub || '') + '</span></header>' + notConnected(); }
  /* The top of every page: a picture that belongs to the page, one plain sentence, and the main button. */
  function topBar() {
    return '<div class="ptop"><span class="num">' + clockText() + '</span><span class="small"><b>' + esc(dateText(true)) + '</b><i>' + esc(dateText()) + '</i></span>' + (V.weather && V.weather.temp != null && page !== 'weather' ? '<button class="pt-b" data-go="weather">' + ic('weather', 22) + Math.round(V.weather.temp) + '\u00b0</button>' : '') + '</div>';
  }
  function pageTop(kind, title, sub, o) {
    o = o || {};
    return '<section class="ph ph-' + kind + '"><div class="ph-bg"' + (o.css ? ' style="' + o.css + '"' : '') + '>' + (o.bg || '') + '</div>' + topBar() + (o.body || '') +
      '<div class="ph-t"><div><h1 class="num">' + title + '</h1>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>' + (o.right || '') + '</div></section>' + notConnected();
  }
  function skyBg(dim) { var sc = scene(), k = sc ? skyArt(sc) : ''; return { css: 'background:' + skyCss(wxKind(V.weather && V.weather.state)), bg: k ? '<img src="' + k + '" alt=""' + (dim ? ' class="dim"' : '') + '>' : '' }; }
  function notConnected() { return V.ok ? '' : '<div class="note" style="border-color:var(--bad);color:var(--ink)">' + esc(V.error) + (/token/.test(V.error || '') ? ' <a href="/setup" style="color:var(--solar)">Set up</a>' : '') + '</div>'; }

  /* The house: cut out of its own midday picture once, in the browser, so it can stand on any sky without a box
     around it. The card stays dark day and night, so the figures always read well; the house itself changes. */
  var ART = {}, artMask = null, artBusy = {};
  function loadImg(src) { return new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = no; i.src = src; }); }
  function pixels(img) {
    var c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    var x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0); return { c: c, x: x, d: x.getImageData(0, 0, c.width, c.height) };
  }
  function cutMask(img) {
    var P = pixels(img), W = P.c.width, H = P.c.height, d = P.d.data, n = W * H, near = new Uint8Array(n), x, y, i, k;
    for (y = 0; y < H; y++) {
      // The sky's colour on this row, from the left edge.
      var c = [0, 1, 2].map(function (ch) { var v = []; for (k = 2; k < 14; k++) v.push(d[(y * W + k) * 4 + ch]); v.sort(function (p, q) { return p - q; }); return v[6]; });
      for (x = 0; x < W; x++) { i = (y * W + x) * 4; near[y * W + x] = Math.abs(d[i] - c[0]) + Math.abs(d[i + 1] - c[1]) + Math.abs(d[i + 2] - c[2]) < 60 ? 1 : 0; }
    }
    var a = new Uint8Array(n).fill(1), stack = [], edge = 0, seed = function (p) { edge++; if (near[p] && a[p]) { a[p] = 0; stack.push(p); } };
    for (x = 0; x < W; x++) { seed(x); seed((H - 1) * W + x); }
    for (y = 0; y < H; y++) { seed(y * W); seed(y * W + W - 1); }
    if (stack.length < edge * 0.5) return null;               // not a picture on a plain sky: use it as it is
    while (stack.length) {
      i = stack.pop(); x = i % W;
      [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W].forEach(function (q) { if (q >= 0 && q < n && near[q] && a[q]) { a[q] = 0; stack.push(q); } });
    }
    // Trim the ragged edge: shrink by 6, grow by 4, then soften.
    var pass = function (src, r, step, max) {
      var out = new Uint8Array(n);
      for (var yy = 0; yy < H; yy++) for (var xx = 0; xx < W; xx++) {
        var v = max ? 0 : 1, pos = step === 1 ? xx : yy, lim = step === 1 ? W : H, at = yy * W + xx;
        for (var q = -r; q <= r; q++) { if (pos + q < 0 || pos + q >= lim) continue; if (src[at + q * step] === (max ? 1 : 0)) { v = max ? 1 : 0; break; } }
        out[at] = v;
      }
      return out;
    };
    a = pass(pass(a, 6, 1, false), 6, W, false); a = pass(pass(a, 4, 1, true), 4, W, true);
    var f = Float32Array.from(a), soft = function (src, step) {
      var out = new Float32Array(n), w = [.06, .24, .4, .24, .06];
      for (var p = 0; p < n; p++) { var t = 0; for (var q = -2; q <= 2; q++) { var z = p + q * step; t += w[q + 2] * (z >= 0 && z < n ? src[z] : src[p]); } out[p] = t; }
      return out;
    };
    f = soft(soft(f, 1), W);
    for (i = 0; i < n; i++) f[i] = Math.max(0, Math.min(1, (f[i] - .35) / .6)) * Math.min(1, (H - 1 - Math.floor(i / W)) / 12);
    return { a: f, W: W, H: H };
  }
  /* A natural sky for the house to stand in front of, painted once for the weather and the height of the sun. Colours are
     muted, and dark at the top and bottom where the writing is; the light sits low on the horizon, behind the house. */
  var SKYPAL = {
    //        top           middle        horizon       ground
    day:   [[24, 35, 47], [44, 58, 70], [92, 101, 104], [20, 25, 28]],
    gold:  [[24, 30, 42], [54, 55, 66], [136, 98, 74], [21, 21, 24]],
    dusk:  [[15, 19, 31], [38, 37, 54], [104, 70, 66], [16, 17, 22]],
    night: [[6, 9, 15], [11, 15, 23], [22, 28, 37], [9, 11, 15]]
  }, SKYGREY = {
    //         grey sky (day)                                how grey, how much cloud
    sun:    [[24, 35, 47], [44, 58, 70], [92, 101, 104], 0, .12], partly: [[26, 34, 43], [48, 58, 67], [88, 95, 98], .35, .62],
    cloud:  [[31, 36, 41], [50, 56, 61], [78, 83, 86], .9, 1], fog: [[42, 46, 49], [62, 66, 68], [84, 87, 88], .95, .5],
    rain:   [[25, 30, 35], [40, 46, 51], [60, 66, 70], .95, 1], storm: [[20, 22, 28], [34, 36, 44], [54, 56, 64], .95, 1],
    snow:   [[39, 44, 50], [62, 68, 74], [94, 99, 104], .9, .9], wind: [[26, 34, 43], [48, 58, 67], [84, 92, 96], .3, .8]
  };
  function skyPhase(el) { return el > 7 ? 'day' : el > -1.5 ? 'gold' : el > -7 ? 'dusk' : 'night'; }
  function paintSky(kind, phase) {
    var W = 480, H = 300, c = document.createElement('canvas'); c.width = W; c.height = H;
    var g = SKYGREY[{ pour: 'rain', sleet: 'snow', night: 'sun' }[kind] || kind] || SKYGREY.cloud, P = SKYPAL[phase], x = c.getContext('2d'), im = x.createImageData(W, H), d = im.data;
    var dim = { day: 1, gold: .8, dusk: .5, night: .27 }[phase], grey = g[3];
    var col = [0, 1, 2].map(function (i) { return P[i].map(function (v, ch) { return v * (1 - grey) + g[i][ch] * dim * grey; }); }).concat([P[3]]);
    // Soft cloud: layered noise, stretched sideways and flattened towards the horizon.
    var seed = 7, rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, N = 64, grid = new Float32Array(N * N); for (var i = 0; i < N * N; i++) grid[i] = rnd();
    var noise = function (u, v) {
      var a = Math.floor(u), b = Math.floor(v), fu = u - a, fv = v - b; fu = fu * fu * (3 - 2 * fu); fv = fv * fv * (3 - 2 * fv);
      var at = function (p, q) { return grid[((q % N + N) % N) * N + ((p % N + N) % N)]; };
      return (at(a, b) * (1 - fu) + at(a + 1, b) * fu) * (1 - fv) + (at(a, b + 1) * (1 - fu) + at(a + 1, b + 1) * fu) * fv;
    };
    var smooth = function (a, b, v) { v = Math.max(0, Math.min(1, (v - a) / (b - a))); return v * v * (3 - 2 * v); }, HZ = .49;
    for (var yy = 0; yy < H; yy++) {
      var t = yy / H, lo, hi, f;
      if (t < HZ * .55) { lo = 0; hi = 1; f = t / (HZ * .55); } else if (t < HZ) { lo = 1; hi = 2; f = smooth(HZ * .55, HZ, t); } else { lo = 2; hi = 3; f = smooth(HZ, .655, t); }
      for (var xx = 0; xx < W; xx++) {
        var s = xx / W, k = (yy * W + xx) * 4, depth = 1 / (1.12 - Math.min(t, .52) * 1.3), u = (s - .5) * 3 * depth + 9, v = depth * 3.6;
        var n = noise(u, v) * .5 + noise(u * 2.1 + 5, v * 2.1) * .27 + noise(u * 4.3, v * 4.3 + 9) * .15 + noise(u * 8.7, v * 8.7) * .08;
        var cl = smooth(.62 - g[4] * .24, .86 - g[4] * .16, n) * (1 - smooth(HZ * .62, HZ * 1.02, t)) * (.45 + .55 * smooth(0, .3, t));
        // The sky is a little brighter on the sunny side.
        var side = 1 + (phase === 'night' ? .04 : .16) * (1 - Math.abs(s - .72) * 1.7) * smooth(.1, HZ, t);
        for (var ch = 0; ch < 3; ch++) {
          var base = (col[lo][ch] * (1 - f) + col[hi][ch] * f) * side, lit = base * 1.2 + [7, 7, 7][ch] * dim;
          if (phase === 'gold' || phase === 'dusk') lit += [16, 7, 4][ch] * (1 - grey) * smooth(.15, HZ, t);
          d[k + ch] = base + (lit - base) * cl + (rnd() - .5) * 2.4;
        }
        d[k + 3] = 255;
      }
    }
    x.putImageData(im, 0, 0);
    if (phase === 'night' && grey < .5) for (i = 0; i < 70; i++) { x.fillStyle = 'rgba(226,232,245,' + (.12 + rnd() * .4).toFixed(2) + ')'; var r = .5 + rnd() * .5; x.fillRect(rnd() * W, Math.pow(rnd(), 1.3) * H * .5, r, r); }
    return c;
  }
  function sunEl() { var w = V.weather; return w && w.sun_el != null ? w.sun_el : isNight() ? -20 : 20; }
  /* The scene now: which picture to stand on which sky, and how the light falls on the house. */
  function scene() {
    var have = V.house || []; if (!have.length) return null;
    var ph = skyPhase(sunEl()), kind = wxKind(V.weather && V.weather.state), want = ph === 'day' || ph === 'gold' ? 'midday' : 'night';
    var dull = /cloud|fog|snow|wind/.test(kind) ? 1 : /rain|pour|storm|sleet/.test(kind) ? 2 : 0;
    return { pic: have.indexOf(want) >= 0 ? want : have[0], sky: kind, phase: ph,
      light: ph === 'day' ? [[.95, .94, .91], [.85, .86, .87], [.75, .77, .79]][dull] : ph === 'gold' ? [[.9, .79, .68], [.76, .72, .69], [.66, .65, .65]][dull] : ph === 'dusk' ? [1.25, 1.16, 1.16] : [1, 1, 1] };
  }
  /* Working the house pictures out takes a slow screen several seconds, so the finished ones are kept in the browser and a restart
     only has to fetch them. A new house picture, or a change to how they are drawn, gives them a new name and clears the old ones. */
  var keptDb = null, keptName = '';
  function artName() {
    if (keptName || !V.house_v) return keptName;
    var t = V.house_v + [paintSky, cutMask, houseArt, findWindows].join(''), h = 5381, i; for (i = 0; i < t.length; i++) h = (h * 33 ^ t.charCodeAt(i)) >>> 0;
    return keptName = h.toString(36) + '|';
  }
  function kept() {
    return keptDb = keptDb || new Promise(function (ok) {
      try {
        var q = indexedDB.open('house-art', 1); setTimeout(function () { ok(null); }, 1500);
        q.onupgradeneeded = function () { q.result.createObjectStore('art'); }; q.onerror = q.onblocked = function () { ok(null); };
        q.onsuccess = function () {
          var db = q.result; ok(db);
          try { var st = db.transaction('art', 'readwrite').objectStore('art'), k = st.getAllKeys(); k.onsuccess = function () { k.result.forEach(function (n) { if (String(n).indexOf(artName()) !== 0) st.delete(n); }); }; } catch (e) { /* nothing to clear */ }
        };
      } catch (e) { ok(null); }
    });
  }
  function recall(key) {
    if (!artName()) return Promise.resolve(null);
    return kept().then(function (db) { return db && new Promise(function (ok) { try { var q = db.transaction('art').objectStore('art').get(artName() + key); q.onsuccess = function () { ok(q.result || null); }; q.onerror = function () { ok(null); }; } catch (e) { ok(null); } }); });
  }
  function keep(key, v) { if (artName()) kept().then(function (db) { try { if (db) db.transaction('art', 'readwrite').objectStore('art').put(v, artName() + key); } catch (e) { /* made again next time */ } }); }
  /* make gives a picture (a blob, which is kept), a plain web address, or anything that use then turns into what is shown. */
  function later(key, make, use) {
    if (ART[key] || artBusy[key]) return ART[key] || '';
    artBusy[key] = true;
    var show = function (v) { return use ? use(v) : v instanceof Blob ? URL.createObjectURL(v) : v; };
    recall(key).then(function (old) { return old || Promise.resolve().then(make).then(function (v) { if (v && typeof v !== 'string') keep(key, v); return v; }); }).then(show)
      .then(function (u) { ART[key] = u; }, function (e) { if (window.console) console.error(e); ART[key] = null; }).then(function () { draw(); });
    return '';
  }
  function picBlob(c, type) { return new Promise(function (ok) { c.toBlob(function (b) { ok(b || ''); }, type || 'image/png', .92); }); }
  function skyArt(sc) { return later('sky:' + sc.sky + ':' + sc.phase, function () { return picBlob(paintSky(sc.sky, sc.phase), 'image/jpeg'); }); }
  function needMask() {
    if (artMask) return Promise.resolve(artMask);
    if ((V.house || []).indexOf('midday') < 0) return Promise.resolve(artMask = { none: true });
    return loadImg('/house/midday.jpg').then(function (i) { return artMask = cutMask(i) || { none: true }; });
  }
  function houseArt(sc) {
    var plain = '/house/' + sc.pic + '.jpg';
    return later('house:' + sc.pic + ':' + sc.light, function () {
      return Promise.all([loadImg(plain), needMask()]).then(function (r) {
        if (artMask.none || r[0].naturalWidth !== artMask.W || r[0].naturalHeight !== artMask.H) return plain;
        var P = pixels(r[0]), d = P.d.data, L = sc.light;
        for (var i = 0, k = 0; i < artMask.a.length; i++, k += 4) { d[k] *= L[0]; d[k + 1] *= L[1]; d[k + 2] *= L[2]; d[k + 3] = Math.round(artMask.a[i] * 255); }
        P.x.putImageData(P.d, 0, 0); return picBlob(P.c);
      });
    });
  }
  /* The windows, found by comparing the picture with lights on to the one with lights off. Each becomes its own small
     picture with a soft glow, so it can light up with its room. */
  var WINS = [];
  function findWindows() {
    if ((V.house || []).indexOf('night') < 0 || (V.house || []).indexOf('peak') < 0) return WINS;
    later('windows', function () {
      return Promise.all([loadImg('/house/night.jpg'), loadImg('/house/peak.jpg')]).then(function (r) {
        if (r[0].naturalWidth !== r[1].naturalWidth || r[0].naturalHeight !== r[1].naturalHeight) return 'none';
        var N = pixels(r[0]).d.data, Q = pixels(r[1]), P = Q.d.data, W = Q.c.width, H = Q.c.height, n = W * H, warm = new Float32Array(n), near = new Uint8Array(n), own = new Int16Array(n), i, x, y, dx, dy;
        for (i = 0; i < n; i++) warm[i] = P[i * 4] - N[i * 4] + .6 * (P[i * 4 + 1] - N[i * 4 + 1]);
        for (y = 2; y < H - 2; y++) for (x = 2; x < W - 2; x++) if (warm[y * W + x] > 45) for (dy = -3; dy <= 3; dy++) for (dx = -3; dx <= 3; dx++) { i = (y + dy) * W + x + dx; if (i >= 0 && i < n) near[i] = 1; }
        var found = [], jobs = [];
        for (i = 0; i < n; i++) {
          if (near[i] !== 1) continue;
          var st = [i], b = { x0: W, y0: H, x1: 0, y1: 0, hits: 0, px: [] }; near[i] = 2;
          while (st.length) {
            var q = st.pop(); x = q % W; y = (q - x) / W; b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y); b.px.push(q); if (warm[q] > 45) b.hits++;
            [q - 1, q + 1, q - W, q + W].forEach(function (z) { if (z >= 0 && z < n && near[z] === 1) { near[z] = 2; st.push(z); } });
          }
          if (b.hits > 60 && found.length < 40) found.push(b);
        }
        found.sort(function (p, q) { return p.x0 - q.x0; });
        // Each window owns its own pixels, then takes in any fainter ones joined to it (the shaded side of a skylight).
        found.forEach(function (b, id) { b.px.forEach(function (q) { own[q] = id + 1; }); });
        found.forEach(function (b, id) {
          var st = b.px.slice(), X0 = b.x0 - 45, X1 = b.x1 + 45, Y0 = b.y0 - 12, Y1 = b.y1 + 12;
          while (st.length) {
            var q = st.pop();
            [q - 1, q + 1, q - W, q + W].forEach(function (z) {
              var zx = z % W, zy = (z - zx) / W; if (z < 0 || z >= n || own[z] || warm[z] < 24 || zx < X0 || zx > X1 || zy < Y0 || zy > Y1) return;
              own[z] = id + 1; st.push(z); b.x0 = Math.min(b.x0, zx); b.x1 = Math.max(b.x1, zx); b.y0 = Math.min(b.y0, zy); b.y1 = Math.max(b.y1, zy);
            });
          }
        });
        found.forEach(function (b, id) {
          // The pictures are small and the wall screen is not, so each window is redrawn at four times the size: the edge of the
          // glass comes from how lit each pixel is next to its neighbours, which leaves the picture's compression specks behind.
          var G = 26, S = 4, x0 = Math.max(0, b.x0 - G), y0 = Math.max(0, b.y0 - G), w = Math.min(W, b.x1 + G) - x0, h = Math.min(H, b.y1 + G) - y0, n1 = w * h, a = new Float32Array(n1), g, k, t, u, v, z;
          var at = function (x, y) { var q = (y + y0) * W + x + x0; return own[q] === id + 1 ? Math.max(0, warm[q]) : 0; };
          for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
            t = at(x, y); if (!t) continue; var top = 40;
            for (v = -5; v <= 5; v++) for (u = -5; u <= 5; u++) if (x + u >= 0 && x + u < w && y + v >= 0 && y + v < h) top = Math.max(top, at(x + u, y + v));
            a[y * w + x] = Math.min(1, t / top * 1.12);
          }
          // Glass comes in pieces of some size; anything smaller is a speck beside the frame.
          var seen = new Uint8Array(n1);
          for (k = 0; k < n1; k++) {
            if (seen[k] || a[k] < .3) continue; var part = [k], n2 = 0; seen[k] = 1;
            while (n2 < part.length) { z = part[n2++]; [z % w ? z - 1 : -1, z % w < w - 1 ? z + 1 : -1, z - w, z + w].forEach(function (q) { if (q >= 0 && q < n1 && !seen[q] && a[q] >= .3) { seen[q] = 1; part.push(q); } }); }
            if (part.length < 14) part.forEach(function (q) { a[q] = 0; });
          }
          var blur = function (src, r, reps) {
            [1, w].forEach(function (step) { for (var rep = 0; rep < reps; rep++) { var o = new Float32Array(n1); for (k = 0; k < n1; k++) { t = 0; for (u = -r; u <= r; u++) { z = k + u * step; if (z >= 0 && z < n1 && (step > 1 || Math.floor(z / w) === Math.floor(k / w))) t += src[z]; } o[k] = t / (2 * r + 1); } src = o; } }); return src;
          };
          g = blur(a, 8, 2);
          // The glass has one soft colour across it, averaged from the lit pixels only.
          var solid = a.map(function (m) { return m > .75 ? 1 : 0; }), sum = blur(solid, 2, 2), col = [0, 1, 2].map(function (ch) {
            var c0 = new Float32Array(n1); for (k = 0; k < n1; k++) if (solid[k]) c0[k] = P[((Math.floor(k / w) + y0) * W + k % w + x0) * 4 + ch]; c0 = blur(c0, 2, 2);
            for (k = 0; k < n1; k++) c0[k] = sum[k] > .004 ? c0[k] / sum[k] : [250, 200, 130][ch]; return c0;
          });
          var cub = function (p, q, r2, s2, f) { return q + .5 * f * (r2 - p + f * (2 * p - 5 * q + 4 * r2 - s2 + f * (3 * (q - r2) + s2 - p))); };
          var pick = function (src, X, Y) { X = X < 0 ? 0 : X > w - 1 ? w - 1 : X; Y = Y < 0 ? 0 : Y > h - 1 ? h - 1 : Y; return src[Y * w + X]; };
          var big = function (src, X, Y, smooth) {
            var fx = Math.floor(X), fy = Math.floor(Y), dx1 = X - fx, dy1 = Y - fy;
            if (!smooth) return (pick(src, fx, fy) * (1 - dx1) + pick(src, fx + 1, fy) * dx1) * (1 - dy1) + (pick(src, fx, fy + 1) * (1 - dx1) + pick(src, fx + 1, fy + 1) * dx1) * dy1;
            var R = [-1, 0, 1, 2].map(function (m) { return cub(pick(src, fx - 1, fy + m), pick(src, fx, fy + m), pick(src, fx + 1, fy + m), pick(src, fx + 2, fy + m), dx1); }); return cub(R[0], R[1], R[2], R[3], dy1);
          };
          var c = document.createElement('canvas'); c.width = w * S; c.height = h * S; var cx = c.getContext('2d'), im = cx.createImageData(w * S, h * S), d = im.data;
          for (y = 0, k = 0; y < h * S; y++) for (x = 0; x < w * S; x++, k += 4) {
            var X1 = (x + .5) / S - .5, Y1 = (y + .5) / S - .5, gl = big(g, X1, Y1); if (gl < .002) continue;
            t = Math.max(0, Math.min(1, (big(a, X1, Y1, true) - .36) / .28)); var al = t * t * (3 - 2 * t), ha = Math.min(.45, gl * .7) * (1 - al), sm = al + ha;
            for (u = 0; u < 3; u++) d[k + u] = (al ? big(col[u], X1, Y1) * [1.06, 1.05, 1.02][u] * al : 0) / sm + [255, 186, 104][u] * ha / sm;
            d[k + 3] = Math.round(sm * 255);
          }
          cx.putImageData(im, 0, 0);
          var win = { x: (b.x0 + b.x1) / 2 / W * 100, y: (b.y0 + b.y1) / 2 / H * 100, l: x0 / W * 100, t: y0 / H * 100, w: w / W * 100, h: h / H * 100, bw: (b.x1 - b.x0) / W * 100, bh: (b.y1 - b.y0) / H * 100 };
          jobs.push(picBlob(c).then(function (b) { win.pic = b; return win; }));
        });
        return Promise.all(jobs);
      });
    }, function (all) {
      if (Array.isArray(all)) WINS = all.map(function (w) { return Object.assign({}, w, { src: w.pic ? URL.createObjectURL(w.pic) : '' }); });
      return 'done';
    });
    return WINS;
  }
  function winRoom(w) {
    var best = null, bd = 9; (V.windows || []).forEach(function (m) { var q = Math.abs(m.x - w.x) + Math.abs(m.y - w.y); if (q < 2.5 && q < bd) { bd = q; best = m; } });
    return best ? best.room : '';
  }
  /* How brightly a window is lit, 0 to 1: its own room's lights, dimmer when they are dimmed. */
  function winLevel(w) {
    var room = winRoom(w), any = V.lights_on ? .95 : 0;
    if (!room) return (V.windows || []).length ? 0 : any;
    if (room === '*') return any; if (room === '-') return 0;
    var r = V.rooms.find(function (x) { return x.name === room; });
    if (!r || !r.any_on) return roomTv(room, true) ? .7 : 0;
    var lit = r.lights.filter(function (l) { return l.on; }), b = lit.reduce(function (t, l) { return t + (l.dim && l.brightness ? l.brightness : 100); }, 0) / (lit.length || 1);
    return .65 + .35 * Math.min(1, b / 100);
  }
  /* A TV lights a room too, which is all there is to go on where no bulb is smart. */
  function roomTv(room, on) { return V.media.some(function (m) { return m.cat === 'video' && m.area === room && (!on || isOn(m)); }); }
  function winImgs(level) {
    return WINS.map(function (w, i) { return '<img class="hf-win" alt="" src="' + w.src + '" style="left:' + w.l.toFixed(2) + '%;top:' + w.t.toFixed(2) + '%;width:' + w.w.toFixed(2) + '%;height:' + w.h.toFixed(2) + '%;opacity:' + level(w, i).toFixed(2) + '">'; }).join('');
  }
  /* Match windows to rooms: one window at a time, then pick the room. */
  function winSetup() {
    if (!WINS.length) return toast('The windows need the night and evening house pictures');
    var el = document.createElement('div'); el.className = 'ask-wrap'; el.id = 'ask'; document.body.appendChild(el);
    var at = Math.max(0, WINS.findIndex(function (w) { return !winRoom(w); })), map = {}, night = { pic: 'night', light: [1, 1, 1] };
    WINS.forEach(function (w, i) { map[i] = winRoom(w); });
    var names = V.rooms.map(function (r) { return r.name; }).filter(function (n) { return n !== 'Other'; }), lit = names.slice();
    names = names.concat((V.every_room || []).filter(function (n) { return names.indexOf(n) < 0; }));
    var show = function () {
      var w = WINS[at], art = houseArt(night), Z = 2.4, tx = Math.min(0, Math.max(100 - 100 * Z, 50 - w.x * Z)), ty = Math.min(0, Math.max(118 - 100 * Z, 59 - w.y * Z));
      if (!art) setTimeout(function () { if (el.parentNode) show(); }, 300);
      el.innerHTML = '<div class="ask card"><div class="ask-h"><b>Which room is behind this window?</b><button type="button" class="ib" data-x aria-label="Close">' + ic('close', 20) + '</button></div>' +
        '<div class="ws"><div class="ws-in" style="transform:translate(' + tx.toFixed(1) + '%,' + ty.toFixed(1) + '%) scale(' + Z + ')">' + (art ? '<img class="hf-art" src="' + art + '" alt="">' : '') + winImgs(function (x, i) { return i === at ? 1 : map[i] && map[i] !== '-' ? .45 : 0; }) +
        WINS.map(function (x, i) { return '<button type="button" class="ws-b' + (i === at ? ' on' : '') + '" data-w="' + i + '" aria-label="Window ' + (i + 1) + '" style="left:' + (x.x - x.bw / 2 - .7) + '%;top:' + (x.y - x.bh / 2 - 1.4) + '%;width:' + (x.bw + 1.4) + '%;height:' + (x.bh + 2.8) + '%"></button>'; }).join('') + '</div></div>' +
        '<div class="ws-n"><button type="button" class="btn" data-go2="-1">Back</button><span>Window ' + (at + 1) + ' of ' + WINS.length + '</span><button type="button" class="btn" data-go2="1">' + (at === WINS.length - 1 ? 'Finish' : 'Skip') + '</button></div>' +
        '<div class="ws-d">' + WINS.map(function (x, i) { return '<button type="button" class="' + (i === at ? 'on' : '') + (map[i] ? ' set' : '') + '" data-w="' + i + '" aria-label="Window ' + (i + 1) + (map[i] ? ', matched' : '') + '">' + (i + 1) + '</button>'; }).join('') + '</div>' +
        '<div class="ask-kinds">' + names.concat(['*', '-']).map(function (n) { return '<button type="button" class="chip' + (map[at] === n ? ' on' : '') + '" data-room="' + esc(n) + '">' + (n === '*' ? 'Any light on' : n === '-' ? 'Always dark' : esc(n)) + '</button>'; }).join('') + '</div></div>';
    };
    var close = function () { el.remove(); draw(); };
    var step = function (n) { if (at + n >= WINS.length) { close(); toast('The windows now follow your rooms'); } else { at = Math.max(0, at + n); show(); } };
    el.onclick = function (e) {
      var t = e.target.closest('button'); if (e.target === el || t && t.hasAttribute('data-x')) return close(); if (!t) return;
      if (t.dataset.w) { at = +t.dataset.w; return show(); }
      if (t.dataset.go2) return step(+t.dataset.go2);
      if (t.dataset.room) {
        map[at] = t.dataset.room; V.windows = WINS.map(function (w, i) { return { x: +w.x.toFixed(1), y: +w.y.toFixed(1), room: map[i] }; }).filter(function (m) { return m.room; });
        fetch('/api/windows', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ windows: V.windows }) }).then(function (r) { if (!r.ok) toast('That did not save'); }).catch(function () { toast('That did not save'); });
        var n = t.dataset.room, last = at === WINS.length - 1; step(1);
        if (n !== '*' && n !== '-' && lit.indexOf(n) < 0) toast(roomTv(n) ? n + ' has no smart lights, so it lights up with the TV' : n + ' has no smart lights yet, so it stays dark until it does');
        else if (last) toast('The windows now follow your rooms');
      }
    };
    show();
  }
  var FLOWS = {
    sh: ['M309.0 269.6 Q420.8 184.4 532.7 234.4', '#F5B841'], sb: ['M309.0 269.6 Q480.9 219.6 652.9 318.1', '#F5B841'],
    sg: ['M309.0 269.6 Q247.2 219.6 185.4 313.4', '#F5B841'], bh: ['M652.9 318.1 Q592.8 184.4 532.7 234.4', '#4FD18B'],
    bg: ['M652.9 318.1 Q419.1 263.4 185.4 313.4', '#4FD18B'], gh: ['M185.4 313.4 Q359.1 184.4 532.7 234.4', '#5AA9FF'],
    gb: ['M185.4 313.4 Q419.1 263.4 652.9 318.1', '#5AA9FF']
  };
  function livePower() {
    if (V.power) return V.power;
    var d = V.elec && V.elec.current_demand && V.elec.current_demand.value;
    if (d == null) return null;
    return { solar: null, battery: null, home: d / 1000, grid: d / 1000, meterOnly: true };
  }
  function houseScene(sc) {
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
    var k = function (v) { return v == null ? '–' : Math.abs(v).toFixed(1) + ' kW'; }, soon = localISO() < '2027-01-13' ? 'From 12 Jan' : 'Not connected yet';
    var art = houseArt(sc) || '', full = P && !P.meterOnly; findWindows();
    var tag = function (x, y, end, col, name, big, sub) {
      var t = end ? ' text-anchor="end"' : '';
      return '<text x="' + x + '" y="' + y + '" class="' + (big ? 'v' : 'w') + '"' + t + '>' + (big || sub) + '</text><text x="' + x + '" y="' + (y + 27) + '" fill="' + col + '"' + t + '>' + name + '</text>';
    };
    var lead = function (pts, cx, cy, col) { return '<polyline points="' + pts + '" fill="none" stroke="rgba(230,234,240,.4)" stroke-width="1.5"/><circle cx="' + cx + '" cy="' + cy + '" r="9" fill="' + col + '"/>'; };
    var html = '<div class="hf-scene">' + (art ? '<img class="hf-art" src="' + art + '" alt="The house">' + winImgs(winLevel) : '') + '<svg viewBox="0 0 1080 542" aria-hidden="true">';
    // On the wall the words sit over the foot of the house, so the grid's figure is higher up and the battery's further in.
    var gy = TALL.matches ? 362 : 460, bx = TALL.matches ? 1010 : 1044;
    if (P) {
      var dir = function (v, up, down) { return (v || 0) > 0.05 ? up : (v || 0) < -0.05 ? down : 'Idle'; }, soc = V.battery && V.battery.soc.value;
      html += '<g transform="translate(0,-130) scale(1.2)">' + act.map(function (a) {
        var f = FLOWS[a];
        return '<path d="' + f[0] + '" fill="none" stroke="' + f[1] + '" stroke-width="2" stroke-opacity=".3"/><path d="' + f[0] + '" class="fl" stroke="' + f[1] + '"/>';
      }).join('') + '</g>' +
        (full ? lead('371,194 371,120 190,120 190,98', 371, 194, '#F5B841') + lead('783,252 960,252 960,410', 783, 252, '#4FD18B') : '') +
        lead('639,151 639,98', 639, 151, '#E6EAF0') + lead('222,246 110,246 110,' + (gy - 50), 222, 246, '#5AA9FF') + '<g class="scene-lbl">' +
        tag(36, 52, false, '#F5B841', 'Solar', full ? k(P.solar) : '', soon) +
        tag(600, 52, false, '#E6EAF0', 'House', k(P.home)) +
        tag(bx, 460, true, '#4FD18B', full ? 'Battery \u00b7 ' + dir(P.battery, 'Charging', 'Powering the house') : 'Battery', full ? (soc != null ? Math.round(soc) + '%' : k(P.battery)) : '', soon) +
        tag(36, gy, false, '#5AA9FF', 'Grid \u00b7 ' + dir(P.grid, 'Buying', 'Selling'), k(P.grid)) + '</g>';
    }
    return html + '</svg></div>';
  }
  function fryerLine() {
    var f = V.fryer; if (!f) return '';
    var now = Date.now(), parts = [];
    f.baskets.forEach(function (b) {
      var end = b.end ? Date.parse(b.end) : 0, left = Math.round((end - now) / 60000);
      var label = f.sync ? 'Air fryer' : 'Basket ' + b.n;
      if (b.cooking && end) parts.push('<span class="fry on">' + ic('flame', 16) + label + (b.set_temp ? ' \u00b7 ' + Math.round(b.set_temp) + '\u00b0' : '') + ' \u00b7 ' + (left >= 1 ? left + ' min left' : 'nearly done') + '</span>');
      else if (b.done_at && now - Date.parse(b.done_at) < 600000) parts.push('<span class="fry done">' + ic('check', 16) + label + ' done</span>');
    });
    if (f.sync && parts.length > 1) parts = parts.slice(0, 1);
    return parts.length ? '<div class="fry-row">' + parts.join('') + '</div>' : '';
  }

  /* Two short sentences: what is lit, then the one thing worth knowing next. */
  function homeSay() {
    var on = roomsLit().map(function (n) { return '<em>' + esc(n) + '</em>'; });
    var a = !on.length ? 'All lights are off.' : on.length === 1 ? on[0] + ' is lit.' : on.length === 2 ? on[0] + ' and ' + on[1] + ' are lit.' : '<em>' + on.length + ' rooms</em> are lit.';
    var b = V.bins[0], names = b ? V.bins.filter(function (x) { return x.date === b.date; }).map(function (x) { return esc(x.name); }).join(' and ') : '', hr = new Date().getHours(), out = '';
    var ev = V.agenda.filter(function (e) { return e.cal !== 'Bins' && !e.allday && new Date(e.start) > Date.now() && dayName(e.start) === 'Today'; })[0];
    var mins = ev ? Math.round((new Date(ev.start) - Date.now()) / 60000) : 0;
    if (ev && mins <= 90) out = esc(ev.summary) + ' in ' + mins + ' minute' + (mins === 1 ? '' : 's') + '.';
    else if (b && b.days === 1 && hr >= 15) out = '<i>' + names + '</i> goes out tonight.';
    else if (b && b.days === 0 && hr < 10) out = '<i>' + names + '</i> is collected today.';
    else if (ev) out = esc(ev.summary) + ' at ' + hhmm(ev.start) + '.';
    else { var tm = V.agenda.filter(function (e) { return e.cal !== 'Bins' && dayName(e.start) === 'Tomorrow'; })[0]; out = tm ? 'Tomorrow: ' + esc(tm.summary) + '.' : 'Nothing else today.'; }
    return a + ' <span>' + out + '</span>';
  }
  /* The dehumidifier stops by itself when its tank fills, so Home says so. */
  function tankLine() { return (V.gear || []).some(function (g) { return g.full && !g.offline; }) ? '<button class="hh-full" data-go="devices">' + ic('drop', 20) + '<b>Empty the dehumidifier</b></button>' : ''; }
  function homeHero() {
    var sc = scene(), w = V.weather, d0 = w && w.daily && w.daily[0], art = sc ? houseArt(sc) : '', sky = sc ? skyArt(sc) : ''; if (sc) findWindows();
    return '<section class="hh' + (sc ? '' : ' bare') + '"><div class="hh-sky" style="background:' + skyCss(wxKind(w && w.state)) + '">' + (sky ? '<img src="' + sky + '" alt="">' : '') + '</div>' +
      (sc ? '<button class="hh-house" data-go="' + (V.home3d ? 'house3d" aria-label="The house in 3D' : 'energy" aria-label="Energy') + '"><span>' + (art ? '<img class="hf-art" src="' + art + '" alt="The house">' + winImgs(winLevel) : '') + '</span>' + (V.home3d ? '<i class="hh-3d">3D</i>' : '') + '</button>' : '') +
      '<div class="hh-top"><div><div class="num hh-clk">' + clockText() + '</div><div class="hh-d">' + esc(dateText(true)) + '</div></div>' +
      (w ? '<button class="hh-wx" data-go="weather"><b class="num">' + Math.round(w.temp) + '\u00b0</b><span>' + esc(wxText(w.state)) + (d0 && d0.temperature != null ? '<br>High ' + Math.round(d0.temperature) + '\u00b0 \u00b7 low ' + Math.round(d0.templow) + '\u00b0' : '') + '</span></button>' : '') + '</div>' +
      '<div class="hh-say"><h1 class="num" data-go="devices" role="button" tabindex="0">' + homeSay() + '</h1>' + tankLine() + fryerLine() + '</div></section>';
  }
  /* The next few hours. A tap opens the whole forecast. */
  function homeWx() {
    var w = V.weather, h = w && w.hourly || []; if (!h.length) return '';
    var pick = h.filter(function (f, i) { return !(i % 2); }).slice(0, 8);
    return '<button class="hw" data-go="weather" aria-label="Weather, full forecast"><span class="hw-s"><b>' + esc(wxStory(w)) + '</b><i>Full forecast</i></span><span class="hw-g">' + pick.map(function (f, i) {
      var d = new Date(f.datetime), hh = d.getHours(), r = f.precipitation_probability || 0;
      return '<span><i>' + (i ? hTime(f.datetime) : 'Now') + '</i>' + wxIcon(f.condition, 36, hh < 7 || hh >= 17) + '<b class="num">' + Math.round(f.temperature) + '\u00b0</b><i class="r">' + (r >= 20 ? r + '%' : '') + '</i></span>'; }).join('') + '</span></button>';
  }
  function roomIcon(n) {
    return /living|lounge|snug|sitting|play/i.test(n) ? 'sofa' : /kitchen|dining/i.test(n) ? 'pan' : /stair|landing/i.test(n) ? 'stairs' : /hall|porch|\bdoor/i.test(n) ? 'door' : /office|study/i.test(n) ? 'desk' : /bath|shower|toilet|ensuite/i.test(n) ? 'shower' : /room|bed|nursery/i.test(n) ? 'bed' : 'bulb';
  }
  /* What a room's own sensor says: its temperature, with the humidity under it. */
  function airOf(name) { return (V.air || []).filter(function (a) { return a.room === name || name === 'Landings' && /landing/i.test(a.room); })[0]; }
  function wantsAir(name) { return (V.every_room || []).indexOf(name) >= 0 && !/hall|landing|stair|porch|garage|loft/i.test(name); }
  /* Outdoors has no box on Devices until it has a light of its own; its reading is on the Gaming page. */
  function outside(name) { return /out|garden/i.test((V.room_floors || {})[name] || ''); }
  function airTag(name) {
    var a = airOf(name); if (!a) return wantsAir(name) ? '<span class="rt-a off"><b>\u2013\u00b0</b><i>No sensor</i></span>' : '';
    if (a.t == null && a.h == null) return '<span class="rt-a off">No reading</span>';
    return '<span class="rt-a num"><b>' + (a.t == null ? '\u2013' : a.t.toFixed(1)) + '\u00b0</b>' + (a.h == null ? '' : '<i' + (a.h >= 70 ? ' class="wet"' : '') + '>' + ic('drop', 12) + Math.round(a.h) + '%</i>') + '</span>';
  }
  /* A lamp or a backlight is a light of its own, apart from the room's main light. */
  function mainOf(r) {
    var M = r.lights.filter(function (l) { return !l.extra; }); if (M.length === r.lights.length) return r;
    return Object.assign({}, r, { lights: M, entities: M.map(function (l) { return l.entity; }), any_on: M.some(function (l) { return l.on; }), none: !M.length });
  }
  /* The same picture, words and video as the top of the Cameras page. */
  function homeDoor() {
    var c = (V.cameras || []).find(function (x) { return x.bell; }) || (V.cameras || [])[0]; if (!c) return '';
    var H = camHead(c);
    return '<div class="card hdoor" data-go="cameras" role="button" tabindex="0" data-cam="' + esc(c.id) + '">' + (H.bad ? '<span class="hd-i">' + ic('cameras', 44) + '</span>' : '<img class="cam-pic" src="' + esc(H.pic) + '" alt="' + esc(c.name) + '">') +
      '<div class="hd-b"><span class="mt"><b>' + H.title + '</b><span class="small">' + esc(!c.online && H.bad ? 'Offline' : [H.top ? c.name : '', H.sub].filter(Boolean).join(' \u00b7 ') || 'Nothing yet') + '</span></span>' +
      (H.clip ? '<button class="ib" data-act="pics" data-cam="' + esc(c.id) + '" data-pic="' + esc(H.top[2]) + '" aria-label="Play the video">' + ic('play', 20) + '</button>' : c.live ? '<button class="ib" data-act="live" data-cam="' + esc(c.id) + '" aria-label="Watch live">' + ic('cameras', 20) + '</button>' : '') + '</div></div>';
  }
  function pgHome() {
    var next = V.agenda.filter(function (e) { return e.cal !== 'Bins' && !underWay(e) && (e.end || e.start) >= localISO(); }).slice(0, 3), P = livePower(), b = V.bins[0], door = homeDoor();
    var cost = spentToday(), same = b ? V.bins.filter(function (x) { return x.date === b.date; }) : [];
    var fig = function (go, v, unit, label, col) { return '<button data-go="' + go + '"><b class="num"' + (col ? ' style="color:' + col + '"' : '') + '>' + v + (unit ? '<i>' + unit + '</i>' : '') + '</b><span>' + label + '</span></button>'; };
    return homeHero() + notConnected() +
      '<section class="hs' + (b ? '' : ' three') + '">' + fig('energy', P && P.home != null ? k1(P.home) : '\u2013', 'kW', 'Using now') + fig('energy', cost ? '\u00a3' + cost.toFixed(2) : '\u2013', '', 'Spent today') + fig('energy', f1(V.solar.tomorrow), 'kWh', 'Sun tomorrow', 'var(--solar)') +
      (b ? '<button class="hs-b" data-go="calendar">' + same.map(function (x) { return binSvg(x.colour, 40); }).join('') + '<span><b>' + (b.days != null && b.days > 1 ? dayName(b.date) : binWhen(b)) + '</b><span>' + esc(same.map(function (x) { return x.name; }).join(' + ')) + '</span></span></button>' : '') + '</section>' +
      homeWx() + '<div class="hm2' + (door ? '' : ' solo') + '">' + homeMedia(nowPlaying()) + door + '</div>' +
      '<div class="h2c' + (V.shopping ? '' : ' solo') + '"><section class="card cu"><div class="sec-h"><h2>Coming up</h2><button class="sh-add" data-go="calendar">Calendar</button></div>' + (next.length ? next.map(evRow).join('') : '<div class="empty">Nothing in the calendar.</div>') + '</section>' + (V.shopping ? shopCard() : '') + '</div>';
  }
  /* ---------------- shopping list ---------------- */
  function shopRow(i) {
    return '<button class="sh-i' + (i.done ? ' done' : '') + '" data-act="shop_tick" data-u="' + esc(i.uid) + '" role="checkbox" aria-checked="' + !!i.done + '"><span class="sh-t"></span><span class="sh-n">' + esc(i.name) + '</span></button>';
  }
  function shopCard() {
    // Three items, so the page still fits the wall screen; the rest are one tap away.
    var L = V.shopping.items;
    return '<section class="card shop"><div class="sec-h"><h2>Shopping list</h2><button class="sh-add" data-act="shop_open">' + (L.length > 3 ? 'See all ' + L.length : 'Add') + '</button></div>' +
      (L.length ? L.slice(0, 3).map(shopRow).join('') : '<div class="empty">Nothing on the list. Say \u201cAlexa, add milk to the shopping list\u201d.</div>') + '</section>';
  }
  function shopOpen() {
    var o = $('ask'); if (o) o.remove();
    var el = document.createElement('div'); el.className = 'ask-wrap'; el.id = 'ask';
    el.innerHTML = '<div class="card ask" role="dialog" aria-label="Shopping list"><div class="ask-h"><b>Shopping list</b><button class="ib" data-x aria-label="Close">' + ic('close', 20) + '</button></div>' +
      '<form class="ask-row"><input id="shopq" maxlength="80" autocomplete="off" placeholder="Add something" aria-label="Add something"><button class="btn pri">Add</button></form><div id="shoplist" class="sh-all"></div></div>';
    el.querySelector('form').onsubmit = function (e) {
      e.preventDefault(); var q = $('shopq'), v = q.value.trim(); if (!v) return;
      q.value = ''; act({ action: 'shop_add', text: v }).then(function (ok) { if (ok) toast('Added ' + v); else if (!q.value) q.value = v; });
    };
    el.onclick = function (e) { if (e.target === el || e.target.closest('[data-x]')) el.remove(); };
    document.body.appendChild(el); shopFill();
  }
  function shopFill() {
    var box = $('shoplist'); if (!box || !V.shopping) return;
    var tmp = document.createElement('div'), L = V.shopping.items;
    tmp.innerHTML = L.length ? L.map(shopRow).join('') : '<div class="empty">Nothing on the list. You can also say \u201cAlexa, add milk to the shopping list\u201d.</div>';
    morphKids(box, tmp);
  }
  /* The main TV (the server puts the living room's first), unless it is off and another one is in use. */
  function pickTv() {
    var tvs = V.media.filter(function (x) { return x.cat === 'video'; }), main = tvs[0] || null;
    if (main) main = tvs.find(function (x) { return x.area === main.area && x.remote; }) || main;
    return main && !isOn(main) && (tvs.find(active) || tvs.find(isOn)) || main;
  }
  function homeMedia(np) {
    var tv = pickTv();
    var m = np || tv;
    if (!m) return '<button class="card hmedia" data-go="media"><span class="lbl">Media</span><span class="mt"><b>Nothing on</b></span></button>';
    var on = isOn(m), colour = (APPS_WATCH.concat(APPS_LISTEN).find(function (a) { return a[1] === m.app; }) || [])[2];
    var pic = m.picture ? picUrl(m.picture) : (m.cat === 'game' && m.last_picture);
    return '<div class="card hmedia" data-go="media" role="button" tabindex="0"' + (pic ? ' style="--art:url(\'' + esc(pic) + '\')"' : '') + '><div class="np-bg"></div>' +
      '<div class="hm-top"><span class="art hm-art' + (!pic && m.app ? ' app' : '') + '"' + (pic ? ' style="background-image:url(\'' + esc(pic) + '\')"' : colour ? ' style="background:linear-gradient(150deg,rgba(0,0,0,.28),rgba(0,0,0,.6)),' + colour + '"' : '') + '>' +
      (pic ? '' : m.app && m.app !== 'Home screen' ? '<span class="app-name">' + esc(m.app) + '</span>' : ic(m.cat === 'music' ? 'music' : m.cat === 'game' ? 'game' : 'media', 34)) + '</span>' +
      '<span class="mt"><span class="small">' + esc(m.name) + '</span><b>' + esc(on ? (m.title && m.cat === 'music' ? songName(m.title) : m.title || m.app || 'On') : 'Off') + '</b><span class="small">' + esc(on ? [m.artist, m.title && m.app !== m.title ? m.app : ''].filter(Boolean).join(' · ') : 'Tap to open Media') + '</span></span></div>' +
      (m.cat === 'music' && on && m.title ? wave(m, 34) : '') +
      (on ? '<div class="hm-ctrls"><button class="ib" data-act="m_previous" data-e="' + m.entity + '" aria-label="Previous">' + ic('prev') + '</button><button class="ib xl" data-act="m_play_pause" data-e="' + m.entity + '" aria-label="Play or pause">' + ic(m.state === 'playing' ? 'pause' : 'play', 24) + '</button><button class="ib" data-act="m_next" data-e="' + m.entity + '" aria-label="Next">' + ic('next') + '</button>' + (m.echo ? '' : '<button class="ib" data-act="m_toggle" data-e="' + m.entity + '" aria-label="Power">' + ic('power') + '</button>') + '</div>'
        : '<div class="hm-ctrls"><button class="btn pri" data-act="m_toggle" data-e="' + m.entity + '">Turn on</button></div>') + '</div>';
  }
  var WX = { partlycloudy: 'partly cloudy', clearnight: 'clear', 'clear-night': 'clear', lightningrainy: 'stormy', 'lightning-rainy': 'stormy', snowyrainy: 'sleet', 'snowy-rainy': 'sleet', exceptional: 'unusual weather' };
  function wxText(st) { st = String(st || ''); return WX[st] || st.replace(/-/g, ' '); }
  function summaryLine() {
    var parts = [];
    var b = V.bins[0]; if (b && b.days === 1) parts.push('Bins go out tonight');
    var t = todayCount(); if (t) parts.push(t + ' thing' + (t > 1 ? 's' : '') + ' in the calendar today');
    return parts.join(' · ') || dateText(true);
  }
  function tile(go, label, value, colour, sub) { return '<button class="card tile" data-go="' + go + '"><span class="lbl">' + label + '</span><span class="num big" style="color:' + colour + '">' + value + '</span><span class="small">' + (sub || '') + '</span></button>'; }
  function evRow(e) {
    var t0 = localISO(), on = e.start.slice(0, 10) < t0, when = on ? evWhen(e, t0) : e.allday ? 'All day' : hhmm(e.start);
    return '<div style="display:grid;grid-template-columns:4px 90px 1fr;gap:12px;align-items:center;padding:8px 0;border-top:1px solid var(--line)"><span style="width:4px;height:30px;border-radius:2px;background:' + e.colour + '"></span>' +
      '<span class="small" style="color:var(--ink2)">' + (on ? 'Today' : dayName(e.start).replace('Tomorrow', 'Tmrw')) + '<br>' + when + '</span><span class="ev-t"><span class="ev-n">' + esc(e.summary) + '</span><br><span class="small">' + esc(e.cal) + '</span></span></div>';
  }

  function shortName(n, room) {
    var r = String(room || '').replace(/['’]s room$/i, '').replace(/^indoor /i, '').trim();
    var out = String(n || '').replace(new RegExp('\\b' + r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i'), '').replace(/\s+light$/i, '').replace(/\s{2,}/g, ' ').trim();
    if (!out || /^(\d+|light)$|^['’]s\b/i.test(out)) out = String(n || '').replace(/\s+light$/i, '');
    return out || n;
  }
  /* On a phone, a word every light in the room shares is left out: Left, Middle, Right rather than Left Pendant, Middle Pendant... */
  function asOne(r) {
    // Three or more of the same fitting (Left Pendant, Middle Pendant, Right Pendant) are used as one light.
    var w = r.lights.map(function (l) { return shortName(l.name, r.name).split(' '); });
    return w.length > 2 && w.every(function (x) { return x.length > 1 && x[x.length - 1] === w[0][w[0].length - 1] && !/^\d+$/.test(x[x.length - 1]); });
  }
  // Lights as you would count them: pendants used as one light are one, however many bulbs are lit.
  // Rooms with a light on, for counting and for sentences: the landings are one box on the Devices page, so they count once.
  function roomsLit() {
    var many = V.rooms.filter(function (r) { return /landing/i.test(r.name); }).length > 1;
    return V.rooms.filter(function (r) { return r.any_on; }).map(function (r) { return many && /landing/i.test(r.name) ? 'Landing' : r.name; }).filter(function (n, i, A) { return A.indexOf(n) === i; });
  }
  function lightsOn() { return V.rooms.reduce(function (n, r) { return n + (asOne(r) ? (r.any_on ? 1 : 0) : r.on); }, 0); }
  function lightNames(r) {
    var n = r.lights.map(function (l) { return shortName(l.name, r.name); });
    if (!SMALL.matches || n.length < 3) return n;
    var last = n.map(function (x) { return x.split(' ').pop(); });
    return n.every(function (x, i) { return x.indexOf(' ') > 0 && last[i] === last[0] && !/^\d+$/.test(last[0]); }) ? n.map(function (x) { return x.slice(0, x.lastIndexOf(' ')); }) : n;
  }
  /* Devices: what is running first, then lights, then heating and plugs once there are any. */
  var GEAR = { wash: 'shirt', airer: 'airer', climate: 'heat', plug: 'plug', humidifier: 'drop', fan: 'fan', vacuum: 'robot' };
  function onFor(at) { var m = Math.max(1, Math.round((Date.now() / 1000 - at) / 60)); return m < 60 ? m + 'm' : Math.floor(m / 60) + 'h' + (m % 60 ? ' ' + m % 60 + 'm' : ''); }
  /* The TV, in its room's strip: on (and which app) or off. A tap opens Media, so a brush of the wall never turns it off.
     Switched off, it leaves the network and Home Assistant calls it unavailable: that is simply off. */
  /* A TV outdoors is on the Media page only: Devices is for the house. */
  function tvGear() {
    return V.media.filter(function (m) { return m.cat === 'video' && !/out|garden/i.test((V.room_floors || {})[m.area] || ''); }).map(function (m) {
      var n = String(m.name || 'TV'), on = isOn(m); if (m.area && n.toLowerCase().indexOf(m.area.toLowerCase() + ' ') === 0) n = n.slice(m.area.length + 1);
      return { kind: 'tv', entity: m.entity, name: n, area: m.area || '', floor: (V.room_floors || {})[m.area] || '', on: on, app: on && m.app && m.app !== 'Home screen' ? m.app : '' };
    });
  }
  /* The washing machine and dishwasher: tap when one starts, and it counts down from its usual length.
     Once finished it stays finished, with the day and time, until somebody says it is emptied: so the tile says whether it is full. */
  function machine(g) {
    var now = Date.now() / 1000, left = g.end ? Math.min(g.mins, Math.ceil((g.end - now) / 60)) : 0, h = Math.floor(left / 60), at = g.end ? new Date(g.end * 1000) : null;
    return { left: left, on: !!g.end && g.end > now, done: !!g.end && g.end <= now, day: at ? at.toLocaleDateString('en-GB', now - g.end < 518400 ? { weekday: 'short' } : { day: 'numeric', month: 'short' }) : '',
      when: at ? at.toDateString() === new Date().toDateString() ? 'today' : 'on ' + at.toLocaleDateString('en-GB', now - g.end < 518400 ? { weekday: 'long' } : { day: 'numeric', month: 'long' }) : '', at: at ? String(at.getHours()).padStart(2, '0') + ':' + String(at.getMinutes()).padStart(2, '0') : '',
      text: h ? h + 'h' + (left % 60 ? ' ' + left % 60 + 'm' : '') + ' left' : left + ' min left' };
  }
  function machineRow(g) {
    var m = machine(g), st = m.on ? m.text : m.done ? 'Full ' + m.day + (/\d/.test(m.day) ? '' : ' ' + m.at) : 'Empty', b = m.on ? Math.round(100 - m.left / g.mins * 100) : m.done ? 100 : 0;
    return '<button class="rt cool' + (m.on ? ' mach' : m.done ? ' on' : '') + '" style="--b:' + b + '%" data-act="machine" data-e="' + g.entity + '" aria-label="' + esc(g.name + ', ' + st + (m.on || m.done ? '' : '. Tap when it starts')) + '"><span class="rt-i">' + ic(g.entity === 'washer' ? 'washer' : 'dishes', 24) + '</span><b>' + (g.entity === 'washer' ? 'Washer' : esc(g.name)) + '</b><span class="ls">' + st + '</span></button>';
  }
  function machineTap(e) {
    var g = (V.gear || []).find(function (x) { return x.kind === 'machine' && x.entity === e; }); if (!g) return;
    var dry = e === 'washer' && (V.gear || []).find(function (x) { return x.kind === 'wash' && !x.offline && !x.gone; });
    // The light where the washing is hung, so whoever is hanging it can see: it comes on with the airer.
    var room = dry && V.rooms.find(function (r) { return r.name === dry.area; }), lamps = room ? room.lights : [], dark = lamps.some(function (l) { return !l.on && !l.unavailable; }), cut = lamps.length && lamps.every(function (l) { return l.unavailable; });
    var lampName = room ? 'the ' + room.name.toLowerCase() + ' light' : '';
    var m = machine(g), go = function (a, say) { act({ action: a, entity: e }).then(function (ok) { if (ok) toast(say); }); }, o = $('ask'); if (o) o.remove();
    if (!m.on && !m.done) return go('machine_start', g.name + ' started');
    var el = document.createElement('div'), t = setTimeout(function () { el.remove(); }, 30000); el.className = 'ask-wrap'; el.id = 'ask';
    el.innerHTML = '<div class="card ask" role="dialog" aria-label="' + esc(g.name) + '"><div class="ask-h"><b>' + esc(g.name) + (m.on ? ': ' + m.text : ' finished') + '</b><button class="ib" data-x aria-label="Close">' + ic('close', 20) + '</button></div>' +
      '<p class="ask-p">' + (m.on ? 'It should finish at about ' + m.at + '.' : dry ? 'Are you hanging it up now? ' + (dark ? lampName.charAt(0).toUpperCase() + lampName.slice(1) + ' comes on, and ' : cut ? lampName.charAt(0).toUpperCase() + lampName.slice(1) + ' is off at the wall. ' : '') + (dry.heat ? dark ? 'this load joins what is already drying.' : 'This load joins what is already drying.' : dark ? 'the airer and dehumidifier start.' : 'The airer and dehumidifier start.') : 'It finished ' + m.when + ' at about ' + m.at + '. Has it been emptied?') + '</p><div class="ask-2">' +
      (m.on ? '<button class="btn" data-m="machine_clear">Cancel it</button><button class="btn pri" data-x>Keep counting</button>' : dry ? '<button class="btn pri wide" data-m="machine_dry">Yes, hanging it up</button><button class="btn wide" data-x>Not yet</button><button class="btn" data-m="machine_clear">It is not for the airer</button><button class="btn" data-m="machine_start">Washing again</button>'
        : '<button class="btn" data-m="machine_start">Start again</button><button class="btn pri" data-m="machine_clear">Yes, it is empty</button>') + '</div></div>';
    el.onclick = function (ev) {
      var b = ev.target.closest('[data-m]');
      if (b) go(b.dataset.m, b.dataset.m === 'machine_start' ? g.name + ' started' : b.dataset.m === 'machine_dry' ? (dark ? 'Light on, ' + (dry.heat ? 'added to the drying' : 'drying started') : dry.heat ? 'Added to the drying' : 'Drying started') : m.on ? 'Countdown cancelled' : g.name + ' emptied'); else if (ev.target !== el && !ev.target.closest('[data-x]')) return;
      clearTimeout(t); el.remove();
    };
    document.body.appendChild(el);
  }
  function gearRow(g) {
    if (g.kind === 'machine') return machineRow(g);
    if (g.kind === 'tv') return '<button class="rt cool' + (g.on ? ' on' : '') + '" style="--b:' + (g.on ? 100 : 0) + '%" data-go="media" aria-label="' + esc(g.name + (g.on ? ' is on' : ' is off') + '. Open Media') + '"><span class="rt-i">' + ic('media', 24) + '</span><b>' + esc(g.name) + '</b><span class="ls">' + (g.on ? esc(g.app || 'On') : 'Off') + '</span></button>';
    var cur = g.current != null ? Math.round(g.current * 10) / 10 + (g.kind === 'climate' ? '\u00b0' : '%') : '', icon = '<span class="rt-i">' + ic(GEAR[g.kind] || 'plug', 24) + '</span>';
    var st = g.offline ? 'Offline' : g.kind === 'climate' ? (cur ? cur + ' now' : esc(g.state)) : g.on ? (g.kind === 'vacuum' ? esc(g.state) : 'On') : g.kind === 'vacuum' ? esc(g.state) : 'Off';
    // Whether washing is up is a status, not a device, so it is an outline that never fills like one.
    if (g.kind === 'wash') { var wm = washReady(); st = g.offline ? 'Offline' : g.on ? g.dry ? g.dry.pct >= 100 ? 'Dry' : 'About ' + Math.round(g.dry.pct) + '% dry' : 'Up' : wm ? 'In the washer' : 'Not up'; var bar = g.on && g.dry && !g.offline; return '<button class="rt stat' + (bar ? ' prog-w' + (g.dry.pct >= 100 ? ' dried' : '') : '') + (g.on ? ' up' : wm && !g.offline ? ' wait' : '') + (g.offline ? ' gone' : '') + '" style="--b:' + (g.on && g.dry ? g.dry.pct : 100) + '%" data-act="wash" data-e="' + g.entity + '" aria-label="Washing: ' + st + '"' + (g.offline ? ' disabled' : '') + '>' + icon + '<b>Washing</b>' + (bar ? '<span class="wp-n">' + (g.dry.pct >= 100 ? 'Dry' : Math.round(g.dry.pct) + '%') + '</span><span class="wp"><i></i></span>' : '<span class="ls">' + st + '</span>') + '</button>'; }
    // Something that heats asks first, so a stray tap does not start it. Turning it off is one tap.
    var airer = g.kind === 'airer', lit = g.on; if (airer && !g.offline && g.on && g.since) st = 'On ' + onFor(g.since); if (g.full && !g.offline) st = 'Empty tank';
    if (g.kind === 'climate' && g.target != null) return '<div class="rt set">' + icon + '<b>' + esc(g.name) + '</b><span class="ls">' + st + '</span><span class="rt-s"><button class="ib" data-act="target" data-e="' + g.entity + '" data-v="' + (g.target - .5) + '" aria-label="Cooler">\u2212</button><i class="num">' + g.target + '\u00b0</i><button class="ib" data-act="target" data-e="' + g.entity + '" data-v="' + (g.target + .5) + '" aria-label="Warmer">+</button></span></div>';
    if (g.kind === 'vacuum') return '<div class="rt set">' + icon + '<b>' + esc(g.name) + '</b><span class="ls">' + st + '</span></div>';
    return '<button class="rt cool' + (lit ? ' on' : '') + (g.full && !g.offline ? ' full' : '') + (g.offline ? ' gone' : '') + '" style="--b:' + (lit || g.full && !g.offline ? 100 : 0) + '%" data-act="' + (airer && !g.on ? 'airer' : 'toggle') + '" data-e="' + g.entity + '" aria-pressed="' + lit + '"' + (g.offline ? ' disabled' : '') + '>' + icon + '<b>' + esc(g.name) + '</b><span class="ls">' + st + '</span></button>';
  }
  /* The washing machine has finished and nobody has emptied it yet. */
  function washReady() { var g = (V.gear || []).find(function (x) { return x.entity === 'washer'; }); return !!g && machine(g).done; }
  /* Washing: one tap says it has gone up or come down. Both ask first, as the wall is easy to brush against. */
  function washAsk() {
    var o = $('ask'); if (o) o.remove(); var g = (V.gear || []).find(function (x) { return x.kind === 'wash'; }); if (!g) return;
    if (!g.on && !g.gone && washReady()) return machineTap('washer');      // straight to "emptied, start drying"
    var up = g.on, el = document.createElement('div'), t = setTimeout(function () { el.remove(); }, 30000); el.className = 'ask-wrap'; el.id = 'ask';
    el.innerHTML = '<div class="card ask" role="dialog" aria-label="Washing"><div class="ask-h"><b>' + (up ? 'Have you taken the washing down?' : 'Is the washing up?') + '</b><button class="ib" data-x aria-label="Close">' + ic('close', 20) + '</button></div>' +
      '<p class="ask-p">' + (up ? (g.heat && g.drying ? 'The airer and dehumidifier will stop.' : g.heat ? 'The airer will stop.' : g.drying ? 'The dehumidifier will stop.' : 'Nothing is drying it at the moment.') : g.gone ? 'The airer is offline, so it will not start by itself.' : 'The airer and dehumidifier will start.') + '</p><div class="ask-2">' +
      '<button class="btn" data-x>' + (up ? 'Not yet' : 'Not now') + '</button>' +
      '<button class="btn pri" data-w="' + (up ? 'wash_down' : 'wash_up') + '">' + (up ? 'Yes, it is down' : g.gone ? 'Yes, it is up' : 'Yes, start drying') + '</button></div></div>';
    el.onclick = function (ev) {
      var w = ev.target.closest('[data-w]');
      if (w) act({ action: w.dataset.w, entity: g.entity }).then(function (ok) { if (ok) toast(w.dataset.w === 'wash_down' ? 'Washing is down' : g.gone ? 'Washing is up' : 'Drying started'); }); else if (ev.target !== el && !ev.target.closest('[data-x]')) return;
      clearTimeout(t); el.remove();
    };
    document.body.appendChild(el);
  }
  function airerAsk(e) {
    var o = $('ask'); if (o) o.remove(); var g = (V.gear || []).find(function (x) { return x.entity === e; }); if (!g) return;
    var el = document.createElement('div'), t = setTimeout(function () { el.remove(); }, 30000); el.className = 'ask-wrap'; el.id = 'ask';
    var dh = (V.gear || []).some(function (x) { return x.kind === 'humidifier' && x.area === g.area && !x.offline; });
    el.innerHTML = '<div class="card ask" role="dialog" aria-label="Airer"><div class="ask-h"><b>Turn the airer on?</b><button class="ib" data-x aria-label="Close">' + ic('close', 20) + '</button></div>' +
      '<p class="ask-p">' + (dh ? 'The dehumidifier starts with it.' : 'It will start heating.') + '</p><div class="ask-2"><button class="btn" data-x>Not now</button><button class="btn pri" data-ok>Yes, turn it on</button></div></div>';
    el.onclick = function (ev) {
      var cur = (V.gear || []).find(function (x) { return x.entity === e; });
      if (ev.target.closest('[data-ok]') && cur && cur.on) toast('It is already on');      // someone else started it meanwhile
      else if (ev.target.closest('[data-ok]')) act({ action: 'toggle', entity: e }).then(function (ok) { if (ok) toast('Airer on'); }); else if (ev.target !== el && !ev.target.closest('[data-x]')) return;
      clearTimeout(t); el.remove();
    };
    document.body.appendChild(el);
  }
  /* ---------------- a big meal: what to do now, what is cooking, and what comes next ---------------- */
  var dinAll = {}, dinKey = '', dinFold = null;
  /* Every section folds away from its heading. What starts open depends on the time of day; a choice made by hand lasts for
     that part of the day, on this screen only. */
  function dinOpen(key, first) { if (!dinFold) { try { dinFold = JSON.parse(localStorage.getItem('dinfold') || '{}'); } catch (e) { dinFold = {}; } } return key in dinFold ? dinFold[key] : first; }
  function dinFlip(key, open) { dinOpen(key); dinFold[key] = open; try { localStorage.setItem('dinfold', JSON.stringify(dinFold)); } catch (e) {} }
  function dinSec(key, cls, title, note, first, body, extra, keep) {
    var open = dinOpen(key, first);
    return '<section class="card dn-f ' + cls + (open ? '' : ' shut') + '"><div class="dn-fh"><button class="dn-fb" data-act="din_fold" data-key="' + key + '" data-on="' + (open ? 0 : 1) + '" aria-expanded="' + open + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg><h2>' + title + '</h2><span class="small">' + (note || '') + '</span></button>' + ((open || keep) && extra || '') + '</div>' + (open ? body : '') + '</section>';
  }
  function cT(sec) { var d = new Date(sec * 1000); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
  function left(sec) { var s = Math.max(0, Math.round(sec)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, '0'); return h ? h + ':' + String(m).padStart(2, '0') + ':' + x : m + ':' + x; }
  function inWords(sec) { var m = Math.round(sec / 60), h = Math.floor(m / 60); return m < 1 ? 'now' : h > 47 ? Math.round(h / 24) + ' days' : h ? h + ' h' + (m % 60 ? ' ' + m % 60 + ' min' : '') : m + ' min'; }
  function dinBtn(what, id, label, cls, x) { return '<button class="btn' + (cls ? ' ' + cls : '') + '" data-act="din" data-do="' + what + '" data-id="' + id + '"' + (x || '') + '>' + label + '</button>'; }
  function dinPlace(D, s) { var p = D.places.find(function (x) { return x[0] === s.place; }); return p ? p[1] : ''; }
  function dinCard(D, s, t, early) {
    var late = t - s.due, go = s.probe ? dinBtn('done', s.id, s.probe + '\u00b0 or more: take it out', 'pri') : dinBtn('done', s.id, s.mins ? 'It\u2019s in: start ' + (s.mins >= 60 ? inWords(s.mins * 60) : s.mins + ' min') : 'Done', 'pri');
    var from = s.probe ? D.steps.find(function (x) { return x.start && !x.off && x.id === 'turkey_in'; }) : null;
    return '<section class="dn-c' + (early ? ' early' : '') + (s.check ? ' chk' : '') + '"><div class="dn-w"><b>' + (early ? 'Next, in <span data-in="' + s.due + '">' + inWords(s.due - t) + '</span>' : late > 240 ? 'Due ' + cT(s.due) : 'Now') + '</b><span>' + [s.check ? 'Check' : '', dinPlace(D, s), s.who || ''].filter(Boolean).map(esc).join(' \u00b7 ') + '</span></div>' +
      '<h2>' + esc(s.title) + '</h2><p>' + esc(s.how) + '</p><div class="dn-b">' + go + (from ? dinBtn('more', from.id, 'Not yet: 10 more min', '', ' data-m="10"') : '') + '</div></section>';
  }
  function dinRing(id, name, end, mins, stop, plain) {
    var t = Date.now() / 1000, C = 2 * Math.PI * 44, f = Math.max(0, Math.min(1, (end - t) / (mins * 60)));
    return '<div class="dn-t' + (end <= t ? ' up' : '') + (plain ? ' plain' : '') + '"><div class="dn-r"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44"/><circle class="a" cx="50" cy="50" r="44" data-ring="' + end + '" data-len="' + mins * 60 + '" stroke-dasharray="' + (C * f).toFixed(1) + ' ' + C.toFixed(1) + '"/></svg><b class="num" data-end="' + end + '">' + (end <= t ? 'Ready' : left(end - t)) + '</b></div>' +
      '<span class="dn-n">' + esc(name) + '</span><i>' + cT(end) + '</i>' + (plain ? '</div>' : '<span class="dn-m">' + dinBtn('more', id, '\u22121', '', ' data-m="-1" aria-label="One minute less"') + dinBtn('more', id, '+5', '', ' data-m="5" aria-label="Five minutes more"') + (stop ? dinBtn('timer_stop', id, '\u2715', '', ' aria-label="Stop this timer"') : '') + '</span></div>');
  }
  /* Timers that have not started: how long each will run, and when. */
  function dinWait(M) {
    var w = M.filter(function (s) { return s.mins && !s.done; });
    return w.length ? '<div class="dn-ig">' + w.map(function (s) { return '<span><b class="num">' + left(s.mins * 60) + '</b><em>' + esc(s.bar || s.title) + '</em><i>' + cT(s.due) + '</i></span>'; }).join('') + '</div>' : '';
  }
  /* Each oven, the hob and the air fryer as a line of time, so it is clear what is where. */
  function dinLanes(D, t) {
    var a = D.serve - D.span[0] * 60, z = D.serve + D.span[1] * 60, all = D.span[0] < 120, X = function (s) { return Math.max(0, Math.min(100, (s - a) / (z - a) * 100)); };
    var hrs = '', h = Math.ceil(a / 1800) * 1800; for (; h < z; h += 1800) hrs += '<i style="left:' + X(h).toFixed(2) + '%"' + (h % 3600 && !all ? ' class="half"' : '') + '>' + (h % 3600 && !all ? '' : cT(h)) + '</i>';
    return '<div class="dn-l"><div class="dn-x">' + hrs + '</div>' + D.places.filter(function (p) { return D.steps.some(function (s) { return s.meal === D.meal && s.place === p[0] && s.mins; }); }).map(function (p) {
      var rows = [];
      var bars = D.steps.filter(function (s) { return s.meal === D.meal && s.place === p[0] && s.mins; }).map(function (s) { var on = s.start || s.due; return { s: s, a: on, z: s.end || on + s.mins * 60 }; });
      bars.forEach(function (b) { for (var r = 0; rows[r] > b.a + 30; r++); rows[r] = b.z; b.r = r; b.near = bars.some(function (o) { return o !== b && o.z <= b.a && b.a - o.z < 1800; }); });
      return '<div class="dn-p"><b>' + esc(p[1]) + '</b><div class="dn-g" style="--n:' + Math.max(1, rows.length) + '">' + bars.map(function (b) {
        var l = X(b.a), w = X(b.z) - l; return '<span class="' + (b.s.off ? 'off' : b.s.start ? 'on' : '') + (w < 9 ? ' tiny' + (b.near ? ' after' : '') : '') + '" style="left:' + l.toFixed(2) + '%;width:' + w.toFixed(2) + '%;--r:' + b.r + '"><em>' + esc(b.s.bar) + '</em></span>'; }).join('') + '</div></div>';
    }).join('') + (t > a && t < z ? '<div class="dn-now"><span style="left:' + X(t).toFixed(2) + '%"></span></div>' : '') + '</div>';
  }
  function dinRow(s, t, before) {
    return '<li class="' + (s.done ? 'did' : '') + '"><time class="num">' + (before ? '' : cT(s.done && !s.end ? s.done : s.due)) + '</time><span><b>' + esc(s.title) + '</b><i>' + esc(s.how) + '</i></span>' +
      '<button class="ib" data-act="din" data-do="' + (s.done ? 'undo' : 'done') + '" data-id="' + s.id + '"' + (s.done && s.mins && !s.off ? ' data-sure="Stop this timer and put the step back?"' : '') + ' aria-label="' + (s.done ? 'Put back: ' : 'Done: ') + esc(s.title) + '">' + ic('check', 20) + '</button></li>';
  }
  function pgDinner() {
    var D = V.dinner, t = Date.now() / 1000, open = D.steps.filter(function (s) { return !s.done; }), due = open.filter(function (s) { return s.due <= t + 30; }), next = open.filter(function (s) { return s.due > t + 30; });
    var eve = t < D.steps[0].due - 1800, over = !open.some(function (s) { return s.id === D.eat; }), togo = D.serve - t, wall = WALL.matches, o = skyBg(true);
    o.right = '<span class="dn-mv"><button class="btn" data-act="din" data-do="move" data-m="-15" aria-label="Fifteen minutes earlier">\u221215</button><button class="btn" data-act="din" data-do="move" data-m="15" aria-label="Fifteen minutes later">+15</button></span>';
    var status = over ? 'Enjoy it' : eve ? 'Start at ' + cT(D.steps[0].due) + ', ' + dayName(new Date(D.steps[0].due * 1000).toISOString()).toLowerCase() : togo > 0 ? '<span data-in="' + D.serve + '">' + inWords(togo) + '</span> to go' : 'Nearly there';
    var html = pageTop('dinner', esc(D.label) + ' at <em>' + cT(D.serve) + '</em>', status, o);
    if (D.late && !eve && !over) html += '<div class="note dn-late"><span><b>Running about ' + D.late + ' minutes late.</b> Moving ' + D.label.toLowerCase() + ' moves everything that has not started.</span>' + dinBtn('move', '', 'Eat at ' + cT(D.serve + D.late * 60), 'pri', ' data-m="' + D.late + '"') + '</div>';
    var tm = D.steps.filter(function (s) { return s.start && s.mins && !s.off; }).sort(function (a, b) { return a.end - b.end; }).map(function (s) { return dinRing(s.id, s.bar || s.title, s.end, (s.end - s.start) / 60); }).concat(D.timers.map(function (x) { return dinRing(x.id, x.label, x.end, x.mins, true); }));
    // There is always a clock running: the next job and dinner itself fill in when little is cooking.
    if (!over && togo > 0 && tm.length < 4) {
      if (!due.length && next[0] && next[0].id !== D.eat) tm.push(dinRing('', eve ? 'First job' : 'Next job', next[0].due, eve ? 960 : 60, false, true));
      var first = D.steps.find(function (s) { return s.meal === D.meal; });
      (eve ? D.meals : [D]).forEach(function (m) { tm.push(dinRing('', m.label, m.serve, (D.serve - first.due) / 60, false, true)); });
    }
    var ph = (eve ? 'eve' : D.meal) + ':', running = D.steps.filter(function (s) { return s.start && s.mins && !s.off; }).concat(D.timers), ready = running.filter(function (s) { return s.end <= t; }).length;
    var rings = tm.length ? dinSec(ph + 'timers', 'dn-tm' + (ready ? ' rdy' : ''), 'Timers', running.length ? running.length + ' running' + (ready ? ', ' + ready + ' ready' : '') : '', true, '<div class="dn-ts' + (tm.length > 5 ? ' many' : running.length ? '' : ' tri') + '">' + tm.join('') + '</div>', wall ? dinQuick(D) : '', true) : '', quick = wall && tm.length ? '' : dinQuick(D);
    if (eve) {
      html += rings + quick;
      var bd = D.before.filter(function (b) { return b.done; }).length;
      html += dinSec(ph + 'before', 'dn-s dn-eve', 'Tonight', bd + ' of ' + D.before.length + ' done', bd < D.before.length, '<ul>' + D.before.map(function (b) { return dinRow(b, t, true); }).join('') + '</ul>');
    } else {
      if (!over || due.length) html += '<div class="dn-now-c' + (Math.min(due.length, 4) > 1 ? ' two' : '') + '">' + (due.length ? due.slice(0, 4).map(function (s) { return dinCard(D, s, t); }).join('') + (due.length > 4 ? '<div class="note">' + (due.length - 4) + ' more waiting in the list below.</div>' : '') : next[0] ? dinCard(D, next[0], t, true) : '') + '</div>';
      html += rings;
      // In the last rush the wall has no room for the chart; what to do and what is cooking matter more.
      if (!(wall && due.length > 2 && running.length > 4)) html += dinSec(ph + 'ovens', '', 'Ovens and hob', '', true, dinLanes(D, t));
    }
    // One section for each meal, with only the one being made open.
    var did = D.steps.filter(function (s) { return s.done; });
    D.meals.slice().sort(function (x, y) { return (y.id === D.meal) - (x.id === D.meal); }).forEach(function (m) {
      var M = D.steps.filter(function (s) { return s.meal === m.id; }), now = m.id === D.meal, all = dinAll[m.id], togo2 = M.filter(function (s) { return !s.done; });
      var list = all ? M : (eve || !now ? togo2 : (due.length ? next : next.slice(1)).filter(function (s) { return s.meal === m.id; })), rows = wall && eve && !all ? [] : list.slice(0, wall && !all ? 10 : 60);
      if (!all && !now && !togo2.length) rows = [];
      var body = (eve ? dinWait(M) : '') + (rows.length ? '<ul>' + rows.map(function (s) { return dinRow(s, t); }).join('') + '</ul>' : '') + (!eve && !rows.length ? '<p class="dn-none">Nothing left to do.</p>' : '');
      html += dinSec(ph + m.id, 'dn-s' + (wall && !eve && now && !all ? ' fit' : ''), esc(m.title), togo2.length ? 'Eat at ' + cT(m.serve) + (now && !eve ? '' : ' \u00b7 starts ' + cT(togo2[0].due)) : 'All done', now, body,
        '<button class="sh-add" data-act="din_all" data-id="' + m.id + '">' + (all ? 'Show less' : 'All steps') + '</button>');
    });
    return html + ((eve ? '' : quick) + dinReset(did));
  }
  function dinReset(did) { return did.length && (dinAll.dinner || dinAll.tea) ? '<div class="dn-q">' + dinBtn('reset', '', 'Start over', '', ' data-sure="Clear every tick and timer for the day?"') + '</div>' : ''; }
  function dinQuick(D) {
    return '<div class="dn-q"><span class="small">' + (WALL.matches ? 'Quick' : 'Quick timer') + '</span>' + [3, 5, 10, 20].map(function (m) { return dinBtn('timer', '', m + ' min', '', ' data-m="' + m + '"'); }).join('') + dinBtn('voice', '', D.voice ? 'Echo on' : 'Echo off', D.voice ? 'on' : '', ' data-on="' + (D.voice ? 0 : 1) + '"') + '<button class="btn' + (chimeOn() ? ' on' : '') + '" data-act="din_chime">' + (chimeOn() ? 'Chime on' : 'Chime off') + '</button></div>';
  }
  /* The clocks move every second; the page is redrawn only when something falls due. */
  function dinTick() {
    if (!V || !V.dinner || page !== 'dinner' || document.hidden) return; var t = Date.now() / 1000, C = 2 * Math.PI * 44;
    document.querySelectorAll('[data-end]').forEach(function (e) { var l = +e.dataset.end - t, w = l <= 0 ? 'Ready' : left(l); if (e.textContent !== w) e.textContent = w; });
    document.querySelectorAll('[data-ring]').forEach(function (e) { e.setAttribute('stroke-dasharray', (C * Math.max(0, Math.min(1, (+e.dataset.ring - t) / +e.dataset.len))).toFixed(1) + ' ' + C.toFixed(1)); });
    document.querySelectorAll('[data-in]').forEach(function (e) { var w = inWords(+e.dataset.in - t); if (e.textContent !== w) e.textContent = w; });
    var k = V.dinner.steps.filter(function (s) { return !s.done && s.due <= t + 30; }).length + '/' + V.dinner.steps.filter(function (s) { return s.end && s.end <= t; }).length + '/' + V.dinner.timers.filter(function (x) { return x.end <= t; }).length;
    if (k !== dinKey) { dinKey = k; paint(); }
  }
  function fryerTile() {
    var f = V.fryer; if (!f) return '';
    var now = Date.now(), B = f.baskets.filter(function (b) { return b.cooking && b.end; }), done = f.baskets.some(function (b) { return b.done_at && now - Date.parse(b.done_at) < 600000; });
    if (f.sync) B = B.slice(0, 1);
    // It keeps its place and size while it cooks: the minutes left are the word under its name.
    var mins = B.map(function (b) { var m = Math.round((Date.parse(b.end) - now) / 60000); return m >= 1 ? m : '<1'; }).filter(function (m, i, A) { return A.indexOf(m) === i; });
    return '<div class="rt set' + (B.length ? ' heat' : '') + '"><span class="rt-i">' + ic('fryer', 24) + '</span><b>Air fryer</b><span class="ls">' + (B.length ? esc(mins.join(' & ')) + (mins.length > 1 ? ' min' : ' min left') : done ? 'Finished' : 'Off') + '</span></div>';
  }
  /* One light, or several fittings used as one (the pendants): tap to switch, slide to dim. */
  function lightTile(L, name, icon) {
    var up = L.filter(function (l) { return !l.unavailable; }), on = up.filter(function (l) { return l.on; }), dm = up.filter(function (l) { return l.dim; }), lit = dm.filter(function (l) { return l.on; });
    var b = lit.length ? Math.round(lit.reduce(function (n, l) { return n + l.brightness; }, 0) / lit.length) : 0, ids = function (A) { return esc(A.map(function (l) { return l.entity; }).join(',')); };
    return '<button class="dt lgt' + (on.length ? ' on' : '') + '" data-act="room" data-on="' + (on.length ? 0 : 1) + '" data-ents="' + ids(L) + '" aria-pressed="' + !!on.length + '"' + (up.length ? '' : ' disabled') +
      (dm.length ? ' data-dim="' + b + '" data-dents="' + ids(lit.length ? lit : dm) + '"' : '') + ' style="--b:' + (on.length ? b || 100 : 0) + '%"><span class="rt-i">' + ic(icon || 'bulb', 24) + '</span><b>' + esc(name) + '</b><span class="ls">' +
      (!up.length ? 'Offline' : (on.length ? b ? b + '%' : 'On' : 'Off') + (up.length < L.length ? ' \u00b7 ' + (L.length - up.length) + ' offline' : '')) + '</span></button>';
  }
  function lightTiles(r) {
    var M = mainOf(r).lights, X = r.lights.filter(function (l) { return M.indexOf(l) < 0; }), names = lightNames(r), called = function (l) { var n = names[r.lights.indexOf(l)]; return n; }, last;
    if (M.length > 1 && asOne({ name: r.name, lights: M })) { last = shortName(M[0].name, r.name).split(' ').pop(); M = [lightTile(M, last + 's', /pendant/i.test(last) ? 'pan' : '')]; }
    else M = M.map(function (l) { return lightTile([l], M.length > 1 || /\b(lamp|spot)/i.test(l.name) ? called(l) : 'Light'); });
    var lamps = r.lights.filter(function (l) { return /\blamp$/i.test(l.name); }).length;
    return M.concat(X.map(function (l) { return lightTile([l], lamps === 1 && /\blamp$/i.test(l.name) ? 'Lamp' : called(l)); }));
  }
  /* A room is a box: its name, temperature and humidity along the top, and everything in it as equal tiles inside. */
  function bucket(name, T, scenes) {
    var n = T.length, w = Math.max(1, Math.min(4, n));
    return { w: w, h: Math.max(1, Math.ceil(n / 4)) + (scenes ? 1 : 0), n: n, html: '<section class="bk w' + w + (n > 4 || scenes ? ' tall' : '') + '" style="--h:' + (Math.max(1, Math.ceil(n / 4)) + (scenes ? 1 : 0)) + '"><header>' + ic(roomIcon(name), 18) + '<h3>' + esc(name).replace(/((?:'|&#39;|\u2019)s) room$/i, '$1<i> Room</i>') + '</h3>' + airTag(name) + '</header>' +
      (n ? '<div class="bk-d">' + T.join('').replace(/class="rt /g, 'class="dt ') + '</div>' : '<p>Nothing smart yet</p>') + (scenes || '') + '</section>' };
  }
  /* How many rows of four the boxes make, so each floor gets its share of the wall. */
  function rowsOf(B) {
    var R = []; B.forEach(function (b) { for (var y = 0; y < b.h; y++) { if (b.h > 1) { R.push(4); continue; } var i = R.findIndex(function (u) { return u + b.w <= 4; }); if (i < 0) R.push(b.w); else R[i] += b.w; } }); return R.length;
  }
  function pgDevices() {
    // By floor, then by room. The fullest rooms come first and landings last, so the boxes pack without gaps and never move when something is switched.
    var P = lightsTop(), left = tvGear().concat(V.gear || []), f = V.fryer, floors = V.room_floors || {}, names = [], html = '';
    var add = function (n) { if (n && names.indexOf(n) < 0) names.push(n); };
    V.rooms.forEach(function (r) { add(r.name); }); (V.every_room || []).forEach(function (n) { if (wantsAir(n) || /landing|hall/i.test(n)) add(n); }); (V.air || []).forEach(function (a) { if (!outside(a.room)) add(a.room); }); left.forEach(function (g) { add(g.area); }); if (f) add(f.area);
    // Landings share a box, as there is little in them.
    var land = names.filter(function (n) { return /landing/i.test(n); }), one = land.length > 1; if (one) { names = names.filter(function (n) { return land.indexOf(n) < 0; }); names.push('Landings'); }
    var B = names.map(function (n) {
      var r = V.rooms.filter(function (x) { return x.name === n; })[0], T = r ? lightTiles(r) : [];
      if (one && n === 'Landings') {
        var A = V.rooms.filter(function (x) { return land.indexOf(x.name) >= 0; }).sort(function (a, b) { return a.name.length - b.name.length; }), all = function (k) { return [].concat.apply([], A.map(function (x) { return x[k]; })); };
        T = A.map(function (x) { var s = x.name.replace(/\s*landing\s*/i, ''); return lightTile(x.lights, s ? s + 's' : 'Stairs'); });
        if (A.length) r = { name: n, floor: A[0].floor, lights: all('lights'), entities: all('entities'), scenes: all('scenes'), any_on: A.some(function (x) { return x.any_on; }) };
      }
      T = T.concat(left.filter(function (g) { return g.area === n || one && n === 'Landings' && land.indexOf(g.area) >= 0; }).map(gearRow)); if (f && f.area === n) T.push(fryerTile());
      var sc = r && r.scenes.length ? '<div class="scenes">' + r.scenes.map(function (x) { return '<button class="scene" data-act="scene" data-e="' + x.entity + '">' + esc(x.name) + '</button>'; }).join('') + '</div>' : '';
      var b = bucket(n, T, sc); b.r = r; b.last = /landing/i.test(n) ? 1 : 0; b.kid = /['\u2019]s room$/i.test(n) ? 1 : 0; b.own = /^our\b/i.test(n) ? 1 : 0; b.floor = r && r.floor || floors[n] || ((V.air || []).filter(function (a) { return a.room === n; })[0] || {}).floor || ''; return b;
    });
    var stray = left.filter(function (g) { return !g.area; }).map(gearRow); if (f && !f.area) stray.push(fryerTile()); if (stray.length) { var s = bucket('No room set', stray); s.floor = ''; B.push(s); }
    var F = []; B.forEach(function (b) { if (F.indexOf(b.floor) < 0) F.push(b.floor); }); F.sort(function (a, b) { return (a ? 0 : 1) - (b ? 0 : 1); });
    F.forEach(function (x) {
      var H = B.filter(function (b) { return b.floor === x; }).map(function (b, i) { return [b, i]; }).sort(function (a, b) { return a[0].last - b[0].last || b[0].n - a[0].n || a[0].kid - b[0].kid || b[0].own - a[0].own || a[1] - b[1]; }).map(function (a) { return a[0]; });
      var R = H.map(function (b) { return b.r; }).filter(Boolean), on = R.filter(function (r) { return r.any_on; }), gone = R.filter(function (r) { return r.lights.length && r.lights.every(function (l) { return l.unavailable; }); }).length;
      var note = [on.length ? on.length + ' room' + (on.length > 1 ? 's' : '') + ' lit' : '', gone ? gone + ' offline' : ''].filter(Boolean).join(' \u00b7 ');
      html += '<section class="fl" style="--n:' + rowsOf(H) + '"><div class="floor-h"><h2>' + esc(x || (F.length > 1 ? 'Elsewhere' : 'Rooms')) + '</h2><span class="small">' + note + '</span>' +
        (on.length ? '<button class="btn" data-act="room" data-on="0" data-ents="' + esc([].concat.apply([], R.map(function (r) { return r.entities; })).join(',')) + '">Lights off</button>' : '') + '</div><div class="bks">' + H.map(function (b) { return b.html; }).join('') + '</div></section>';
    });
    var low = (V.air || []).filter(function (a) { return a.low != null; });
    if (low.length) html += '<div class="hf-tip">' + ic('battery', 18) + '<b>Change the battery</b><span>' + low.map(function (a) { return esc(a.room) + ' sensor (' + a.low + '%)'; }).join(', ') + '</span></div>';
    return P + html;
  }
  function lightsTop() {
    var on = roomsLit().length, sc = scene(), art = sc ? houseArt(sc) : '', o = skyBg(); if (sc) findWindows();
    o.body = art ? '<div class="hh-house"><span><img class="hf-art" src="' + art + '" alt="The house">' + winImgs(winLevel) + '</span></div>' : '';
    o.right = V.lights_on ? '<button class="btn pri" data-act="all_off">All off</button>' : '';
    return pageTop('lights', V.lights_on ? '<em>' + lightsOn() + ' light' + (lightsOn() > 1 ? 's' : '') + '</em> on in ' + on + ' room' + (on > 1 ? 's' : '') : 'All lights are off', (function () { var t = (V.air || []).filter(function (a) { return !outside(a.room); }).map(function (a) { return a.t; }).filter(function (v) { return v != null; }), lo = Math.min.apply(null, t), hi = Math.max.apply(null, t); return t.length > 1 ? 'Rooms are ' + lo.toFixed(1) + '\u00b0 to ' + hi.toFixed(1) + '\u00b0' : V.rooms.length ? 'Tap to switch, slide to dim' : ''; })(), o) + (V.rooms.length ? '' : '<div class="empty">No lights found in Home Assistant yet.</div>');
  }

  var mediaSel = null;
  function isOn(m) { return m.state !== 'off' && m.state !== 'unavailable' && m.state !== 'standby' && m.state !== 'unknown'; }
  function nowPlaying() {
    return V.media.find(function (m) { return m.state === 'playing'; }) || V.media.find(inApp) || V.media.find(function (m) { return m.state === 'paused'; }) || null;
  }
  function artStyle(m) { return m.picture ? ' style="background-image:url(\'' + esc(picUrl(m.picture)) + '\')"' : ''; }
  function mmss(sec) { sec = Math.max(0, Math.round(sec || 0)); var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s2 = sec % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s2).padStart(2, '0'); }
  var APPS_WATCH = [['com.netflix.ninja', 'Netflix', '#B1060F'], ['com.amazon.amazonvideo.livingroom', 'Prime Video', '#1A98FF'], ['com.disney.disneyplus', 'Disney+', '#113CCF'],
    ['com.google.android.youtube.tv', 'YouTube', '#E62117']];
  var APPS_LISTEN = [['com.spotify.tv.android', 'Spotify', '#1DB954'], ['com.google.android.apps.youtube.music', 'YouTube Music', '#C4302B']];
  function appTiles(tv, apps) {
    return '<div class="apps">' + apps.map(function (a) {
      var cur = tv.app === a[1];
      return '<button class="appt' + (cur ? ' cur' : '') + '" style="--c:' + a[2] + '" data-act="m_launch" data-e="' + tv.entity + '" data-app="' + a[0] + '"><span>' + esc(a[1]) + '</span>' + (cur ? '<i class="small">On now</i>' : '') + '</button>';
    }).join('') + '</div>';
  }
  function devCard(x) {
    var xon = isOn(x);
    return '<div class="card dev' + (active(x) ? ' playing' : '') + '" data-sel="' + x.entity + '" role="button" tabindex="0"><span class="art sm"' + artStyle(x) + '>' + (x.picture ? '' : ic(x.cat === 'music' ? 'music' : x.cat === 'game' ? 'game' : 'media', 20)) + '</span>' +
      '<span class="mt"><b>' + esc(x.name) + '</b><span class="small">' + esc(xon ? (x.title || x.app || (x.state === 'on' ? 'On' : x.state)) : 'Off') + '</span></span>' +
      (xon && (x.state === 'playing' || x.state === 'paused') ? '<button class="ib" data-act="m_play_pause" data-e="' + x.entity + '" aria-label="Play or pause">' + ic(x.state === 'playing' ? 'pause' : 'play') + '</button>' : '') +
      '<button class="ib' + (xon ? ' on' : '') + '" data-act="m_toggle" data-e="' + x.entity + '" aria-label="Power">' + ic('power') + '</button></div>';
  }
  function featured(m) {
    var on = isOn(m), playing = m.state === 'playing';
    var pos = m.position;
    if (pos != null && playing && m.position_at) pos += (Date.now() - new Date(m.position_at).getTime()) / 1000;
    var pct = m.duration ? Math.min(100, (pos || 0) / m.duration * 100) : null;
    var appTile = !m.picture && m.app && m.app !== 'Home screen';
    return '<section class="card np"' + (m.picture ? ' style="--art:url(\'' + esc(picUrl(m.picture)) + '\')"' : '') + '><div class="np-bg"></div><div class="np-in">' +
      '<div class="art big' + (appTile ? ' app' : '') + '"' + artStyle(m) + '>' + (m.picture ? '' : appTile ? '<span class="app-name">' + esc(m.app) + '</span>' : ic(m.cat === 'music' ? 'music' : m.cat === 'game' ? 'game' : 'media', 64)) + '</div>' +
      '<div class="np-main"><div class="np-dev"><span class="small">' + esc(m.name) + (m.area ? ' · ' + esc(m.area) : '') + '</span>' +
      '<button class="ib' + (on ? ' on' : '') + '" data-act="m_toggle" data-e="' + m.entity + '" aria-label="Power">' + ic('power') + '</button></div>' +
      '<div class="np-title">' + esc(on ? (m.title || m.app || (m.state === 'idle' ? 'Ready' : 'On')) : 'Off') + '</div>' +
      '<div class="np-sub">' + esc([m.artist, m.album].filter(Boolean).join(' · ') || (on && m.title && m.app && m.app !== m.title ? m.app : '')) + '</div>' +
      (pct != null ? '<div class="prog"><i style="width:' + pct + '%"></i></div><div class="prog-t"><span>' + mmss(pos) + '</span><span>' + mmss(m.duration) + '</span></div>' : '') +
      (on ? '<div class="np-ctrls"><button class="ib lg" data-act="m_previous" data-e="' + m.entity + '" aria-label="Previous">' + ic('prev', 24) + '</button>' +
        '<button class="ib xl" data-act="m_play_pause" data-e="' + m.entity + '" aria-label="Play or pause">' + ic(playing ? 'pause' : 'play', 30) + '</button>' +
        '<button class="ib lg" data-act="m_next" data-e="' + m.entity + '" aria-label="Next">' + ic('next', 24) + '</button></div>' +
        (m.volume != null ? '<div class="np-vol"><button class="ib' + (m.muted ? ' on' : '') + '" data-act="m_mute" data-v="' + (m.muted ? 0 : 1) + '" data-e="' + (m.vol_to || m.entity) + '" aria-label="Mute">' + ic('mute') + '</button>' +
          '<input type="range" class="blue" min="0" max="100" value="' + m.volume + '" style="--p:' + m.volume + '%" data-act="volume" data-e="' + (m.vol_to || m.entity) + '" aria-label="Volume"><span class="num">' + m.volume + '</span></div>'
          : '<div class="np-vol"><button class="ib" data-act="m_volume_down" data-e="' + (m.vol_to || m.entity) + '" aria-label="Volume down">' + ic('voldn') + '</button><button class="ib" data-act="m_volume_up" data-e="' + (m.vol_to || m.entity) + '" aria-label="Volume up">' + ic('volup') + '</button></div>')
        : '<button class="btn pri" data-act="m_toggle" data-e="' + m.entity + '" style="align-self:flex-start;margin-top:8px">Turn on</button>') +
      '</div></div></section>';
  }
  function agoDay(iso) {
    if (!iso) return '';
    var d = Math.round((Date.now() - new Date(iso).getTime()) / 864e5);
    return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago';
  }
  var TV_VOL_MAX = 25;
  function ctrlRow(m, big, extra) {
    var playing = m.state === 'playing';
    return '<div class="mc-ctrls' + (extra ? ' ex' : '') + '">' + (extra ? extra[0] : '') + '<button class="ib' + (big ? ' lg' : '') + '" data-act="m_previous" data-e="' + m.entity + '" aria-label="Previous">' + ic('prev', 22) + '</button>' +
      '<button class="ib xl" data-act="m_play_pause" data-e="' + m.entity + '" aria-label="Play or pause">' + ic(playing ? 'pause' : 'play', 26) + '</button>' +
      '<button class="ib' + (big ? ' lg' : '') + '" data-act="m_next" data-e="' + m.entity + '" aria-label="Next">' + ic('next', 22) + '</button>' + (extra ? extra[1] + '<span class="mc-br"></span>' : '') +
      (m.volume != null ? '<button class="ib' + (m.muted ? ' on' : '') + '" data-act="m_mute" data-v="' + (m.muted ? 0 : 1) + '" data-e="' + (m.vol_to || m.entity) + '" aria-label="Mute">' + ic('mute') + '</button>' +
        (function () {
          // The TV's own scale tops out at 25 here (20 is normal): the slider covers 0 to 25, shown as a percentage of that.
          var cap = m.cat === 'video' && !m.adb ? TV_VOL_MAX : 100, pct = Math.min(100, Math.round(m.volume / cap * 100));
          return '<input type="range" class="blue" min="0" max="100" value="' + pct + '" style="--p:' + pct + '%" data-act="volume" data-cap="' + cap + '" data-e="' + (m.vol_to || m.entity) + '" aria-label="Volume"><span class="num vol">' + pct + '%</span>';
        })()
        : '<button class="ib" data-act="m_volume_down" data-e="' + (m.vol_to || m.entity) + '" aria-label="Volume down">' + ic('voldn') + '</button><button class="ib" data-act="m_volume_up" data-e="' + (m.vol_to || m.entity) + '" aria-label="Volume up">' + ic('volup') + '</button>') + '</div>';
  }
  function playerCard(m, kind, opts) {
    var on = isOn(m), appTile = !m.picture && m.app && m.app !== 'Home screen';
    var colour = (APPS_WATCH.concat(APPS_LISTEN).find(function (a) { return a[1] === m.app; }) || [])[2];
    return '<div class="mcard"' + (m.picture ? ' style="--art:url(\'' + esc(picUrl(m.picture)) + '\')"' : '') + '><div class="np-bg"></div>' +
      '<div class="art mc-art' + (appTile ? ' app' : '') + '"' + (m.picture ? artStyle(m) : colour ? ' style="background:linear-gradient(150deg,rgba(0,0,0,.28),rgba(0,0,0,.6)),' + colour + '"' : '') + '>' +
      (m.picture ? '' : appTile ? '<span class="app-name">' + esc(m.app) + '</span>' : ic(kind === 'music' ? 'music' : 'media', 44)) + '</div>' +
      '<div class="mc-main"><div class="np-dev"><span class="small">' + esc(opts.label || m.name) + '</span>' +
      '<button class="ib' + (on ? ' on' : '') + '" data-act="m_toggle" data-e="' + m.entity + '" aria-label="Power">' + ic('power') + '</button></div>' +
      '<div class="mc-title">' + esc(on ? (opts.title || m.title || m.app || 'On') : 'Off') + '</div>' +
      '<div class="np-sub">' + esc(on ? ([m.artist, m.album].filter(Boolean).join(' · ') || (m.title && m.app && m.app !== m.title ? m.app : '')) : '') + '</div>' +
      (on ? ctrlRow(m) : '<button class="btn pri" data-act="m_toggle" data-e="' + m.entity + '" style="align-self:flex-start">Turn on</button>') + '</div></div>';
  }
  /* Echo player: ask Alexa to play things, as if said out loud. Works through the Spotify linked to Alexa. */
  function echoTiles() {
    var d = new Date(), m = d.getMonth(), xmas = m === 11 && d.getDate() < 27, spooky = m === 9 && d.getDate() > 20;
    return [['Liked songs', 'play my liked songs on Spotify', '#1DB954'], xmas ? ['Christmas', 'play Christmas songs on Spotify', '#B3261E'] : spooky ? ['Halloween', 'play Halloween songs on Spotify', '#D9660B'] : ['Party', 'play party hits on Spotify', '#B3269A'],
      ['Kids\u2019 songs', 'play kids songs on Spotify', '#C27F22'], ['Radio 2', 'play BBC Radio 2', '#E4572E'],
      ['Discover', 'play Discover Weekly on Spotify', '#1A8D4A'], ['Dinner jazz', 'play dinner jazz on Spotify', '#7A4EB0'], ['Calm music', 'play calm music on Spotify', '#4F7CAC'], ['80s hits', 'play 80s hits on Spotify', '#C2376B']];
  }
  // "Winter Wonderland - Remastered 2006" and "(with …)" confuse Alexa, so ask for the plain name and the first performer.
  function askSong(t, who) { return 'play the song ' + t.replace(/\s+-\s+.*$/, '').replace(/\s*[([].*?[)\]]/g, '').trim() + ' by ' + who.split(/,| & /)[0].trim() + ' on Spotify'; }
  function songName(t) { return t.replace(/\s+-\s+[^-]*(remaster|version|mix|edit|live|mono|stereo)[^-]*$/i, ''); }
  var echoSel = null;
  // What to say to Alexa for something typed in the Play box.
  // Saying what kind of thing it is ("the song …", "the playlist …") makes Alexa far more accurate.
  // Song first: with Spotify Premium, Alexa plays the exact song asked for. On Spotify Free it plays a mix instead.
  var ASK_KINDS = [['song', 'Song'], ['artist', 'Artist'], ['album', 'Album'], ['playlist', 'Playlist'], ['station', 'Radio']];
  var ASK_HINT = {
    playlist: 'One of your Spotify playlists, by its name.',
    artist: 'Plays a shuffled mix of their songs.',
    album: 'Plays the album. Adding the artist helps.',
    station: 'A radio station, like \u201cBBC Radio 2\u201d or \u201cCapital FM\u201d.',
    song: 'Plays that song (needs Spotify Premium). Adding the artist helps, like \u201cYellow by Coldplay\u201d.'
  };
  var askKind = 'song';
  function echoCmd(t, kind) {
    t = t.trim();
    if (/^play\b/i.test(t)) return t;
    if (kind === 'station' || (!kind && /\b(radio|fm|station)\b/i.test(t))) return 'play ' + t;
    if (kind === 'artist') return 'play songs by ' + t + ' on Spotify';
    if (kind === 'song' || kind === 'album' || kind === 'playlist') return 'play the ' + kind + ' ' + t + ' on Spotify';
    return 'play ' + t + ' on Spotify';
  }
  function echoAsk() {
    var x = (V.echos || []).find(function (y) { return y.id === echoSel; }); if (!x) return;
    var where = x.group ? x.name : (x.area || x.name), rec = V.echo_recent || [];
    var el = document.createElement('div'); el.className = 'ask-wrap'; el.id = 'ask';
    el.innerHTML = '<form class="ask card"><div class="ask-h"><b>Play on ' + esc(where) + '</b><button type="button" class="ib" data-x aria-label="Close">' + ic('close', 20) + '</button></div>' +
      '<div class="ask-kinds">' + ASK_KINDS.map(function (k) { return '<button type="button" class="chip' + (k[0] === askKind ? ' on' : '') + '" data-k="' + k[0] + '">' + k[1] + '</button>'; }).join('') + '</div>' +
      '<div class="ask-row"><input id="askq" type="text" autocomplete="off" enterkeyhint="go" placeholder="Name of the song, artist, album or playlist">' +
      '<button class="btn pri" type="submit">' + ic('play', 18) + 'Play</button></div>' +
      '<div class="ask-tip" id="askwill">' + ASK_HINT[askKind] + '</div>' +
      (SMALL.matches ? '<button type="button" class="btn ask-sp" data-sp>' + ic('search', 18) + 'Find it in Spotify instead</button><div class="ask-tip">Plays the exact song: press play in Spotify, then choose the Echo there.</div>' : '') +
      (rec.length ? '<div class="ask-rec">' + rec.map(function (r) {
        return '<span class="chip"><button type="button" data-r="' + esc(r) + '">' + esc(r.replace(/^play (the (song|album|playlist) |songs by )?/i, '').replace(/ on spotify$/i, '')) + '</button><button type="button" class="rx" data-f="' + esc(r) + '" aria-label="Forget">\u00d7</button></span>'; }).join('') + '</div>' : '') + '</form>';
    document.body.appendChild(el);
    // Remembered requests are stored as the exact words sent, so they replay the same way.
    var go = function (cmd) {
      cmd = (cmd || '').trim(); if (!cmd) return;
      act({ action: 'alexa', device: x.id, command: cmd, remember: cmd }); toast('Sent to Alexa: \u201c' + cmd + '\u201d'); el.remove();
    };
    var preview = function () {
      var v = $('askq').value.trim();
      $('askwill').textContent = ASK_HINT[askKind] + (v ? ' Alexa will hear: \u201c' + echoCmd(v, askKind) + '\u201d' : '');
    };
    el.querySelector('form').onsubmit = function (e) { e.preventDefault(); var v = $('askq').value.trim(); if (v) go(echoCmd(v, askKind)); };
    el.querySelector('#askq').oninput = preview;
    el.onclick = function (e) {
      var t = e.target.closest('button');
      if (e.target === el || (t && t.hasAttribute('data-x'))) return el.remove();
      if (t && t.hasAttribute('data-sp')) { var sq = $('askq').value.trim(); if (!sq) return $('askq').focus(); window.open('https://open.spotify.com/search/' + encodeURIComponent(sq), '_blank', 'noopener'); return el.remove(); }
      if (t && t.dataset.r) return go(echoCmd(t.dataset.r));
      if (t && t.dataset.k) { askKind = t.dataset.k; el.querySelectorAll('[data-k]').forEach(function (c) { c.classList.toggle('on', c === t); }); preview(); return $('askq').focus(); }
      if (t && t.dataset.f) { act({ action: 'echo_forget', text: t.dataset.f }); t.parentNode.remove(); }
    };
    setTimeout(function () { $('askq').focus(); }, 50);
  }
  /* The song as a waveform that fills as it plays, with the time gone and the length either side. Its shape is drawn from the
     song's name, so a song always looks the same; nothing reports the real sound. */
  function songAt(d) { return Math.max(0, Math.min(+d.len, +d.pos + (d.on ? (Date.now() - Date.parse(d.at)) / 1000 : 0))); }
  function wave(m, n) {
    var on = m.state === 'playing', len = +m.duration || 0, seed = 7, t = String(m.title || ''), h = '', i, v = [], top = 0;
    for (i = 0; i < t.length; i++) seed = (seed * 31 + t.charCodeAt(i)) >>> 0;
    var rnd = function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }, a = rnd() * 6, b = rnd() * 6, c = 2 + rnd() * 2;
    for (i = 0; i < n; i++) { var x = i / (n - 1), e = Math.min(1, .35 + x * 7, .3 + (1 - x) * 6); v.push(e * (.5 + .16 * Math.sin(x * 6.28 * c + a) + .12 * Math.sin(x * 6.28 * c * 2.3 + b) + (rnd() - .5) * .5)); top = Math.max(top, v[i]); }
    var known = len > 0 && m.position != null && (!on || m.position_at), d = { len: len, pos: m.position, at: m.position_at, on: on }, now = known ? songAt(d) : 0, cut = known ? Math.floor(now / len * n) : n;
    for (i = 0; i < n; i++) h += '<i class="' + (i < cut ? 'p' : i === cut ? 'p c' : '') + '" style="--h:' + Math.max(.16, v[i] / top).toFixed(2) + ';--t:' + (.8 + (i * 37 % 60) / 100).toFixed(2) + 's;--d:-' + (i * 53 % 90 / 100).toFixed(2) + 's"></i>';
    return '<div class="wave-r"' + (known ? ' data-len="' + len + '" data-pos="' + m.position + '" data-at="' + esc(m.position_at || '') + '"' + (on ? ' data-on="1"' : '') : '') + ' aria-hidden="true">' + (known ? '<span class="num wt">' + mmss(now) + '</span>' : '') + '<div class="wave' + (on ? ' on' : '') + '">' + h + '</div>' + (known ? '<span class="num wt">' + mmss(len) + '</span>' : '') + '</div>';
  }
  function waveTick() {
    document.querySelectorAll('.wave-r[data-on]').forEach(function (el) {
      var now = songAt(el.dataset), bars = el.querySelectorAll('i'), cut = Math.floor(now / el.dataset.len * bars.length); el.firstElementChild.textContent = mmss(now);
      bars.forEach(function (b, i) { var k = i < cut ? 'p' : i === cut ? 'p c' : ''; if (b.className !== k) b.className = k; });
    });
  }
  /* The strongest colour in the artwork, for the bars. Some web addresses do not let their pixels be read; those keep the usual green. */
  var TINT = {};
  function tint(src) {
    if (!src) return ''; if (TINT[src] !== undefined) return TINT[src];
    TINT[src] = ''; var im = new Image(); im.crossOrigin = 'anonymous';
    im.onload = function () {
      try {
        var c = document.createElement('canvas'), x, d, i, best = 0, k; c.width = c.height = 24; x = c.getContext('2d'); x.drawImage(im, 0, 0, 24, 24); d = x.getImageData(0, 0, 24, 24).data;
        for (i = 0; i < d.length; i += 4) { var hi = Math.max(d[i], d[i + 1], d[i + 2]), lo = Math.min(d[i], d[i + 1], d[i + 2]), v = (hi - lo) * (hi / 255); if (v > best) { best = v; k = [d[i], d[i + 1], d[i + 2]]; } }
        if (!k || best < 26) k = [226, 232, 240]; var up = Math.max(1, 215 / Math.max.apply(null, k)); TINT[src] = 'rgb(' + k.map(function (q) { return Math.min(255, Math.round(q * up)); }).join(',') + ')'; paint();
      } catch (e) {}
    };
    im.src = src; return '';
  }
  function echoCard(list) {
    var x = list.find(function (y) { return y.id === echoSel; }) || list.find(function (y) { return y.state === 'playing'; }) || list.find(function (y) { return !y.group; }) || list[0];
    echoSel = x.id;
    var playing = x.state === 'playing', d = ' data-dev="' + x.id + '"';
    // Artwork can be a Home Assistant link (fetched through this server) or a full web address.
    var art = picUrl(x.picture);
    var say = function (cmd, icn, label, cls) { return '<button class="ib' + (cls || '') + '" data-act="alexa"' + d + ' data-cmd="' + esc(cmd) + '" aria-label="' + label + '">' + ic(icn, cls ? 26 : 22) + '</button>'; };
    var pick = list.length > 1 ? '<div class="echo-pick">' + list.map(function (y) {
      return '<button class="chip' + (y.id === x.id ? ' on' : '') + '" data-act="echo_sel" data-dev="' + y.id + '">' + esc(y.group ? y.name : (y.area || y.name)) + '</button>'; }).join('') + '</div>' : '';
    var music = !!x.title && (playing || x.state === 'paused'), tc = music ? tint(art) : '', amp = x.amp && music;
    var tog = function (a, on, icn, label) { return '<button class="ib tg' + (on ? ' on' : '') + '" data-act="m_' + a + '" data-v="' + (on ? 0 : 1) + '" data-e="' + x.amp + '" aria-pressed="' + !!on + '" aria-label="' + label + '">' + ic(icn, 22) + '</button>'; };
    var ask = function (label, cmd, icn, c) { return '<button class="appt" data-act="alexa"' + d + ' data-cmd="' + esc(cmd) + '"' + (c ? ' style="--c:' + c + '"' : '') + '>' + (icn ? ic(icn, 18) : '') + '<span>' + esc(label) + '</span></button>'; };
    var who = music && x.artist && !/^spotify$/i.test(x.artist) ? x.artist.split(/,| & /)[0].trim() : '';
    var h = '<div class="mcard echo' + (music ? ' music' : ' quiet') + '"' + (art && music ? ' style="--art:url(\'' + esc(art) + '\')' + (tc ? ';--wv:' + tc : '') + '"' : '') + '><div class="np-bg"></div>' +
      '<div class="art mc-art"' + (art && music ? ' style="background-image:url(\'' + esc(art) + '\')"' : ' style="background:linear-gradient(150deg,rgba(0,0,0,.28),rgba(0,0,0,.6)),#1DB954"') + '>' + (art && music ? '' : ic('music', 44)) + '</div>' +
      '<div class="mc-main">' + (pick || '<div class="np-dev"><span class="small">' + esc(x.name) + (x.area && !x.group ? ' \u00b7 ' + esc(x.area) : '') + '</span></div>') +
      '<div class="mc-title">' + esc(music ? songName(x.title) : playing ? 'Playing' : 'Pick something to play') + '</div>' +
      (music && x.artist ? '<div class="np-sub">' + esc(x.artist) + '</div>' : '') + (music && x.album && x.album !== x.title ? '<div class="np-from">From ' + esc(x.album) + '</div>' : '') + (music ? wave(x, 48) : '') +
      (x.amp ? ctrlRow({ entity: x.amp, vol_to: x.vol_to, state: x.state, volume: x.volume, muted: x.muted, cat: 'music' }, false, amp ? [tog('shuffle', x.shuffle, 'shuffle', 'Shuffle'), tog('repeat', x.repeat && x.repeat !== 'off', 'repeat', 'Repeat')] : null) :
      '<div class="mc-ctrls">' + (playing ? say('pause', 'pause', 'Pause') : say('resume', 'play', 'Play')) + say('next', 'next', 'Next') +
      say('volume down', 'voldn', 'Volume down') + say('volume up', 'volup', 'Volume up') + '</div>') + '</div></div>';
    // What to do next with whatever is on.
    h += '<div class="apps mu-do"><button class="appt ask-t" data-act="echo_ask">' + ic('search', 18) + '<span>Find a song\u2026</span></button>' +
      (who ? ask('More ' + who, 'play songs by ' + who + ' on Spotify', 'music') + ask('Similar songs', 'play ' + who + ' radio on Spotify', 'radio') : '') +
      (music ? ask('Stop in 30 min', 'stop playing in 30 minutes', 'moon') : '') + '</div>';
    // Things asked for before, one button for each name, then the standing favourites.
    var had = {}, mine = (V.echo_recent || []).map(function (r) { return [r.replace(/^play (the (song|album|playlist) |songs by )?/i, '').replace(/ on spotify$/i, ''), echoCmd(r), '#3B4A5C']; })
      .filter(function (r) { var k = r[0].toLowerCase().replace(/[^a-z0-9 ]/g, '').split(/ by /)[0].trim().slice(0, 14); return had[k] ? false : (had[k] = true); }).slice(0, 2);
    h += '<div class="mu-h">Quick picks</div><div class="apps mu-q">' + echoTiles().slice(0, 8 - mine.length).concat(mine).map(function (t) { return ask(t[0], t[1], '', t[2]); }).join('') + '</div>';
    var pl = (V.played || []).filter(function (p) { return !(music && p.t === x.title); });
    if (pl.length) h += '<div class="mu-h">Played lately<span class="small">Tap to hear it again</span></div><div class="mu-l">' + pl.slice(0, 10).map(function (p) {
      return '<button class="mu-s" data-act="alexa"' + d + ' data-cmd="' + esc(askSong(p.t, p.a)) + '"><span class="mu-a"' + (p.p ? ' style="background-image:url(\'' + esc(p.p) + '\')"' : '') + '>' + (p.p ? '' : ic('music', 18)) + '</span><span class="mu-t"><b>' + esc(songName(p.t)) + '</b><i>' + esc(p.a) + '</i></span><span class="small">' + agoShort(p.at) + '</span>' + ic('play', 18) + '</button>'; }).join('') + '</div>';
    return h;
  }
  function agoShort(at) { var m = Math.max(0, Math.round((Date.now() / 1000 - at) / 60)); return m < 2 ? 'Just now' : m < 60 ? m + ' min ago' : m < 1440 ? new Date(at * 1000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : new Date(at * 1000).toLocaleDateString('en-GB', { weekday: 'short' }); }
  /* A dartboard that lights up where this visit's darts landed (or the last visit's, faded, between visits). */
  var BOARD = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
  function segKey(seg) {
    seg = String(seg || '').toUpperCase().replace(/\s+/g, '');
    if (/^(BULL|DB|D25|50|BULLSEYE|INNERBULL)$/.test(seg)) return 'DB';
    if (/^(25|SB|S25|OUTERBULL)$/.test(seg)) return 'SB';
    var m = seg.match(/^(S|D|T|SINGLE|DOUBLE|TRIPLE)?(\d{1,2})$/);
    if (!m) return null;
    var r = (m[1] || 'S')[0], n = +m[2];
    return n >= 1 && n <= 20 ? r + n : null;
  }
  function arc(r1, r2, a1, a2) {
    var p = function (r, a) { a = (a - 90) * Math.PI / 180; return (100 + r * Math.cos(a)).toFixed(2) + ' ' + (100 + r * Math.sin(a)).toFixed(2); };
    return 'M' + p(r1, a1) + ' L' + p(r2, a1) + ' A' + r2 + ' ' + r2 + ' 0 0 1 ' + p(r2, a2) + ' L' + p(r1, a2) + ' A' + r1 + ' ' + r1 + ' 0 0 0 ' + p(r1, a1) + 'Z';
  }
  function boardSvg(visit, live, bd) {
    var now = {}; (visit || []).forEach(function (x) { var k = segKey(x.seg); if (k) now[k] = (now[k] || 0) + 1; });
    var lit = live ? '#F5B841' : 'rgba(245,184,65,.55)';
    var fill = function (k, base) { return now[k] ? lit : base; };
    var out = '<svg class="dboard' + (live ? ' thr' : '') + (bd ? ' ringed' + (bd.awake ? '' : ' asleep') : '') + '" viewBox="' + (bd ? '-29 -29 258 258' : '-12 -12 224 224') + '" role="img" aria-label="Where this visit\u2019s darts landed">' +
      // The ring light, as it is round the real board. A tap on it switches it.
      (bd && bd.light_e ? '<g class="ringl' + (bd.light ? ' on' : '') + '" data-act="toggle" data-e="' + bd.light_e + '" role="button" aria-label="Ring light, ' + (bd.light ? 'on' : 'off') + '"><circle class="halo" cx="100" cy="100" r="121"/><circle class="tube" cx="100" cy="100" r="121"/><circle class="tap" cx="100" cy="100" r="119"/></g>' : '') + '<g class="face">';
    BOARD.forEach(function (n, i) {
      var a1 = i * 18 - 9, a2 = a1 + 18, dark = i % 2 === 0;
      var ring = [['S', 9.4, 58], ['T', 58, 63], ['S', 63, 92], ['D', 92, 98]];
      ring.forEach(function (r) {
        var k = r[0] + n, base = r[0] === 'S' ? (dark ? '#1A1F26' : '#2A313B') : (dark ? '#5A2A2A' : '#25473A');
        out += '<path d="' + arc(r[1], r[2], a1, a2) + '" fill="' + fill(k, base) + '" stroke="#0B0E12" stroke-width=".6"' + (now[k] ? ' class="now"' : '') + '/>';
      });
      var a = (i * 18 - 90) * Math.PI / 180;
      out += '<text x="' + (100 + 106 * Math.cos(a)).toFixed(1) + '" y="' + (100 + 106 * Math.sin(a) + 3.5).toFixed(1) + '">' + n + '</text>';
    });
    out += '<circle cx="100" cy="100" r="9.4" fill="' + fill('SB', '#25473A') + '" stroke="#0B0E12" stroke-width=".6"' + (now.SB ? ' class="now"' : '') + '/>' +
      '<circle cx="100" cy="100" r="3.8" fill="' + fill('DB', '#5A2A2A') + '" stroke="#0B0E12" stroke-width=".6"' + (now.DB ? ' class="now"' : '') + '/>';
    return out + '</g></svg>';
  }
  /* What the board is doing, from Autodarts. */
  var BOARD_SAYS = { throw: ['Ready to throw', 'ok'], takeout: ['Take your darts out', 'ok'], takeout_in_progress: ['Taking darts out', 'ok'], manual: ['Scoring by hand', 'ok'], starting: ['Starting', 'wait'], stopping: ['Stopping', 'wait'], calibrating: ['Calibrating', 'wait'], stopped: ['Stopped', ''], offline: ['Offline', 'bad'], error: ['Something is wrong', 'bad'] };
  function dartsSection(d, day) {
    var first = function (n) { return String(n).split(' ')[0]; };
    var board = d.every(function (x) { return first(x.name) === first(d[0].name); }) ? first(d[0].name) : '';
    var get = function (re) { var x = d.find(function (y) { return re.test(y.name); }); return x && !/^(unknown|unavailable)$/.test(x.state) ? x.state : null; };
    day = day || { visit: [], visits: 0 };
    var live = day.visit && day.visit.length, v = live ? day.visit : (day.last ? day.last.darts : []);
    var tot = v.reduce(function (a, x) { return a + (x.score || 0); }, 0);
    var slots = [0, 1, 2].map(function (k) { var x = v[k]; return '<span class="dart' + (x ? (live ? ' hit' : ' old') : '') + '">' + (x ? esc(x.seg === '?' ? '•' : x.seg) : '') + '</span>'; }).join('');
    var stat = function (val, label) { return '<div><b class="num">' + (val == null ? '–' : esc(String(val))) + '</b><span>' + label + '</span></div>'; };
    var dartsToday = get(/darts today/i), c = day.counts || {}, yard = (V.air || []).filter(function (a) { return outside(a.room) && /office|games|garage/i.test(a.room); })[0], bd = V.board, says = bd && bd.state ? BOARD_SAYS[bd.state] || [bd.state, ''] : null; if (bd) bd.awake = !says || says[1] === 'ok';
    return '<section class="card msec"><h2>' + ic('darts', 20) + 'Darts' + (yard ? '<span class="dair">' + airTag(yard.room) + '</span>' : board ? '<span class="small" style="font-weight:400;margin-left:6px">· ' + esc(board) + ' board</span>' : '') + (says ? '<span class="bst ' + says[1] + '"><i></i>' + esc(says[0]) + '</span>' : '') + '</h2>' +
      '<div class="dgrid">' + '<div class="dbw">' + boardSvg(v, live, bd) + (bd && bd.light_e ? '<button class="ringb' + (bd.light ? ' on' : '') + '" data-act="toggle" data-e="' + bd.light_e + '" aria-pressed="' + !!bd.light + '"' + (bd.light_off ? ' disabled' : '') + '>' + ic('bulb', 18) + '<span>' + (bd.light_off ? 'Light offline' : bd.light ? 'Light on' : 'Light off') + '</span></button>' : '') + '</div>' +
      '<div class="dright"><div class="dvisit' + (live ? ' thr' : '') + '"><div class="dv-h"><span class="small">' + (live ? 'This visit' : v.length ? 'Last visit' : (+dartsToday ? 'Ready' : 'No darts yet today')) + '</span><span class="num dtot">' + (v.length ? tot : '') + '</span></div>' +
      '<div class="dslots">' + slots + '</div></div>' +
      '<div class="dstats">' + stat(dartsToday || 0, 'Darts today') + stat(c.T || 0, 'Trebles') + stat(c.B || 0, 'Bulls') +
      stat(day.max || 0, '180s') + stat(day.visits ? day.best : null, 'Best visit') + stat(day.avg, 'Visit average') + '</div></div></div></section>';
  }
  /* One TV, filling its half of the top of Media: what is on, and its controls. */
  function tvPanel(m) {
    var on = isOn(m), app = on && m.app && m.app !== 'Home screen' ? m.app : '', c = (APPS_WATCH.concat(APPS_LISTEN).find(function (a) { return a[1] === app; }) || [0, 0, on ? '#2B4A6B' : '#1B222C'])[2], pic = on && m.picture ? picUrl(m.picture) : '';
    var what = !on ? 'Off' : m.title || app || (m.app === 'Home screen' ? 'Home screen' : 'On'), sub = on ? [m.artist, m.title && app && app !== m.title ? app : ''].filter(Boolean).join(' \u00b7 ') || (m.state === 'playing' ? 'Playing' : m.state === 'paused' ? 'Paused' : '') : m.area && m.name.indexOf(m.area) < 0 ? m.area : '';
    return '<section class="tvp' + (on ? ' on' : '') + '" style="--c:' + c + '">' + (pic ? '<img class="tvp-bg" src="' + esc(pic) + '" alt="">' : '') +
      '<header><span>' + ic('media', 18) + '<b>' + esc(m.name) + '</b></span><button class="ib' + (on ? ' on' : '') + '" data-act="m_toggle" data-e="' + m.entity + '" aria-label="Turn ' + esc(m.name) + (on ? ' off' : ' on') + '">' + ic('power', 22) + '</button></header>' +
      '<div class="tvp-w"><b class="num">' + esc(what) + '</b><span>' + esc(sub) + '</span></div>' + (on ? ctrlRow(m, false, m.volume != null ? ['', ''] : null) : '') + '</section>';
  }
  function pgMedia() {
    var by = function (c) { return V.media.filter(function (x) { return x.cat === c; }); };
    var tvs = by('video'), music = by('music'), tv = null, panels = [];
    if (!V.media.length) return pageTop('media', 'Nothing here yet', '') + '<div class="empty">No TVs, speakers or consoles found yet.</div>';
    // Watch: one TV for each room, the living room's first
    tvs.forEach(function (x) { if (!panels.some(function (y) { return y.area === x.area; })) panels.push(tvs.find(function (y) { return y.area === x.area && y.remote; }) || x); });
    tv = panels.find(function (x) { return isOn(x) && (x.app === 'Spotify' || x.app === 'YouTube Music'); }) || panels[0] || null;
    var html = pageTop('media', '', '', { css: 'background:none' }).replace(/<div class="ph-t">.*?<\/div><\/div><\/section>/, '') + (panels.length ? '<div class="tvs' + (panels.length > 1 ? ' pair' : '') + '">' + panels.map(tvPanel).join('') + '</div>' : '') + '</section>' + notConnected();
    // Listen: Spotify (or YouTube Music) playing on the TV, or any speaker Home Assistant knows
    var musicOnTv = tv && isOn(tv) && (tv.app === 'Spotify' || tv.app === 'YouTube Music');
    var speaker = music.find(active) || music.find(isOn) || music[0];
    var echos = V.echos || [];
    var echoMedia = echos.map(function (x) { return x.media; }).concat(echos.map(function (x) { return x.amp; }));
    if (speaker && echoMedia.indexOf(speaker.entity) >= 0) speaker = null;
    html += '<section class="card msec mu"><h2>' + ic('music', 20) + 'Listen</h2>';
    if (musicOnTv) html += playerCard(tv, 'music', { label: tv.app + ' on ' + tv.name, title: tv.title || tv.app });
    else if (echos.length) html += echoCard(echos);
    else if (speaker) html += playerCard(speaker, 'music', {});
    else html += '<div class="mcard empty-m"><div class="art mc-art" style="background:linear-gradient(150deg,rgba(0,0,0,.28),rgba(0,0,0,.6)),#1DB954">' + ic('music', 44) + '</div>' +
      '<div class="mc-main"><div class="mc-title">Nothing playing</div><div class="np-sub">Put Spotify on the TV, then pick music from your phone.</div>' +
      (tv && !tv.adb ? '<button class="btn pri" data-act="' + (isOn(tv) ? 'm_launch' : 'm_toggle') + '" data-e="' + tv.entity + '" data-app="com.spotify.tv.android" style="align-self:flex-start">Open Spotify on the TV</button>' : '') + '</div></div>';
    html += '</section>';
    return html;
  }
  function pgGaming() {
    var games = V.media.filter(function (x) { return x.cat === 'game'; }), g0 = games[0], on = g0 && isOn(g0), pic0 = g0 && (on && g0.title ? g0.now_picture : g0.last_picture) || '';
    // The console fills the top of the page: its game's artwork, the whole title, and the power button.
    var darts = V.darts || [], now0 = on && g0.title, power = function (g) { return !g.power ? '' : '<button class="ib gpow' + (isOn(g) ? ' on' : '') + '" data-act="' + (g.power === g.entity ? 'm_toggle' : 'toggle') + '" data-e="' + g.power + '" aria-label="Turn ' + esc(g.name) + (isOn(g) ? ' off' : ' on') + '">' + ic('power', 24) + '</button>'; };
    var html = g0 ? pageTop('gaming', esc(now0 ? g0.title : g0.last_title || g0.name), (now0 ? '<em>Playing now</em>' : on ? '<em>On</em>' : g0.last_title ? 'Last played ' + agoDay(g0.last_when) : 'No games yet') + ' \u00b7 ' + esc(g0.name) + (on ? '' : ' off'),
      { css: 'background:linear-gradient(150deg,#1B2B4A,#123A2C)', bg: pic0 ? '<img class="cover" src="' + esc(pic0) + '" alt="">' : '', right: power(g0) }) : pageTop('gaming', 'Darts', '', { css: 'background:linear-gradient(150deg,#1B2B4A,#123A2C)' });
    if (games.length > 1) html += '<div class="tiles">' + games.slice(1).map(function (g) { return '<div class="rt set"><span class="rt-i">' + ic('game', 24) + '</span><span class="rt-s">' + power(g) + '</span><b>' + esc(isOn(g) && g.title ? g.title : g.name) + '</b><span class="ls">' + (isOn(g) ? 'On' : 'Off') + '</span></div>'; }).join('') + '</div>';
    if (darts.length) html += dartsSection(darts, V.dart_day);
    return html;
  }

  /* A wheelie bin, drawn in the bin's colour. */
  var binN = 0;
  function binSvg(c, size) {
    // Side view of a wheelie bin: lid and handle at the back, big wheel at the back, front leaning in.
    var id = 'bn' + (binN++), dk = shade(c, -.4), lt = shade(c, .25), w = size || 56;
    return '<svg class="can" width="' + w + '" height="' + Math.round(w * 1.2) + '" viewBox="0 0 84 100" aria-hidden="true">' +
      '<defs><linearGradient id="' + id + '" x1="0" x2="1"><stop offset="0" stop-color="' + lt + '"/><stop offset=".55" stop-color="' + c + '"/><stop offset="1" stop-color="' + dk + '"/></linearGradient></defs>' +
      '<path d="M14 20h50l-3 66H24z" fill="url(#' + id + ')"/>' +                                         // body
      '<path d="M17 34h46M18.5 48h44M20 62h42M21.5 76h40" stroke="' + dk + '" stroke-width="1.6" opacity=".45"/>' +
      '<path d="M8 13h60v7H8z" fill="' + c + '"/><path d="M8 13h60v2.4H8z" fill="' + lt + '"/>' +        // lid
      '<path d="M8 13h4v10H8z" fill="' + dk + '"/>' +                                                     // lid front lip
      '<path d="M62 9h14v4H62z" fill="' + dk + '"/><path d="M72 9h4v12h-4z" fill="' + dk + '"/>' +       // handle
      '<path d="M22 86h10v6H22z" fill="' + dk + '"/>' +                                                   // front foot
      '<circle cx="61" cy="86" r="11" fill="#14171C"/><circle cx="61" cy="86" r="4.5" fill="#3D434B"/></svg>';
  }



  function pgCalendar() {
    var nx = V.agenda.filter(function (e) { return e.cal !== 'Bins' && !underWay(e) && (e.allday ? (e.end || e.start) > localISO() || e.start.slice(0, 10) === localISO() : new Date(e.end || e.start) > Date.now()); })[0];
    var html = pageTop('cal', nx ? '<em>' + esc(nx.summary) + '</em>' : 'Nothing coming up', nx ? evNext(nx) : 'The next two weeks are clear', skyBg(true));
    var wk = '', fc = (V.weather && V.weather.daily) || [];
    for (var di = 0; di < 7; di++) {
      var dt = new Date(); dt.setHours(12, 0, 0, 0); dt.setDate(dt.getDate() + di);
      var iso = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
      var evs = V.agenda.filter(function (e) { var a = e.start.slice(0, 10), b = (e.end || e.start).slice(0, 10); return e.cal !== 'Bins' && !isSpan(e) && (a === iso || a < iso && (e.allday ? b > iso : b >= iso)); }), bn = V.bins.filter(function (x) { return x.date === iso; }), f = fc[di];
      wk += '<button class="wk' + (di ? '' : ' now') + '" data-act="day" data-d="' + iso + '"' + (evs.length ? '' : ' disabled') + ' aria-label="' + dayName(iso, true) + ', ' + evs.length + ' event' + (evs.length === 1 ? '' : 's') + '"><span>' + dt.toLocaleDateString('en-GB', { weekday: 'short' }) + '</span><b class="num">' + dt.getDate() + '</b>' +
        (f ? wxIcon(f.condition, 30, false) + '<i>' + Math.round(f.temperature) + '\u00b0</i>' : '') + '<em>' + evs.slice(0, 3).map(function (e) { return '<u style="background:' + e.colour + '"></u>'; }).join('') + bn.map(function (x) { return binSvg(x.colour, 18); }).join('') + '</em></button>';
    }
    html += '<section class="wks">' + wk + '</section>' + V.agenda.filter(function (e) { return e.cal !== 'Bins' && underWay(e) && lastDay(e) >= localISO(); }).map(function (e) { return '<div class="span"><i style="background:' + e.colour + '"></i><b>' + esc(e.summary) + '</b><span>until ' + (SMALL.matches ? dayName(lastDay(e)) : dayName(lastDay(e), true)) + '</span></div>'; }).join('');
    if (V.bins.length) html += '<div class="bins-row">' + V.bins.map(function (b) {
      var soon = b.days != null && b.days <= 1;
      return '<section class="card bin' + (soon ? ' soon' : '') + (b.mine ? ' set' : '') + '">' + binSvg(b.colour) + '<div style="flex:1;min-width:0"><div class="small">' + esc(b.name) + '</div>' +
        '<div class="num" style="font-size:22px">' + esc(b.days != null && b.days > 1 ? dayName(b.date) : binWhen(b)) + '</div>' +
        (b.days === 1 ? '<span class="tag">Put out tonight</span>' : b.days === 0 ? '<span class="tag">Collection today</span>' : '<div class="when">' + (b.days != null ? 'in ' + b.days + ' days' : '') + (b.mine ? ' \u00b7 tap to change' : '') + '</div>') + '</div>' + (b.mine ? '<input type="date" data-act="bin_day" data-n="' + esc(b.name) + '" value="' + b.date + '" min="' + localISO() + '" aria-label="' + esc(b.name) + ' collection day">' : '') + '</section>';
    }).join('') + '</div>';
    html += '<div style="display:flex;gap:14px;flex-wrap:wrap">' + V.calendars.map(function (c) { return '<span class="small" style="display:inline-flex;gap:6px;align-items:center"><i style="width:9px;height:9px;border-radius:50%;background:' + c.colour + ';display:inline-block"></i>' + esc(c.name) + '</span>'; }).join('') + '</div>';
    var days = {};
    V.agenda.forEach(function (e) { if (e.cal === 'Bins' || underWay(e)) return; var d = e.start.slice(0, 10) < localISO() ? localISO() : e.start.slice(0, 10); (days[d] = days[d] || []).push(e); });
    var keys = Object.keys(days).sort();
    if (!keys.length) return html + '<div class="empty">Nothing in the next two weeks.</div>';
    keys.forEach(function (d) {
      html += '<div class="day" id="d-' + d + '"><h3>' + dayName(d, true) + '</h3>' + days[d].map(function (e) {
        return '<div class="ev"><span class="bar" style="background:' + e.colour + '"></span><span class="t">' + evWhen(e, d) + '</span>' +
          '<span><div class="s">' + esc(e.summary) + '</div><div class="c">' + esc(e.cal) + (e.location ? ' · ' + esc(e.location) : '') + '</div></span></div>';
      }).join('') + '</div>';
    });
    return html;
  }

  /* Energy: what is being used, what has been used, and once the panels are in, what they make and sell. */
  var enPick = null, enSet = { span: 'today', fuel: 'e' };
  try { enSet = Object.assign(enSet, JSON.parse(localStorage.getItem('energyspan') || '{}')); } catch (e) {}
  function gbp(v) { return v == null ? '\u2013' : (v < -.004 ? '\u2212' : '') + '\u00a3' + Math.abs(v).toFixed(2); }
  function kw1(v) { return v == null ? '\u2013' : v >= 99.95 ? String(Math.round(v)) : v.toFixed(1); }
  function enCost(d) { return d ? (d.ec || 0) + (d.gc || 0) - (d.sc || 0) : 0; }
  function enToday() { var d = V.energy && V.energy.days; return d && d.length && d[d.length - 1].d === localISO() ? d[d.length - 1] : null; }
  function spentToday() {
    var t = enToday(); if (t) return enCost(t);
    return ((V.elec.current_accumulative_cost || {}).value || 0) + ((V.gas.current_accumulative_cost || {}).value || 0);
  }
  function pgEnergy() {
    var E = V.energy, P = livePower(), so = V.solar, sc = scene(), t = enToday(), eo = skyBg(), solar = !!(E && E.solar || P && !P.meterOnly), rate = (V.elec.current_rate || {}).value;
    eo.body = sc ? houseScene(sc) : '';
    var home = P && P.home, buy = P && (P.grid || 0) > 0.02 ? P.grid : 0, sell = P && P.grid < -0.05;
    var from = !P || !solar ? '' : [(P.solar || 0) > .05 ? 'the sun' : '', (P.battery || 0) < -.05 ? 'the battery' : '', buy > .05 ? 'the grid' : ''].filter(Boolean).join(' and ');
    var sub = !P ? '' : sell ? 'Running on ' + (from || 'the sun') + ', and selling ' + k1(P.grid) + ' kW' : (from ? 'From ' + from : '') + (buy && rate ? (from ? ' \u00b7 ' : '') + 'about ' + (buy * rate >= .995 ? gbp(buy * rate) : Math.max(1, Math.round(buy * rate * 100)) + 'p') + ' an hour' : '');
    sub = sub.charAt(0).toUpperCase() + sub.slice(1);
    var html = pageTop('energy', home == null ? 'Energy' : 'Using <em>' + (home < .995 ? Math.round(home * 100) * 10 + ' W' : home.toFixed(1) + ' kW') + '</em> now', sub, eo);
    var left = sc ? WINS.filter(function (w) { return !winRoom(w); }).length : 0;
    if (left) html += '<button class="hf-tip" data-act="windows">' + ic('lights', 18) + (left === WINS.length ? '<b>Match the windows to your rooms</b><span>So each one lights up with its room.</span>' : '<b>' + left + ' window' + (left > 1 ? 's' : '') + ' still to match</b><span>Tap to pick the room' + (left > 1 ? 's' : '') + '.</span>') + '</button>';
    if (!E || !t) return html + enSun(so, null, false) + '<div class="empty">' + (V.ok ? 'Reading what you have used\u2026' : '') + '</div>';

    // One choice of time drives everything below it: the big figures, then one large chart.
    var sp = enSet.span, C = enCols(E, sp), pick = sp === 'today' ? null : C.filter(function (c) { return c.id === enPick; })[0], S = sp === 'today' ? t : pick || enAdd(C);
    var name = sp === 'today' ? 'Today so far' : pick ? pick.full : sp === 'week' ? 'Last 7 days' : sp === 'month' ? 'Last 4 weeks' : 'Since ' + C[0].full.split(' ')[0];
    var days = Math.max(1, pick ? pick.n : C.reduce(function (n, c) { return n + c.n; }, 0)), aday = function (v) { return sp === 'today' || days < 2 ? '' : gbp(v / days) + ' a day'; };
    var box = function (cls, icon, label, k, money, note) { return '<div class="en-b ' + cls + '"><span class="en-n">' + icon + label + '</span><b class="num">' + money + '</b><span class="en-k num">' + k + '</span><span class="small">' + (note || '') + '</span></div>'; };
    var kwh = function (v) { return (v >= 99.95 ? Math.round(v).toLocaleString('en-GB') : (v || 0).toFixed(1)) + ' kWh'; }, big = function (v) { return Math.abs(v) >= 1000 ? '\u00a3' + Math.round(v).toLocaleString('en-GB') : gbp(v); };
    var yn = E.by_usual, diff = yn == null ? '' : Math.abs(t.e - yn) < .25 ? 'About average so far' : kw1(Math.abs(t.e - yn)) + ' kWh ' + (t.e < yn ? 'below' : 'above') + ' average';
    html += '<div class="en-seg wide">' + [['today', 'Today'], ['week', '7 days'], ['month', '4 weeks'], ['year', 'Year']].map(function (x) { return '<button data-act="en_span" data-v="' + x[0] + '" aria-pressed="' + (sp === x[0]) + '"' + (sp === x[0] ? ' class="on"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div>';
    html += '<section class="en-t">' + box('to', '', name, '', big((S.ec || 0) + (S.gc || 0) - (S.sc || 0)), '<i class="key" style="background:var(--stand)"></i>' + big(S.st || 0) + ' standing charges') +
      box('el', ic('energy', 17), 'Electricity', kwh(S.e), big(S.eu || 0), S.f > .05 ? kw1(S.f) + ' kWh of it free' : sp === 'today' ? diff : aday(S.eu)) +
      box('ga', ic('flame', 17), 'Gas', kwh(S.g), big(S.gu || 0), gasNote(S, E, sp, aday)) +
      (solar ? box('su', ic('solar', 17), 'Solar', kwh(S.made), S.sc != null ? '+' + big(S.sc) : kwh(S.sold), S.sc != null ? kw1(S.sold || 0) + ' kWh sold' : 'sold to the grid') : '') + '</section>';
    return html + (sp === 'today' ? enToday3(E) : enBars(C, sp, pick)) + enSun(so, t, solar);
  }
  /* Gas follows the weather, so it is judged by how cold it was, not by an average. Today is set beside a whole day of this weather, as the heating comes on at all hours. */
  function gasNote(S, E, sp, aday) {
    var c = E.gas_cold, u = E.gas_by_usual;
    if (sp !== 'today') { var p = S.gx > 0 ? Math.round((S.gy / S.gx - 1) * 100) : null; return p == null ? aday(S.gu) : Math.abs(p) < (S.n > 6 ? 5 : 15) ? 'Right for the weather' : (p > 99 ? 'Double' : Math.abs(p) + '% ' + (p < 0 ? 'less' : 'more')) + ' for the weather'; }
    if (c) return 'Usual day at ' + (c.out < 0 ? '\u2212' : '') + Math.abs(c.out) + '\u00b0: ' + Math.round(c.due) + ' kWh';
    return S.g < .05 ? 'None used yet today' : u == null ? '' : Math.abs(S.g - u) < 1 ? 'About average so far' : kw1(Math.abs(S.g - u)) + ' kWh ' + (S.g < u ? 'below' : 'above') + ' average';
  }
  function enAdd(L) { var o = { n: 0 }; L.forEach(function (d) { o.n += d.n || 0; ['e', 'ec', 'eu', 'g', 'gc', 'gu', 'st', 'made', 'sold', 'sc', 'f', 'fc', 'gy', 'gx'].forEach(function (k) { if (d[k] != null) o[k] = (o[k] || 0) + d[k]; }); }); return o; }
  /* The columns of the chart: a day, a week or a month each. */
  function enCols(E, sp) {
    var day = function (iso, o) { return new Date((iso.length < 8 ? iso + '-01' : iso) + 'T12:00').toLocaleDateString('en-GB', o); }, today = localISO();
    if (sp === 'year') return E.months.map(function (m) { return Object.assign({}, m, { id: m.d, name: day(m.d, { month: 'short' }), full: day(m.d, { month: 'long', year: 'numeric' }), now: today.indexOf(m.d) === 0 }); });
    var D = E.days.slice(sp === 'week' ? -7 : -28).map(function (d) { return Object.assign({ n: 1 }, d); });
    if (sp !== 'month') return D.map(function (d) { return Object.assign(d, { id: d.d, name: d.d === today ? 'Today' : day(d.d, { weekday: 'short' }), full: d.d === today ? 'Today so far' : day(d.d, { weekday: 'short', day: 'numeric', month: 'short' }), now: d.d === today }); });
    var W = [], z; for (z = D.length; z > 0; z -= 7) { var L = D.slice(Math.max(0, z - 7), z), a = day(L[0].d, { day: 'numeric', month: 'short' }), b = day(L[L.length - 1].d, { day: 'numeric', month: 'short' }); if (a.split(' ')[1] === b.split(' ')[1]) a = a.split(' ')[0]; W.unshift(Object.assign(enAdd(L), { id: L[0].d, name: a + '\u2013' + b, full: a + '\u2013' + b, now: z === D.length })); }
    return W;
  }
  /* Today in blocks of three hours, each beside what is average for it, with the figure on every bar. */
  function enToday3(E) {
    var gas = enSet.fuel === 'g' && !!E.gas_hours, A = gas ? E.gas_usual : E.usual, now = new Date().getHours(), B = [], fr = gas ? [] : E.free || [];
    for (var h = 0; h < 24; h += 3) { var s = function (L) { return (L || []).slice(h, h + 3).reduce(function (x, v) { return x + (v || 0); }, 0); }; B.push({ h: h, t: s(gas ? E.gas_hours : E.hours), a: A ? s(A) : null, on: h <= now, now: now >= h && now < h + 3, free: [h, h + 1, h + 2].every(function (x) { return fr.indexOf(x) >= 0; }) }); }
    var top = Math.max.apply(null, B.map(function (b) { return Math.max(b.t, b.a || 0); })) || 1, one = function (v) { return v >= 9.95 ? String(Math.round(v)) : v.toFixed(1); }, two = function (x) { return ('0' + x % 24).slice(-2); }, fig = function (v) { return gas && v < .05 ? '' : '<b>' + one(v) + '</b>'; };     // gas is off for hours at a time, so nothing is written for nothing
    return '<section class="card en-c' + (gas ? ' gas' : '') + '"><div class="sec-h">' + (E.gas_hours ? '<h2 class="en-fu"><span class="en-seg">' + [['e', 'Electricity'], ['g', 'Gas']].map(function (x) { var on = gas === (x[0] === 'g'); return '<button data-act="en_fuel" data-v="' + x[0] + '" aria-pressed="' + on + '"' + (on ? ' class="on"' : '') + '>' + x[1] + '</button>'; }).join('') + '</span><small>kWh through the day</small></h2>' : '<h2>Electricity through the day<small>kWh</small></h2>') + '<span class="en-lg"><i class="key" style="background:var(--' + (gas ? 'warm' : 'grid') + ')"></i>Today' + (A ? '<i class="key" style="background:#6C7887"></i>Average' : '') + '</span></div><div class="en-3">' + B.map(function (b) {
      return '<div class="' + (b.now ? 'now' : '') + '" aria-label="' + two(b.h) + ' to ' + two(b.h + 3) + ': ' + (b.on ? one(b.t) + ' kWh today' : 'still to come') + (A ? ', average ' + one(b.a) : '') + '"><span class="pl">' + (b.on ? '<i class="t' + (b.free ? ' fr' : '') + '" style="height:' + b.t / top * 100 + '%">' + fig(b.t) + '</i>' : '<i class="t"></i>') + (A ? '<i class="a" style="height:' + b.a / top * 100 + '%">' + fig(b.a) + '</i>' : '') + '</span><em>' + two(b.h) + '\u2013' + two(b.h + 3) + '</em></div>';
    }).join('') + '</div></section>';
  }
  /* What each day, week or month cost, with the pounds and the kWh written on the bars. A phone lists them instead, newest first. Tap one for its own figures. */
  function enBars(C, sp, pick) {
    var all = function (c) { return (c.ec || 0) + (c.gc || 0); }, top = Math.max.apply(null, C.map(all)) || 1, yr = sp === 'year', big = sp !== 'week', p = function (v) { return big ? '\u00a3' + Math.round(v || 0) : gbp(v || 0); }, k = function (v) { return Math.round(v || 0).toLocaleString('en-GB'); };
    var head = '<div class="sec-h"><h2>' + (yr ? 'Each month' : sp === 'month' ? 'Each week' : 'Each day') + '</h2><span class="en-lg"><i class="key" style="background:var(--grid)"></i>Electricity<i class="key" style="background:var(--warm)"></i>Gas<i class="key" style="background:var(--stand)"></i>' + (SMALL.matches ? 'Standing' : 'Standing charges') + '</span></div>';
    var btn = function (c, body, cls) { return '<button data-act="en_pick" data-v="' + c.id + '" class="' + cls + (c === pick ? ' sel' : '') + (c.now ? ' now' : '') + '" aria-label="' + c.full + ': electricity ' + k(c.e) + ' kWh, ' + gbp(c.eu) + '; gas ' + k(c.g) + ' kWh, ' + gbp(c.gu) + '; standing charges ' + gbp(c.st) + '">' + body + '</button>'; };
    if (SMALL.matches) return '<section class="card en-c">' + head + '<div class="en-li' + (pick ? ' some' : '') + '">' + C.slice().reverse().map(function (c) {
      return btn(c, '<span class="l1"><b>' + (sp === 'week' ? c.full.replace(' so far', '') : yr ? c.full.split(' ')[0] : c.full) + '</b><b class="num">' + p(all(c)) + '</b></span><span class="br"><i class="e" style="width:' + (c.eu || 0) / top * 100 + '%"></i><i class="g" style="width:' + (c.gu || 0) / top * 100 + '%"></i><i class="s" style="width:' + (c.st || 0) / top * 100 + '%"></i></span><span class="l2"><span class="e">' + p(c.eu) + ' <u>' + k(c.e) + ' kWh</u></span><span class="g">' + p(c.gu) + ' <u>' + k(c.g) + ' kWh</u></span><span class="s">' + p(c.st) + '</span></span>', 'r');
    }).join('') + '</div></section>';
    var seg = function (cls, m, u) { return '<i class="' + cls + '" style="flex:' + Math.max(.0001, m || 0) + ' 1 0"><span><b>' + p(m) + '</b>' + (u == null ? '' : '<small>' + (yr ? Math.round(u) : k(u)) + ' <u>kWh</u></small>') + '</span></i>'; };
    // A piece too thin to write on has its figure above the bar, in its own colour.
    var thin = function (m) { return m > .004 && m / top < .1; };
    return '<section class="card en-c">' + head + '<div class="en-7 ' + sp + (pick ? ' some' : '') + '" style="grid-template-columns:repeat(' + C.length + ',minmax(0,1fr))">' + C.map(function (c) {
      return btn(c, '<span class="ar"><span class="bx" style="height:' + all(c) / top * 100 + '%"><b class="tt num">' + p(all(c)) + (thin(c.gu) ? '<small>' + p(c.gu) + '</small>' : '') + '</b>' + (c.gu > .004 ? seg('g', c.gu, c.g || 0) : '') + seg('e', c.eu, c.e || 0) + seg('s', c.st) + '</span></span><em>' + c.name + '</em>', 'c');
    }).join('') + '</div></section>';
  }
  /* How much of the solar's cost has come back. Summer days save about twice as much as winter ones, so a year is judged by the time of year. */
  var SEASON = [5.2, 6.8, 9, 10.3, 10.4, 10, 10.4, 10.4, 9.2, 7.9, 5.6, 4.8];
  function payback() {
    var p = V.payback, E = V.energy || {}; if (!p || !p.cost) return null;
    var P = E.saved || [0, 0, 0], saved = P[0] + P[1] + P[2], share = 0, days = 0, d = E.since ? new Date(E.since + 'T12:00') : null, end = new Date(); end.setHours(12, 0, 0, 0);
    for (; d && d <= end; d.setDate(d.getDate() + 1)) { share += SEASON[d.getMonth()] / 100 / new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); days++; }
    var year = days >= 14 && saved > 0 ? saved / share : 0;
    return { cost: p.cost, parts: P, saved: saved, year: year, started: !!E.since, left: year ? Math.max(0, p.cost - saved) / year : null, done: saved >= p.cost };
  }
  /* The forecast for the roofs, and how the panels are paying for themselves. */
  function enSun(so, t, solar) {
    var B = payback(), big = function (v) { return (v < 0 ? '\u2212' : '') + '\u00a3' + Math.abs(Math.round(v)).toLocaleString('en-GB'); }, cell = function (v, u, l) { return '<div><b class="num">' + v + (u ? '<i>' + u + '</i>' : '') + '</b><span>' + l + '</span></div>'; };
    if (!(so && so.roofs.length) && !B) return '';
    var h = so && so.roofs.length ? (solar ? cell(f1(so.remaining), 'kWh', 'Sun still to come') : cell(f1(so.today), 'kWh', 'Panels would make today')) + cell(f1(so.tomorrow), 'kWh', solar ? 'Forecast tomorrow' : 'And tomorrow') : '';
    if (B) {
      var when = B.left != null && !B.done ? new Date(Date.now() + B.left * 365.25 * 864e5).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : '', bit = function (n, c, l) { return '<span><i class="key" style="background:var(--' + c + ')"></i>' + l + ' ' + big(B.parts[n]) + '</span>'; };
      h += '<div class="en-pay"><b class="num">' + (B.done ? 'Paid for itself<i>' + big(B.saved - B.cost) + ' ahead</i>' : big(B.saved) + '<i>of ' + big(B.cost) + (when ? ' \u00b7 paid back ' + when : ' paid back') + '</i>') + '</b><u>' +
        ['solar', 'grid', 'batt'].map(function (c, n) { return '<i style="width:' + Math.max(0, B.parts[n]) / Math.max(B.cost, B.saved) * 100 + '%;background:var(--' + c + ')"></i>'; }).join('') + '</u>' +
        (B.started ? '<div class="en-pp">' + bit(0, 'solar', 'Own solar') + bit(1, 'grid', 'Cheap rate') + bit(2, 'batt', 'Sold') + '</div>' : '<span>Counts by itself once the solar is connected</span>') + '</div>';
    }
    return '<section class="hs en-sun">' + h + '</section>';
  }
  function k1(v) { return v == null ? '–' : (Math.round(Math.abs(v) * 10) / 10).toFixed(1); }
  function stat(label, value, colour, sub) { return '<section class="card"><h2 class="lbl">' + label + '</h2><div class="num big" style="color:' + colour + '">' + value + '</div><div class="small">' + (sub || '') + '</div></section>'; }

  function compass(deg) { return deg == null ? '' : ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(((deg % 360) + 360) % 360 / 45) % 8]; }
  function tHM(iso) { return iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '–'; }
  function wxStory(w) {
    var hr = w.hourly || [], wet = function (f) { return (f.precipitation_probability || 0) >= 50 || /rain|pour|snow|lightning/.test(f.condition || ''); };
    if (!hr.length) return '';
    var nowWet = wet(hr[0]), k = hr.findIndex(function (f) { return wet(f) !== nowWet; });
    var mins = hr.slice(0, 12).map(function (f) { return f.temperature; }), lo = Math.min.apply(null, mins);
    var a = nowWet ? (k > 0 ? 'Wet until about ' + hTime(hr[k].datetime) + ', then drier.' : 'Wet for the next while.') : (k > 0 ? 'Dry until about ' + hTime(hr[k].datetime) + ', then ' + rainWord(hr.slice(k, k + 4)) + '.' : 'Staying dry.');
    return a + ' Down to ' + Math.round(lo) + '° over the next 12 hours.';
  }
  function rainWord(L) { var p = Math.max.apply(null, L.map(function (f) { return f.precipitation_probability == null ? 100 : f.precipitation_probability; })); return p >= 50 ? 'rain' : p >= 10 ? 'a ' + p + '% chance of rain' : 'maybe a little rain'; }
  function hTime(iso) { return String(new Date(iso).getHours()).padStart(2, '0') + ':00'; }
  function wxTips(w) {
    var tips = [], hr = (w.hourly || []).slice(0, 14), cold = Math.min.apply(null, hr.map(function (f) { return f.temperature; }).concat([w.temp]));
    var rainy = hr.filter(function (f) { return (f.precipitation_probability || 0) >= 50 || f.precipitation_probability == null && (f.precipitation || 0) >= .3; });
    if (rainy.length) tips.push(['rainy', 'Umbrella and wellies', 'Rain likely around ' + hTime(rainy[0].datetime)]);
    if (cold <= 2) tips.push(['snowy', 'Frosty', 'Down to ' + Math.round(cold) + '°: scrape the car, hats and gloves']);
    else if (cold <= 8) tips.push(['cloudy', 'Warm coats', 'Only ' + Math.round(cold) + '° at its coldest']);
    if (windMph(w.gust || w.wind || 0, w.wind_unit) >= 25) tips.push(['windy', 'Windy', (w.gust ? 'Gusts to ' : 'Up to ') + Math.round(windMph(w.gust || w.wind, w.wind_unit)) + ' mph: bring in the bins and toys']);
    if ((w.uv || 0) >= 4) tips.push(['sunny', 'Sun cream', 'UV ' + Math.round(w.uv) + ' today']);
    if (!tips.length) tips.push(['partlycloudy', 'Nice and easy', 'No rain or cold to worry about']);
    return tips;
  }
  /* Always a figure, so a dry day reads "0 mm" and not as something missing. Under 1, UV keeps a decimal: most of the winter is 0 point something. */
  function mm(v) { return v == null ? '\u2013' : (v >= 10 ? Math.round(v) : v < .05 ? 0 : Math.round(v * 10) / 10) + ' mm'; }
  function uvN(v) { return v == null ? '\u2013' : v < .05 ? '0' : v < 1 ? v.toFixed(1) : String(Math.round(v)); }
  /* Two charts that share the same hours: the temperature, and under it the chance of rain on its own scale of 0 to 100%.
     If only the amount of rain is known, that is drawn instead and the key says so. */
  function hourChart(hr) {
    if (!hr.length) return '';
    var tall = TALL.matches, W = Math.max(300, (($('main') || {}).clientWidth || 722) - 34), n = hr.length, step = W / n, T = tall ? 112 : 92, R = tall ? 78 : 62, y0 = 30, r0 = y0 + T + 34, base = r0 + R, uvs = hr.some(function (h) { return h.uv_index != null; }), H = base + (uvs ? 66 : 46);
    var t = hr.map(function (f) { return f.temperature; }), hi = Math.max.apply(null, t), lo = Math.min.apply(null, t), span = Math.max(4, hi - lo);
    var x = function (i) { return +(step * i + step / 2).toFixed(1); }, ty = function (v) { return y0 + (1 - (v - lo) / span) * T; };
    var path = function (f) { return hr.map(function (h, i) { return (i ? 'L' : 'M') + x(i) + ' ' + f(h).toFixed(1); }).join(' '); }, close = function (b) { return ' L' + x(n - 1) + ' ' + b + ' L' + x(0) + ' ' + b + 'Z'; };
    var chance = rainKnown(hr), most = Math.max(2, Math.max.apply(null, hr.map(function (h) { return h.precipitation || 0; })));
    var val = function (h) { return chance ? (h.precipitation_probability || 0) / 100 : (h.precipitation || 0) / most; };
    var line = path(function (h) { return ty(h.temperature); }), rl = path(function (h) { return base - val(h) * R; }), labels = '';
    for (var g = 0; g < n; g += 3) {
      var G = hr.slice(g, g + 3), c = Math.min(n - 1, g + 1), v = Math.max.apply(null, G.map(val)), sum = G.reduce(function (s, h) { return s + (h.precipitation || 0); }, 0);
      var up = Math.min.apply(null, G.map(function (h) { return ty(h.temperature); }));
      labels += '<text x="' + x(c) + '" y="' + (up - 11).toFixed(1) + '" class="ct">' + Math.round(hr[c].temperature) + '\u00b0</text>' +
        '<text x="' + x(c) + '" y="' + (base - v * R - 8).toFixed(1) + '" class="cp' + (v < .2 ? ' low' : '') + '">' + (chance ? Math.round(v * 100) + '%' : mm(sum)) + '</text>' +
        '<text x="' + x(c) + '" y="' + (base + 19) + '" class="cx">' + hTime(hr[c].datetime) + '</text>' + (chance ? '<text x="' + x(c) + '" y="' + (base + 38) + '" class="cm' + (sum < .05 ? ' low' : '') + '">' + mm(sum) + '</text>' : '') +
        (uvs ? (function () { var u = Math.max.apply(null, G.map(function (h) { return h.uv_index || 0; })); return '<text x="' + x(c) + '" y="' + (base + 57) + '" class="cu' + (u < .05 ? ' low' : '') + '">UV ' + uvN(u) + '</text>'; })() : '');
    }
    var grad = function (id, col, o, a, b) { return '<linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="0" y1="' + a + '" x2="0" y2="' + b + '"><stop offset="0" stop-color="' + col + '" stop-opacity="' + o + '"/><stop offset="1" stop-color="' + col + '" stop-opacity=".04"/></linearGradient>'; };
    return '<svg class="hchart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Temperature and ' + (chance ? 'chance of rain' : 'rain') + ', next 24 hours"><defs>' + grad('tg', '#F5B841', .35, y0, y0 + T + 8) + grad('rg', '#5AB4FF', .7, r0, base) + '</defs>' +
      '<path d="' + line + close(y0 + T + 8) + '" fill="url(#tg)"/><path d="' + line + '" fill="none" stroke="#F5B841" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M0 ' + base + 'H' + W + '" stroke="rgba(255,255,255,.16)"/>' + (chance ? '<path d="M0 ' + (base - R / 2) + 'H' + W + '" stroke="rgba(255,255,255,.09)" stroke-dasharray="3 5"/>' : '') +
      '<path d="' + rl + close(base) + '" fill="url(#rg)"/><path d="' + rl + '" fill="none" stroke="#5AB4FF" stroke-width="3" stroke-linejoin="round"/>' + labels + '</svg>';
  }
  function rainKnown(hr) { return hr.some(function (h) { return h.precipitation_probability != null; }); }
  function windMph(v, u) { return v == null ? null : /km/i.test(u || 'km/h') ? v * .621371 : /m\/s/i.test(u) ? v * 2.23694 : v; }
  function pgWeather() {
    var w = V.weather, k = wxKind(w.state), nt = isNight(), d = w.daily || [], d0 = d[0] || {};
    var wo = skyBg(); wo.body = '<div class="wx-hero2"><div><b class="num">' + Math.round(w.temp) + '\u00b0</b><span>' + esc(wxText(w.state)) + '<br>' + (w.feels != null ? 'Feels like ' + Math.round(w.feels) + '\u00b0<br>' : '') + (d0.temperature != null ? 'High ' + Math.round(d0.temperature) + '\u00b0 \u00b7 low ' + Math.round(d0.templow) + '\u00b0' : '') + '</span></div>' + wxIcon(w.state, 170, nt) + '</div>';
    var html = '<button class="wx-x" data-go="home" aria-label="Back to Home">' + ic('close', 22) + '</button>' + pageTop('weather', esc(wxStory(w)), '', wo) + '<div class="wx-page">';
    if (w.hourly && w.hourly.length) html += '<section class="card wx-hours"><div class="sec-h"><h2 class="lbl">Next 24 hours</h2><span class="small"><i class="key" style="background:#F5B841"></i>temperature <i class="key" style="background:#5AB4FF"></i>' + (rainKnown(w.hourly) ? 'chance of rain' : 'rain') + '</span></div>' +
      '<div class="hicons">' + w.hourly.map(function (f, i, A) { if (i % 3) return ''; var G = A.slice(i, i + 3), f2 = G.reduce(function (b, h) { return (h.precipitation || 0) > (b.precipitation || 0) ? h : b; }, G[1] || f), hh = new Date(f2.datetime).getHours(); return '<span>' + wxIcon(f2.condition, 34, hh < 7 || hh >= 17) + '</span>'; }).join('') + '</div>' + hourChart(w.hourly) + '</section>';
    html += '<div class="wx-cols">';
    if (d.length) {
      html += '<section class="card"><div class="day7 hd"><span></span><span></span><span class="small">Rain</span><span class="small"></span><span class="small">UV</span><span class="small hi">High</span><span class="small lo">Low</span></div>' + d.map(function (x, i) {
        var pp = x.precipitation_probability, wet = (pp || 0) >= 20 || (x.precipitation || 0) >= 1;
        return '<div class="day7"><span class="dn">' + (i ? new Date(x.datetime).toLocaleDateString('en-GB', { weekday: 'short' }) : 'Today') + '</span>' + wxIcon(x.condition, 34, false) +
          '<span class="rp' + (wet ? '' : ' low') + '">' + (pp == null ? '\u2013' : pp + '%') + '</span><span class="rm' + (wet ? '' : ' low') + '">' + mm(x.precipitation) + '</span><span class="ru">' + uvN(x.uv_index) + '</span><span class="num hi">' + Math.round(x.temperature) + '\u00b0</span><span class="num lo">' + Math.round(x.templow) + '\u00b0</span></div>';
      }).join('') + '</section>';
    }
    var arrow = '<svg class="needle" width="52" height="52" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="29" fill="none" stroke="var(--line2)" stroke-width="2"/>' +
      '<text x="32" y="12" class="cn">N</text><g transform="rotate(' + ((w.bearing || 0) + 180) + ' 32 32)"><path d="M32 12l6 20h-12z" fill="#5AA9FF"/><path d="M32 52l-6-20h12z" fill="#2C333C"/></g></svg>';
    html += '<div class="wx-side">' + wxTips(w).slice(0, 2).map(function (t) { return '<div class="card tip">' + wxIcon(t[0], 40, false) + '<div><b>' + esc(t[1]) + '</b><div class="small">' + esc(t[2]) + '</div></div></div>'; }).join('') +
      '<section class="card"><div class="wind">' + arrow + '<div><span class="lbl">Wind</span><div><span class="num" style="font-size:24px">' + (w.wind != null ? Math.round(windMph(w.wind, w.wind_unit)) : '–') + '</span><span class="unit"> mph</span></div><div class="small">From the ' + (compass(w.bearing) || '–') + (w.gust ? ' · gusts ' + Math.round(windMph(w.gust, w.wind_unit)) : '') + '</div></div></div></section>' +
      '<section class="card"><div class="air">' +
      '<div>' + wxImgNamed('sunrise', 34) + '<span class="num">' + tHM(w.sunrise) + '</span><span class="small">sunrise</span></div>' +
      '<div>' + wxImgNamed('sunset', 34) + '<span class="num">' + tHM(w.sunset) + '</span><span class="small">sunset</span></div>' +
      '<div>' + wxImgNamed('raindrops', 34) + '<span class="num">' + (w.humidity != null ? Math.round(w.humidity) + '%' : '–') + '</span><span class="small">humidity</span></div>' +
      '<div>' + wxImgNamed('clear-day', 34) + '<span class="num">' + uvN(w.uv) + '</span><span class="small">' + (w.uv == null ? 'UV' : w.uv < 2.5 ? 'UV, low' : w.uv < 5.5 ? 'UV, medium' : w.uv < 7.5 ? 'UV, high' : 'UV, very high') + '</span></div>' +
      '</div></section></div></div></div>';
    return html;
  }

  function netCard() {
    var n = V.net; if (!n) return '';
    var most = n.rows.length ? n.rows[0].mbps : 1;
    return '<section class="card net"><div class="net-h"><h2 class="lbl">Using the internet now</h2><span class="small">' + (n.ready && n.rows.length ? n.total + ' Mbps in all' : '') + '</span></div>' +
      (!n.ready ? '<div class="small">Measuring. Look again in a minute.</div>' : !n.rows.length ? '<div class="small">Nothing much. No device is using a noticeable amount.</div>' :
        n.rows.slice(0, 3).map(function (r) { return '<div class="net-r"><span>' + esc(r.name) + '</span><b>' + r.mbps + ' Mbps</b><i style="--b:' + Math.max(2, Math.round(r.mbps / most * 100)) + '%"></i></div>'; }).join('')) +
      '<div class="small">The average of the last 5 minutes. A film is usually 5 to 25.</div></section>';
  }

  var SIGW = ['Offline', 'Weak', 'Fair', 'Good', 'Strong'];
  function weakOnes() { var H = V.health; return H ? H.wifi.concat.apply(H.wifi, (H.rooms || []).map(function (r) { return r.things; })).filter(function (x) { return x.level === 1; }) : []; }
  function bars(l) { var o = ''; for (var i = 1; i < 5; i++) o += '<i' + (l >= i ? ' class="on"' : '') + '></i>'; return '<span class="bars l' + (l || 0) + '" aria-hidden="true">' + o + '</span>'; }
  function pgHealth() {
    var H = V.health, bad = weakOnes(), tile = function (x) { return '<div class="dh-t' + (x.level ? '' : ' off') + '" role="img" aria-label="' + esc(x.full) + ': ' + (x.level == null ? 'waiting to hear' : SIGW[x.level]) + '"><b>' + esc(x.name) + '</b>' + (x.level ? bars(x.level) : '<span>' + (x.level == null ? 'Waiting' : 'Offline') + '</span>') + '</div>'; };
    return pageTop('health', 'Device Health', bad.length ? 'Weak signal: ' + esc(bad.slice(0, 3).map(function (x) { return x.full || x.name; }).join(', ')) + (bad.length > 3 ? ' and ' + (bad.length - 3) + ' more' : '') : 'No weak signals', skyBg(true)) + '<div class="dh">' + (V.safe ? '<button class="card sf-go' + (safeBad() ? ' bad' : '') + '" data-go="safe"><b>Security</b><span>' + esc(safeSay()) + '</span><i>\u203a</i></button>' : '') +
      (H.wifi.length ? '<section class="card"><h2 class="lbl">Phones, TVs and consoles</h2>' + H.wifi.map(function (x) {
        return '<div class="dh-r' + (x.level === 0 ? ' off' : '') + '"><b>' + esc(x.name) + '</b><span>' + esc(x.how) + (x.timed ? ', measured' : '') + '</span><em class="num">' + (x.mbps ? x.mbps + '<small> Mbps</small>' : '') + '</em>' + (x.level ? bars(x.level) : '') + '</div>'; }).join('') +
        '<p class="small">The most each Wi-Fi link could do, not what it is using. Real downloads are slower, and Measured is a real one.</p></section>' : '') +
      ((H.rooms || []).length ? '<section class="card"><h2 class="lbl">Room by room</h2><div class="dh-ms">' + H.rooms.map(function (r) { return '<div class="dh-m' + (r.things.length < 2 ? ' one' : '') + '"><h3>' + esc(r.name) + '</h3><div class="dh-g">' + r.things.map(tile).join('') + '</div></div>'; }).join('') + '</div></section>' : '') + netCard() + '</div>';
  }

  /* Projects: what can be done now, what to buy, and how far along each one is. The list itself is kept in Home Assistant. */
  function projMine(x) { return !x.who || x.who === 'You'; }
  function projNow() { return V.projects.filter(function (x) { return !x.done && !x.buy && !x.wait && projMine(x) && x.project !== 'Ideas'; }).sort(function (p, q) { return (p.due || '9') < (q.due || '9') ? -1 : (p.due || '9') > (q.due || '9') ? 1 : 0; }); }
  function projBuy(later) { return V.projects.filter(function (x) { return x.buy && !x.done && !x.wait === !later; }); }
  function projSum(L) { return Math.round(L.reduce(function (n, x) { return n + (x.cost || 0); }, 0)); }
  function projDue(x) { return x.due ? dayName(x.due, true) : ''; }
  function projRow(x, full) {
    var bits = [full === 'all' || projMine(x) ? '' : x.who, full ? '' : x.project, projDue(x)];
    if (full) bits = [x.buy ? '' : projMine(x) ? 'You' : x.who, full === 'all' ? x.project : '', projDue(x), x.wait && !x.done ? 'Waiting for ' + x.wait : ''];
    bits = bits.filter(Boolean).map(esc).join(' \u00b7 ');
    return '<div class="pj-i' + (x.done ? ' done' : '') + (x.wait && !x.done ? ' wait' : '') + '"><button class="pj-t" data-act="proj_tick" data-u="' + esc(x.uid) + '" role="checkbox" aria-checked="' + !!x.done + '" aria-label="' + esc(x.name) + '"><span class="sh-t"></span></button><div><b>' + esc(x.name) + '</b>' +
      (bits ? '<span>' + bits + '</span>' : '') + (full && x.note ? '<span>' + esc(x.note) + '</span>' : '') + '</div>' + (x.cost != null ? '<em class="num">\u00a3' + Math.round(x.cost) + '</em>' : '') + (full && x.link ? '<a class="btn" href="' + esc(x.link) + '" target="_blank" rel="noopener">View</a>' : '') + '</div>';
  }
  function projGroups() {
    var by = {}, out = [];
    V.projects.forEach(function (x) { var g = by[x.project]; if (!g) { g = by[x.project] = { name: x.project, aim: '', all: [] }; out.push(g); } if (x.aim) g.aim = x.aim; g.all.push(x); });
    return out;
  }
  function pgProjects() {
    var now = projNow(), buy = projBuy(), later = projBuy(true), G = projGroups(), ideas = G.find(function (g) { return g.name === 'Ideas'; });
    G = G.filter(function (g) { return g !== ideas; });
    var crew = {}; V.projects.forEach(function (x) { if (!x.done && !x.buy && !projMine(x) && x.who !== 'Claude') (crew[x.who] = crew[x.who] || []).push(x); });
    var more = function (n, k, t) { return '<button class="sh-add" data-act="proj_open" data-k="' + k + '">' + t + (n ? ' ' + n : '') + '</button>'; };
    return pageTop('projects', 'Projects', (now.length ? now.length + (now.length === 1 ? ' job' : ' jobs') + ' you can do now' : 'Nothing waiting on you') + (buy.length ? ', \u00a3' + projSum(buy) + ' to buy' : ''), skyBg(true)) + '<div class="pj"><div class="pj-2">' +
      '<section class="card"><div class="sec-h"><h2>Do next</h2>' + (now.length > 5 ? more(now.length, 'now', 'See all') : '') + '</div>' + (now.length ? now.slice(0, 5).map(function (x) { return projRow(x); }).join('') : '<div class="empty">Nothing waiting on you.</div>') + '</section>' +
      '<section class="card"><div class="sec-h"><h2>Buy now</h2>' + more(buy.length + later.length, 'buy', 'Full list') + '</div>' + (buy.length ? buy.slice(0, 4).map(function (x) { return projRow(x); }).join('') : '<div class="empty">Nothing to buy yet.</div>') +
      (later.length ? '<p class="small">Hold off on ' + later.length + ' more, about \u00a3' + projSum(later) + '</p>' : '') + '</section></div>' +
      '<div class="pj-g">' + G.map(function (g) {
        var jobs = g.all.filter(function (x) { return !x.buy; }), d = jobs.filter(function (x) { return x.done; }).length, n = jobs.find(function (x) { return !x.done && !x.wait; }) || jobs.find(function (x) { return !x.done; });
        return '<button class="card pj-c" data-aim="' + esc(g.aim) + '" data-act="proj_open" data-k="project" data-v="' + esc(g.name) + '"><span class="pj-h"><b>' + esc(g.name) + '</b><i>' + d + ' of ' + jobs.length + '</i></span><span class="pj-b"><u style="width:' + (jobs.length ? Math.round(d / jobs.length * 100) : 0) + '%"></u></span><span class="pj-n">' +
          (n ? esc((projMine(n) ? '' : n.who + ': ') + n.name) : 'All done') + '</span></button>'; }).join('') + '</div>' +
      (Object.keys(crew).length ? '<div class="pj-w">' + Object.keys(crew).map(function (w) { return '<button class="card" data-act="proj_open" data-k="who" data-v="' + esc(w) + '"><b>' + esc(w) + '</b><span>' + crew[w].length + (crew[w].length === 1 ? ' job' : ' jobs to book together') + '</span></button>'; }).join('') +
        '<button class="card" data-act="proj_open" data-k="project" data-v="Ideas"><b>Ideas</b><span>' + (ideas ? ideas.all.filter(function (x) { return !x.done; }).length + ' saved' : 'Add one') + '</span></button></div>' : '') + '</div>';
  }
  var projSel = null;
  function projOpen(k, v) {
    var o = $('ask'); if (o) o.remove(); projSel = { k: k, v: v };
    var t = k === 'buy' ? 'Shopping list' : k === 'now' ? 'Do next' : v, el = document.createElement('div'); el.className = 'ask-wrap'; el.id = 'ask';
    el.innerHTML = '<div class="card ask pj-d" role="dialog" aria-label="' + esc(t) + '"><div class="ask-h"><b>' + esc(t) + '</b><button class="ib" data-x aria-label="Close">' + ic('close', 20) + '</button></div>' +
      (v === 'Ideas' ? '<form class="ask-row"><input id="projq" maxlength="120" autocomplete="off" placeholder="Add an idea" aria-label="Add an idea"><button class="btn pri">Add</button></form>' : '') + '<div id="projlist" class="pj-all"></div></div>';
    var f = el.querySelector('form'); if (f) f.onsubmit = function (e) { e.preventDefault(); var q = $('projq'), s = q.value.trim(); if (!s) return; q.value = ''; act({ action: 'proj_add', text: s }).then(function (ok) { if (ok) toast('Saved'); else if (!q.value) q.value = s; }); };
    el.onclick = function (e) { if (e.target === el || e.target.closest('[data-x]')) el.remove(); };
    document.body.appendChild(el); projFill();
  }
  function projFill() {
    var box = $('projlist'); if (!box || !V.projects || !projSel) return;
    var k = projSel.k, v = projSel.v, tmp = document.createElement('div'), row = function (f) { return function (x) { return projRow(x, f); }; }, L, buy;
    var part = function (t, A, f) { return A.length ? '<h3>' + t + '</h3>' + A.map(row(f)).join('') : ''; };
    if (k === 'buy') tmp.innerHTML = part('Buy now, about \u00a3' + projSum(projBuy()), projBuy(), 'all') + part('Hold off for now, about \u00a3' + projSum(projBuy(true)), projBuy(true), 'all') + part('Bought', V.projects.filter(function (x) { return x.buy && x.done; }), 'all');
    else if (k === 'now') tmp.innerHTML = projNow().map(row('all')).join('');
    else if (k === 'who') tmp.innerHTML = V.projects.filter(function (x) { return x.who === v && !x.buy; }).map(row('all')).join('');
    else { L = V.projects.filter(function (x) { return x.project === v; }); buy = L.filter(function (x) { return x.buy; }); tmp.innerHTML = (L.length > buy.length ? L.filter(function (x) { return !x.buy; }).map(row('one')).join('') : '') + part('To buy', buy, 'one'); }
    if (!tmp.innerHTML) tmp.innerHTML = '<div class="empty">Nothing here yet.</div>';
    morphKids(box, tmp);
  }

  /* Security: anyone new or guessing, then what is waiting for an update. "Cannot check" is said plainly, never shown as fine. */
  function safeBad() { return V.safe.new.length || V.safe.pw.recent; }
  function safeSay() {
    var F = V.safe, a = []; if (F.pw.recent) a.push('Wrong password tried'); if (F.new.length) a.push(F.new.length + ' new on the Wi-Fi'); if (F.waiting) a.push(F.waiting + (F.waiting === 1 ? ' update waiting' : ' updates waiting'));
    return a.length ? a.join(', ') : 'All clear';
  }
  function pgSafe() {
    var F = V.safe, W = { ok: 'Up to date', auto: 'Updates itself', none: 'Cannot tell', gone: 'Offline' };
    var line = function (c, t, v, x) { return '<div class="sf-r ' + c + '"><i class="sf-d"></i><b>' + t + '</b><span>' + v + '</span>' + (x || '') + '</div>'; };
    return pageTop('safe', 'Security', esc(safeSay()), skyBg(true)) + '<div class="dh sf"><section class="card"><h2 class="lbl">Getting in</h2>' +
      line(!F.pw.watch ? 'none' : F.pw.recent ? 'bad' : 'ok', 'Wrong passwords', !F.pw.watch ? 'Not watching' : F.pw.last ? 'Last on ' + new Date(F.pw.last).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) + ' at ' + tHM(F.pw.last) : 'None') +
      (F.new.length ? F.new.slice(0, 4).map(function (n) { return line('bad', esc(n.name), 'Joined ' + dayName(new Date(n.at * 1000).toISOString()).replace(/^(Today|Yesterday)/, function (d) { return d.toLowerCase(); }) + ' ' + tHM(n.at * 1000) + (n.guest ? ', probably a phone' : ''), '<button class="btn" data-act="known" data-id="' + esc(n.id) + '">I know it</button>'); }).join('') + (F.new.length > 4 ? line('bad', (F.new.length - 4) + ' more', 'new on the Wi-Fi') : '') : line('ok', 'New on the Wi-Fi', 'Nobody new')) +
      (F.ads != null ? line('ok', 'Adverts and trackers', F.ads + '% of requests blocked') : '') + '</section>' +
      F.groups.map(function (g) { return '<section class="card"><h2 class="lbl">' + esc(g.name) + '</h2>' + g.rows.map(function (x) {
        return line(x.state, esc(x.name) + (x.n > 1 ? ' <small>' + x.n + '</small>' : ''), x.state === 'new' ? 'Update waiting: ' + esc(x.behind.join(', ')) : (x.state === 'ok' && /^Autodarts/.test(x.note) ? 'Autodarts is up to date' : W[x.state]) + (x.state === 'none' && x.note ? '. ' + esc(x.note) : ''), '<em>' + esc([x.ver, x.state === 'none' ? '' : x.note].filter(Boolean).join(' \u00b7 ')) + '</em>'); }).join('') + '</section>'; }).join('') + '</div>';
  }

  function pgSystem() {
    var html = pageTop('sys', V.ok ? 'Everything is connected' : '<em>Not connected</em>', 'Settings for this dashboard', skyBg(true)) + '<section class="card"><div class="room-h"><span class="dot' + (V.ok ? '' : ' bad') + '"></span><h2>' + (V.ok ? 'Connected to Home Assistant' : 'Not connected') + '</h2></div><div class="small" style="margin-top:6px">' + esc(V.error || 'Updated ' + new Date(V.updated * 1000).toLocaleTimeString('en-GB')) + '</div>' +
      '<div style="display:flex;gap:10px;margin-top:12px;flex-wrap:wrap"><a class="btn" href="/setup" style="display:inline-flex;align-items:center;text-decoration:none;color:var(--ink)">Change token</a><button class="btn" data-act="update">Check for app update</button>' + (findWindows().length ? '<button class="btn" data-act="windows">House windows and rooms</button>' : '') + '</div></section>';
    html += '<section class="card"><h2 class="lbl">Overnight clock</h2><div class="light" style="grid-template-columns:1fr auto"><span class="nm">Dim the wall screen to a clock at night</span>' +
      '<button class="sw blue' + (NIGHT.on ? ' on' : '') + '" data-act="night_on" aria-label="Overnight clock" aria-pressed="' + !!NIGHT.on + '"></button></div>' +
      '<div class="nt"><label>From <input type="time" data-act="night_from" value="' + esc(NIGHT.from) + '"></label><label>To <input type="time" data-act="night_to" value="' + esc(NIGHT.to) + '"></label><button class="btn" data-act="night_show">Show it now</button></div><div class="nt"><label>Usual use at night <input type="number" inputmode="numeric" min="0" max="5000" step="10" style="width:92px" data-act="night_usual" value="' + (NIGHT.usual == null ? 160 : NIGHT.usual) + '"> W</label><span class="small">The clock warns you well above this.' + (V.night_auto ? ' The last two weeks say ' + V.night_auto + ' W.' : '') + '</span></div>' +
      '<div class="small">Comes on after 2 minutes without a touch. Touch the screen to wake it. The doorbell wakes it too.</div><div class="small" id="nightwhy" style="margin-top:6px;color:var(--ink)">' + nightWhy() + '</div></section>';
    if (V.system.length) html += '<section class="card"><h2 class="lbl">Ad blocking (AdGuard)</h2>' + V.system.map(function (s) {
      return '<div class="light" style="grid-template-columns:1fr auto"><span class="nm">' + esc(s.name) + '</span><button class="sw blue' + (s.on ? ' on' : '') + '" data-act="toggle" data-e="' + s.entity + '" aria-label="' + esc(s.name) + '" aria-pressed="' + s.on + '"></button></div>'; }).join('') + '</section>';
    return html;
  }

  /* ---------------- weather: kinds, icons and animated skies ---------------- */
  function wxKind(st) {
    st = String(st || '');
    if (/lightning/.test(st)) return 'storm';
    if (/pouring/.test(st)) return 'pour';
    if (/snowy-rainy/.test(st)) return 'sleet';
    if (/snow|hail/.test(st)) return 'snow';
    if (/rain/.test(st)) return 'rain';
    if (/fog/.test(st)) return 'fog';
    if (/wind/.test(st)) return 'wind';
    if (/partly/.test(st)) return 'partly';
    if (/cloud/.test(st)) return 'cloud';
    if (/clear-night/.test(st)) return 'night';
    if (/sunny|clear/.test(st)) return 'sun';
    return 'cloud';
  }
  function isNight() { var w = V && V.weather; if (w && typeof w.sun_up === 'boolean') return !w.sun_up; var h = new Date().getHours(); return h < 7 || h >= 17; }
  // Every sky is dark enough for white text to read easily (checked at 4.5:1 or better), sun and snow included.
  var SKY = {
    sun: ['#1F3242', '#3F5666'], partly: ['#26343F', '#475763'], cloud: ['#2A3036', '#464D54'], fog: ['#33383C', '#50565A'],
    rain: ['#20272D', '#3B444B'], pour: ['#1B2126', '#333B41'], storm: ['#191B22', '#34343F'], snow: ['#353C44', '#535B64'],
    sleet: ['#2C343B', '#4A525A'], wind: ['#263540', '#465865'], night: ['#080C14', '#182130']
  };
  function skyCss(kind) {
    var ph = skyPhase(sunEl()), c = SKY[kind] || SKY.cloud, clear = /^(sun|night|partly|wind)$/.test(kind);
    if (ph === 'gold' && clear) c = ['#20283A', '#6B5349'];
    else if (ph === 'dusk') c = clear ? ['#141A2A', '#4A3A47'] : [shade(c[0], -.35), shade(c[1], -.4)];
    else if (ph === 'night') c = clear ? SKY.night : [shade(c[0], -.5), shade(c[1], -.55)];
    return 'linear-gradient(170deg,' + c[0] + ' 0%,' + c[1] + ' 100%)';
  }
  function shade(hex, f) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = n >> 8 & 255, b = n & 255;
    var m = function (v) { return Math.max(0, Math.min(255, Math.round(v * (1 + f)))); };
    return '#' + [m(r), m(g), m(b)].map(function (v) { return v.toString(16).padStart(2, '0'); }).join('');
  }
  /* Animated weather icons: Meteocons by Bas Milius (MIT), in static/wx. */
  var WXFILE = { sun: 'clear-day', night: 'clear-night', partly: 'partly-cloudy-day', cloud: 'overcast', fog: 'fog', rain: 'rain', pour: 'rain',
    storm: 'thunderstorms-rain', snow: 'snow', sleet: 'sleet', wind: 'wind' };
  function wxFile(st, night) {
    var k = wxKind(st);
    if (night && k === 'sun') return 'clear-night';
    if (night && k === 'partly') return 'partly-cloudy-night';
    if (/hail/.test(String(st))) return 'hail';
    return WXFILE[k] || 'not-available';
  }
  function wxIcon(st, size, night) { var z = size || 28; return '<img class="wxi" src="/static/wx/' + wxFile(st, night) + (z < 60 ? '-still' : '') + '.svg" width="' + z + '" height="' + z + '" alt="">'; }
  function wxImgNamed(n, size) { return '<img class="wxi" src="/static/wx/' + n + '-still.svg" width="' + size + '" height="' + size + '" alt="">'; }
  /* ---------------- cameras ---------------- */
  var camBad = {}, live = null, bellSeen = '';
  function camPic(c) {
    if (!c.pic) return '';
    // A recorded picture changes only with a new recording; other cameras are looked at again every 10 seconds.
    return '/media/api/camera_proxy/' + c.pic + '?k=' + (c.recorded || c.snap ? encodeURIComponent(c.key || '0') : Math.floor(Date.now() / 10000));
  }
  function ago(iso) {
    if (!iso) return ''; var m = Math.round((Date.now() - Date.parse(iso)) / 60000);
    return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : new Date(iso).toDateString() === new Date().toDateString() ? tHM(iso) : new Date(iso).toLocaleDateString('en-GB', { weekday: 'short' }) + ' ' + tHM(iso);
  }
  /* Some doorbells only send a still when asked. That wakes them and uses battery, so it is only ever done with the button. */
  var camAsk = {};
  function camFresh(id) {
    if (Date.now() - (camAsk[id] || 0) < 20000) return;
    camAsk[id] = Date.now(); draw(); setTimeout(function () { if (page === 'cameras') draw(); }, 20500);
    act({ action: 'cam_shot', id: id });
  }
  function vWhat(l) { return l[1] === 'ding' ? 'Someone rang' : 'Movement'; }
  /* The visit shown large at the top, unless a newer picture has been taken by hand. */
  function camTop(c) {
    var l = c.log.find(function (x) { return x[2]; }); return l && !(c.snap && Date.parse(c.snap) - Date.parse(l[0]) > 90000) ? l : null;
  }
  /* What stands for a camera right now, wherever it is shown. */
  function camHead(c) {
    var top = camTop(c), pic = top ? picSrc(c.id, top[2]) : camPic(c), bad = !pic || camBad[c.id] === pic, latest = [c.ding, c.motion].filter(Boolean).sort().pop(), asking = camAsk[c.id] > Date.parse(c.snap || 0) && Date.now() - camAsk[c.id] < 20000;
    return { top: top, pic: pic, bad: bad, clip: !!top && !bad && (c.clips || []).indexOf(top[2]) >= 0, title: top && !bad ? vWhat(top) : esc(c.name),
      sub: bad ? '' : asking ? 'Getting a new picture\u2026' : top ? ago(top[0]) : c.recorded ? 'Last recording' + (latest ? ' \u00b7 ' + ago(latest) : '') : c.snap ? 'Picture from ' + ago(c.snap) : 'Now' };
  }
  function camVisits(c, top) {
    var days = [], cap = WALL.matches ? 5 : 12, n = 0; if (!c.log.length && !c.pics) return '';
    c.log.forEach(function (l) {
      if (top && l[0] === top[0]) return;
      var d = dayName(l[0], true), D = days[days.length - 1]; if (!D || D.d !== d) days.push(D = { d: d, rows: [] });
      var R = D.rows[D.rows.length - 1];
      // Movements without a picture, one after another, are a single quiet line.
      if (!l[2] && l[1] !== 'ding' && R && R.none) { R.from = l[0]; R.none++; return; }
      if (n++ < cap) D.rows.push(l[2] || l[1] === 'ding' ? { l: l } : { none: 1, from: l[0], to: l[0] });
    });
    return '<div class="vs">' + (c.pics ? '<div class="floor-h"><h2>' + (top ? 'Earlier' : 'Visits') + '</h2><span class="small"></span><button class="btn" data-act="pics" data-cam="' + esc(c.id) + '">All pictures</button></div>' : '') + days.filter(function (D) { return D.rows.length; }).map(function (D) {
      return '<section class="vd"><h3>' + D.d + '</h3>' + D.rows.map(function (R) {
        if (R.none) return '<div class="vw none"><time>' + tHM(R.to) + '</time><span class="v-d"></span><span class="v-x"><b>' + (R.none > 1 ? R.none + ' movements' : 'Movement') + '</b><i>' + (R.none > 1 ? 'Since ' + tHM(R.from) + ', no pictures' : 'No picture') + '</i></span></div>';
        var l = R.l, clip = (c.clips || []).indexOf(l[2]) >= 0, t = l[2] ? 'button' : 'div';
        return '<' + t + ' class="vw' + (l[1] === 'ding' ? ' rang' : '') + '"' + (l[2] ? ' data-act="pics" data-cam="' + esc(c.id) + '" data-pic="' + esc(l[2]) + '"' : '') + '><time>' + tHM(l[0]) + '</time><span class="v-d"></span>' + (l[2] ? '<span class="v-p"><img src="' + picSrc(c.id, l[2]) + '" alt="" loading="lazy">' + (clip ? '<em>' + ic('play', 18) + '</em>' : '') + '</span>' : '') + '<span class="v-x"><b>' + vWhat(l) + '</b><i>' + (clip ? 'Video' : l[2] ? 'Picture' : 'No picture') + '</i></span></' + t + '>';
      }).join('') + '</section>'; }).join('') + '</div>';
  }
  function pgCameras() {
    var cs = V.cameras || [], one = cs.length === 1, html = one ? '<div class="cam-top">' + topBar() + '</div>' + notConnected() : pageTop('cams', cs.length + ' cameras', 'Live view stops by itself after 3 minutes', skyBg(true));
    html += '<div class="cams' + (cs.length > 2 ? ' many' : one ? ' solo' : '') + '">' + cs.map(function (c) {
      var H = camHead(c), top = H.top, pic = H.pic, bad = H.bad;
      return '<section class="card cam"><div class="cam-v" data-cam="' + esc(c.id) + '">' +
        (bad ? '<div class="cam-none">' + ic('cameras', 44) + '<b>' + (c.online ? 'No picture yet' : 'Offline') + '</b><span class="small">' + (!c.online ? 'Home Assistant cannot reach it at the moment.' : c.recorded ? 'Still pictures come from recordings, which need a Ring plan. Live view works without one.' : 'It will appear here when the camera sends one.') + '</span></div>'
          : '<img class="cam-pic" src="' + esc(pic) + '" alt="' + esc(c.name) + '">') +
        (H.clip ? '<button class="cam-play" data-act="pics" data-cam="' + esc(c.id) + '" data-pic="' + esc(top[2]) + '" aria-label="Play the video">' + ic('play', 34) + '</button>' : '') +
        '<div class="cam-bar"><div><b>' + H.title + '</b><span>' + H.sub + (c.battery != null ? (bad ? '' : ' \u00b7 ') + '<em' + (c.battery < 20 ? ' class="low"' : '') + '>battery ' + Math.round(c.battery) + '%</em>' : '') + '</span></div>' +
        (c.shot ? '<button class="ib cam-new" data-act="shot" data-cam="' + esc(c.id) + '" aria-label="Take a new picture">' + ic('again', 20) + '</button>' : '') + (c.live ? '<button class="btn pri" data-act="live" data-cam="' + esc(c.id) + '">' + ic('play', 18) + 'Watch live</button>' : '') + '</div></div>' +
        (cs.length < 3 ? camVisits(c, bad ? null : top) : '') + '</section>';
    }).join('') + '</div>';
    return html;
  }
  document.addEventListener('error', function (ev) {
    var i = ev.target; if (!i.classList || !i.classList.contains('cam-pic')) return;
    camBad[i.closest('[data-cam]').dataset.cam] = i.getAttribute('src'); draw();
  }, true);
  /* Saved pictures: every one by day, and one at a time with Keep and Save. */
  var pics = null;
  function picSrc(cam, id, clip) { return '/pics/' + encodeURIComponent(cam) + '/' + encodeURIComponent(id) + (clip ? '.mp4' : '.jpg'); }
  function picsClose() { var p = pics; pics = null; if (p) p.el.remove(); }
  function picsOpen(cam, id) {
    var c = (V.cameras || []).find(function (x) { return x.id === cam; }); if (!c) return;
    picsClose();
    var el = document.createElement('div'), me = pics = { el: el }, list = [], days = 7, at = id || '', kept = false; el.className = 'live pics';
    el.innerHTML = '<div class="live-in" role="dialog" aria-label="Saved pictures"></div>'; document.body.appendChild(el);
    var box = el.firstChild, btn = function (k, i, t, x) { return '<button class="' + (t ? 'btn' : 'ib') + (x || '') + '" data-p="' + k + '"' + (t ? '' : ' aria-label="' + (k === 'x' ? 'Close' : k === 'older' ? 'Older' : k === 'newer' ? 'Newer' : k) + '"') + '>' + ic(i, 20) + (t || '') + '</button>'; };
    function what(p) { return p.kind === 'ding' || p.rang ? 'Doorbell rang' : 'Movement'; }
    function show() {
      var n = list.findIndex(function (p) { return p.id === at; }), p = list[n];
      if (at && !p) at = '';
      if (p) {
        box.innerHTML = '<div class="live-h"><b>' + what(p) + '</b><span class="live-s">' + dayName(p.t) + ' ' + tHM(p.t) + '</span>' + btn('x', 'close') + '</div>' + (p.clip ? '<video class="pic-big" controls playsinline preload="metadata" poster="' + picSrc(cam, p.id) + '" src="' + picSrc(cam, p.id, true) + '"></video>' : '<img class="pic-big" src="' + picSrc(cam, p.id) + '" alt="' + what(p) + '">') +
          '<div class="pic-b">' + btn('all', 'cameras', 'All') + '<span class="pic-n"><button class="ib" data-p="older" aria-label="Older"' + (n >= list.length - 1 ? ' disabled' : '') + '>' + ic('prev', 18) + '</button><button class="ib" data-p="newer" aria-label="Newer"' + (n < 1 ? ' disabled' : '') + '>' + ic('next', 18) + '</button></span>' +
          btn('keep', 'keep', p.keep ? 'Kept' : 'Keep', p.keep ? ' pri' : '') + '<a class="btn" href="' + picSrc(cam, p.id, p.clip) + '?save" download>' + ic('save', 20) + 'Save</a></div>' +
          '<div class="pic-t">' + (p.keep ? 'Kept until you press Kept again.' : 'Deleted ' + days + ' days after it was taken, unless you keep it.') + '</div>';
        return;
      }
      var day = '', rows = list.filter(function (p) { return !kept || p.keep; }), any = list.some(function (p) { return p.keep; });
      box.innerHTML = '<div class="live-h"><b>' + esc(c.name) + '</b><span class="live-s">' + list.length + (list.length === 1 ? ' picture' : ' pictures') + '</span>' + (any || kept ? btn('kept', 'keep', 'Kept', kept ? ' pri' : '') : '') + btn('x', 'close') + '</div><div class="pic-g">' +
        (rows.length ? rows.map(function (p) {
          var d = new Date(p.t).toDateString(), h = d === day ? '' : '<h3>' + new Date(p.t).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) + '</h3>'; day = d;
          return h + '<button data-p="open" data-id="' + esc(p.id) + '" aria-label="' + what(p) + ' ' + tHM(p.t) + '"><img src="' + picSrc(cam, p.id) + '" alt="" loading="lazy"><span>' + (p.clip ? ic('play', 15) : '') + (p.kind === 'ding' || p.rang ? ic('bell', 15) : '') + tHM(p.t) + (p.keep ? ic('keep', 15) : '') + '</span></button>'; }).join('')
          : '<p class="small">' + (kept ? 'Nothing kept yet.' : 'No pictures yet.') + '</p>') + '</div>';
    }
    el.onclick = function (e) {
      if (e.target === el) return picsClose();
      var b = e.target.closest('[data-p]'); if (!b) return;
      var k = b.dataset.p, n = list.findIndex(function (p) { return p.id === at; }), p = list[n];
      if (k === 'x') return picsClose();
      if (k === 'open') at = b.dataset.id; else if (k === 'all') at = ''; else if (k === 'kept') kept = !kept;
      else if (k === 'older' && list[n + 1]) at = list[n + 1].id; else if (k === 'newer' && n > 0) at = list[n - 1].id;
      else if (k === 'keep' && p) { b.disabled = true; act({ action: 'pic_keep', id: cam, pic: p.id, keep: !p.keep }).then(function (ok) { if (ok) p.keep = !p.keep; if (pics === me) show(); }); return; }
      show();
    };
    box.innerHTML = '<div class="live-h"><b>' + esc(c.name) + '</b><span class="live-s">Loading\u2026</span>' + btn('x', 'close') + '</div>';
    fetch('/api/pics/' + encodeURIComponent(cam)).then(function (r) { if (!r.ok) throw new Error(); return r.json(); }).then(function (j) { if (pics !== me) return; list = j.pics; days = j.days; show(); })
      .catch(function () { if (pics === me) box.querySelector('.live-s').textContent = 'Could not load the pictures'; });
  }
  /* Live view: the browser and the camera talk directly; this server only passes the set-up messages. */
  function liveOpen(id) {
    var c = (V.cameras || []).find(function (x) { return x.id === id; }); if (!c || !c.live) return;
    liveClose();
    var el = document.createElement('div'); el.className = 'live'; el.innerHTML = '<div class="live-in"><div class="live-h"><b>' + esc(c.name) + '</b><span class="live-s">Connecting\u2026</span><button class="ib" data-snd aria-label="Sound">' + ic('mute', 20) + '</button><button class="ib" data-x aria-label="Close">' + ic('close', 22) + '</button></div><video autoplay playsinline muted></video></div>';
    document.body.appendChild(el);
    var me = live = { el: el, id: null, pc: null }, vid = el.querySelector('video'), say = function (t) { if (live === me) el.querySelector('.live-s').textContent = t; };
    el.onclick = function (e) {
      if (e.target === el || e.target.closest('[data-x]')) return liveClose();
      if (e.target.closest('[data-snd]')) { vid.muted = !vid.muted; el.querySelector('[data-snd]').innerHTML = ic(vid.muted ? 'mute' : 'volup', 20); }
    };
    var post = function (p, b) { return fetch('/api/live' + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b || {}) }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error); return j; }); }); };
    if (!window.RTCPeerConnection) return say('This screen cannot show live video');
    post('', { entity: c.live }).then(function (j) {
      if (live !== me) return fetch('/api/live/' + j.id + '/stop', { method: 'POST', body: '{}' });
      me.id = j.id; var pc = me.pc = new RTCPeerConnection((j.config || {}).configuration || {}), ms = new MediaStream(), early = [];
      if ((j.config || {}).dataChannel) pc.createDataChannel(j.config.dataChannel);
      pc.addTransceiver('audio', { direction: 'recvonly' }); pc.addTransceiver('video', { direction: 'recvonly' });
      pc.ontrack = function (e) { ms.addTrack(e.track); if (vid.srcObject !== ms) vid.srcObject = ms; };
      vid.onplaying = function () { say('Live'); el.classList.add('on'); };
      pc.onicecandidate = function (e) { if (e.candidate && e.candidate.candidate) post('/' + me.id + '/candidate', { candidate: e.candidate.toJSON() }).catch(function () {}); };
      pc.onconnectionstatechange = function () { if (pc.connectionState === 'failed') say('The picture could not get through. Close and try again.'); };
      var add = function (x) { pc.addIceCandidate(x).catch(function () {}); };
      pc.createOffer().then(function (o) { return pc.setLocalDescription(o).then(function () { return post('/' + me.id + '/offer', { sdp: o.sdp }); }); }).then(function () {
        var n = 0; (function next() {
          if (live !== me) return;
          fetch('/api/live/' + me.id + '?n=' + n).then(function (r) { if (!r.ok) throw new Error('ended'); return r.json(); }).then(function (r) {
            r.messages.forEach(function (m) {
              n++;
              if (m.type === 'answer') pc.setRemoteDescription({ type: 'answer', sdp: m.answer }).then(function () { early.forEach(add); early = null; });
              else if (m.type === 'candidate') { if (early) early.push(m.candidate); else add(m.candidate); }
              else if (m.type === 'error') { say(m.message || 'The live view ended'); me.over = true; vid.pause(); }
            });
            if (r.open && !me.over) next();
          }).catch(function () { say('The live view ended'); });
        })();
      }).catch(function (e) { say(e.message || 'Could not start'); });
    }).catch(function (e) { say(e.message || 'Could not start'); });
  }
  function liveClose() {
    var l = live; live = null; if (!l) return;
    if (l.pc) l.pc.close(); if (l.id) fetch('/api/live/' + l.id + '/stop', { method: 'POST', body: '{}', keepalive: true }).catch(function () {});
    l.el.remove();
  }
  /* Someone at the door: a banner on whichever page is showing, for a minute. */
  function bellBanner() {
    var c = (V.cameras || []).find(function (x) { var g = Date.now() - Date.parse(x.ding || 0); return x.ding && g > -15000 && g < 60000 && x.ding !== bellSeen; }), el = $('bell');
    if (!c) { if (el) el.remove(); return; }
    if (el && el.dataset.t === c.ding) return; if (el) el.remove();
    el = document.createElement('div'); el.id = 'bell'; el.dataset.t = c.ding;
    el.innerHTML = '<span class="bell-i">' + ic('bell', 30) + '</span><div><b>Someone is at the door</b><span>' + esc(c.name) + '</span></div>' + (c.live ? '<button class="btn pri" data-see>See who it is</button>' : '') + '<button class="ib" data-no aria-label="Close">' + ic('close', 20) + '</button>';
    el.onclick = function (e) { if (e.target.closest('[data-see]')) { bellSeen = c.ding; el.remove(); liveOpen(c.id); } else if (e.target.closest('[data-no]')) { bellSeen = c.ding; el.remove(); } };
    document.body.appendChild(el); setTimeout(function () { if (el.parentNode) el.remove(); }, 60000);
    touched = Date.now(); nightOff();
  }

  /* ---------------- overnight clock ----------------
     Only the wall screen dims by itself. It works from its own clock and remembers the hours, so it carries on without the server. */
  var NIGHT = { on: true, from: '22:00', to: '06:00', usual: 160 }, WALL = window.matchMedia('(orientation: portrait) and (min-width: 900px) and (max-aspect-ratio: 7/10)'), IDLE = 120000;
  var touched = 0, nightEl = null, nightShow = false, nightKey = '';
  try { NIGHT = JSON.parse(localStorage.getItem('night')) || NIGHT; } catch (e) { /* the usual hours will do */ }
  function nightSet(n) {
    if (!n || JSON.stringify(n) === JSON.stringify(NIGHT)) return;
    NIGHT = n; try { localStorage.setItem('night', JSON.stringify(n)); } catch (e) { /* asked for again on the next visit */ }
  }
  function nightHours(d) {
    var m = function (t) { var p = String(t).split(':'); return +p[0] * 60 + +p[1]; }, n = d.getHours() * 60 + d.getMinutes(), a = m(NIGHT.from), b = m(NIGHT.to);
    return a < b ? n >= a && n < b : a > b && (n >= a || n < b);
  }
  function nightLine() {
    if (!V || !V.ok) return '';
    var on = roomsLit(), out = [];
    if (V.weather && V.weather.temp != null) out.push(Math.round(V.weather.temp) + '° outside');
    if (on.length) out.push(on.length > 3 ? 'Lights on in ' + on.length + ' rooms' : 'Lights on: ' + on.join(', '));
    return out.join(' · ');
  }
  /* What the house is using, next to its usual quiet night, so something left on stands out before bed. */
  function nightPower() {
    var P = V && V.ok && livePower(); if (!P || P.home == null) return ['', false];
    var w = Math.round(P.home * 100) * 10, u = V.night_usual, high = !!u && w > u * 1.5 && w - u >= 100;
    return ['Using ' + (w >= 1000 ? (w / 1000).toFixed(1) + ' kW' : w + ' W') + (high ? ' \u00b7 usually about ' + u + ' W at night' : ''), high];
  }
  /* Any tall, upright screen bigger than a phone dims, whatever size its browser says it is. Neither side of a folding phone is this tall. */
  var TALL = window.matchMedia('(orientation: portrait) and (min-width: 600px) and (min-height: 1100px)');
  /* A chime when a big meal needs someone: a job is due, or something has finished cooking. It rings on whichever page is
     open, and again every two minutes (three times in all) until the job is ticked. Each screen has its own switch. */
  var AC = null, rung = {}, rungAt = Date.now();
  function chimeOn() { var c = null; try { c = localStorage.getItem('dinchime'); } catch (e) {} return c === null ? WALL.matches || TALL.matches : c === '1'; }
  function chimeWake() { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch (e) {} }
  function chime(done) {
    chimeWake(); if (!AC) return; var t = AC.currentTime + .05, notes = done ? [1047, 1319, 1568, 1047, 1319, 1568] : [784, 1047, 784, 1047];
    notes.forEach(function (f, i) {
      var o = AC.createOscillator(), g = AC.createGain(), at = t + i * .24; o.type = 'triangle'; o.frequency.value = f; o.connect(g); g.connect(AC.destination);
      g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(.7, at + .02); g.gain.exponentialRampToValueAtTime(.0001, at + .55); o.start(at); o.stop(at + .6);
    });
  }
  function chimeTick() {
    var D = V && V.dinner; if (!D || !D.steps || !D.near || !chimeOn()) return;
    var t = Date.now() / 1000, want = 0;
    D.steps.map(function (s) { return s.done ? null : s.start && s.mins && !s.off ? ['e' + s.id + Math.round(s.end), s.end, 2] : s.start ? null : ['d' + s.id, s.due, 1]; })
      .concat((D.timers || []).map(function (q) { return ['t' + q.id, q.end, 2]; })).forEach(function (q) {
        if (!q || q[1] > t) return;
        // Whatever was already waiting when this page opened stays quiet.
        var r = rung[q[0]] || (rung[q[0]] = { n: q[1] < rungAt / 1000 - 5 ? 3 : 0, at: 0 }); if (r.n >= 3 || t - r.at < 120) return;
        r.n++; r.at = t; want = Math.max(want, q[2]);
      });
    if (want) { window.__chimes = (window.__chimes || 0) + 1; chime(want === 2); }
  }
  document.addEventListener('pointerdown', chimeWake, true);
  setInterval(chimeTick, 1000);
  function nightWhy() {
    var size = window.innerWidth + ' \u00d7 ' + window.innerHeight, wait = Math.ceil((IDLE - (Date.now() - touched)) / 1000);
    if (!NIGHT.on) return 'Switched off.';
    if (!WALL.matches && !TALL.matches) return 'This screen (' + size + ') never dims. Only the wall screen does.';
    if (!nightHours(new Date())) return 'This screen (' + size + ') dims from ' + NIGHT.from + '.';
    return live ? 'Waiting for the live camera to close.' : 'This screen (' + size + ') dims in ' + Math.max(0, wait) + ' seconds if nobody touches it.';
  }
  function nightTick() {
    var why = $('nightwhy'), w = why && nightWhy(); if (why && why.textContent !== w) why.textContent = w;
    var want = nightShow || NIGHT.on && (WALL.matches || TALL.matches) && !live && !brewing() && Date.now() - touched > IDLE && nightHours(new Date());
    if (!want) { nightOff(); return; }
    if (!nightEl) {
      var el = nightEl = document.createElement('div'); el.id = 'night'; nightKey = '';
      el.innerHTML = '<div><b></b><span></span><i></i><i></i></div>';
      // The touch that wakes the screen only wakes it: nothing underneath is pressed.
      el.addEventListener('click', function (ev) { ev.stopPropagation(); touched = Date.now(); nightShow = false; nightOff(); });
      document.body.appendChild(el); el.offsetWidth; el.classList.add('on');
      setTimeout(function () { if (nightEl === el) { var a = $('ask'); if (a) a.remove(); if (page === 'house3d') { page = 'home'; history.replaceState(null, '', '#home'); draw(); } document.body.classList.add('asleep'); } }, 2100);
    }
    var t = clockText(), l = nightLine(), pw = nightPower(), k = t + l + pw[0]; if (k === nightKey) return; nightKey = k;
    var box = nightEl.firstChild, m = Math.floor(Date.now() / 60000);
    box.children[0].textContent = t; box.children[1].textContent = dateText(true); box.children[2].textContent = l; box.children[3].textContent = pw[0]; box.children[3].className = pw[1] ? 'hi' : '';
    // Moves a little each minute, so the screen never holds one picture all night.
    box.style.transform = 'translate(' + (Math.sin(m / 9) * 5).toFixed(2) + 'vw,' + (Math.cos(m / 13) * 9).toFixed(2) + 'vh)';
  }
  function nightOff() {
    var el = nightEl; if (!el) return; nightEl = null; nightShow = false;
    document.body.classList.remove('asleep'); el.classList.remove('on'); el.classList.add('off'); setTimeout(function () { el.remove(); }, 450);
    draw();
  }
  function nightSave(p) {
    var n = { on: NIGHT.on, from: NIGHT.from, to: NIGHT.to, usual: NIGHT.usual == null ? 160 : NIGHT.usual }; Object.keys(p).forEach(function (k) { n[k] = p[k]; });
    if (!n.from || !n.to) return;
    nightSet(n); if (V) V.night = n; draw();
    fetch('/api/night', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(n) }).then(function (r) { if (!r.ok) throw 0; toast('Saved'); }).catch(function () { toast('That did not save. Please try again.'); });
  }
  document.addEventListener('pointerdown', function () { if (!nightEl) touched = Date.now(); }, true);
  // A touch inside the timetable. The page can also lose focus on its own, which is nobody touching it.
  window.addEventListener('blur', function () { setTimeout(function () { var a = document.activeElement; if (!nightEl && a && a.tagName === 'IFRAME') touched = Date.now(); }, 0); });

  // The coffee guide is our own copy, so it can say when it is touched.
  window.addEventListener('message', function (e) { if (e.origin === location.origin && e.data === 'coffee-touch' && !nightEl) touched = Date.now(); });
  function pgTimetable() {
    // The visual timetable app (its own container), shown full size inside the dashboard.
    return '<iframe class="tt-frame" src="' + esc(V.timetable) + '" title="Visual timetable"></iframe>';
  }
  function pgCoffee() {
    // The Luxe coffee guide (coffee/README.md), in a frame. Shots and settings stay on this screen; the stars are shared.
    return '<iframe class="tt-frame dark" src="' + esc(V.coffee) + '" title="Coffee guide" allow="microphone; screen-wake-lock; autoplay; camera"></iframe>';
  }
  function pgHouse3d() {
    // The house in 3D (home3d.html), in a frame, so leaving the page also puts the drawing away.
    return '<iframe class="tt-frame dark" src="/home3d?tablet" title="The house in 3D"></iframe>';
  }
  /* Someone making a coffee is given half an hour before the screen dims or reloads. */
  function brewing() { return page === 'coffee' && Date.now() - touched < 1800000; }
  var PAGES = { house3d: pgHouse3d, coffee: pgCoffee, dinner: pgDinner, cameras: pgCameras, timetable: pgTimetable, home: pgHome, devices: pgDevices, media: pgMedia, gaming: pgGaming, calendar: pgCalendar, energy: pgEnergy, weather: pgWeather, health: pgHealth, projects: pgProjects, safe: pgSafe, system: pgSystem };

  /* ---------------- drawing and data ---------------- */
  function clockText() { return new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); }
  function dateText(long) { return new Date().toLocaleDateString('en-GB', long ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' }); }
  function draw() {
    if (!V) return;
    if (OLD_PAGES[page]) page = OLD_PAGES[page];
    if (page === 'dinner' && !V.dinner) page = 'home';
    if (page === 'coffee' && !V.coffee) page = 'home';
    if (page === 'house3d' && !V.home3d) page = 'home';
    if (page === 'health' && !V.health) page = 'home';
    if (page === 'projects' && !V.projects) page = 'home';
    if (page === 'safe' && !V.safe) page = 'home';
    if (!PAGES[page] || (page === 'weather' && !V.weather) || (page === 'cameras' && !(V.cameras || []).length)) page = 'home';
    if (document.body.classList.contains('asleep')) { bellBanner(); return; }
    drawNav(); bellBanner();
    var tmp = document.createElement('div');
    try { tmp.innerHTML = PAGES[page](); }
    catch (err) {
      if (window.console) console.error(err);
      tmp.innerHTML = header(page.charAt(0).toUpperCase() + page.slice(1), '') + '<div class="note">This page hit a snag and will try again by itself. The other pages still work.<br><span class="small">' + esc(err.message) + '</span></div>';
    }
    var main = $('main');
    if (main.dataset.page !== page) { main.innerHTML = ''; main.dataset.page = page; }
    if (page === 'timetable' || page === 'coffee' || page === 'house3d') delete main.dataset.full; else main.dataset.full = '1';
    morphKids(main, tmp); shopFill(); projFill();
  }
  /* Update the page in place: unchanged pictures, sliders and animations are left alone. */
  function morphKids(a, b) {
    var ak = a.childNodes, bk = b.childNodes, i;
    for (i = 0; i < bk.length; i++) {
      if (i >= ak.length) a.appendChild(bk[i].cloneNode(true));
      else morph(ak[i], bk[i]);
    }
    while (ak.length > bk.length) a.removeChild(a.lastChild);
  }
  function morph(a, b) {
    if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) { a.parentNode.replaceChild(b.cloneNode(true), a); return; }
    if (a.nodeType === 3 || a.nodeType === 8) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
    if (a.nodeType !== 1) return;
    var busy = a === document.activeElement && a.tagName === 'INPUT';
    var i, at;
    for (i = a.attributes.length - 1; i >= 0; i--) { at = a.attributes[i].name; if (!b.hasAttribute(at)) a.removeAttribute(at); }
    for (i = 0; i < b.attributes.length; i++) {
      at = b.attributes[i];
      if (a.getAttribute(at.name) !== at.value && !(busy && (at.name === 'value' || at.name === 'style'))) a.setAttribute(at.name, at.value);
    }
    if (a.tagName === 'INPUT' && !busy && a.value !== b.getAttribute('value') && b.hasAttribute('value')) a.value = b.getAttribute('value');
    if (a.tagName === 'SELECT') { var bs = b.querySelector('option[selected]'); if (bs && a.value !== bs.textContent) a.value = bs.textContent; }
    if (a.tagName === 'CANVAS') return;
    morphKids(a, b);
  }
  function tick() { $('time').textContent = clockText(); $('date').textContent = dateText(); document.querySelectorAll('.ptop .num, .hh-clk').forEach(function (p) { p.textContent = clockText(); }); }
  /* The server holds each request until something changes, so updates show at once and an idle screen does nothing. */
  var ver = '', fails = 0, inFlight = null, paintT = 0;
  function paint() {
    clearTimeout(paintT); var d = busyUntil - Date.now();
    if (d > 0) paintT = setTimeout(paint, d + 20); else draw();
  }
  function load() {
    if (inFlight || document.hidden) return;
    var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, 40000), wait = 0; inFlight = ctl;
    fetch('/api/view' + (ver ? '?v=' + ver : ''), { cache: 'no-store', signal: ctl.signal }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (j) {
      if (V && V.lost) { V.lost = false; ver = ''; }
      if (j.same) { if (V) V.updated = j.updated; if (page === 'system') paint(); }
      else { V = j; ver = j.v || ''; nightSet(j.night); paint(); }
      fails = 0;
    }).catch(function () {
      wait = Math.min(10000, 1000 * ++fails);
      if (V && fails === 3) { V.ok = false; V.lost = true; V.error = 'The dashboard server is not answering. Trying again\u2026'; ver = ''; draw(); }
    }).then(function () { clearTimeout(t); inFlight = null; setTimeout(load, ver ? wait : Math.max(wait, 2000)); });
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { liveClose(); if (inFlight) inFlight.abort(); } else { fails = 0; setTimeout(load, 50); }
  });
  /* The wall screen is behind the extender, where the router cannot see its speed. It times a download from the dashboard instead:
     a small one to get going, then 8 MB. Every half hour, and on opening Device Health if the last is over five minutes old. */
  var spedAt = 0;
  function speedLook(gap) {
    if (!(WALL.matches || TALL.matches) || document.hidden || Date.now() - spedAt < gap) return;
    spedAt = Date.now(); var t0, get = function (n) { return fetch('/api/speed/' + n, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw 0; return r.arrayBuffer(); }); };
    get(1).then(function () { t0 = performance.now(); return get(8); }).then(function (b) {
      var mbps = b.byteLength * 8 / 1e6 / Math.max(.001, (performance.now() - t0) / 1000);
      return fetch('/api/speed', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mbps: Math.round(mbps * 10) / 10 }) });
    }).catch(function () {});
  }
  setTimeout(function () { speedLook(0); }, 8000); setInterval(function () { speedLook(page === 'health' ? 300000 : 1800000); }, 15000);
  function toast(t) { var el = $('toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(function () { el.classList.remove('show'); }, 2400); }
  function act(body) {
    busyUntil = Date.now() + 900;
    return fetch('/api/do', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'That did not work'); return true; }); })
      .catch(function (e) { toast(e.message); busyUntil = 0; draw(); return false; });
  }

  document.addEventListener('click', function (ev) {
    var sel = ev.target.closest('[data-sel]');
    if (sel && !ev.target.closest('[data-act]')) { mediaSel = sel.dataset.sel; if (!sel.dataset.go) { $('main').scrollTop = 0; draw(); return; } }
    var g = ev.target.closest('[data-go]');
    if (g && !ev.target.closest('[data-act]')) { goPage(g.dataset.go); $('main').scrollTop = 0; draw(); $('main').focus(); return; }
    var b = ev.target.closest('[data-act]'); if (!b || b.tagName === 'INPUT' || b.tagName === 'SELECT') return;
    var a = b.dataset.act, e = b.dataset.e;
    if (a === 'toggle') { var nowOn = b.classList.toggle('on'), ls = b.querySelector('.ls'); if (ls) ls.textContent = nowOn ? 'On' : 'Off'; act({ entity: e, action: 'toggle' }); }
    else if (a === 'room') { b.classList.toggle('on'); act({ action: 'room', on: b.dataset.on === '1', entities: b.dataset.ents.split(',') }); }
    else if (a === 'all_off') { act({ action: 'all_lights_off' }); toast('Turning every light off'); }
    else if (a === 'scene') { act({ entity: e, action: 'on' }); toast(b.textContent + ' on'); }
    else if (a === 'more') moreOpen();
    else if (a === 'target') { act({ entity: e, action: 'target', value: +b.dataset.v }); toast('Set to ' + b.dataset.v + '\u00b0'); }
    else if (a === 'day') { var dd = $('d-' + b.dataset.d); if (dd) { dd.scrollIntoView({ behavior: 'smooth', block: 'start' }); dd.classList.add('hit'); setTimeout(function () { dd.classList.remove('hit'); }, 1400); } }
    else if (a === 'live') liveOpen(b.dataset.cam);
    else if (a === 'shot') camFresh(b.dataset.cam);
    else if (a === 'pics') picsOpen(b.dataset.cam, b.dataset.pic);
    else if (a === 'shop_open') shopOpen();
    else if (a === 'shop_tick') { var dn = b.classList.toggle('done'); b.setAttribute('aria-checked', dn); act({ action: 'shop_tick', uid: b.dataset.u, done: dn }); }
    else if (a === 'proj_open') projOpen(b.dataset.k, b.dataset.v);
    else if (a === 'proj_tick') { var pn = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', pn); b.closest('.pj-i').classList.toggle('done', pn); act({ action: 'proj_tick', uid: b.dataset.u, done: pn }); }
    else if (a === 'windows') winSetup();
    else if (a === 'en_span' || a === 'en_fuel') { enSet[a.slice(3)] = b.dataset.v; enPick = null; try { localStorage.setItem('energyspan', JSON.stringify(enSet)); } catch (x) {} draw(); }
    else if (a === 'en_pick') { enPick = enPick === b.dataset.v ? null : b.dataset.v; draw(); }
    else if (a === 'night_on') nightSave({ on: !NIGHT.on });
    else if (a === 'night_show') { nightShow = true; nightTick(); }
    else if (a === 'echo_ask') echoAsk();
    else if (a === 'airer') airerAsk(b.dataset.e);
    else if (a === 'wash') washAsk();
    else if (a === 'machine') machineTap(b.dataset.e);
    else if (a === 'din') { var dd = b.dataset, dm = dd.m === undefined ? {} : { mins: +dd.m }; if (dd.sure && !confirm(dd.sure)) return; act(Object.assign({ action: 'dinner_' + dd.do, id: dd.id || '', label: dd.label || '', on: dd.on === '1' }, dm)); }
    else if (a === 'din_all') { dinAll[b.dataset.id] = !dinAll[b.dataset.id]; draw(); }
    else if (a === 'din_chime') { var co = !chimeOn(); try { localStorage.setItem('dinchime', co ? '1' : '0'); } catch (e) {} if (co) chime(false); draw(); }
    else if (a === 'din_fold') { dinFlip(b.dataset.key, b.dataset.on === '1'); draw(); }
    else if (a === 'echo_sel') { echoSel = b.dataset.dev; draw(); }
    else if (a === 'alexa') { act({ action: 'alexa', device: b.dataset.dev, command: b.dataset.cmd }); toast(b.classList.contains('appt') ? 'Asking Alexa: ' + b.textContent : b.classList.contains('mu-s') ? 'Asking Alexa: ' + b.querySelector('b').textContent.replace(/\s*[([].*$/, '') : 'Sent'); }
    else if (a === 'm_launch') { act({ entity: e, action: 'launch', value: b.dataset.app }); toast('Opening ' + b.textContent.replace('On now', '')); }
    else if (a === 'm_source') { act({ entity: e, action: 'source', value: b.dataset.src }); toast(b.dataset.src); }
    else if (a.indexOf('m_') === 0) { act({ entity: e, action: a.slice(2), value: b.dataset.v === '1' }); }
    else if (a === 'known') { fetch('/api/known', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: b.dataset.id }) }).then(function (r) { if (!r.ok) throw 0; toast('Remembered'); load(); }).catch(function () { toast('That did not save'); }); }
    else if (a === 'update') { fetch('/api/admin/update', { method: 'POST', body: '{}' }).then(function () { toast('Checking for an update. The page reloads if there is one.'); setTimeout(function () { location.reload(); }, 20000); }); }
  });
  /* Slide across a bulb to dim it. A tap still switches it. */
  var drag = null, slid = 0;
  document.addEventListener('pointerdown', function (ev) {
    var b = ev.target.closest('[data-dim]'); if (!b || b.disabled) return;
    drag = { b: b, x: ev.clientX, y: ev.clientY, from: +b.dataset.dim, w: b.getBoundingClientRect().width, on: false, v: null };
  });
  document.addEventListener('pointermove', function (ev) {
    if (!drag) return;
    var dx = ev.clientX - drag.x;
    if (!drag.on) { if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(ev.clientY - drag.y)) return; drag.on = true; drag.b.classList.add('sliding'); }
    drag.v = Math.max(1, Math.min(100, Math.round(drag.from + dx / drag.w * 100))); busyUntil = Date.now() + 3000;
    drag.b.classList.add('on'); drag.b.style.setProperty('--b', drag.v + '%'); drag.b.querySelector('.ls').textContent = drag.v + '%';
  });
  function dragEnd(ev) {
    var d = drag; drag = null; if (!d || !d.on) return;
    d.b.classList.remove('sliding'); slid = Date.now();
    if (ev.type === 'pointercancel') { busyUntil = 0; draw(); return; }
    if (d.b.dataset.dents) act({ action: 'room_brightness', entities: d.b.dataset.dents.split(','), value: d.v }); else act({ entity: d.b.dataset.e, action: 'brightness', value: d.v });
  }
  document.addEventListener('pointerup', dragEnd); document.addEventListener('pointercancel', dragEnd);
  document.addEventListener('click', function (ev) { if (Date.now() - slid < 350) { ev.stopPropagation(); ev.preventDefault(); } }, true);
  document.addEventListener('input', function (ev) { var t = ev.target; if (t.type === 'range') { t.style.setProperty('--p', t.value + '%'); busyUntil = Date.now() + 3000; if (t.dataset.act === 'volume' && t.nextElementSibling) t.nextElementSibling.textContent = t.value + '%'; } });
  document.addEventListener('click', function (ev) { var i = ev.target.closest && ev.target.closest('.bin.set input[type=date]'); if (i && i.showPicker) try { i.showPicker(); } catch (e) {} });
  document.addEventListener('change', function (ev) {
    var t = ev.target; if (!t.dataset || !t.dataset.act) return;
    if (t.dataset.act === 'brightness') act({ entity: t.dataset.e, action: 'brightness', value: +t.value });
    if (t.dataset.act === 'room_brightness') act({ action: 'room_brightness', entities: t.dataset.ents.split(','), value: +t.value });
    if (t.dataset.act === 'volume') act({ entity: t.dataset.e, action: 'volume', value: Math.round(+t.value * (+t.dataset.cap || 100) / 100) });
    if (t.dataset.act === 'bin_day') { var bd = { name: t.dataset.n, date: t.value }; fetch('/api/bin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(bd) }).then(function (r) { toast(r.ok ? bd.name + (bd.date ? ' set to ' + dayName(bd.date, true) : ' day cleared') : 'That did not save'); }).catch(function () { toast('That did not save'); }); return; }
    if (t.dataset.act === 'night_from') nightSave({ from: t.value });
    if (t.dataset.act === 'night_to') nightSave({ to: t.value });
    if (t.dataset.act === 'night_usual') { var nu = Math.round(+t.value); if (nu === 0 || nu >= 20 && nu <= 5000) nightSave({ usual: nu }); else toast('Please give a number of watts, or 0 to work it out'); }
    if (t.dataset.act === 'source') act({ entity: t.dataset.e, action: 'source', value: t.value });
  });
  window.addEventListener('hashchange', landed);

  tick(); setInterval(tick, 1000); nightTick(); setInterval(nightTick, 1000);
  load();
  // Countdowns, greetings and "now" markers move on with the clock.
  setInterval(dinTick, 1000); setInterval(waveTick, 1000);
  setInterval(function () { var m = new Date().getMinutes(); if (m !== lastMin) { lastMin = m; if (V) paint(); } }, 1000);
  setInterval(function () { if (V && page === 'cameras' && !live && !document.hidden && V.cameras.some(function (c) { return !c.recorded && !c.snap; })) paint(); }, 10000);
  /* Pick up a new version after the nightly update without anyone touching the screen. */
  /* A new version reloads the page within a minute. The version is noted as the page opens: noting it later could miss an update in between.
     It waits while someone is using the screen, so nothing is lost under their finger. */
  var build = null;
  function newer() {
    fetch('/api/version', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j.commit) return; if (!build) { build = j.commit; return; }
      if (j.commit !== build && Date.now() - touched > 20000 && !brewing() && !$('ask')) location.reload();
    }).catch(function () {});
  }
  newer(); setInterval(newer, 60000);
})();
