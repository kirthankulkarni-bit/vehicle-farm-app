# January demo with Hana (about 15 minutes)

Goal: show her the app working with her real vehicle names, then learn what to fix.
Keep it short, and ask how she works rather than what features she wants.

## Before the call
- [ ] Open the live app on your phone and laptop. Sign in if Supabase is set up.
- [ ] If Supabase isn't set up yet: tap **Load demo data** at the bottom (device-only mode).
- [ ] Print `stickers.html` (one page), or have it open to show.
- [ ] Have `notes/data-notes.md` open for the 8 questions.

## Show (about 8 minutes)
1. **Vehicles tab.** "Here's every vehicle, with the nephew's two pickups at the top." Point out the white F-150 at a job site and the red F-350 with its trailer.
2. **Yellow edge.** "When nobody has checked a vehicle in for a day, it gets flagged so you know the location might be old."
3. **Check-in.** Tap *I moved this vehicle* on Dooley. The phone finds the farm by GPS on its own. Pick *Heading to*, cargo and status, then save. "Everyone sees this right away."
4. **Dead battery.** Show Odyssey 2 as *Dead battery* and the key reminder that comes up when parking.
5. **Map.** Show where everything is.
6. **Plan tab.** Tap *Add the usual Wed–Fri trips*: "Dooley goes out Wednesday so it can bring flowers home Friday." Then add a trip that conflicts and show the warning.
7. **Which vehicle should I use?** Enter 2 markets and it suggests an Odyssey. Enter 5 markets with flowers and it suggests Dooley.
8. **Stickers.** "One sticker per dashboard. Drivers scan it and it's one tap."

## Ask (about 7 minutes)
Use the 8 questions in `notes/data-notes.md`, then:
- Who would actually tap the button: crew, drivers, the nephew? Do they all have smartphones?
- Would the crew be more comfortable with the app in Spanish?
- Should the nephew's pickups show their job site address or just "job site"?
- Is one shared farm password OK, or would she rather have one login per person?
- Can you visit in the spring to put up stickers and fix the map circles with *Fix a place's location*?

## After
- Update `app/data/*.json` with her answers, run `python3 db/make_seed.py app/data db/seed.sql`, and re-run `seed.sql` in Supabase.
