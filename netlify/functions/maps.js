/**
 * Netlify Function: secure proxy for Google Maps Platform web services.
 *   POST /.netlify/functions/maps   Authorization: Bearer <Supabase access token>
 *   body: { op: 'autocomplete' | 'details' | 'reverse' | 'route', ... }
 *
 * - The Google *server* key lives only in Netlify env vars (never in the browser).
 * - Only signed-in ParkBnB users can call it (token is verified against Supabase), so strangers
 *   cannot burn your Google quota. A small per-user rate limit adds a second layer.
 */
const { SUPABASE_URL, SUPABASE_ANON_KEY, GOOGLE_MAPS_SERVER_KEY, ALLOWED_ORIGIN, DEFAULT_REGION = 'IN' } = process.env;

const json = (status, body) => ({ statusCode: status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });
const tokenCache = new Map();   // token -> { uid, exp }
const hits = new Map();         // uid -> [timestamps]

async function verify(token) {
  const c = tokenCache.get(token);
  if (c && c.exp > Date.now()) return c.uid;
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` } });
  if (!r.ok) return null;
  const u = await r.json();
  if (!u?.id) return null;
  tokenCache.set(token, { uid: u.id, exp: Date.now() + 60_000 });
  if (tokenCache.size > 500) tokenCache.clear();
  return u.id;
}
function limited(uid, max = 60) {                 // 60 calls / minute / user (best effort on serverless)
  const now = Date.now(), arr = (hits.get(uid) || []).filter((t) => now - t < 60_000);
  arr.push(now); hits.set(uid, arr);
  return arr.length > max;
}
async function gfetch(url, init = {}, ms = 9000) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { ...init, signal: ctl.signal });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error?.message || `Google API ${r.status}`), { upstream: true });
    return j;
  } catch (e) {
    if (e.name === 'AbortError') throw Object.assign(new Error('Google API timed out'), { upstream: true });
    throw e;
  } finally { clearTimeout(t); }
}
const isLat = (v) => Number.isFinite(v) && Math.abs(v) <= 90;
const isLng = (v) => Number.isFinite(v) && Math.abs(v) <= 180;
const pt = (p) => p && isLat(+p.lat) && isLng(+p.lng);
const secs = (s) => (s ? parseInt(String(s).replace('s', ''), 10) : null);

const ops = {
  async autocomplete({ input, sessionToken, lat, lng }) {
    if (typeof input !== 'string' || input.trim().length < 2 || input.length > 200) return [400, { error: 'input must be 2-200 characters' }];
    const body = { input: input.trim(), regionCode: DEFAULT_REGION, languageCode: 'en' };
    if (typeof sessionToken === 'string' && sessionToken.length <= 64) body.sessionToken = sessionToken;
    if (isLat(+lat) && isLng(+lng) && lat != null && lng != null) body.locationBias = { circle: { center: { latitude: +lat, longitude: +lng }, radius: 30000 } };
    const j = await gfetch('https://places.googleapis.com/v1/places:autocomplete', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': GOOGLE_MAPS_SERVER_KEY }, body: JSON.stringify(body),
    });
    return [200, {
      suggestions: (j.suggestions || []).filter((s) => s.placePrediction).slice(0, 6).map((s) => ({
        placeId: s.placePrediction.placeId,
        main: s.placePrediction.structuredFormat?.mainText?.text || s.placePrediction.text?.text,
        secondary: s.placePrediction.structuredFormat?.secondaryText?.text || '',
      })),
    }];
  },
  async details({ placeId, sessionToken }) {
    if (!/^[A-Za-z0-9_-]{10,200}$/.test(placeId || '')) return [400, { error: 'bad place id' }];
    const st = typeof sessionToken === 'string' && sessionToken ? `?sessionToken=${encodeURIComponent(sessionToken.slice(0, 64))}` : '';
    const j = await gfetch(`https://places.googleapis.com/v1/places/${placeId}${st}`, {
      headers: { 'X-Goog-Api-Key': GOOGLE_MAPS_SERVER_KEY, 'X-Goog-FieldMask': 'id,displayName,formattedAddress,location' },
    });
    return [200, { id: j.id, name: j.displayName?.text, address: j.formattedAddress, lat: j.location?.latitude, lng: j.location?.longitude }];
  },
  async reverse({ lat, lng }) {
    if (!isLat(+lat) || !isLng(+lng)) return [400, { error: 'lat/lng required' }];
    const j = await gfetch(`https://maps.googleapis.com/maps/api/geocode/json?latlng=${+lat},${+lng}&language=en&key=${GOOGLE_MAPS_SERVER_KEY}`);
    if (j.status !== 'OK' && j.status !== 'ZERO_RESULTS') throw Object.assign(new Error(j.error_message || j.status), { upstream: true });
    return [200, { address: j.results?.[0]?.formatted_address || null }];
  },
  async route({ origin, destination, mode = 'DRIVE' }) {
    if (!pt(origin) || !pt(destination)) return [400, { error: 'origin and destination {lat,lng} required' }];
    if (!['DRIVE', 'WALK', 'TWO_WHEELER', 'BICYCLE'].includes(mode)) return [400, { error: 'bad mode' }];
    const loc = (p) => ({ location: { latLng: { latitude: +p.lat, longitude: +p.lng } } });
    const body = { origin: loc(origin), destination: loc(destination), travelMode: mode, languageCode: 'en-IN', units: 'METRIC', polylineQuality: 'HIGH_QUALITY' };
    if (mode === 'DRIVE' || mode === 'TWO_WHEELER') body.routingPreference = 'TRAFFIC_AWARE';
    const j = await gfetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json', 'X-Goog-Api-Key': GOOGLE_MAPS_SERVER_KEY,
        'X-Goog-FieldMask': 'routes.duration,routes.staticDuration,routes.distanceMeters,routes.polyline.encodedPolyline,routes.legs.steps.navigationInstruction,routes.legs.steps.distanceMeters,routes.legs.steps.endLocation',
      },
      body: JSON.stringify(body),
    }, 12000);
    const r = j.routes?.[0];
    if (!r) return [404, { error: 'No route found between these points' }];
    return [200, {
      distanceMeters: r.distanceMeters, durationSec: secs(r.duration), staticDurationSec: secs(r.staticDuration), polyline: r.polyline?.encodedPolyline,
      steps: (r.legs?.[0]?.steps || []).map((s) => ({
        instruction: s.navigationInstruction?.instructions || '', maneuver: s.navigationInstruction?.maneuver || 'STRAIGHT', distanceMeters: s.distanceMeters || 0,
        end: s.endLocation?.latLng ? { lat: s.endLocation.latLng.latitude, lng: s.endLocation.latLng.longitude } : null,
      })),
    }];
  },
};

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'POST only' });
  const origin = event.headers.origin || event.headers.Origin;
  if (ALLOWED_ORIGIN && origin && !ALLOWED_ORIGIN.split(',').map((s) => s.trim()).includes(origin)) return json(403, { error: 'Origin not allowed' });
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !GOOGLE_MAPS_SERVER_KEY) return json(503, { error: 'Server is not configured (missing environment variables)' });
  const token = (event.headers.authorization || event.headers.Authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return json(401, { error: 'Please sign in' });
  let uid; try { uid = await verify(token); } catch { return json(502, { error: 'Could not verify session' }); }
  if (!uid) return json(401, { error: 'Session expired. Please sign in again.' });
  if (limited(uid)) return json(429, { error: 'Too many requests. Slow down a little.' });
  let body; try { body = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Invalid JSON' }); }
  if (!ops[body.op]) return json(400, { error: 'Unknown op' });
  try {
    const [status, out] = await ops[body.op](body);
    return json(status, out);
  } catch (e) {
    return json(e.upstream ? 502 : 500, { error: e.message || 'Unexpected error' });
  }
};
