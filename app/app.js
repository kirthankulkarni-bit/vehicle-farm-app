let STATUSES = [], CARGO = [];
let cardFilter = null;   // { label, test(vehicle) } chosen by tapping a summary pill
const STALE_HOURS = 24;   // a card is flagged if nobody has checked the vehicle in for this long
let map, markers = {}, placeLayer;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const vehicles = () => Store.vehicles();
const locations = () => Store.locations();
const locName = id => (locations().find(l => l.id === id) || {}).name || id || "Unknown";
const vehName = id => (vehicles().find(v => v.id === id) || {}).name || id;
const statusOf = id => STATUSES.find(s => s.id === id) || STATUSES[0];
const myName = () => localStorage.getItem("pvf-name") || "";
const localISODate = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const ago = iso => {
  if (!iso) return "never";
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return m + " min ago";
  if (m < 1440) { const h = Math.round(m / 60); return h + (h === 1 ? " hour ago" : " hours ago"); }
  const d = Math.round(m / 1440); return d + (d === 1 ? " day ago" : " days ago");
};

// Distance in metres between two lat/lng points.
function distance(a, b) {
  const R = 6371000, r = x => x * Math.PI / 180;
  const dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
// Name a GPS fix after the nearest known place, if it is inside that place's circle.
function nearestLocation(pos) {
  let best = null;
  for (const l of locations()) {
    if (l.lat == null) continue;
    const d = distance(pos, l);
    if (d <= (l.radius_m || 300) && (!best || d < best.d)) best = { id: l.id, d };
  }
  return best && best.id;
}

function options(sel, items, blank) {
  sel.innerHTML = (blank ? `<option value="">${esc(blank)}</option>` : "") +
    items.map(i => `<option value="${esc(i.id)}">${esc(i.label || i.name)}</option>`).join("");
}

function showBanner(text, kind = "info") {
  const b = $("#banner");
  if (!text) { b.hidden = true; return; }
  b.textContent = text; b.className = kind; b.hidden = false;
}

function card(v) {
  const last = Store.latestCheckin(v.id);
  const st = statusOf(Store.status(v.id));
  const el = document.createElement("article");
  const stale = !last || Date.now() - new Date(last.created_at) > STALE_HOURS * 3600e3;
  el.className = "card" + (stale ? " stale" : "");
  el.innerHTML = `
    <div class="card-top">
      <strong>${esc(v.name)}</strong>
      <span class="badge" style="background:${st.color}">${esc(st.label)}</span>
    </div>
    <div class="muted">${esc(v.type)}${v.has_trailer ? " · trailer" : ""}</div>
    <div class="where">📍 ${last ? (last.location_id ? esc(locName(last.location_id)) : "GPS point") : "No check-in yet"}
      ${last && last.heading_to ? ` → ${esc(locName(last.heading_to))}` : ""}</div>
    ${v.owner_group === "shared-nephew" && last && last.person_name ? `<div class="who-has">🙋 Last with <b>${esc(last.person_name)}</b></div>` : ""}
    <div class="muted">${last ? `${ago(last.created_at)}${last.person_name ? " by " + esc(last.person_name) : ""}${last.pending ? " · waiting for signal" : ""}` : ""}</div>
    ${last && last.cargo && last.cargo.length ? `<div class="cargo">${last.cargo.map(c => esc((CARGO.find(x => x.id === c) || {}).label || c)).join(", ")}</div>` : ""}
    ${last && last.note ? `<div class="muted">“${esc(last.note)}”</div>` : ""}
    ${stale && last ? `<div class="stale-note">Not checked in for ${ago(last.created_at).replace(" ago", "")}. It may have moved.</div>` : ""}
    <button class="primary">I moved this vehicle</button>`;
  el.querySelector("button").onclick = () => openCheckin(v);
  el.querySelector("strong").onclick = () => openDetail(v);
  return el;
}

// One line at the top: how many vehicles are at each place right now.
function renderSummary() {
  const counts = {}; let problems = 0;
  vehicles().forEach(v => {
    const where = placeLabel(v);
    counts[where] = (counts[where] || 0) + 1;
    if (["needs_repair", "dead_battery", "out_of_service"].includes(Store.status(v.id))) problems++;
  });
  const pills = Object.entries(counts).sort((a, b) => b[1] - a[1])
    .map(([k, n]) => `<button type="button" class="pill${cardFilter && cardFilter.label === k ? " on" : ""}" data-place="${esc(k)}"><b>${n}</b> ${esc(k)}</button>`).join("") +
    (problems ? `<button type="button" class="pill warn${cardFilter && cardFilter.label === "attention" ? " on" : ""}" data-attention="1"><b>${problems}</b> need attention</button>` : "") +
    (cardFilter ? `<button type="button" class="pill clear" data-clear="1">Show all ✕</button>` : "");
  $("#summary").innerHTML = pills;
  $("#summary").querySelectorAll(".pill").forEach(b => b.onclick = () => {
    if (b.dataset.clear || (cardFilter && (cardFilter.label === b.dataset.place || (b.dataset.attention && cardFilter.label === "attention")))) cardFilter = null;
    else if (b.dataset.attention) cardFilter = { label: "attention", test: v => ["needs_repair", "dead_battery", "out_of_service"].includes(Store.status(v.id)) };
    else { const place = b.dataset.place; cardFilter = { label: place, test: v => placeLabel(v) === place }; }
    renderCards();
  });
}

function placeLabel(v) {
  const c = Store.latestCheckin(v.id);
  return c ? (c.location_id ? locName(c.location_id) : "Elsewhere") : "Unknown";
}

function renderCards() {
  renderSummary();
  $("#cards-shared").innerHTML = ""; $("#cards-farm").innerHTML = "";
  const list = vehicles().filter(v => !cardFilter || cardFilter.test(v));
  list.forEach(v => $(v.owner_group === "shared-nephew" ? "#cards-shared" : "#cards-farm").appendChild(card(v)));
  $("#h-shared").hidden = !list.some(v => v.owner_group === "shared-nephew");
  $("#h-farm").hidden = !list.some(v => v.owner_group !== "shared-nephew");
}

function drawPlaces() {
  placeLayer.clearLayers();
  locations().filter(l => l.lat != null).forEach(l =>
    L.circle([l.lat, l.lng], { radius: l.radius_m || 300, color: l.kind === "farm" ? "#2e7d32" : "#6a1b9a", weight: 1 })
      .addTo(placeLayer).bindTooltip(esc(l.name)));
}

function renderMap() {
  if (!map) {
    map = L.map("map").setView([39.05, -77.4], 9);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19, attribution: "&copy; OpenStreetMap contributors"
    }).addTo(map);
    placeLayer = L.layerGroup().addTo(map);
    drawPlaces();
  }
  Object.values(markers).forEach(m => m.remove());
  markers = {};
  vehicles().forEach(v => {
    const c = Store.latestCheckin(v.id);
    if (!c || c.lat == null) return;
    markers[v.id] = L.marker([c.lat, c.lng]).addTo(map)
      .bindTooltip(esc(v.name), { permanent: true, direction: "right", offset: [10, -20] })
      .bindPopup(`<b>${esc(v.name)}</b><br>${esc(statusOf(Store.status(v.id)).label)}<br>${ago(c.created_at)}${c.person_name ? " by " + esc(c.person_name) : ""}`);
  });
  setTimeout(() => map.invalidateSize(), 50);
  if (!renderMap.fitted) {
    const pts = locations().filter(l => l.kind === "farm" && l.lat != null).map(l => [l.lat, l.lng])
      .concat(Object.values(markers).map(m => m.getLatLng()));
    if (pts.length) map.fitBounds(pts, { padding: [30, 30], maxZoom: 13 });
    renderMap.fitted = true;
  }
}

