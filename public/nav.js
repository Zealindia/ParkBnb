/* Live map navigation.
   Customer ("drive" mode): GPS -> smooth animated marker -> route/ETA to the parking spot -> live location broadcast.
   Host ("watch" mode): follows the customer's broadcast on the same booking channel.
   Google Maps JS renders the map; routing/search go through the Netlify function; live positions use Supabase Realtime Broadcast. */
var N = null;                                     // active navigation state
var NAV_OFF_M = 40, NAV_OFF_FIXES = 3, NAV_COOLDOWN = 10000, NAV_REFRESH = 60000, NAV_SEND_MS = 4000;

/* ---------- geo helpers (pure) ---------- */
function dist2(a, b) { return hav(a.lat, a.lng, b.lat, b.lng); }
function lerpA(a, b, t) { return (a + (((b - a + 540) % 360) - 180) * t + 360) % 360; }
function decodePoly(str) {
  var out = [], i = 0, lat = 0, lng = 0, ax, sh, res, by, d;
  while (i < str.length) {
    for (ax = 0; ax < 2; ax++) {
      sh = 0; res = 0;
      do { by = str.charCodeAt(i++) - 63; res |= (by & 31) << sh; sh += 5; } while (by >= 32 && i <= str.length);
      d = res & 1 ? ~(res >> 1) : res >> 1;
      if (ax === 0) lat += d; else lng += d;
    }
    out.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return out;
}
function snapPoly(pt, path) {                     // distance to the route line + metres remaining along it
  if (!path || path.length < 2) return { distance: Infinity, remaining: 0 };
  var R = 6371000, rad = Math.PI / 180, k = Math.cos(pt.lat * rad);
  var X = function (p) { return (p.lng - pt.lng) * rad * R * k; }, Y = function (p) { return (p.lat - pt.lat) * rad * R; };
  var best = { distance: Infinity, index: 0, t: 0 }, i;
  for (i = 0; i < path.length - 1; i++) {
    var ax = X(path[i]), ay = Y(path[i]), bx = X(path[i + 1]), by = Y(path[i + 1]), dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    var t = l2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)), d = Math.hypot(ax + t * dx, ay + t * dy);
    if (d < best.distance) best = { distance: d, index: i, t: t };
  }
  var a = path[best.index], b = path[best.index + 1], p = { lat: a.lat + (b.lat - a.lat) * best.t, lng: a.lng + (b.lng - a.lng) * best.t };
  var rem = dist2(p, b); for (i = best.index + 1; i < path.length - 1; i++) rem += dist2(path[i], path[i + 1]);
  return { distance: best.distance, remaining: rem };
}
function fixOk(prev, nx) {                        // drop GPS jitter, teleports and poor accuracy
  if (!prev) return nx.accuracy == null || nx.accuracy <= 250;
  if (nx.accuracy != null && nx.accuracy > 60) return false;
  var d = dist2(prev, nx), dt = Math.max(.5, (nx.ts - prev.ts) / 1000);
  if (d > 50 && d / dt > 85) return false;
  if ((nx.speed || 0) <= .8 && d < Math.min(Math.max((nx.accuracy == null ? 10 : nx.accuracy) * .3, 2), 6)) return false;
  return true;
}
function Animator(onFrame) {                      // linear interpolation + shortest-arc rotation
  var cur = null, from, to, t0, dur = 1, raf = 0;
  function step(now) {
    var k = Math.min(1, (now - t0) / dur);
    cur = { lat: from.lat + (to.lat - from.lat) * k, lng: from.lng + (to.lng - from.lng) * k, heading: lerpA(from.heading || 0, to.heading == null ? from.heading || 0 : to.heading, k) };
    onFrame(cur); raf = k < 1 ? requestAnimationFrame(step) : 0;
  }
  return {
    moveTo: function (p, ms) {
      var tg = { lat: p.lat, lng: p.lng, heading: p.heading == null ? (cur ? cur.heading : 0) : p.heading };
      if (!cur) { cur = tg; onFrame(cur); return; }
      if (raf) cancelAnimationFrame(raf);
      from = { lat: cur.lat, lng: cur.lng, heading: cur.heading }; to = tg; t0 = performance.now(); dur = Math.max(300, Math.min(6000, ms || 1000)); raf = requestAnimationFrame(step);
    },
    get current() { return cur; }, stop: function () { if (raf) cancelAnimationFrame(raf); raf = 0; }
  };
}

