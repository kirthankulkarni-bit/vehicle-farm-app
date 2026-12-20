# Roadmap

## Done (December 2026)
- Farm data from the call: 10 vehicles, 12 places, weekly rhythm, statuses, cargo types
- Phone web app: cards, GPS check-in, map, 7-day plan board, offline, installable
- Supabase mode: shared live data, one shared farm login, offline check-in queue
- Vehicle suggestion by load size; plan conflict warnings; usual-trips template
- QR dashboard stickers; fix-a-place; history; CSV export; demo data
- Tests run and the site deploys on every push to main

## To finish before the January demo
1. Turn on GitHub Pages (Settings > Pages > Source: GitHub Actions)
2. Create the Supabase project and farm login (notes/supabase-setup.md), then put the keys in app/config.js
3. Test on two real phones: check in on one and watch it appear on the other
4. Confirm the Wheatland location, or fix it on site with *Fix a place's location*

## Ideas after the demo (depends on what Hana says)
- Spanish version of the buttons and labels
- Let Hana add or retire vehicles and places from the app (now they're edited in app/data, then re-seeded)
- Separate "trailer" entry if the red F-350's trailer gets left places on its own
- Repair log: who reported what problem, and when it was fixed
- Market-day view: which vehicle goes to which market on Saturday and Sunday
- One login per person, if the shared password becomes a problem