function renderPlan() {
  const board = $("#plan-board");
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const days = [...Array(7)].map((_, i) => { const d = new Date(today); d.setDate(d.getDate() + i); return d; });
  const plans = Store.plans();
  const warn = planWarnings(plans, id => { const c = Store.latestCheckin(id); return c && c.location_id; },
    id => Store.status(id), vehName, locName);
  board.innerHTML = days.map(d => {
    const key = localISODate(d);
    const items = plans.filter(p => p.plan_date === key);
    return `<div class="day"><h3>${d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</h3>
      ${items.length ? items.map(p => `<div class="plan">
        <b>${esc(vehName(p.vehicle_id))}</b>
        ${p.from_location ? esc(locName(p.from_location)) + " → " : "→ "}${esc(locName(p.to_location))}
        ${p.depart_time ? " · " + esc(String(p.depart_time).slice(0, 5)) : ""}
        ${p.purpose ? `<div class="muted">${esc(p.purpose)}</div>` : ""}
        ${(warn[p.id] || []).map(w => `<div class="plan-warn">⚠ ${esc(w)}</div>`).join("")}
        <button class="link" data-del="${esc(p.id)}">remove</button></div>`).join("") : `<div class="muted">Nothing planned</div>`}
    </div>`;
  }).join("");
  renderOutlook();
  board.querySelectorAll("[data-del]").forEach(b => b.onclick = () =>
    Store.removePlan(+b.dataset.del).then(renderPlan).catch(e => showBanner("Couldn't remove plan: " + e.message, "error")));
}

