// Data layer. Two backends with the same functions:
//  - Local: saves on this device only (used when config.js has no Supabase keys)
//  - Supabase: shared live data for the whole farm (tables in db/schema.sql)
// app.js only talks to `Store`, never to Supabase directly.

const Store = (() => {
  const cfg = window.FARM_CONFIG;
  const LOCAL_KEY = "pvf-vehicles-v1";
  const QUEUE_KEY = "pvf-pending-checkins";
  const SNAPSHOT_KEY = "pvf-last-shared-data";   // last data seen from Supabase, for opening with no signal
  const useSupabase = !!(cfg.supabaseUrl && cfg.supabaseKey && window.supabase);
  let sb = null;
  let onChange = () => {};
  let cache = { vehicles: [], locations: [], checkins: [], plans: [], status: {} };

  const byNewest = (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at);
  const fetchJSON = name => fetch(cfg.dataPath + name).then(r => r.json());
  const todayISO = () => { const d = new Date(); d.setDate(d.getDate() - 1); return d.toISOString().slice(0, 10); };

  // ---------- Local backend ----------
  const local = {
    read() { try { return JSON.parse(localStorage.getItem(LOCAL_KEY)) || {}; } catch (e) { return {}; } },
    write() { localStorage.setItem(LOCAL_KEY, JSON.stringify({ checkins: cache.checkins, plans: cache.plans, status: cache.status, placeFixes: cache.placeFixes || {} })); },
    async load() {
      const s = local.read();
      cache.checkins = s.checkins || []; cache.plans = s.plans || []; cache.status = s.status || {};
      cache.placeFixes = s.placeFixes || {};
      [cache.vehicles, cache.locations] = await Promise.all([fetchJSON("vehicles.json"), fetchJSON("locations.json")]);
      cache.locations.forEach(l => Object.assign(l, cache.placeFixes[l.id] || {}));
    },
    async addCheckin(c) {
      c.created_at = new Date().toISOString();
      cache.checkins.push(c);
      if (c.status) cache.status[c.vehicle_id] = c.status;
      local.write();
    },
    async addPlan(p) { p.id = Date.now(); cache.plans.push(p); local.write(); },
    async removePlan(id) { cache.plans = cache.plans.filter(p => p.id !== id); local.write(); },
    async updatePlace(id, fix) {
      cache.placeFixes = cache.placeFixes || {};
      cache.placeFixes[id] = fix;
      Object.assign(cache.locations.find(l => l.id === id), fix);
      local.write();
    },
  };

  // ---------- Supabase backend ----------
  const remote = {
    async loadVehicles() {
      const { data, error } = await sb.from("vehicles").select("*").order("name");
      if (error) throw error;
      cache.vehicles = data;
      cache.status = Object.fromEntries(data.map(v => [v.id, v.status]));
    },
    async loadCheckins() {
      const since = new Date(Date.now() - 30 * 864e5).toISOString();
      const { data, error } = await sb.from("check_ins").select("*")
        .gte("created_at", since).order("created_at", { ascending: false }).limit(1000);
      if (error) throw error;
      cache.checkins = data.concat(queue.read().map(q => ({ ...q, pending: true })));
    },
    async loadPlans() {
      const { data, error } = await sb.from("plans").select("*").gte("plan_date", todayISO());
      if (error) throw error;
      cache.plans = data;
    },
    async load() {
      try {
        const { data, error } = await sb.from("locations").select("*").order("name");
        if (error) throw error;
        cache.locations = data;
        await Promise.all([remote.loadVehicles(), remote.loadCheckins(), remote.loadPlans()]);
        remote.saveSnapshot();
      } catch (e) {
        // No signal: open with the last data this phone saw, if any.
        const snap = remote.readSnapshot();
        if (!snap) throw e;
        Object.assign(cache, snap.cache);
        remote.showPending();
        cache.offlineSince = snap.saved_at;
      }
    },
    saveSnapshot() {
      const { locations, vehicles, plans, status } = cache;
      const checkins = cache.checkins.filter(c => !c.pending);
      try { localStorage.setItem(SNAPSHOT_KEY, JSON.stringify({ saved_at: new Date().toISOString(), cache: { locations, vehicles, plans, status, checkins } })); }
      catch (e) { /* storage full: not critical */ }
    },
    readSnapshot() { try { return JSON.parse(localStorage.getItem(SNAPSHOT_KEY)); } catch (e) { return null; } },
    subscribe() {
      sb.channel("farm")
        .on("postgres_changes", { event: "*", schema: "public", table: "check_ins" }, () => remote.loadCheckins().then(onChange))
        .on("postgres_changes", { event: "*", schema: "public", table: "plans" }, () => remote.loadPlans().then(onChange))
        .on("postgres_changes", { event: "*", schema: "public", table: "vehicles" }, () => remote.loadVehicles().then(onChange))
        .subscribe();
      // Catch up after the phone wakes up or gets signal back.
      document.addEventListener("visibilitychange", () => { if (!document.hidden) remote.refresh(); });
      window.addEventListener("online", () => queue.flush().then(remote.refresh));
    },
    async refresh() {
      try {
        await Promise.all([remote.loadVehicles(), remote.loadCheckins(), remote.loadPlans()]);
        if (!cache.locations.length || cache.offlineSince) {
          const r = await sb.from("locations").select("*").order("name");
          if (!r.error) cache.locations = r.data;
        }
        cache.offlineSince = null;
        remote.saveSnapshot();
        onChange();
      }
      catch (e) {
        console.warn("refresh failed", e);
        remote.showPending();
        onChange();
      }
    },
    async insertCheckin(c) {
      // A check-in queued with no signal keeps the time it was made, not the time it was sent.
      const row = { ...c }; delete row.pending;
      if (!row.created_at) delete row.created_at;
      const { error } = await sb.from("check_ins").insert(row);
      if (error) throw error;
      // The check-in is saved now. If the status update fails, don't throw: a retry would
      // save the check-in twice. The next check-in fixes the status anyway.
      if (c.status) {
        const r = await sb.from("vehicles").update({ status: c.status }).eq("id", c.vehicle_id);
        if (r.error) console.warn("status not updated", r.error);
      }
    },
    async addCheckin(c) {
      try {
        await remote.insertCheckin(c);
      } catch (e) {
        // No signal (common at the farm): keep it on the phone and send it when back online.
        // Show it right away; don't wait for a refresh that can't reach the server.
        if (navigator.onLine === false || /fetch|network/i.test(e.message || "")) {
          queue.push(c);
          remote.showPending();
          return;
        }
        throw e;
      }
      await remote.refresh();
    },
    showPending() {
      cache.checkins = cache.checkins.filter(c => !c.pending).concat(queue.read().map(q => ({ ...q, pending: true })));
      for (const q of queue.read()) if (q.status) cache.status[q.vehicle_id] = q.status;
    },
    async addPlan(p) {
      const { error } = await sb.from("plans").insert(p);
      if (error) throw error;
      await remote.loadPlans();
    },
    async removePlan(id) {
      const { error } = await sb.from("plans").delete().eq("id", id);
      if (error) throw error;
      await remote.loadPlans();
    },
    async updatePlace(id, fix) {
      const { error } = await sb.from("locations").update(fix).eq("id", id);
      if (error) throw error;
      Object.assign(cache.locations.find(l => l.id === id), fix);
    },
  };

  // Check-ins made with no signal wait here until the phone is back online.
  const queue = {
    read() { try { return JSON.parse(localStorage.getItem(QUEUE_KEY)) || []; } catch (e) { return []; } },
    write(q) { localStorage.setItem(QUEUE_KEY, JSON.stringify(q)); },
    push(c) { const q = queue.read(); q.push({ ...c, created_at: new Date().toISOString() }); queue.write(q); },
    flushing: null,
    // Send waiting check-ins one at a time. Only one flush runs at once, so nothing is sent twice.
    flush() {
      if (queue.flushing) return queue.flushing;
      queue.flushing = (async () => {
        for (const c of queue.read()) {
          try { await remote.insertCheckin(c); }
          catch (e) { break; }   // still no signal: try again later
          queue.write(queue.read().filter(x => x.created_at !== c.created_at || x.vehicle_id !== c.vehicle_id));
        }
      })().finally(() => { queue.flushing = null; });
      return queue.flushing;
    },
  };

  const backend = useSupabase ? remote : local;

  return {
    mode: useSupabase ? "supabase" : "local",
    async init(changeHandler) {
      onChange = changeHandler || onChange;
      if (useSupabase) {
        sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey);
        // If the login expires or is signed out on another tab, go back to the sign-in screen.
        sb.auth.onAuthStateChange(event => { if (event === "SIGNED_OUT") location.reload(); });
      }
    },
    async needsLogin() {
      if (!useSupabase) return false;
      const { data } = await sb.auth.getSession();
      return !data.session;
    },
    async signIn(password) {
      const { error } = await sb.auth.signInWithPassword({ email: cfg.farmLoginEmail, password });
      if (error) throw error;
    },
    async signOut() { localStorage.removeItem(SNAPSHOT_KEY); if (sb) await sb.auth.signOut(); },
    async load() {
      await backend.load();
      if (useSupabase) { await queue.flush(); remote.subscribe(); }
    },
    fetchJSON,
    vehicles: () => cache.vehicles,
    locations: () => cache.locations,
    latestCheckin: id => cache.checkins.filter(c => c.vehicle_id === id).sort(byNewest)[0],
    history: (id, n = 5) => cache.checkins.filter(c => c.vehicle_id === id).sort(byNewest).slice(0, n),
    status: id => cache.status[id] || "ready",
    pendingCount: () => (useSupabase ? queue.read().length : 0),
    offlineSince: () => cache.offlineSince || null,
    plans: () => cache.plans.slice().sort((a, b) =>
      (a.plan_date + (a.depart_time || "")).localeCompare(b.plan_date + (b.depart_time || ""))),
    allCheckins: () => cache.checkins.slice().sort(byNewest),
    addCheckin: c => backend.addCheckin(c),
    // Device-only mode helpers for demos.
    loadDemo(checkins, plans) {
      if (useSupabase) throw new Error("Demo data only works in device-only mode");
      cache.checkins = checkins; cache.plans = plans;
      cache.status = {};
      for (const c of checkins.slice().sort((a, b) => a.created_at.localeCompare(b.created_at))) if (c.status) cache.status[c.vehicle_id] = c.status;
      local.write();
    },
    clearLocal() {
      if (useSupabase) return;
      cache.checkins = []; cache.plans = []; cache.status = {}; local.write();
    },
    addPlan: p => backend.addPlan(p),
    removePlan: id => backend.removePlan(id),
    updatePlace: (id, fix) => backend.updatePlace(id, fix),
  };
})();
