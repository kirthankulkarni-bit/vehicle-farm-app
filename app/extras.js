// Helpers that don't touch the page: weekly trip template, demo data, CSV export.
// Kept free of DOM code so tests can run them in Node.

const DAY_MS = 864e5;
const isoDate = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

// Next date (today included) that falls on the given weekday (0 = Sunday).
function nextWeekday(from, weekday) {
  const d = new Date(from); d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + ((weekday - d.getDay() + 7) % 7));
  return d;
}

// The usual Wed-Fri rhythm from the call with Hana, as plan rows.
// Wed: send a big vehicle out so it can come back full. Thu: harvest comes home.
// Fri ~noon: last of the picking (flowers, herbs, lettuce) comes home.
function weeklyTemplate(today = new Date()) {
  const wed = nextWeekday(today, 3);
  const thu = new Date(wed.getTime() + DAY_MS);
  const fri = new Date(wed.getTime() + 2 * DAY_MS);
  return [
    { vehicle_id: "dooley", plan_date: isoDate(wed), from_location: "vienna", to_location: "wheatland", depart_time: null,
      purpose: "Get Dooley out to Wheatland so it can bring the Friday load home" },
    { vehicle_id: "odyssey-1", plan_date: isoDate(thu), from_location: "vienna", to_location: "wheatland", depart_time: "07:00",
      purpose: "Go out for the Thursday harvest" },
    { vehicle_id: "odyssey-1", plan_date: isoDate(thu), from_location: "wheatland", to_location: "vienna", depart_time: "15:00",
      purpose: "Thursday harvest home for washing and coolers" },
    { vehicle_id: "dooley", plan_date: isoDate(fri), from_location: "wheatland", to_location: "vienna", depart_time: "12:00",
      purpose: "Last of the picking: flowers, herbs, lettuce" },
  ];
}

// Skip template rows that are already on the board.
function newTemplateRows(existing, rows) {
  const key = p => [p.vehicle_id, p.plan_date, p.to_location].join("|");
  const have = new Set(existing.map(key));
  return rows.filter(r => !have.has(key(r)));
}

// A believable few days of check-ins for showing the app to Hana.
function demoData(now = new Date()) {
  const t = h => new Date(now.getTime() - h * 3600e3).toISOString();
  const c = (vehicle_id, hoursAgo, location_id, lat, lng, extra = {}) =>
    ({ vehicle_id, created_at: t(hoursAgo), location_id, lat, lng, accuracy_m: 12, heading_to: null, cargo: [], status: "ready", note: null, person_name: "Demo", ...extra });
  const V = [38.9488, -77.2862], W = [39.2050, -77.6800];
  const checkins = [
    c("white-f150", 3, "job-site", 39.0437, -77.4875, { person_name: "Nephew", status: "in_use", cargo: ["building"], note: "Greenhouse build, back Monday" }),
    c("red-f350", 30, "wheatland", ...W, { person_name: "Nephew", note: "Trailer left hitched" }),
    c("dooley", 50, "wheatland", ...W, { person_name: "Hana", heading_to: "vienna", status: "in_use", cargo: ["flowers", "herbs"] }),
    c("dooley", 48, "vienna", ...V, { person_name: "Hana", cargo: ["empty"], note: "Unloaded. Free until Wednesday" }),
    c("odyssey-1", 26, "wheatland", ...W, { person_name: "Crew", heading_to: "vienna", status: "in_use", cargo: ["roots", "greens"] }),
    c("odyssey-1", 25, "vienna", ...V, { person_name: "Crew", cargo: [] }),
    c("odyssey-2", 5, "vienna", ...V, { person_name: "Crew", status: "dead_battery", note: "Key left on overnight" }),
    c("sprinter", 20, "vienna", ...V, { person_name: "Crew", cargo: ["market-ready"], note: "Loaded for Dupont" }),
    c("arlington-truck", 22, "vienna", ...V, { person_name: "Crew" }),
    c("box-truck", 70, "vienna", ...V, { person_name: "Crew" }),
    c("schubert", 8, "wheatland", ...W, { person_name: "Crew", cargo: ["equipment"] }),
    c("cargo-van", 100, "repair-shop", null, null, { person_name: "Hana", status: "needs_repair", note: "Brakes" }),
  ];
  const plans = weeklyTemplate(now).map((p, i) => ({ ...p, id: i + 1 }));
  return { checkins, plans };
}