function renderOutlook() {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const dates = [...Array(7)].map((_, i) => { const d = new Date(today); d.setDate(d.getDate() + i); return d; });
  const days = dates.map(localISODate);
  const vs = vehicles();
  const proj = projectedLocations(vs.map(v => v.id), Store.plans(), days,
    id => { const c = Store.latestCheckin(id); return c && c.location_id; });
  const short = id => { const l = locations().find(x => x.id === id); return l ? (l.short_name || l.name) : "?"; };
  $("#outlook-table").innerHTML =
    `<thead><tr><th></th>${dates.map(d => `<th>${esc(d.toLocaleDateString(undefined, { weekday: "short" }))}<br><span class="muted">${d.getDate()}</span></th>`).join("")}</tr></thead>
     <tbody>${vs.map(v => `<tr><th>${esc(v.name)}</th>${proj[v.id].map(c =>
       `<td class="${c.moved ? "moved" : ""} k-${esc(c.at || "none")}">${c.at ? esc(short(c.at)) : "?"}</td>`).join("")}</tr>`).join("")}</tbody>`;
}

function renderPending() {
  const n = Store.pendingCount(), off = Store.offlineSince();
  const parts = [];
  if (off) parts.push(`No signal. Showing what this phone last saw (${ago(off)}).`);
  if (n) parts.push(`${n} check-in${n > 1 ? "s" : ""} saved on this phone, will send when there's signal.`);
  showBanner(parts.join(" "));
}

