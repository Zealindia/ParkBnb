// Netlify build step: writes public/config.js from environment variables.
// Everything written here is PUBLIC by design (Supabase anon key + Google *browser* key, both restricted in their dashboards).
const fs = require('fs');
const e = process.env;
const cfg = {
  SUPABASE_URL: e.SUPABASE_URL || '',
  SUPABASE_ANON_KEY: e.SUPABASE_ANON_KEY || '',
  GOOGLE_MAPS_BROWSER_KEY: e.GOOGLE_MAPS_BROWSER_KEY || '',
  GOOGLE_MAP_ID: e.GOOGLE_MAP_ID || 'DEMO_MAP_ID',
  ADMIN_EMAIL: e.ADMIN_EMAIL || '',
  DEFAULT_LAT: Number(e.DEFAULT_LAT) || 19.076,
  DEFAULT_LNG: Number(e.DEFAULT_LNG) || 72.8777,
};
const missing = ['SUPABASE_URL', 'SUPABASE_ANON_KEY'].filter((k) => !cfg[k]);
if (missing.length) console.warn(`\n⚠️  Missing env vars: ${missing.join(', ')} — the site will show a setup screen until they are set.\n`);
fs.writeFileSync('public/config.js', `window.CFG=${JSON.stringify(cfg, null, 2)};\n`);
console.log('public/config.js written');
