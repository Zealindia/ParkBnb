/* ParkBnB data layer: Supabase Auth + Postgres + Storage + Realtime.
   Maps rows from the database into the in-memory shapes the UI renders (D listings, B bookings, AU users). */
var sb = null, CH = null, UIDS = {}, UIDN = 0, TPB = null, TVF = null, TL = TL || null;
var BUSY = false;

/* ---------- small helpers ---------- */
function lid(uuid) { return UIDS[uuid] || (UIDS[uuid] = ++UIDN); }            // numeric id for inline onclick handlers
function today() { return new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
var ERR = {
  slot_taken: 'Someone just booked that slot for those dates. Pick another slot or date.',
  not_authenticated: 'Please sign in first.', customers_only: 'Only customer accounts can book parking.',
  listing_not_found: 'This parking is no longer available.', listing_not_verified: 'This parking is waiting for NOC verification.',
  slot_not_found: 'That slot does not exist.', bad_plan: 'Choose hourly, daily or monthly.', bad_quantity: 'That quantity is not allowed for this plan.',
  bad_date: 'Choose a start date from today up to 90 days ahead.', bad_vehicle: 'Enter a valid vehicle number (6-12 letters/digits).',
  rate_missing: 'This parking has no rate for that plan.', not_allowed: 'You are not allowed to do that.', booking_not_found: 'Booking not found.',
  'Invalid login credentials': 'Wrong email or password.', 'User already registered': 'An account with this email already exists. Please sign in.',
  'Email not confirmed': 'Please confirm your email first (check your inbox).'
};
function msg(e) {
  var m = (e && (e.message || e.error_description)) || String(e || 'Something went wrong');
  for (var k in ERR) if (m.indexOf(k) > -1) return ERR[k];
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Network error. Check your internet connection and try again.';
  return m;
}
function Bz(on) { BUSY = on; document.body.classList.toggle('bz', on); }
async function run(fn) { Bz(true); try { return await fn(); } catch (e) { console.error(e); alert(msg(e)); } finally { Bz(false); } }
function pub(bucket, path) { return path ? sb.storage.from(bucket).getPublicUrl(path).data.publicUrl : ''; }
function img2blob(file, max, q) {
  return new Promise(function (res, rej) {
    var im = new Image(), u = URL.createObjectURL(file);
    im.onload = function () {
      var k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u);
      c.toBlob(function (b) { b ? res(b) : rej(new Error('Could not process the image')); }, 'image/jpeg', q);
    };
    im.onerror = function () { rej(new Error('That file is not a readable image')); };
    im.src = u;
  });
}

/* ---------- boot ---------- */
async function boot() {
  if (!window.CFG || !CFG.SUPABASE_URL || !CFG.SUPABASE_ANON_KEY) { document.getElementById('app').innerHTML = setupH(); return; }
  sb = supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
  try {
    var s = (await sb.auth.getSession()).data.session;
    if (s) await loadProfile();
    await loadAll();
  } catch (e) { console.error(e); }
  sb.auth.onAuthStateChange(function (ev) { if (ev === 'SIGNED_OUT' && SU) { SU = null; S.pg = 'home'; loadAll().then(R); } });
  subscribe();
  R();
  if (location.hash === '#admin' && !SU) Lg('a');
}
function setupH() {
  return '<div class="au"><img class="lg" src="assets/logo.webp" alt="ParkBnB"><h1>Almost there</h1><p>The app is not connected to Supabase yet.</p><div class="ac"><b>Set these in Netlify → Site settings → Environment variables, then redeploy:</b><p class="mu" style="margin:10px 0 0">SUPABASE_URL<br>SUPABASE_ANON_KEY<br>GOOGLE_MAPS_BROWSER_KEY<br>GOOGLE_MAPS_SERVER_KEY<br>GOOGLE_MAP_ID</p></div></div>';
}
async function loadProfile() {
  var u = (await sb.auth.getUser()).data.user;
  if (!u) { SU = null; return; }
  var p = (await sb.from('profiles').select('*').eq('id', u.id).single()).data;
  if (!p) { SU = null; return; }
  SU = { id: u.id, ph: u.id, phone: p.phone || '', email: u.email, name: p.name || u.email.split('@')[0], role: p.role === 'owner' ? 'o' : p.role === 'admin' ? 'a' : 'c' };
}

