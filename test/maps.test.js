const test = require('node:test');
const assert = require('node:assert/strict');

process.env.SUPABASE_URL = 'https://proj.supabase.co';
process.env.SUPABASE_ANON_KEY = 'anon';
process.env.GOOGLE_MAPS_SERVER_KEY = 'gkey';
const calls = [];
global.fetch = async (url, init = {}) => {
  calls.push({ url: String(url), init });
  const ok = (b) => ({ ok: true, status: 200, json: async () => b });
  if (String(url).includes('/auth/v1/user')) return init.headers.Authorization === 'Bearer good' ? ok({ id: 'user-1' }) : { ok: false, status: 401, json: async () => ({}) };
  if (String(url).includes('places:autocomplete')) return ok({ suggestions: [{ placePrediction: { placeId: 'ChIJabcdefghij', structuredFormat: { mainText: { text: 'Aspen' }, secondaryText: { text: 'Mulund' } } } }, { queryPrediction: {} }] });
  if (String(url).includes('places.googleapis.com/v1/places/')) return ok({ id: 'p1', displayName: { text: 'Aspen' }, formattedAddress: 'Mulund West', location: { latitude: 19.17, longitude: 72.94 } });
  if (String(url).includes('geocode')) return ok({ status: 'OK', results: [{ formatted_address: 'LBS Marg, Mulund' }] });
  if (String(url).includes('computeRoutes')) return ok({ routes: [{ distanceMeters: 1200, duration: '300s', staticDuration: '240s', polyline: { encodedPolyline: '_p~iF~ps|U' }, legs: [{ steps: [{ navigationInstruction: { instructions: 'Turn left', maneuver: 'TURN_LEFT' }, distanceMeters: 200, endLocation: { latLng: { latitude: 1, longitude: 2 } } }] }] }] });
  throw new Error('unexpected ' + url);
};
const { handler } = require('../netlify/functions/maps.js');
const call = (body, token = 'good', method = 'POST', headers = {}) =>
  handler({ httpMethod: method, headers: { authorization: token ? `Bearer ${token}` : '', ...headers }, body: JSON.stringify(body) });

test('rejects non-POST, missing and invalid tokens', async () => {
  assert.equal((await call({}, 'good', 'GET')).statusCode, 405);
  assert.equal((await call({ op: 'route' }, '')).statusCode, 401);
  assert.equal((await call({ op: 'route' }, 'bad')).statusCode, 401);
});
test('autocomplete maps predictions and ignores query predictions', async () => {
  const r = await call({ op: 'autocomplete', input: 'aspen', sessionToken: 's1' });
  const b = JSON.parse(r.body); assert.equal(r.statusCode, 200);
  assert.deepEqual(b.suggestions, [{ placeId: 'ChIJabcdefghij', main: 'Aspen', secondary: 'Mulund' }]);
  const sent = JSON.parse(calls.find((c) => c.url.includes('autocomplete')).init.body);
  assert.equal(sent.regionCode, 'IN'); assert.equal(sent.sessionToken, 's1');
  assert.equal(calls.find((c) => c.url.includes('autocomplete')).init.headers['X-Goog-Api-Key'], 'gkey');
});
test('input validation', async () => {
  assert.equal((await call({ op: 'autocomplete', input: 'a' })).statusCode, 400);
  assert.equal((await call({ op: 'details', placeId: '../evil' })).statusCode, 400);
  assert.equal((await call({ op: 'reverse', lat: 999, lng: 0 })).statusCode, 400);
  assert.equal((await call({ op: 'route', origin: { lat: 1, lng: 1 } })).statusCode, 400);
  assert.equal((await call({ op: 'nope' })).statusCode, 400);
});
test('details, reverse geocode and route are normalised', async () => {
  assert.equal(JSON.parse((await call({ op: 'details', placeId: 'ChIJabcdefghij' })).body).lat, 19.17);
  assert.equal(JSON.parse((await call({ op: 'reverse', lat: 19.1, lng: 72.9 })).body).address, 'LBS Marg, Mulund');
  const r = JSON.parse((await call({ op: 'route', origin: { lat: 19.1, lng: 72.9 }, destination: { lat: 19.2, lng: 72.95 }, mode: 'TWO_WHEELER' })).body);
  assert.equal(r.durationSec, 300); assert.equal(r.staticDurationSec, 240); assert.equal(r.steps[0].maneuver, 'TURN_LEFT'); assert.equal(r.steps[0].end.lng, 2);
  const sent = JSON.parse(calls.filter((c) => c.url.includes('computeRoutes')).pop().init.body);
  assert.equal(sent.routingPreference, 'TRAFFIC_AWARE'); assert.equal(sent.travelMode, 'TWO_WHEELER');
});
test('per-user rate limit (60/min)', async () => {
  let last; for (let i = 0; i < 70; i++) last = await call({ op: 'reverse', lat: 19.1, lng: 72.9 });
  assert.equal(last.statusCode, 429);
});
test('origin allow-list', async () => {
  process.env.ALLOWED_ORIGIN = 'https://parkbnb.app'; delete require.cache[require.resolve('../netlify/functions/maps.js')];
  const h = require('../netlify/functions/maps.js').handler;
  const r = await h({ httpMethod: 'POST', headers: { authorization: 'Bearer good', origin: 'https://evil.example' }, body: '{}' });
  assert.equal(r.statusCode, 403);
});
