const test = require("node:test");
const assert = require("node:assert");
const { weeklyTemplate, newTemplateRows, demoData, checkinsCSV, nextWeekday } = require("../app/extras.js");
const vehicles = require("../app/data/vehicles.json");
const locations = require("../app/data/locations.json");
const vIds = new Set(vehicles.map(v => v.id)), lIds = new Set(locations.map(l => l.id));

test("nextWeekday returns today when today matches", () => {
  const wed = new Date(2026, 11, 23); // a Wednesday
  assert.strictEqual(nextWeekday(wed, 3).getDate(), 23);
  assert.strictEqual(nextWeekday(new Date(2026, 11, 24), 3).getDate(), 30);
});
test("weekly template is Wed, Thu, Fri and uses real ids", () => {
  const rows = weeklyTemplate(new Date(2026, 11, 20));
  assert.deepStrictEqual(rows.map(r => r.plan_date), ["2026-12-23", "2026-12-24", "2026-12-25"]);
  for (const r of rows) { assert.ok(vIds.has(r.vehicle_id)); assert.ok(lIds.has(r.to_location)); assert.ok(lIds.has(r.from_location)); }
});
test("template rows already on the board are skipped", () => {
  const rows = weeklyTemplate(new Date(2026, 11, 20));
  assert.strictEqual(newTemplateRows(rows, rows).length, 0);
  assert.strictEqual(newTemplateRows([rows[0]], rows).length, 2);
});
test("demo data only uses real vehicles, places and statuses", () => {
  const statuses = new Set(require("../app/data/statuses.json").map(s => s.id));
  const { checkins } = demoData(new Date());
  for (const c of checkins) {
    assert.ok(vIds.has(c.vehicle_id), c.vehicle_id);
    assert.ok(!c.location_id || lIds.has(c.location_id), c.location_id);
    assert.ok(statuses.has(c.status));
  }
  assert.deepStrictEqual(new Set(checkins.map(c => c.vehicle_id)), vIds);
});
test("CSV escapes quotes and commas", () => {
  const csv = checkinsCSV([{ created_at: "t", vehicle_id: "dooley", note: 'says "hi", ok', cargo: ["a", "b"] }], id => id, id => id);
  assert.ok(csv.includes('"says ""hi"", ok"'));
  assert.ok(csv.includes('"a; b"'));
  assert.strictEqual(csv.split("\r\n").length, 3);
});