/* ---------- load everything the current user may see (RLS decides what that is) ---------- */
async function loadAll() {
  var admin = SU && SU.role === 'a';
  var q = await Promise.all([
    sb.from('listings').select('*').order('created_at', { ascending: false }),
    sb.from('slots').select('listing_id,idx,vehicle_type,photo_path').order('idx'),
    sb.from('slot_busy').select('booking_id,listing_id,slot_idx,start_date,end_date'),
    SU ? sb.from('bookings').select('*').eq('status', 'active').order('created_at', { ascending: false }) : Promise.resolve({ data: [] }),
    admin ? sb.from('profiles').select('id,name,phone,role') : Promise.resolve({ data: [] })
  ]);
  q.forEach(function (r) { if (r.error) throw r.error; });
  var L = q[0].data, SL = q[1].data, BZ = q[2].data, BK = q[3].data, PR = q[4].data, td = today();
  var slotsBy = {}, busyBy = {}, bookBy = {}, names = {};
  SL.forEach(function (s) { (slotsBy[s.listing_id] = slotsBy[s.listing_id] || []).push(s); });
  BZ.forEach(function (b) { if (b.start_date <= td && td <= b.end_date) busyBy[b.listing_id + ':' + b.slot_idx] = b; });
  BK.forEach(function (b) { bookBy[b.id] = b; });
  PR.forEach(function (p) { names[p.id] = p.name || p.phone || p.id.slice(0, 6); });

  // signed URLs for private NOC documents (owner of the listing and admins only)
  var nocPaths = L.filter(function (l) { return l.noc_path && (admin || (SU && l.owner_id === SU.id)); }).map(function (l) { return l.noc_path; });
  var signed = {};
  if (nocPaths.length) {
    var sg = await sb.storage.from('noc-docs').createSignedUrls(nocPaths, 3600);
    (sg.data || []).forEach(function (x) { if (x.signedUrl) signed[x.path] = x.signedUrl; });
  }
  V = {};
  D = L.map(function (l) {
    var rows = (slotsBy[l.id] || []).slice().sort(function (a, b) { return a.idx - b.idx; });
    var p = {
      id: lid(l.id), uid: l.id, nm: l.name, ar: l.area, addr: l.address, lat: l.lat, lng: l.lng, op: l.owner_id, on: names[l.owner_id] || '',
      r: l.rates, et: l.entry_time, gr: l.gate_rules, cc: l.cctv ? 1 : 0, sc: l.security,
      noc: l.noc_status === 'verified' ? 'ok' : 'none', nocst: l.noc_status, nocimg: signed[l.noc_path] || (l.noc_path ? 'pending' : ''),
      img: pub('listing-media', l.photo_path), vid: pub('listing-media', l.video_path), t: [], s: [], sp: {}
    };
    rows.forEach(function (s, i) {
      p.t.push(s.vehicle_type);
      if (s.photo_path) p.sp[i] = pub('listing-media', s.photo_path);
      var bz = busyBy[l.id + ':' + s.idx], bk = bz && bookBy[bz.booking_id];
      p.s.push(!bz ? null : bk ? { n: bk.customer_name, ph: bk.customer_phone || '', d: bk.start_date, vn: bk.vehicle_no, amt: Number(bk.amount), bid: bk.id, cp: bk.customer_id }
                               : { n: '', ph: '', d: '', bid: 'x' + bz.booking_id, cp: 'other' });
    });
    if (p.vid) V[p.id] = p.vid;
    return p;
  });
  var byUid = {}; D.forEach(function (p) { byUid[p.uid] = p; });
  B = BK.map(function (b) {
    var p = byUid[b.listing_id];
    return { bid: b.id, pid: p ? p.id : 0, i: b.slot_idx, nm: b.listing_name, ar: b.listing_area, pr: Number(b.amount), fee: Number(b.fee), d: b.start_date, vn: b.vehicle_no,
             vt: b.vehicle_type, pl: b.plan, q: b.qty, code: b.code, cp: b.customer_id, cn: (b.customer_name || '') + (b.customer_phone ? ' · ' + b.customer_phone : '') };
  });
  AU = PR.map(function (p) { return { role: p.role === 'owner' ? 'o' : p.role === 'admin' ? 'a' : 'c', name: p.name || '(no name)', ph: p.phone || '' }; });
}