/* ---------- services ---------- */
async function mapsPost(op, payload, signal) {
  var s = (await sb.auth.getSession()).data.session;
  if (!s) throw new Error('Please sign in again');
  var ctl = new AbortController(), timedOut = false, t = setTimeout(function () { timedOut = true; ctl.abort(); }, 12000);
  if (signal) signal.addEventListener('abort', function () { ctl.abort(); });
  try {
    var r = await fetch('/.netlify/functions/maps', { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.access_token }, body: JSON.stringify(Object.assign({ op: op }, payload)) });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok) throw Object.assign(new Error(j.error || 'Request failed (' + r.status + ')'), { status: r.status });
    return j;
  } catch (e) {
    if (e.name === 'AbortError') throw Object.assign(new Error(timedOut ? 'The map service is slow. Try again.' : 'cancelled'), { aborted: !timedOut });
    if (e instanceof TypeError) throw new Error('Network error. Check your connection.');
    throw e;
  } finally { clearTimeout(t); }
}
var _gm = null;
function loadMapsJs() {
  if (window.google && google.maps && google.maps.importLibrary) return Promise.resolve(google.maps);
  if (_gm) return _gm;
  _gm = new Promise(function (res, rej) {
    window.__gmReady = function () { res(google.maps); };
    var s = document.createElement('script');
    s.src = 'https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(CFG.GOOGLE_MAPS_BROWSER_KEY) + '&v=weekly&loading=async&callback=__gmReady';
    s.async = true; s.onerror = function () { _gm = null; rej(new Error('Could not load Google Maps. Check your internet and the API key.')); };
    document.head.appendChild(s);
  });
  return _gm;
}

