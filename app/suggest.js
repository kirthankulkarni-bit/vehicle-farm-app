// Suggest a vehicle for a load. Pure function so it is easy to test.
// Rules come from the call with Hana:
//  - An Odyssey carries about 2 markets' worth; Dooley about 4 or 5.
//  - Dooley and the Sprinter let you stand up and load to the ceiling (good for flowers).
//  - The Arlington truck has low headroom, so it is harder to load.
//  - The box truck only does markets; it is too big to shuttle between farms.
//  - The shared pickups are for the nephew's building jobs, not produce.
// Capacities marked capacity_estimated are guesses until Hana confirms them.

const UNAVAILABLE = ["needs_repair", "dead_battery", "out_of_service"];

function suggestVehicles({ vehicles, statusOf, plans, date, trip, markets, tall }) {
  const busy = new Set(plans.filter(p => p.plan_date === date).map(p => p.vehicle_id));
  const results = [];
  for (const v of vehicles) {
    if (v.owner_group !== "farm" || v.capacity_markets == null) continue;
    const roles = v.roles || [];
    if (trip === "shuttle" && !roles.includes("shuttle")) continue;
    if (trip === "market" && !roles.includes("market")) continue;
    const status = statusOf(v.id);
    if (UNAVAILABLE.includes(status)) continue;
    if (v.capacity_markets < markets) continue;

    const reasons = [];
    let score = (v.capacity_markets - markets) * 10;   // smallest vehicle that fits wins
    reasons.push(`fits about ${v.capacity_markets} market${v.capacity_markets > 1 ? "s" : ""}${v.capacity_estimated ? " (estimate)" : ""}`);
    if (tall) {
      if (v.walk_in) { reasons.push("you can stand up and load to the ceiling"); }
      else { score += 15; reasons.push("not walk-in, harder for tall loads"); }
    }
    if (/low headroom/i.test(v.notes || "")) { score += 5; reasons.push("low headroom"); }
    if (busy.has(v.id)) { score += 50; reasons.push("already planned that day"); }
    if (status === "in_use") { score += 3; reasons.push("currently in use"); }
    results.push({ vehicle: v, score, reasons });
  }
  return results.sort((a, b) => a.score - b.score || a.vehicle.name.localeCompare(b.vehicle.name)).slice(0, 3);
}

if (typeof module !== "undefined") module.exports = { suggestVehicles };