/* ---------- realtime: slots turn red for everybody the moment someone books ---------- */
var _rt = 0;
function subscribe() {
  if (!sb) return;
  if (CH) sb.removeChannel(CH);
  CH = sb.channel('db-changes');
  ['slot_busy', 'bookings', 'listings', 'slots'].forEach(function (t) {
    CH.on('postgres_changes', { event: '*', schema: 'public', table: t }, refreshSoon);
  });
  CH.subscribe();
}
function refreshSoon() {
  clearTimeout(_rt);
  _rt = setTimeout(function () {
    if (BUSY) return refreshSoon();
    loadAll().then(function () {
      // never wipe a form the user is typing in: only re-render when no sheet/form is open
      if (!S.auth && !S.open && S.pg !== 'add' && !document.getElementById('dv') && !document.getElementById('nv')) R();
    }).catch(function (e) { console.warn('refresh failed', e); });
  }, 400);
}

/* ---------- auth ---------- */
function authH() {
  var r = S.role, a = r === 'a', o = r === 'o';
  return '<div class="au"><button class="bk" onclick="S.auth=0;S.back=null;R()">← Back</button><img class="lg" src="' + LG + '" alt="ParkBnB">' +
    (a ? '<h1>Admin console</h1><p>Restricted area. Sign in with your admin account.</p>'
       : o ? '<h1>Turn empty parking into income.</h1><p>List a slot in minutes and get paid. Bikes from ₹99/day, cars from ₹148/day.</p>'
       : '<h1>Park smarter.<br>Book in seconds.</h1><p>Log in to book your spot.</p>') +
    '<div class="ac">' + (!a && S.su ? '<input class="f" id="ln" placeholder="Full name" autocomplete="name"><input class="f" id="lt" type="tel" maxlength="10" inputmode="numeric" placeholder="Mobile number (10 digits)" autocomplete="tel">' : '') +
    '<input class="f" id="lp" ' + (a ? 'placeholder="Admin ID or email"' : 'type="email" placeholder="Email address"') + ' autocomplete="username">' +
    '<input class="f" id="lw" type="password" placeholder="Password (min 6 characters)" autocomplete="' + (S.su ? 'new-password' : 'current-password') + '" onkeydown="if(event.key===\'Enter\')Auth()">' +
    '<button class="btn" onclick="Auth()">' + (a ? 'Sign in to admin' : S.su ? (o ? 'Create host account' : 'Create account') : (o ? 'Host sign in' : 'Sign in')) + '</button>' +
    (a ? '' : '<button class="lk" onclick="S.su=!S.su;R()">' + (S.su ? 'Already have an account? Sign in' : 'New here? Create an account') + '</button>') +
    (!a && !S.su ? '<button class="lk dim" onclick="Fg()">Forgot password?</button>' : '') + '</div>' +
    (a ? '' : '<button class="lk dim" onclick="Lg(\'a\')">Admin</button>') + '</div>';
}
async function Fg() {
  var em = g('lp').value.trim();
  if (!/^\S+@\S+\.\S+$/.test(em)) { alert('Type your email in the email box first.'); return; }
  await run(async function () {
    var r = await sb.auth.resetPasswordForEmail(em, { redirectTo: location.origin });
    if (r.error) throw r.error;
    alert('If that email has an account, a reset link is on its way.');
  });
}
async function Auth() {
  var em = g('lp').value.trim(), pw = g('lw').value;
  if (S.role === 'a' && em.toLowerCase() === 'admin' && CFG.ADMIN_EMAIL) em = CFG.ADMIN_EMAIL;
  if (!/^\S+@\S+\.\S+$/.test(em)) { alert('Enter a valid email address'); return; }
  if (pw.length < 6) { alert('Password must be at least 6 characters'); return; }
  await run(async function () {
    if (S.su && S.role !== 'a') {
      var n = g('ln').value.trim(), ph = g('lt').value.trim();
      if (n.length < 2) throw new Error('Enter your full name');
      if (!/^[0-9]{10}$/.test(ph)) throw new Error('Enter a 10-digit mobile number');
      var r = await sb.auth.signUp({ email: em, password: pw, options: { data: { name: n, phone: ph, role: S.role === 'o' ? 'owner' : 'customer' } } });
      if (r.error) throw r.error;
      if (!r.data.session) { alert('Account created! Check your email to confirm it, then sign in.'); S.su = 0; R(); return; }
    } else {
      var r2 = await sb.auth.signInWithPassword({ email: em, password: pw });
      if (r2.error) throw r2.error;
    }
    await loadProfile();
    var want = S.role, got = SU && SU.role;
    if (!SU || (want === 'a' && got !== 'a') || (want === 'o' && got !== 'o') || (want === 'c' && got !== 'c')) {
      var wrong = got === 'o' ? 'a host account. Use "Own parking? Add it & earn".' : got === 'a' ? 'an admin account. Use the Admin link.' : 'a customer account. Use the customer sign-in.';
      await sb.auth.signOut(); SU = null;
      throw new Error(want === 'a' ? 'This account is not an admin.' : 'That email belongs to ' + wrong);
    }
    S.pg = SU.role === 'c' ? 'home' : SU.role === 'o' ? 'my' : 'ov'; S.auth = 0;
    if (S.back && SU.role === 'c') { S.open = S.back.open; S.sel = S.back.sel; }
    S.back = null; S.at = 'ov';
    await loadAll(); subscribe(); R();
  });
}
async function Out() {
  await run(async function () { await sb.auth.signOut(); });
  SU = null; S.auth = 0; S.pg = 'home'; S.open = null; S.done = null; DirX(); if (window.NavX) NavX();
  await loadAll().catch(function () {}); R();
}

