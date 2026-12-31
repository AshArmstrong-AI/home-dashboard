/* The house in 3D. Home 3D's own page is drawn here with a stand-in for Home Assistant: the plan, the states and every press go
   through this dashboard's server, so no screen has to sign in. It can look and switch, never change the plan. */
const say = document.getElementById('say');
const get = async (u) => { const r = await fetch(u, { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); return r.json(); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let panel, hass, ver = '', rev, tried = false, touched = 0;

function oops(t) {
  let el = document.getElementById('oops'); if (!el) { el = document.createElement('div'); el.id = 'oops'; document.body.append(el); }
  el.textContent = t; clearTimeout(oops.t); oops.t = setTimeout(() => el.remove(), 5000);
}
async function press(domain, service, data, target) {
  const r = await fetch('/api/home3d/do', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ domain, service, data, target }) }).catch(() => null);
  if (r && r.ok) return;
  const m = r && (await r.json().catch(() => ({}))).error || 'That did not work. Please try again.';
  oops(m); throw new Error(m);
}
function answer(plan, m) {
  switch (m.type) {
    case 'home_3d/building/get': return { ...structuredClone(plan), can_edit: false };
    case 'home_3d/version': return { version: plan.version, build: plan.build, protocol: plan.protocol };
    case 'home_3d/packs/list': return { packs: [] };
    case 'home_3d/packs/items': return { pack_id: m.pack_id, hash: '', release: 1, items: [] };
    case 'home_3d/languages/get': return { language: m.language, packs: [], hash: '', strings: {} };
    case 'home_3d/homes/list': return { homes: [{ id: plan.home_id, name: plan.home_name, revision: plan.revision, floors: plan.building.floors.length, rooms: 0, furniture: 0 }], active: plan.home_id };
    case 'home_3d/editors/get': return { users: [], custom: false };
    case 'home_3d/history/list': return { snapshots: [] };
    case 'home_3d/voice/settings': return { sentences: [] };
    case 'home_3d/building/save': throw new Error('The plan is changed in Home Assistant');
    default: return {};
  }
}
/* Keep every state that did not change the very same object: Home 3D only redraws what is new. */
function merge(old, now) {
  const out = {}; for (const k in now) out[k] = old && old[k] && JSON.stringify(old[k]) === JSON.stringify(now[k]) ? old[k] : now[k]; return out;
}
function registry(where) {
  return Object.fromEntries(Object.entries(where).map(([id, a]) => [id, { entity_id: id, area_id: a, device_id: null, platform: 'dashboard', name: null, labels: [] }]));
}
async function start() {
  const [plan, first] = await Promise.all([get('/api/home3d/plan'), get('/api/home3d/state')]);
  ver = first.v; rev = plan.revision;
  hass = {
    language: 'en-GB', selectedLanguage: null, locale: { language: 'en-GB', number_format: 'language', time_format: '24', date_format: 'language', first_weekday: 'monday', time_zone: 'local' },
    user: { id: 'dashboard', is_admin: false, is_owner: false, name: 'Dashboard' }, states: first.states, entities: registry(first.where), devices: {},
    areas: Object.fromEntries(Object.entries(plan.areas).map(([id, name]) => [id, { area_id: id, name, floor_id: null, icon: null, labels: [] }])), floors: {},
    config: { unit_system: { temperature: '°C', length: 'km' }, latitude: 52.6, longitude: 1.2, time_zone: 'Europe/London', country: 'GB', version: '2026.12.0', components: [] },
    themes: { darkMode: true, theme: 'default', themes: {} }, connected: true,
    connection: { subscribeMessage: async () => async () => undefined, subscribeEvents: async () => async () => undefined, addEventListener() {}, removeEventListener() {} },
    callWS: async (m) => answer(plan, m), callService: press, hassUrl: (p = '') => p, fetchWithAuth: (p, i) => fetch(p, i)
  };
  await import('/api/home_3d/files/home-3d.js'); await customElements.whenDefined('home-3d-panel');
  panel = document.createElement('home-3d-panel');
  Object.assign(panel, { panel: { config: {} }, hass, narrow: innerWidth < 870, route: { prefix: '/home3d', path: '' } });
  document.body.append(panel);
  // The whole house keeps its roof on, however near: each floor has a button of its own. The screen's own choice in Settings wins.
  let own = null; try { own = localStorage.getItem('home3d.roof'); } catch { /* no storage here */ }
  if (!own) panel._roofOpens = '1';
  say.remove(); follow();
}
async function follow() {
  for (;;) {
    if (document.hidden) { await wait(1000); continue; }
    try {
      const s = await get('/api/home3d/state?v=' + ver);
      if (s.same) continue;
      ver = s.v;
      // The plan was changed in Home Assistant: draw it afresh, but not under someone's finger.
      if (s.rev !== rev) { while (Date.now() - touched < 20000) await wait(2000); location.reload(); return; }
      hass = { ...hass, states: merge(hass.states, s.states), entities: Object.keys(s.where).length === Object.keys(hass.entities).length ? hass.entities : registry(s.where) };
      panel.hass = hass;
    } catch { await wait(4000); }
  }
}
addEventListener('resize', () => { if (panel) panel.narrow = innerWidth < 870; });
/* The dashboard cannot see touches in here, and dims the wall screen when nobody has touched it. */
addEventListener('pointerdown', () => { touched = Date.now(); if (parent !== window) parent.postMessage('coffee-touch', location.origin); }, true);
function go() {
  start().catch(async (e) => {
    console.error(e);
    if (!tried) { tried = true; await wait(2500); return go(); }
    say.innerHTML = 'The house could not be drawn just now.<button>Try again</button>'; say.lastChild.onclick = () => location.reload();
  });
}
go();