/* ---------- open / close ---------- */
function NavOpen(bid) { navStart(bid, 'drive'); }
function NavTrack(bid) { navStart(bid, 'watch'); }
async function navStart(bid, mode) {
  var b = B.filter(function (x) { return x.bid === bid; })[0], p = b && P(b.pid);
  if (!p) { alert('Booking not found'); return; }
  if (p.lat == null || !CFG.GOOGLE_MAPS_BROWSER_KEY) { alert(p.lat == null ? 'The host has not pinned the exact location yet. Opening Google Maps with the address instead.' : 'Live map is not configured yet. Opening Google Maps instead.'); window.open(gm(b), '_blank', 'noopener'); return; }
  NavX(); DirX(); if (window.CamX) CamX();
  N = { mode: mode, b: b, p: p, dest: { lat: p.lat, lng: p.lng, name: p.nm }, theme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light', follow: true, route: null, pos: null, prev: null, remote: null,
        dev: 0, lastRoute: 0, step: 0, gps: mode === 'drive' ? 'prompt' : 'n/a', chOk: false, peer: false, pin: false, notice: '', pinAddr: '', poly: [], dm: null, first: true };
  var d = document.createElement('div'); d.id = 'nv'; d.className = 'nvw';
  d.innerHTML = '<div id="nvm" class="nvmap"></div><div class="nvload" id="nvld">Loading map…</div>' +
    '<div class="nvtop"><div class="nvbar"><button class="nvx" onclick="NavX()" aria-label="Close">✕</button>' +
    (mode === 'drive' ? '<div class="nvsearch"><input id="nvq" placeholder="Search another destination" autocomplete="off" oninput="navSearch(this.value)"><ul id="nvl"></ul></div>' : '<div class="nvtitle">Tracking ' + esc(b.vn || 'customer') + '</div>') + '</div><div class="nvpill ok" id="nvp"><i></i><span>Starting…</span></div></div>' +
    '<div class="nvfabs"><button onclick="navRecenter()" id="nvf1" aria-label="Recenter">🎯</button><button onclick="navFit()" aria-label="Fit route">🗺️</button>' +
    (mode === 'drive' ? '<button onclick="navPin()" id="nvf3" aria-label="Pick on map">📌</button>' : '') + '<button onclick="navTheme()" aria-label="Dark or light map">🌙</button></div>' +
    '<div class="nvcp" id="nvcp" hidden>📍</div><div class="nvsheet" id="nvs"></div><div class="nvtoast" id="nvt" hidden></div><div class="nvperm" id="nvpm" hidden></div>';
  document.body.appendChild(d);
  try { N.gmaps = await loadMapsJs(); } catch (e) { var ld = g('nvld'); if (ld) ld.textContent = e.message; return; }
  if (!N) return;
  await navBuildMap();
  if (mode === 'drive') navGps();
  navChannel();
  N.timer = setInterval(navTick, 1000);
  navSheet(); navStatus();
}
function NavX() {
  if (!N) return;
  clearInterval(N.timer); clearTimeout(N.pt); N.rc && N.rc.abort();
  if (N.wid != null && navigator.geolocation) navigator.geolocation.clearWatch(N.wid);
  if (N.ch) sb.removeChannel(N.ch);
  N.anim && N.anim.stop(); navClearOverlays();
  var v = g('nv'); if (v) v.remove(); N = null;
}
function navClearOverlays() {
  if (!N) return;
  N.poly.forEach(function (x) { x.setMap(null); }); N.poly = [];
  if (N.veh) { N.veh.anim.stop(); N.veh.marker.map = null; N.veh = null; }
  if (N.dm) { N.dm.map = null; N.dm = null; }
  if (N.idle) { N.idle.remove(); N.idle = null; }
}

/* ---------- map ---------- */
async function navBuildMap() {                    // re-created on theme change: Google reads colorScheme only at creation
  var gmx = N.gmaps; navClearOverlays();
  var m = await gmx.importLibrary('maps'), mk = await gmx.importLibrary('marker');
  if (!N) return;
  N.AME = mk.AdvancedMarkerElement; N.Polyline = m.Polyline;
  var c = N.pos || N.remote || N.dest || { lat: CFG.DEFAULT_LAT, lng: CFG.DEFAULT_LNG };
  N.map = new m.Map(g('nvm'), { center: { lat: c.lat, lng: c.lng }, zoom: 16, mapId: CFG.GOOGLE_MAP_ID || 'DEMO_MAP_ID', colorScheme: N.theme === 'dark' ? gmx.ColorScheme.DARK : gmx.ColorScheme.LIGHT,
    disableDefaultUI: true, gestureHandling: 'greedy', clickableIcons: false });
  N.map.addListener('dragstart', function () { N.follow = false; navFab(); });
  var ld = g('nvld'); if (ld) ld.hidden = true;
  var pe = document.createElement('div'); pe.className = 'destpin'; pe.textContent = '📍';
  N.dm = new N.AME({ map: N.map, position: N.dest, content: pe, zIndex: 5 });
  navVehicle(); navDrawRoute();
  var cur = N.mode === 'drive' ? N.pos : N.remote; if (cur) N.veh.anim.moveTo(cur, 0);
}
function navVehicle() {
  var wrap = document.createElement('div'), inner = document.createElement('div'), color = N.mode === 'drive' ? '#2563eb' : '#e04a26';
  wrap.style.transform = 'translateY(50%)'; inner.style.cssText = 'width:44px;height:44px;transition:transform .25s linear';
  inner.innerHTML = '<svg viewBox="0 0 40 40" width="44" height="44"><circle cx="20" cy="20" r="18" fill="' + color + '" opacity=".18"/><path d="M20 5 L30 31 L20 25 L10 31 Z" fill="' + color + '" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>';
  wrap.appendChild(inner);
  var marker = new N.AME({ map: N.map, content: wrap, zIndex: 10 }), turns = 0, last = null;
  var anim = Animator(function (p) {
    marker.position = { lat: p.lat, lng: p.lng };
    if (last != null) turns += ((p.heading - last + 540) % 360) - 180; else turns = p.heading;
    last = p.heading; inner.style.transform = 'rotate(' + turns + 'deg)';
    if (N && N.follow) N.map.setCenter({ lat: p.lat, lng: p.lng });
  });
  N.veh = { anim: anim, marker: marker };
}
function navDrawRoute() {
  if (!N || !N.route) return;
  N.poly.forEach(function (x) { x.setMap(null); });
  N.poly = [new N.Polyline({ map: N.map, path: N.route.path, strokeColor: '#fff', strokeOpacity: 1, strokeWeight: 9, zIndex: 1 }),
            new N.Polyline({ map: N.map, path: N.route.path, strokeColor: '#2563eb', strokeOpacity: .95, strokeWeight: 5, zIndex: 2 })];
}
function navFit() {
  if (!N || !N.route) return;
  var n = -90, s = 90, e = -180, w = 180; N.route.path.forEach(function (p) { n = Math.max(n, p.lat); s = Math.min(s, p.lat); e = Math.max(e, p.lng); w = Math.min(w, p.lng); });
  N.follow = false; navFab(); N.map.fitBounds({ north: n, south: s, east: e, west: w }, { top: 130, bottom: 300, left: 40, right: 40 });
}
function navRecenter() { var c = N.veh && N.veh.anim.current; if (c) { N.map.setCenter(c); N.map.setZoom(17); } N.follow = true; navFab(); }
function navFab() { var f = g('nvf1'); if (f) f.classList.toggle('on', !!(N && N.follow)); }
async function navTheme() { N.theme = N.theme === 'dark' ? 'light' : 'dark'; await navBuildMap(); }

