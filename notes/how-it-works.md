# How the code works

A guide for whoever works on this next, including you in a month.

## The big picture
```
 phone browser                                     Supabase (free)
┌──────────────────────────────────────┐          ┌──────────────────────┐
│ index.html  page layout              │          │ Postgres database    │
│ app.js      draws the screens,       │  HTTPS   │  vehicles, locations │
│             handles taps and GPS     │◄────────►│  check_ins, plans    │
│ store.js    all saving and loading   │ realtime │ Row level security   │
│ suggest.js  "which vehicle?" rules   │          │ Auth (1 farm login)  │
│ extras.js   template, demo, CSV,     │          └──────────────────────┘
│             plan warnings            │
│ sw.js       offline cache            │   OpenStreetMap tiles for the map
└──────────────────────────────────────┘
```
There's no build step and no framework, just plain HTML, CSS and JavaScript. GitHub Pages
serves the `app/` folder as-is.

## Following one check-in
1. The driver taps **I moved this vehicle** and `openCheckin()` in `app.js` opens the dialog.
2. `navigator.geolocation.getCurrentPosition()` asks the phone for GPS. With `enableHighAccuracy`, a phone outdoors is usually accurate to 5–20 m.
3. `nearestLocation()` measures the distance from that point to every known place (the haversine formula in `distance()`). If the point is inside a place's `radius_m` circle, the dialog fills in that place.
4. **Save** calls `Store.addCheckin()`:
   - In device-only mode, it's pushed into an array and saved to `localStorage`.
   - In Supabase mode, it's inserted into `check_ins`, and the vehicle's `status` is updated.
   - With no signal, it goes into a queue in `localStorage`. The `online` event sends it later, with its original time.
5. Supabase realtime tells every other open phone that `check_ins` changed. They reload, and the cards redraw.

## Where data lives
- **`app/data/*.json`** is the source of truth for the vehicles and places. In device-only mode the app reads it directly. For Supabase, `db/make_seed.py` turns it into `db/seed.sql`.
- **The current position** of a vehicle is simply its newest check-in. Nothing gets overwritten, so you get the history for free.

## Security in one paragraph
The publishable key in `config.js` is public on purpose. What protects the data is **row level
security** in `db/schema.sql`. Every table only allows the `authenticated` role, which means someone
signed in to the farm login. Sign-up is turned off, so nobody else can make an account. Even when
signed in, the app can only change a vehicle's `status` and a place's position. Column-level
`grant`s block everything else. Anything people type is passed through `esc()` before it's put into
the page, so a note like `<script>` shows up as text.

## Tests
- `tests/*.test.js` hold the logic tests (suggestions, plan warnings, template, CSV, data checks). Run them with `node --test tests/*.test.js`. GitHub runs them before every deploy.
- `tests/e2e/` holds the full browser tests against a real Postgres and PostgREST with two simulated phones (see its README).

## Changing things safely
- **Add a vehicle or place:** edit `app/data/*.json`, run `python3 db/make_seed.py app/data db/seed.sql`, then run `seed.sql` in Supabase. It updates rows that already exist, so it's safe to run again.
- **New status:** add it to `app/data/statuses.json` *and* to the `check (status in (...))` list in `db/schema.sql`.
- **After changing app files:** bump `CACHE` in `sw.js` (`pvf-v6` → `pvf-v7`), so phones drop the old offline copy.
