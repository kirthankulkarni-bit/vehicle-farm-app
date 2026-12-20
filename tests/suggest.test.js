const test = require("node:test");
const assert = require("node:assert");
const { suggestVehicles } = require("../app/suggest.js");
const vehicles = require("../app/data/vehicles.json");

const run = ({ trip = "shuttle", markets = 2, tall = false, status = {}, plans = [] } = {}) =>
  suggestVehicles({ vehicles, statusOf: id => status[id] || "ready", plans, date: "2026-12-23", trip, markets, tall })
    .map(r => r.vehicle.id);

test("small shuttle load picks an Odyssey", () => {
  assert.strictEqual(run({ markets: 2 })[0], "odyssey-1");
});
test("4-5 market load with flowers picks Dooley", () => {
  assert.strictEqual(run({ markets: 5, tall: true })[0], "dooley");
});
test("broken vehicles are never suggested", () => {
  const r = run({ markets: 2, status: { "odyssey-1": "dead_battery", "odyssey-2": "needs_repair" } });
  assert.ok(!r.includes("odyssey-1") && !r.includes("odyssey-2"));
});
test("box truck is never used to shuttle between farms", () => {
  assert.ok(!run({ markets: 6 }).includes("box-truck"));
});
test("shared pickups are never suggested for produce", () => {
  for (const trip of ["shuttle", "market"]) {
    const r = run({ trip, markets: 1 });
    assert.ok(!r.includes("white-f150") && !r.includes("red-f350"));
  }
});
test("a vehicle already planned that day drops behind a free one", () => {
  const r = run({ markets: 2, plans: [{ plan_date: "2026-12-23", vehicle_id: "odyssey-1" }] });
  assert.strictEqual(r[0], "odyssey-2");
});
test("too-big load returns nothing", () => {
  assert.deepStrictEqual(run({ markets: 20 }), []);
});
