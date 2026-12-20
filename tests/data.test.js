const test = require("node:test");
const assert = require("node:assert");
const vehicles = require("../app/data/vehicles.json");
const locations = require("../app/data/locations.json");
const statuses = require("../app/data/statuses.json");

test("ids are unique", () => {
  for (const list of [vehicles, locations, statuses]) {
    const ids = list.map(x => x.id);
    assert.strictEqual(new Set(ids).size, ids.length);
  }
});
test("every vehicle has the fields the app needs", () => {
  for (const v of vehicles) {
    assert.ok(v.id && v.name && v.type, v.id);
    assert.ok(["farm", "shared-nephew"].includes(v.owner_group), v.id);
    assert.ok(["small", "medium", "large", "xlarge"].includes(v.capacity), v.id);
  }
});
test("places with coordinates are in the DC / northern Virginia area", () => {
  for (const l of locations.filter(l => l.lat != null)) {
    assert.ok(l.lat > 38.7 && l.lat < 39.4 && l.lng > -78 && l.lng < -76.8, l.id);
  }
});