let pendingFix = null, gpsRequest = 0;
function openCheckin(v) {
  const f = $("#checkin-form"), dlg = $("#checkin");
  $("#ci-title").textContent = `Check in: ${v.name}`;
  f.status.value = Store.status(v.id);
  f.to.value = ""; f.note.value = ""; f.at.value = "";
  // If today's plan has a trip for this vehicle, pre-fill where it's heading.
  const today = localISODate(new Date());
  const planned = Store.plans().find(p => p.vehicle_id === v.id && p.plan_date === today);
  if (planned) f.to.value = planned.to_location;
  f.querySelectorAll("#ci-cargo input").forEach(i => i.checked = false);
  const tip = () => $("#key-tip").hidden = !!f.to.value || f.status.value === "in_use";
  f.to.onchange = tip; f.status.onchange = tip; tip();
  pendingFix = null;
  const myRequest = ++gpsRequest;   // ignore a GPS answer that arrives after this dialog is gone
  let pickedByHand = false;
  f.at.onchange = () => { pickedByHand = true; };
  $("#ci-gps").textContent = "Getting location…";
  if ("geolocation" in navigator) {
    navigator.geolocation.getCurrentPosition(p => {
      if (myRequest !== gpsRequest || !dlg.open) return;
      pendingFix = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy_m: p.coords.accuracy };
      const near = nearestLocation(pendingFix);
      if (near && !pickedByHand) f.at.value = near;
      $("#ci-gps").textContent = `GPS ±${Math.round(p.coords.accuracy)} m${near ? " · at " + locName(near) : ""}`;
    }, err => { if (myRequest !== gpsRequest) return; $("#ci-gps").textContent = "No GPS (" + err.message + "). Pick the place below."; },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
  } else $("#ci-gps").textContent = "This device has no GPS. Pick the place below.";
  dlg.onclose = async () => {
    if (dlg.returnValue !== "save") return;
    const at = f.at.value || null;
    const loc = locations().find(l => l.id === at);
    // If GPS failed but they picked a place, put the pin on that place.
    const fix = pendingFix || (loc && loc.lat != null ? { lat: loc.lat, lng: loc.lng, accuracy_m: null } : {});
    try {
      await Store.addCheckin({
        vehicle_id: v.id, person_name: myName() || null,
        lat: fix.lat ?? null, lng: fix.lng ?? null, accuracy_m: fix.accuracy_m ?? null,
        location_id: at, heading_to: f.to.value || null, status: f.status.value,
        cargo: [...f.querySelectorAll("#ci-cargo input:checked")].map(i => i.value), note: f.note.value || null
      });
    } catch (e) { showBanner("Check-in not saved: " + e.message, "error"); return; }
    renderAll();
  };
  dlg.showModal();
}

function renderSuggestions(e) {
  e.preventDefault();
  const sf = $("#suggest-form");
  const res = suggestVehicles({
    vehicles: vehicles(), statusOf: id => Store.status(id), plans: Store.plans(),
    date: sf.date.value, trip: sf.trip.value, markets: +sf.markets.value, tall: sf.tall.checked
  });
  const box = $("#suggestions");
  if (!res.length) { box.innerHTML = `<p class="muted">No ready vehicle is big enough. Try splitting the load.</p>`; return; }
  box.innerHTML = res.map((r, i) => `<div class="suggestion">
      <b>${i === 0 ? "Best: " : ""}${esc(r.vehicle.name)}</b>
      <div class="muted">${r.reasons.map(esc).join(" · ")}</div>
      <button type="button" class="link use" data-id="${esc(r.vehicle.id)}">Plan it</button></div>`).join("");
  box.querySelectorAll(".use").forEach(b => b.onclick = () => {
    const pf = $("#plan-form");
    pf.vehicle.value = b.dataset.id; pf.date.value = sf.date.value;
    if (sf.trip.value === "shuttle") { pf.from.value = "wheatland"; pf.to.value = "vienna"; }
    pf.purpose.value = `${sf.markets.value} market load`;
    pf.scrollIntoView({ behavior: "smooth" });
  });
}

function openDetail(v) {
  const dlg = $("#detail");
  $("#d-title").textContent = v.name;
  const cap = v.capacity_markets ? `about ${v.capacity_markets} market${v.capacity_markets > 1 ? "s" : ""} per load${v.capacity_estimated ? " (estimate)" : ""}` : "";
  $("#d-info").innerHTML = [esc(v.type), cap && esc(cap), v.notes && esc(v.notes)].filter(Boolean).join("<br>");
  const hist = Store.history(v.id, 10);
  $("#d-history").innerHTML = hist.length ? hist.map(c => `<li>
      <b>${c.location_id ? esc(locName(c.location_id)) : "GPS point"}</b>${c.heading_to ? " → " + esc(locName(c.heading_to)) : ""}
      <span class="muted">${new Date(c.created_at).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })}
      ${c.person_name ? " · " + esc(c.person_name) : ""} · ${esc(statusOf(c.status).label)}${c.note ? " · “" + esc(c.note) + "”" : ""}</span></li>`).join("")
    : "<li class='muted'>No check-ins yet</li>";
  const last = Store.latestCheckin(v.id);
  $("#d-map").hidden = !(last && last.lat != null);
  dlg.onclose = () => { if (dlg.returnValue === "map") showOnMap(v.id); };
  dlg.showModal();
}

