# ParkBnB — Supabase + Netlify

Parking marketplace: customers search & book by vehicle type (car / bike) with hourly, daily, monthly rates; hosts list parking with photos, slot photos, video and an NOC document; admin verifies NOCs; live availability for everybody; 3D slot guide, camera guide, and **live map navigation** with ETA/traffic and host-side arrival tracking.

```
parkbnb/
├─ public/                  static site (no build step)
│  ├─ index.html, styles.css, manifest.webmanifest, assets/
│  ├─ ui.js                 screens & interactions (customer, host, admin, 3D guide, camera guide)
│  ├─ data.js               Supabase: auth, queries, storage uploads, realtime, booking/cancel/NOC calls
│  ├─ nav.js                live map navigation (Google Maps JS + Supabase Realtime Broadcast)
│  └─ vendor/supabase.js    supabase-js 2.45.4 (self-hosted)
├─ netlify/functions/maps.js   secure proxy to Google Places / Routes / Geocoding (needs a signed-in user)
├─ scripts/make-config.js      writes public/config.js from environment variables at build time
├─ supabase/schema.sql         tables, row-level security, booking functions, storage buckets, realtime
├─ supabase/test/              Postgres test-suite for the schema (runs on a mock of Supabase)
├─ test/                       unit tests (Netlify function + map helpers)
├─ netlify.toml, .env.example
```

## 1 · Supabase (10 min)
1. https://supabase.com → **New project** (region: closest to you, e.g. Mumbai). Save the DB password.
2. **SQL Editor → New query →** paste all of `supabase/schema.sql` → **Run**. (Safe to re-run.) It creates the tables, security rules, booking functions, the `listing-media` (public) and `noc-docs` (private) storage buckets, and turns on realtime.
3. **Authentication → Providers → Email:** enabled. For quick testing switch **Confirm email** off; for production keep it on and configure custom SMTP (Supabase's built-in email is rate-limited).
4. **Authentication → URL configuration:** set *Site URL* to your Netlify URL (and add it to *Redirect URLs*) — needed for password-reset links.
5. **Project Settings → API:** copy **Project URL** and the **anon** key.
6. **Make yourself admin:** open the live site, create a *customer* account with your admin email, then in SQL Editor run
   ```sql
   update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'YOU@EXAMPLE.COM');
   ```
   Sign in through the small **Admin** link on the sign-in screen. If you set `ADMIN_EMAIL`, you can type `admin` as the ID. **Use a strong password** — Supabase will not accept "admin".

## 2 · Google Maps Platform (10 min)
1. Create a project, enable billing (there is a monthly free credit), and enable: **Maps JavaScript API**, **Places API (New)**, **Routes API**, **Geocoding API**.
2. Create **two** API keys:
   - *Browser key* → API restriction: **Maps JavaScript API** only; Application restriction: HTTP referrers `https://YOUR-SITE.netlify.app/*`.
   - *Server key* → API restriction: Places API (New), Routes API, Geocoding API. (Netlify functions have no fixed IP, so keep it secret rather than IP-restricted.)
3. **Map Management → Map IDs → Create** → type *JavaScript*, *Vector*. Copy the ID.
4. Set a budget alert in Google Cloud Billing.

## 3 · Netlify (5 min)
Drag-and-drop deploys do **not** include functions, so use Git or the CLI:
1. Push this folder to a GitHub repo → Netlify → **Add new site → Import from Git**. Build settings are read from `netlify.toml`.
2. **Site configuration → Environment variables:** add everything from `.env.example` (at least `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `GOOGLE_MAPS_BROWSER_KEY`, `GOOGLE_MAPS_SERVER_KEY`, `GOOGLE_MAP_ID`).
3. **Deploy.** Open the site, then follow step 1.6 to make your admin.
4. Back in Google Cloud, add the final Netlify URL to the browser key's referrers; set `ALLOWED_ORIGIN`.

CLI alternative: `npm i -g netlify-cli && netlify login && netlify init && netlify deploy --build --prod`.
Local development: copy `.env.example` to `.env`, then `npm run dev` (uses `netlify dev`).

## 4 · How it works
- **Roles:** customer · host (owner) · admin. Separate sign-in portals; roles can't be self-assigned to admin (enforced in the database).
- **Listing flow:** host adds a listing (slots, car/bike rates — car can be at most 50% above bike, photos, slot photos, video, entry/CCTV/guard info, pinned GPS location) → uploads the society **NOC** (private bucket) → admin reviews it → only then is the listing public and bookable.
- **Booking:** done by the database function `book_slot`: price is computed on the server from the listing's rates, vehicle number is validated, and an exclusion constraint makes **double booking impossible** even with simultaneous requests. Cancelling frees the dates. Everybody sees slots turn red in real time.
- **Live navigation:** customer opens *Live map* from the booking → GPS, smooth marker, route, traffic-aware ETA, off-route re-routing; position is broadcast every 4 s on the channel `trip:<booking id>`; the host taps **Track** on the booking to watch the arrival.
- **Privacy:** customers can't see other customers' details (only "Booked"); NOC documents are private (host + admin only); the Google server key never reaches the browser.

## 5 · Tests
```
npm test                                   # Netlify function + navigation helpers (10 tests)
pip install pgserver "psycopg[binary]"     # needs the postgres 'btree_gist' contrib extension
python supabase/test/db_test.py            # 45 checks of RLS, booking rules, storage policies
```

## 6 · Known limits / next steps
- **No online payment yet** — booking is confirmed and the customer pays the host at the gate. Add Razorpay/Cashfree: create an order in a Netlify function, confirm via webhook, then call a `confirm_payment` function (add a `payment_status` column).
- An **hourly** booking reserves the whole day for that slot (simple and safe); time-of-day slots would need a `tstzrange` instead of a `daterange`.
- Availability on cards/grids reflects **today**; the start date a customer picks is checked by the database when they book.
- The live-location channel is secured by the unguessable booking UUID (not by an auth rule). For stricter privacy use Supabase *private* channels with a Realtime RLS policy.
- Videos are uploaded as-is (max 40 MB). Compress them client-side or use a CDN if you expect heavy traffic.
- Supabase free projects pause after a week without activity; upgrade before launch. Check current free-tier and Google pricing.
- Camera/compass guide needs a phone browser with HTTPS and sensor permission (iOS asks on tap).