/* ---------- GPS (customer) ---------- */
function navGps() {
  if (!navigator.geolocation) { N.gps = 'unsupported'; navPerm(); navStatus(); return; }
  N.wid = navigator.geolocation.watchPosition(function (pos) {
    var c = pos.coords, nx = { lat: c.latitude, lng: c.longitude, accuracy: c.accuracy, heading: isFinite(c.heading) && c.heading != null ? c.heading : null, speed: isFinite(c.speed) && c.speed != null ? c.speed : null, ts: pos.timestamp };
    if (!N || !fixOk(N.prev, nx)) return;
    if (nx.heading == null && N.prev && dist2(N.prev, nx) > 3) nx.heading = brg(N.prev.lat, N.prev.lng, nx.lat, nx.lng);
    if (nx.heading == null && N.prev) nx.heading = N.prev.heading;
    var gap = N.prev ? Math.min(6000, nx.ts - N.prev.ts) : 0; N.prev = nx; N.pos = nx; N.gps = 'granted'; navPerm();
    if (N.veh) N.veh.anim.moveTo(nx, gap || 1000);
    if (N.first && N.map) { N.first = false; N.map.setCenter(nx); }
    if (!N.route && !N.routing) navFetchRoute(); else navProgress();
    navStatus();
  }, function (err) {
    if (!N) return;
    N.gps = err.code === 1 ? 'denied' : err.code === 2 ? 'unavailable' : 'timeout'; N.gpsErr = err.message; navPerm(); navStatus();
  }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 });
}
function navPerm() {
  var el = g('nvpm'); if (!el) return;
  var bad = N && ['denied', 'unavailable', 'unsupported'].indexOf(N.gps) > -1 && !N.dismissed;
  el.hidden = !bad; if (!bad) return;
  el.innerHTML = '<div class="card"><b>' + (N.gps === 'denied' ? 'Location access is off' : 'We can’t read your GPS') + '</b><p>' + (N.gps === 'denied' ? 'Allow location for this site in your browser or phone settings so we can show you on the map and guide you to the spot.' : (N.gpsErr || 'Turn on GPS / location services and try again.')) + '</p><div class="row" style="gap:8px"><button class="btn" onclick="navRetryGps()">Try again</button><button class="btn g" onclick="N.dismissed=1;navPerm()">Browse map</button></div></div>';
}
function navRetryGps() { if (N.wid != null) navigator.geolocation.clearWatch(N.wid); N.gps = 'prompt'; N.gpsErr = ''; navPerm(); navGps(); navStatus(); }

