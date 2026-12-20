# PVF Vehicles

A free, phone-first web app for Potomac Vegetable Farms that shows where every vehicle is,
who has the shared pickups, what's in each one, and where they're planned to go next.

**Live app:** https://kirthankulkarni-bit.github.io/vehicle-farm-app/

## What it does
- **Vehicle cards** for all 10 vehicles. The nephew's shared pickups are at the top. Each card shows status (ready, in use, needs repair, dead battery), last place, where it's heading, cargo, who moved it and when.
- **"I moved this vehicle"** uses the phone's GPS. If the phone is inside a farm or market circle, the place gets named for you.
- **Map** of the farms, the markets and the last position of every vehicle (OpenStreetMap, free).
- **Plan board** for the next 7 days.
- **"Which vehicle should I use?"** suggests the smallest vehicle that's ready and fits the load, based on what Hana said on the call.
- **Dashboard stickers** (`stickers.html`): print a QR code for each vehicle. Scanning it opens that vehicle's check-in in one tap.
- **"Fix a place's location"** on the map tab: stand at a farm or market and tap to move its circle to the right spot (the starting coordinates are approximate).
- **Vehicle history**: tap a vehicle's name to see its last 10 check-ins, and "Show on map".
- **Stale warning**: a card gets a yellow edge if nobody has checked the vehicle in for 24 hours.
- **"Add the usual Wed–Fri trips"** fills the plan board with the weekly rhythm from the call.
- **"Where will everything be?"**: a 7-day table of where each vehicle ends up each day if the plans happen.
- **Plan warnings**: the board flags a trip that starts where the vehicle won't be, a broken vehicle, or a double booking.
- **Key reminder** when parking, because a key left on is the most common reason a vehicle won't start.
- **CSV download** of check-in history. In device-only mode there's also **Load demo data** for showing the app.
- **Works offline.** The app opens with no signal. A check-in made without signal is saved on the phone and sent automatically when signal comes back.
- **Installs to the home screen** (Add to Home Screen on iPhone, Install app on Android).

## Two modes
- **This device only** (default when `app/config.js` has no Supabase keys): saves in the browser. Good for demos.
- **Shared** (Supabase free tier): everyone sees the same data live. Signing in uses one shared farm login. Each person types their name once, and it shows on their check-ins.

## Project layout
| Path | What |
|---|---|
| `app/` | The website. GitHub Pages publishes this folder. |
| `app/data/` | Farm data: vehicles, places, statuses, cargo types, weekly rhythm |
| `app/config.js` | Supabase URL, publishable key and farm login email |
| `app/store.js` | Data layer (device-only or Supabase) |
| `app/suggest.js` | Vehicle suggestion rules |
| `db/schema.sql` | Supabase tables, security rules, realtime |
| `db/seed.sql` | Loads `app/data` into Supabase. Rebuild with `python3 db/make_seed.py app/data db/seed.sql` |
| `notes/` | Data notes, open questions for Hana, setup steps |
| `tests/` | Automated tests (`node --test tests/*.test.js`) |

## Run locally
```
cd app
python3 -m http.server 8000
```
Then open http://localhost:8000. To use GPS on a real phone, the app needs HTTPS, which the GitHub Pages link already has.

## Deploying
Every push to `main` runs the tests and then publishes `app/` to GitHub Pages (`.github/workflows/pages.yml`).

## Setting up Supabase
See [notes/supabase-setup.md](notes/supabase-setup.md). Then open `setup-check.html` on the live site to confirm everything is connected.