// CSV for Hana's records. Quotes every field so commas in notes are safe.
function checkinsCSV(checkins, vehName, locName) {
  const head = ["time", "vehicle", "person", "at", "heading_to", "status", "cargo", "note", "lat", "lng", "gps_accuracy_m"];
  const q = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = checkins.map(c => [
    c.created_at, vehName(c.vehicle_id), c.person_name, c.location_id ? locName(c.location_id) : "",
    c.heading_to ? locName(c.heading_to) : "", c.status, (c.cargo || []).join("; "), c.note, c.lat, c.lng, c.accuracy_m
  ].map(q).join(","));
  return [head.join(","), ...rows].join("\r\n") + "\r\n";
}

// Check the plan board against where vehicles actually are.
// Walks each vehicle's trips in date order, starting from its last check-in, and flags:
//  - a trip that starts somewhere the vehicle won't be (e.g. "Dooley from Wheatland" while Dooley sits in Vienna)
//  - a trip planned for a vehicle that's broken right now
//  - the same vehicle planned twice for the same departure
// Returns { [planId]: ["message", ...] }.
function planWarnings(plans, whereNow, statusNow, vehName, locName) {
  const out = {};
  const add = (id, msg) => (out[id] = out[id] || []).push(msg);
  const byVehicle = {};
  for (const p of plans) (byVehicle[p.vehicle_id] = byVehicle[p.vehicle_id] || []).push(p);
  for (const [vid, list] of Object.entries(byVehicle)) {
    list.sort((a, b) => (a.plan_date + (a.depart_time || "")).localeCompare(b.plan_date + (b.depart_time || "")));
    let at = whereNow(vid);
    const seen = new Set();
    for (const p of list) {
      if (p.from_location && at && p.from_location !== at)
        add(p.id, `${vehName(vid)} will be at ${locName(at)}, not ${locName(p.from_location)}. Plan a trip to get it there first.`);
      const slot = p.plan_date + (p.depart_time || "");
      if (seen.has(slot)) add(p.id, `${vehName(vid)} is planned twice at the same time.`);
      seen.add(slot);
      at = p.to_location || at;
    }
    if (["needs_repair", "dead_battery", "out_of_service"].includes(statusNow(vid)))
      for (const p of list) add(p.id, `${vehName(vid)} is marked broken right now.`);
  }
  return out;
}

// Where each vehicle will be at the end of each day, if the plans happen.
// days: ["2026-12-21", ...]. Returns { vehicleId: [{ at, moved }, ...one per day] }.
function projectedLocations(vehicleIds, plans, days, whereNow) {
  const out = {};
  for (const vid of vehicleIds) {
    const list = plans.filter(p => p.vehicle_id === vid)
      .sort((a, b) => (a.plan_date + (a.depart_time || "")).localeCompare(b.plan_date + (b.depart_time || "")));
    let at = whereNow(vid) || null;
    // Trips dated before the first day shown still count toward where it starts.
    for (const p of list) if (p.plan_date < days[0]) at = p.to_location || at;
    out[vid] = days.map(d => {
      const today = list.filter(p => p.plan_date === d);
      for (const p of today) at = p.to_location || at;
      return { at, moved: today.length > 0 };
    });
  }
  return out;
}

if (typeof module !== "undefined") module.exports = { projectedLocations, planWarnings, weeklyTemplate, newTemplateRows, demoData, checkinsCSV, nextWeekday };