/* ---------- realtime broadcast (Supabase) ---------- */
function navChannel() {
  var drive = N.mode === 'drive';
  N.ch = sb.channel('trip:' + N.b.bid, { config: { broadcast: { self: false }, presence: { key: SU.id } } });
  if (!drive) {
    N.ch.on('broadcast', { event: 'loc' }, function (m) { navRemote(m.payload); });
    N.ch.on('presence', { event: 'sync' }, function () { if (!N) return; N.peer = Object.keys(N.ch.presenceState()).length > 1; navStatus(); });
  }
  N.ch.subscribe(function (st) {
    if (!N) return;
    N.chOk = st === 'SUBSCRIBED'; N.chState = st;
    if (N.chOk) N.ch.track({ role: N.mode, t: Date.now() });
    navStatus();
  });
}
function navRemote(m) {
  if (!N || !m || typeof m.lat !== 'number' || typeof m.lng !== 'number') return;
  var gap = N.remote ? Math.min(6000, (m.ts || Date.now()) - (N.remote.ts || Date.now())) : 0;
  N.remote = m; N.remoteAt = Date.now();
  if (N.veh) N.veh.anim.moveTo(m, gap || 1500);
  if (N.first && N.map) { N.first = false; N.map.setCenter(m); }
  if (!N.route && !N.routing) navFetchRoute(); else navProgress();
  navStatus();
}
function navTick() {                              // 1 Hz housekeeping: publish GPS, refresh traffic ETA
  if (!N) return;
  var now = Date.now();
  if (N.mode === 'drive' && N.chOk && N.pos && now - (N.sentAt || 0) >= NAV_SEND_MS && N.pos.ts !== N.sentTs) {
    N.sentAt = now; N.sentTs = N.pos.ts;
    N.ch.send({ type: 'broadcast', event: 'loc', payload: { lat: N.pos.lat, lng: N.pos.lng, heading: N.pos.heading, speed: N.pos.speed, accuracy: N.pos.accuracy, ts: N.pos.ts } });
  }
  if (N.route && now - N.lastRoute > NAV_REFRESH) navFetchRoute();
  navStatus();
}