/* ---------- customer: book / cancel ---------- */
async function Bk() {
  if (!SU) { S.back = { open: S.open, sel: S.sel }; Lg('c'); return; }
  if (SU.role !== 'c') { alert('Please use a customer account to book.'); return; }
  var d = g('bd').value, vn = g('bv').value.trim().toUpperCase(), n = Math.max(1, parseInt(g('bq').value) || 1);
  if (!d) { alert('Pick a start date'); return; }
  if (vn.replace(/[\s-]/g, '').length < 6) { alert('Enter your vehicle number'); return; }
  var p = P(S.open);
  await run(async function () {
    var r = await sb.rpc('book_slot', { p_listing: p.uid, p_slot_idx: S.sel, p_start: d, p_plan: S.pl, p_qty: n, p_vehicle: vn });
    if (r.error) throw r.error;
    await loadAll();
    S.done = B.filter(function (x) { return x.bid === r.data.id; })[0];
    R(); Conf();
  });
}
async function Cn(bid) {
  await run(async function () { var r = await sb.rpc('cancel_booking', { p_booking: bid }); if (r.error) throw r.error; await loadAll(); R(); });
}
async function Fr(id, i) {                       // host frees a slot = cancels the booking on it
  var x = P(id).s[i]; if (!x || String(x.bid).indexOf('x') === 0) return;
  await Cn(x.bid);
}

