// Unit-tests the pure helpers in public/nav.js by loading the file into a sandbox.
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const rad = Math.PI / 180;
const ctx = { console, performance: { now: () => 0 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, document: { getElementById: () => null }, window: {}, navigator: {},
  hav: (a, b, c, d) => { const x = (c - a) * rad, y = (d - b) * rad, h = Math.sin(x / 2) ** 2 + Math.cos(a * rad) * Math.cos(c * rad) * Math.sin(y / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(h)); } };
vm.createContext(ctx); vm.runInContext(fs.readFileSync(__dirname + '/../public/nav.js', 'utf8'), ctx);

test('decodePoly matches the Google documentation example', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.decodePoly('_p~iF~ps|U_ulLnnqC_mqNvxq`@'))), [{ lat: 38.5, lng: -120.2 }, { lat: 40.7, lng: -120.95 }, { lat: 43.252, lng: -126.453 }]);
});
test('snapPoly: distance to line and remaining length', () => {
  const path = [{ lat: 0, lng: 0 }, { lat: 0, lng: 0.01 }, { lat: 0.01, lng: 0.01 }];
  const s = ctx.snapPoly({ lat: 0.0005, lng: 0.005 }, path);
  assert.ok(Math.abs(s.distance - 55.6) < 2);
  assert.ok(Math.abs(s.remaining - 1668) < 15);
});
test('fixOk filters drift, teleports and poor accuracy', () => {
  const a = { lat: 19.17, lng: 72.94, ts: 0, accuracy: 5 };
  assert.equal(ctx.fixOk(null, a), true);
  assert.equal(ctx.fixOk(a, { lat: 19.17001, lng: 72.94, ts: 3000, accuracy: 5, speed: 0 }), false);
  assert.equal(ctx.fixOk(a, { lat: 19.171, lng: 72.94, ts: 10000, accuracy: 5, speed: 11 }), true);
  assert.equal(ctx.fixOk(a, { lat: 28.6, lng: 77.2, ts: 1000, accuracy: 5 }), false);
  assert.equal(ctx.fixOk(a, { lat: 19.172, lng: 72.94, ts: 10000, accuracy: 300 }), false);
});
test('lerpA takes the shortest arc', () => {
  assert.equal(Math.round(ctx.lerpA(350, 10, .5)), 0);
  assert.equal(Math.round(ctx.lerpA(10, 350, .5)), 0);
});