/* ---------- directions ---------- */
async function navFetchRoute() {
  var o = N.mode === 'drive' ? N.pos : N.remote;
  if (!o || !N.dest) return;
  if (N.rc) N.rc.abort(); N.rc = new AbortController(); N.routing = true; navSheet();
  try {
    var r = await mapsPost('route', { origin: { lat: o.lat, lng: o.lng }, destination: { lat: N.dest.lat, lng: N.dest.lng }, mode: N.b.vt === 'bike' ? 'TWO_WHEELER' : 'DRIVE' }, N.rc.signal);
    if (!N) return;
    N.route = Object.assign({}, r, { path: decodePoly(r.polyline) }); N.step = 0; N.err = null; N.lastRoute = Date.now(); N.dev = 0;
    navDrawRoute(); if (!N.fitted) { N.fitted = true; navFit(); }
  } catch (e) { if (N && !e.aborted) N.err = e.message; }
  finally { if (N) { N.routing = false; navSheet(); } }
}
function navProgress() {
  if (!N || !N.route) return;
  var o = N.mode === 'drive' ? N.pos : N.remote; if (!o) return;
  var sp = snapPoly(o, N.route.path); N.prog = sp;
  N.dev = sp.distance > NAV_OFF_M ? N.dev + 1 : 0;
  if (N.dev >= NAV_OFF_FIXES && Date.now() - N.lastRoute > NAV_COOLDOWN) { navToast('Off route. Recalculating…'); N.dev = 0; navFetchRoute(); }
  var st = N.route.steps[N.step];
  if (st && st.end && dist2(o, st.end) < 25 && N.step < N.route.steps.length - 1) N.step++;
  if (sp.remaining < 30 && !N.arrived) { N.arrived = true; navToast('You have arrived 🎉'); try { navigator.vibrate && navigator.vibrate([80, 60, 80]); } catch (e) {} }
  navSheet();
}
var NAVICON = { TURN_LEFT: '⬅️', TURN_RIGHT: '➡️', TURN_SLIGHT_LEFT: '↖️', TURN_SLIGHT_RIGHT: '↗️', UTURN_LEFT: '↩️', UTURN_RIGHT: '↪️', ROUNDABOUT_LEFT: '🔄', ROUNDABOUT_RIGHT: '🔄', MERGE: '🔀', STRAIGHT: '⬆️' };
function navFd(m) { return m < 1000 ? Math.max(10, Math.round(m / 10) * 10) + ' m' : (m / 1000).toFixed(m < 10000 ? 1 : 0) + ' km'; }
function navFm(s) { var m = Math.max(1, Math.round(s / 60)); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min'; }
function navSheet() {
  var el = g('nvs'); if (!el || !N) return;
  if (N.pin) { el.innerHTML = '<div class="grab"></div><small>Move the map to place the pin</small><b>' + esc(N.pinAddr || '…') + '</b><div class="row" style="gap:8px;margin-top:10px"><button class="btn g" onclick="navPin()">Cancel</button><button class="btn" onclick="navConfirmPin()">Set destination</button></div>'; return; }
  var r = N.route, rem = N.prog ? N.prog.remaining : null, eta = r && rem != null ? Math.round(r.durationSec * Math.min(1, rem / Math.max(1, r.distanceMeters))) : null;
  var delay = r ? Math.round(((r.durationSec || 0) - (r.staticDurationSec || r.durationSec || 0)) / 60) : 0, st = r && r.steps[N.step];
  var wait = N.mode === 'drive' ? (N.pos ? '' : 'Waiting for your location…') : (N.remote ? '' : 'Waiting for the customer to start navigating…');
  el.innerHTML = '<div class="grab"></div><div class="row"><div class="grow"><small>Destination</small><b>' + esc(N.dest.name || 'Dropped pin') + '</b></div>' + (N.mode === 'drive' ? '<a class="ghost" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' + N.dest.lat + ',' + N.dest.lng + '&travelmode=' + (N.b.vt === 'bike' ? 'two-wheeler' : 'driving') + '">Google Maps</a>' : '') + '</div>' +
    (wait ? '<p class="muted">' + wait + '</p>' : '') + (N.routing && !r ? '<p class="muted">Finding the best route…</p>' : '') + (N.err ? '<p class="err">' + esc(N.err) + ' <button class="link" onclick="navFetchRoute()">Retry</button></p>' : '') +
    (r ? '<div class="stats"><div><b>' + navFd(rem == null ? r.distanceMeters : rem) + '</b><small>left</small></div><div><b>' + navFm(eta == null ? r.durationSec : eta) + '</b><small>ETA ' + new Date(Date.now() + (eta == null ? r.durationSec : eta) * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + '</small></div><div><b class="' + (delay >= 2 ? 'warn' : '') + '">' + (delay >= 2 ? '+' + delay + ' min' : 'Clear') + '</b><small>traffic</small></div></div>' +
      (st ? '<div class="step"><span>' + (NAVICON[st.maneuver] || '⬆️') + '</span><div><b>' + esc(st.instruction || 'Continue') + '</b><small>' + navFd(st.distanceMeters) + '</small></div></div>' : '') : '') +
    (N.arrived && N.mode === 'drive' ? '<button class="btn" onclick="var b=N.b.bid;NavX();Dir(b)">Arrived · open 3D slot guide</button>' : '');
}
function navStatus() {
  var el = g('nvp'); if (!el || !N) return; var c = 'ok', t = 'Live • Updating';
  if (N.mode === 'drive') {
    if (N.gps === 'denied') { c = 'bad'; t = 'Location permission needed'; }
    else if (N.gps === 'unavailable' || N.gps === 'unsupported') { c = 'bad'; t = 'GPS unavailable'; }
    else if (!N.pos) { c = 'warn'; t = 'Searching for GPS…'; }
    else if (!N.chOk) { c = 'warn'; t = N.chState === 'CHANNEL_ERROR' || N.chState === 'TIMED_OUT' ? 'Offline • host not updated' : 'Connecting…'; }
  } else if (!N.chOk) { c = 'warn'; t = 'Connecting…'; }
  else if (!N.remote) { c = 'warn'; t = 'Waiting for customer'; }
  else if (Date.now() - N.remoteAt > 20000) { c = 'warn'; t = 'No signal • last known position'; }
  el.className = 'nvpill ' + c; el.lastChild.textContent = t;
}
function navToast(t) { var e = g('nvt'); if (!e) return; e.textContent = t; e.hidden = false; clearTimeout(N.tt); N.tt = setTimeout(function () { if (e) e.hidden = true; }, 3500); }

/* ---------- search + pin picker (customer) ---------- */
function navSearch(q) {
  clearTimeout(N.st); var ul = g('nvl');
  if (q.trim().length < 3) { ul.innerHTML = ''; return; }
  N.st = setTimeout(async function () {
    if (!N) return; N.sess = N.sess || (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2)).slice(0, 36);
    try {
      var c = N.pos || N.dest, r = await mapsPost('autocomplete', { input: q, sessionToken: N.sess, lat: c.lat, lng: c.lng });
      N.sug = r.suggestions || [];
      ul.innerHTML = N.sug.map(function (s, i) { return '<li onmousedown="navPick(' + i + ')" ontouchstart="navPick(' + i + ')"><b>' + esc(s.main || '') + '</b><small>' + esc(s.secondary || '') + '</small></li>'; }).join('');
    } catch (e) { if (!e.aborted) navToast(e.message); }
  }, 250);
}
async function navPick(i) {
  var s = N.sug[i]; if (!s) return; g('nvl').innerHTML = ''; g('nvq').value = s.main;
  try {
    var p = await mapsPost('details', { placeId: s.placeId, sessionToken: N.sess }); N.sess = null;
    navSetDest({ lat: p.lat, lng: p.lng, name: p.name || s.main });
  } catch (e) { navToast(e.message); }
}
function navSetDest(d) {
  N.dest = d; N.route = null; N.prog = null; N.arrived = false; N.fitted = false; N.step = 0;
  N.poly.forEach(function (x) { x.setMap(null); }); N.poly = [];
  if (N.dm) N.dm.position = d; N.map.panTo(d); navSheet(); navFetchRoute();
}
function navPin() {
  N.pin = !N.pin; g('nvcp').hidden = !N.pin; var f = g('nvf3'); if (f) f.classList.toggle('on', N.pin);
  if (N.idle) { N.idle.remove(); N.idle = null; }
  if (N.pin) {
    var run = function () {
      clearTimeout(N.pt);
      N.pt = setTimeout(async function () {
        var c = N.map.getCenter(); N.pinAddr = 'Finding address…'; navSheet();
        try { var r = await mapsPost('reverse', { lat: c.lat(), lng: c.lng() }); N.pinAddr = r.address || 'Unnamed road'; } catch (e) { N.pinAddr = 'Could not find the address'; }
        navSheet();
      }, 400);
    };
    N.idle = N.map.addListener('idle', run); run();
  }
  navSheet();
}
function navConfirmPin() { var c = N.map.getCenter(), a = N.pinAddr || ''; navPin(); navSetDest({ lat: c.lat(), lng: c.lng(), name: a && a.indexOf('Finding') !== 0 ? a.split(',')[0] : 'Dropped pin' }); }