/* ---------- host: listings, media, NOC ---------- */
function Ph(el) {
  var f = el.files[0]; if (!f) return;
  img2blob(f, 1000, .8).then(function (b) { TPB = b; g('pp').innerHTML = '<img class="prev" src="' + URL.createObjectURL(b) + '" alt="">'; }).catch(function (e) { alert(msg(e)); });
}
function Vd(el) {
  var f = el.files[0]; if (!f) return;
  if (f.size > 40 * 1024 * 1024) { alert('Video is too large (max 40 MB). Record a shorter clip.'); el.value = ''; return; }
  TVF = f; g('pv').innerHTML = '<video class="prev" src="' + URL.createObjectURL(f) + '" controls playsinline></video>';
}
async function upload(bucket, path, blob, type) {
  var r = await sb.storage.from(bucket).upload(path, blob, { upsert: true, contentType: type || blob.type || 'image/jpeg', cacheControl: '3600' });
  if (r.error) throw r.error;
  return path;
}
async function Add() {
  var n = g('a_nm').value.trim(), a = g('a_ar').value.trim(), nc = parseInt(g('a_nc').value) || 0, nk = parseInt(g('a_nk').value) || 0;
  if (n.length < 2 || a.length < 2 || nc + nk < 1) { alert('Fill name, area and at least one car or bike slot'); return; }
  if (nc + nk > 40) { alert('A listing can have up to 40 slots'); return; }
  var K = ['h', 'd', 'm'], br = {}, cr = {}, i;
  K.forEach(function (k) { br[k] = parseFloat(g('a_k' + k).value) || 0; cr[k] = parseFloat(g('a_c' + k).value) || 0; });
  if (nk && (!br.h || !br.d || !br.m)) { alert('Enter bike hourly, daily and monthly rates'); return; }
  if (nc && (!cr.h || !cr.d || !cr.m)) { alert('Enter car hourly, daily and monthly rates'); return; }
  if (nk && nc) for (i = 0; i < 3; i++) if (cr[K[i]] > Math.round(br[K[i]] * 1.5)) { alert('Car rate can be at most 50% higher than the bike rate'); return; }
  if (!g('a_cn').checked) { alert('Please confirm ownership and NOC'); return; }
  var rates = {}; if (nk) rates.b = br; if (nc) rates.c = cr;
  await run(async function () {
    var id = crypto.randomUUID(), base = SU.id + '/' + id + '/';
    var ins = await sb.from('listings').insert({
      id: id, name: n, area: a, address: g('a_ad').value.trim(), lat: TL ? TL.lat : null, lng: TL ? TL.lng : null, rates: rates,
      entry_time: g('a_et').value.trim() || '24×7', gate_rules: g('a_gr').value.trim(), cctv: g('a_cc').value === '1', security: g('a_sc').value
    });
    if (ins.error) throw ins.error;
    try {
      var rows = [];
      for (i = 0; i < nc; i++) rows.push({ listing_id: id, idx: i, vehicle_type: 'car' });
      for (i = 0; i < nk; i++) rows.push({ listing_id: id, idx: nc + i, vehicle_type: 'bike' });
      var sl = await sb.from('slots').insert(rows); if (sl.error) throw sl.error;
      var upd = {};
      if (TPB) upd.photo_path = await upload('listing-media', base + 'main.jpg', TPB, 'image/jpeg');
      if (TVF) upd.video_path = await upload('listing-media', base + 'video.' + (TVF.name.split('.').pop() || 'mp4').toLowerCase(), TVF, TVF.type || 'video/mp4');
      if (Object.keys(upd).length) { var u = await sb.from('listings').update(upd).eq('id', id); if (u.error) throw u.error; }
    } catch (e) { await sb.from('listings').delete().eq('id', id); throw e; }   // roll back a half-created listing
    TPB = TVF = null; TL = null;
    await loadAll(); S.pg = 'my'; R();
  });
}
async function SP(id, i, el) {                    // photo for one slot
  var f = el.files[0]; if (!f) return; var p = P(id);
  await run(async function () {
    var b = await img2blob(f, 900, .8), path = SU.id + '/' + p.uid + '/slot-' + i + '.jpg';
    await upload('listing-media', path, b, 'image/jpeg');
    var r = await sb.from('slots').update({ photo_path: path }).eq('listing_id', p.uid).eq('idx', i); if (r.error) throw r.error;
    await loadAll(); R();
  });
}
async function Nu(id, el) {                       // society NOC document -> admin review queue
  var f = el.files[0]; if (!f) return; var p = P(id);
  await run(async function () {
    var b = await img2blob(f, 1600, .8), path = SU.id + '/' + p.uid + '.jpg';
    await upload('noc-docs', path, b, 'image/jpeg');
    var r = await sb.rpc('submit_noc', { p_listing: p.uid, p_path: path }); if (r.error) throw r.error;
    await loadAll(); R();
  });
}

/* ---------- admin ---------- */
async function Vf(id) { await run(async function () { var r = await sb.rpc('admin_set_noc', { p_listing: P(id).uid, p_status: 'verified' }); if (r.error) throw r.error; await loadAll(); R(); }); }
async function Rj(id) { await run(async function () { var r = await sb.rpc('admin_set_noc', { p_listing: P(id).uid, p_status: 'rejected' }); if (r.error) throw r.error; await loadAll(); R(); }); }
async function Dl(id) {
  if (S.cd !== id) { S.cd = id; R(); return; }
  await run(async function () { var r = await sb.from('listings').delete().eq('id', P(id).uid); if (r.error) throw r.error; S.cd = null; await loadAll(); R(); });
}