function showTab(name) {
  document.querySelectorAll("nav button, .tab").forEach(x => x.classList.remove("active"));
  document.querySelector(`nav button[data-tab=${name}]`).classList.add("active");
  $("#tab-" + name).classList.add("active");
  if (name === "map") renderMap();
}

function showOnMap(id) {
  showTab("map");
  const c = Store.latestCheckin(id);
  if (c && c.lat != null) { map.setView([c.lat, c.lng], 14); markers[id] && markers[id].openPopup(); }
}

// Move a place's circle to where the phone is now (the starting coordinates are approximate).
function setupFixPlace() {
  const box = $("#fix-place"), sel = box.querySelector("select"), rad = box.querySelector("input[name=radius]");
  options(sel, locations().filter(l => ["farm", "market", "partner_farm", "service"].includes(l.kind)));
  const sync = () => { const l = locations().find(x => x.id === sel.value); rad.value = (l && l.radius_m) || 300; };
  sel.onchange = sync; sync();
  $("#fix-btn").onclick = () => {
    const msg = $("#fix-msg");
    if (!("geolocation" in navigator)) { msg.textContent = "This device has no GPS."; return; }
    msg.textContent = "Getting location…";
    navigator.geolocation.getCurrentPosition(async p => {
      if (p.coords.accuracy > 100) { msg.textContent = `GPS is only accurate to ±${Math.round(p.coords.accuracy)} m. Try again outside.`; return; }
      const fix = { lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6), radius_m: Math.max(50, Math.min(3000, +rad.value || 300)) };
      try {
        await Store.updatePlace(sel.value, fix);
        msg.textContent = `Saved. ${locName(sel.value)} is now where you are standing.`;
        if (map) { drawPlaces(); map.setView([fix.lat, fix.lng], 15); }
      } catch (e) { msg.textContent = "Not saved: " + e.message; }
    }, err => { msg.textContent = "No GPS: " + err.message; }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  };
}

async function addUsualTrips() {
  const rows = newTemplateRows(Store.plans(), weeklyTemplate());
  if (!rows.length) { showBanner("The usual trips are already on the board."); return; }
  try { for (const r of rows) await Store.addPlan(r); showBanner(`Added ${rows.length} usual trip${rows.length > 1 ? "s" : ""}. Change or remove any that don't fit this week.`); }
  catch (e) { showBanner("Couldn't add trips: " + e.message, "error"); }
  renderPlan();
}

function downloadCSV() {
  const csv = checkinsCSV(Store.allCheckins(), vehName, locName);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = `pvf-checkins-${localISODate(new Date())}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function renderAll() { renderCards(); renderPlan(); renderPending(); if (map) renderMap(); }

function askName(force) {
  const dlg = $("#name-dialog"), f = $("#name-form");
  f.name.value = myName();
  $("#signout-btn").hidden = Store.mode !== "supabase";
  dlg.onclose = async () => {
    if (dlg.returnValue === "signout") { await Store.signOut(); location.reload(); return; }
    if (dlg.returnValue === "save" && f.name.value.trim()) localStorage.setItem("pvf-name", f.name.value.trim());
    setWho();
    if (force && !myName()) askName(true);
    else if (force) openFromLink();
  };
  dlg.showModal();
}
// A dashboard sticker links to ?v=<vehicle id>, which opens that vehicle's check-in.
function openFromLink() {
  const id = new URLSearchParams(location.search).get("v");
  if (!id) return;
  history.replaceState(null, "", location.pathname);
  const v = vehicles().find(x => x.id === id);
  if (v) openCheckin(v);
}

function setWho() { $("#who").textContent = myName() ? "👤 " + myName() : "Set your name"; }

async function showLogin() {
  $("#login").hidden = false;
  const f = $("#login-form");
  return new Promise(resolve => {
    f.onsubmit = async e => {
      e.preventDefault();
      $("#login-error").textContent = "";
      try { await Store.signIn(f.password.value); $("#login").hidden = true; resolve(); }
      catch (err) { $("#login-error").textContent = /invalid/i.test(err.message) ? "Wrong password." : err.message; }
    };
  });
}

// Nudge people to put the app on their home screen, once. iPhones have no install
// prompt, so they get instructions instead.
let installEvent = null;
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvent = e; setupInstallHint(); });
function setupInstallHint() {
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  if (standalone || localStorage.getItem("pvf-install-dismissed")) return;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (!ios && !installEvent) return;
  $("#install").hidden = false;
  $("#install-text").textContent = ios
    ? "Put this app on your home screen: tap the Share button, then “Add to Home Screen”."
    : "Put this app on your home screen for one-tap check-ins.";
  $("#install-btn").hidden = !installEvent;
  $("#install-btn").onclick = async () => { installEvent.prompt(); await installEvent.userChoice; installEvent = null; $("#install").hidden = true; };
  $("#install-close").onclick = () => { localStorage.setItem("pvf-install-dismissed", "1"); $("#install").hidden = true; };
}

async function init() {
  [STATUSES, CARGO] = await Promise.all(["statuses.json", "cargo-categories.json"].map(Store.fetchJSON));
  await Store.init(renderAll);
  if (await Store.needsLogin()) await showLogin();
  try { await Store.load(); }
  catch (e) { showBanner("Couldn't load farm data: " + e.message, "error"); }
  $("#app").hidden = false;

  const f = $("#checkin-form");
  options(f.at, locations(), "GPS point only");
  options(f.to, locations(), "—");
  options(f.status, STATUSES);
  $("#ci-cargo").insertAdjacentHTML("beforeend",
    CARGO.map(c => `<label class="chip"><input type="checkbox" value="${esc(c.id)}">${esc(c.label)}</label>`).join(""));

  const pf = $("#plan-form");
  options(pf.vehicle, vehicles()); options(pf.from, locations(), "From (optional)"); options(pf.to, locations());
  pf.date.value = localISODate(new Date());
  pf.onsubmit = async e => {
    e.preventDefault();
    try {
      await Store.addPlan({ vehicle_id: pf.vehicle.value, plan_date: pf.date.value, from_location: pf.from.value || null,
        to_location: pf.to.value, depart_time: pf.time.value || null, purpose: pf.purpose.value || null });
      pf.purpose.value = ""; renderPlan();
    } catch (err) { showBanner("Plan not saved: " + err.message, "error"); }
  };
  const sf = $("#suggest-form");
  sf.date.value = localISODate(new Date());
  sf.onsubmit = renderSuggestions;

  document.querySelectorAll("nav button").forEach(b => b.onclick = () => showTab(b.dataset.tab));
  $("#template-btn").onclick = addUsualTrips;
  setupFixPlace();
  $("#csv-btn").onclick = downloadCSV;
  if (Store.mode === "local") {
    $("#local-tools").hidden = false;
    $("#mode-note").textContent = "Device-only mode: data is saved on this phone and not shared.";
    $("#demo-btn").onclick = () => { const d = demoData(); Store.loadDemo(d.checkins, d.plans); renderAll(); showBanner("Demo data loaded."); };
    $("#clear-btn").onclick = () => { Store.clearLocal(); renderAll(); showBanner("This device's data was cleared."); };
  } else {
    $("#mode-note").textContent = "Shared mode: everyone signed in to the farm login sees the same data.";
  }
  $("#who").onclick = () => askName(false);
  setWho();
  setupInstallHint();
  renderAll();
  if (!myName()) askName(true);
  else openFromLink();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
}
init();
