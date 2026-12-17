    // =========================================================================
    // WATCHLISTS & SIMULATOR ("lab"): named watchlists, saved practice portfolios,
    // and a comparison against the actual holdings. Stored in localStorage.
    // =========================================================================
    const STORAGE_LAB_KEY = "dashboard_lab_v1";
    const LAB_MAX_SIMS = 7, LAB_MAX_COMPARE = 4;
    // Slot 0 is always the actual portfolio. A simulation keeps its slot (and colour) for life.
    const LAB_COLORS = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"];
    const labToday = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
    const labDefault = () => ({ v: 1, nextId: 2, wl: 1, sim: null, watchlists: [{ id: 1, name: "Ideas", items: [] }], sims: [] });
    let labState = labDefault();
    let labConfirm = null;
    const labNum = v => { const n = typeof v === "number" ? v : parseFloat(String(v ?? "").replace(/\s/g, "").replace(",", ".")); return isFinite(n) ? n : null; };
    const labPos = v => Math.max(0, labNum(v) || 0);

    // Rebuilds state from untrusted JSON (localStorage or a backup file). Returns null if it is not lab data.
    function labClean(d) {
      if (!d || !Array.isArray(d.watchlists) || !Array.isArray(d.sims)) return null;
      const out = { v: 1, nextId: 1, wl: null, sim: null, watchlists: [], sims: [] };
      const ids = new Set(), slots = new Set();
      const id = v => { let n = Math.floor(labPos(v)) || 1; while (ids.has(n)) n++; ids.add(n); return n; };
      const ok = x => x && isFinite(Number(x.uid)) && x.name;
      const day = v => /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : labToday();
      d.watchlists.forEach(w => {
        if (!w) return;
        const n = id(w.id);
        if (w.id === d.wl) out.wl = n;
        out.watchlists.push({ id: n, name: String(w.name || "Watchlist").slice(0, 40), items: (Array.isArray(w.items) ? w.items : []).filter(ok).map(x => ({
          uid: Number(x.uid), name: String(x.name), added: day(x.added), price: labNum(x.price), target: labNum(x.target), note: String(x.note || "").slice(0, 200) })) });
      });
      d.sims.slice(0, LAB_MAX_SIMS).forEach(s => {
        if (!s) return;
        const n = id(s.id);
        if (s.id === d.sim) out.sim = n;
        let slot = Math.floor(labPos(s.slot));
        if (slot < 1 || slot > LAB_MAX_SIMS || slots.has(slot)) { slot = 1; while (slots.has(slot)) slot++; }
        slots.add(slot);
        out.sims.push({ id: n, name: String(s.name || "Simulation").slice(0, 40), slot, created: day(s.created), cash: labPos(s.cash), deposited: labPos(s.deposited), compare: Boolean(s.compare),
          items: (Array.isArray(s.items) ? s.items : []).filter(ok).map(x => ({ uid: Number(x.uid), name: String(x.name), units: labPos(x.units), cost: labPos(x.cost) })) });
      });
      if (!out.watchlists.length) out.watchlists.push({ id: id(1), name: "Ideas", items: [] });
      out.wl = out.wl || out.watchlists[0].id;
      out.sim = out.sim || (out.sims[0] ? out.sims[0].id : null);
      out.nextId = Math.max(0, ...ids) + 1;
      return out;
    }

    function labLoad() {
      try { labState = labClean(JSON.parse(localStorage.getItem(STORAGE_LAB_KEY) || "null")) || labDefault(); }
      catch (e) { console.warn("Could not load watchlists and simulations:", e); }
    }
    function labSave() {
      try { localStorage.setItem(STORAGE_LAB_KEY, JSON.stringify(labState)); paCheck(true); return true; }
      catch (e) { console.warn("Could not save watchlists and simulations:", e); showToast("Could not save in this browser. Use Save backup file."); return false; }
    }
    function labCommit() { labConfirm = null; labSave(); renderLab(); }

    // Ids can be reassigned when data is rebuilt, so the name decides which security an entry means.
    function labFind(all, x) { return all.find(a => a.uid === x.uid && a.name === x.name) || all.find(a => a.name === x.name) || null; }
    function labByName(all, text) {
      const q = String(text || "").trim().toLowerCase();
      if (!q) return null;
      const exact = all.find(a => a.name.toLowerCase() === q);
      if (exact) return exact;
      const part = all.filter(a => a.name.toLowerCase().includes(q));
      return part.length === 1 ? part[0] : null;
    }
    const labActiveWl = () => labState.watchlists.find(w => w.id === labState.wl) || labState.watchlists[0];
    const labActiveSim = () => labState.sims.find(s => s.id === labState.sim) || null;
    const labUnitSek = a => { const p = getHoldingUnitPrice(a); return p === null || p <= 0 ? null : p * getFxRateToHome(getHoldingCurrency(a)); };
    const labRound = (a, units) => a.assetType === "Fund" ? Math.round(units * 10000) / 10000 : Math.floor(units + 1e-9);

    // ---------------------------------------------------------------- portfolio maths
    function labRows(all, items) {
      const rows = [], missing = [];
      items.forEach(x => {
        const a = x.name ? labFind(all, x) : all.find(b => b.uid === x.uid);
        const px = a ? labUnitSek(a) : null;
        if (!a || px === null) { missing.push(x.name || (a && a.name) || "Unknown"); return; }
        const units = x.units, value = units * px, r = a.raw;
        const yieldPct = a.assetType === "Fund" ? 0 : (Number(r.divYield) || 0);
        const div = a.assetType === "Stock" && Number(r.divAmount) > 0 ? Number(r.divAmount) * units * getFxRateToHome(getHoldingCurrency(a)) : value * yieldPct / 100;
        const feePct = a.assetType === "Stock" ? 0 : (Number(r.fee) || 0);
        rows.push({ item: x, asset: a, units, px, amountSek: value, annualDivSek: div, yieldPct, feePct, annualFeeSek: value * feePct / 100, creditSek: value * (Number(a.leverage) || 0) / 100 });
      });
      const total = rows.reduce((s, r) => s + r.amountSek, 0);
      rows.forEach(r => { r.weightPct = total > 0 ? r.amountSek / total * 100 : 0; });
      return { rows, missing, total };
    }

    // Weighted return over the holdings that have data for the period; cov is the share of value covered.
    function labReturn(p, total, price) {
      let sum = 0, w = 0;
      p.rows.forEach(r => { const v = wn(r.asset.raw[total] ?? r.asset.raw[price]); if (v !== null) { sum += r.amountSek * v; w += r.amountSek; } });
      const cov = p.total > 0 ? w / p.total * 100 : 0;
      return { v: cov >= 50 ? sum / w : null, cov };
    }

    function labMetrics(p) {
      const sum = k => p.rows.reduce((s, r) => s + r[k], 0), grp = {};
      p.rows.forEach(r => { const c = r.asset.category; grp[c] = (grp[c] || 0) + r.weightPct; });
      const top = [...p.rows].sort((a, b) => b.weightPct - a.weightPct)[0], g = Object.entries(grp).sort((a, b) => b[1] - a[1])[0];
      const stress = i => { const x = advisorRun(p.rows, ADVISOR_SCENARIOS[i]); return x.tot > 0 ? (x.nv / x.tot - 1) * 100 : null; };
      const months = Array(12).fill(0);
      p.rows.forEach(r => { const m = getAssetPayoutMonths(r.asset); if (r.annualDivSek > 0) m.forEach(i => { months[i] += r.annualDivSek / m.length; }); });
      const div = sum("annualDivSek"), fee = sum("annualFeeSek"), T = p.total;
      return { total: T, n: p.rows.length, div, yld: T ? div / T * 100 : null, fee, feePct: T ? fee / T * 100 : null, top, grp: g, months,
        foreign: T ? p.rows.filter(r => advisorIsForeign(r.asset)).reduce((s, r) => s + r.weightPct, 0) : null,
        y1: labReturn(p, "y1T", "y1"), y3: labReturn(p, "y3T", "y3"), y5: labReturn(p, "y5T", "y5"), c20: stress(0), sek: stress(3) };
    }

    function labSimValue(all, s) {
      const p = labRows(all, s.items), total = p.total + s.cash;
      // With a price missing, the result would show a false loss, so it is left blank.
      const gain = p.missing.length ? null : total - s.deposited;
      return { p, total, gain, gainPct: gain !== null && s.deposited > 0 ? gain / s.deposited * 100 : null };
    }

    // ---------------------------------------------------------------- watchlist actions
    window.labSelectWl = id => { labState.wl = id; labCommit(); };
    window.labNewWl = () => { const id = labState.nextId++; labState.watchlists.push({ id, name: "Watchlist " + (labState.watchlists.length + 1), items: [] }); labState.wl = id; labCommit(); const e = document.getElementById("labWlName"); if (e) { e.focus(); e.select(); } };
    window.labRenameWl = v => { const n = v.trim(); if (n) labActiveWl().name = n.slice(0, 40); labCommit(); };
    window.labDeleteWl = () => {
      if (labConfirm !== "wl") { labConfirm = "wl"; renderLab(); return; }
      labState.watchlists = labState.watchlists.filter(w => w.id !== labActiveWl().id);
      if (!labState.watchlists.length) labState.watchlists.push({ id: labState.nextId++, name: "Ideas", items: [] });
      labState.wl = labState.watchlists[0].id; labCommit();
    };
    function labWatch(asset) {
      const w = labActiveWl();
      if (w.items.some(x => x.name === asset.name)) { showToast(asset.name + " is already in " + w.name + "."); return; }
      w.items.push({ uid: asset.uid, name: asset.name, added: labToday(), price: getHoldingUnitPrice(asset), target: null, note: "" });
      if (labSave()) showToast("Added " + asset.name + " to " + w.name + ".");
    }
    window.labWatchAddFromForm = () => {
      const e = document.getElementById("labWlPick"), a = labByName(getUnifiedAssets(), e.value);
      if (!a) { showToast("Pick a security from the suggestions."); return; }
      labWatch(a); e.value = ""; renderLab(); e.focus();
    };
    window.labToggleWatch = uid => {
      const a = getUnifiedAssets().find(x => x.uid === uid), w = labActiveWl();
      if (!a) return;
      if (w.items.some(x => x.name === a.name)) { w.items = w.items.filter(x => x.name !== a.name); if (labSave()) showToast("Removed " + a.name + " from " + w.name + "."); }
      else labWatch(a);
      if (activeTab === "overview") renderOverview(); else wfUpdate();
    };
    window.labWlSet = (i, k, v) => { const x = labActiveWl().items[i]; if (x) x[k] = k === "target" ? (labPos(v) || null) : v.slice(0, 200); labCommit(); };
    window.labWlRemove = i => { labActiveWl().items.splice(i, 1); labCommit(); };
    window.labWlToSim = i => {
      const x = labActiveWl().items[i];
      if (!x) return;
      if (!labActiveSim() && !labCreateSim("New simulation", [])) return;
      labCommit();
      document.getElementById("labSimPick").value = x.name;
      const e = document.getElementById("labSimAmount"); e.scrollIntoView({ block: "center" }); e.focus(); e.select();
    };

    // ---------------------------------------------------------------- simulation actions
    function labCreateSim(name, items) {
      if (labState.sims.length >= LAB_MAX_SIMS) { showToast("You can keep up to " + LAB_MAX_SIMS + " simulations. Delete one first."); return null; }
      let slot = 1; while (labState.sims.some(s => s.slot === slot)) slot++;
      const s = { id: labState.nextId++, name, slot, created: labToday(), cash: 0, deposited: items.reduce((t, x) => t + x.cost, 0), items, compare: labState.sims.filter(x => x.compare).length < LAB_MAX_COMPARE };
      labState.sims.push(s); labState.sim = s.id;
      return s;
    }
    window.labNewSim = kind => {
      const all = getUnifiedAssets();
      let items = [], name = "Simulation " + (labState.sims.length + 1), skipped = 0;
      if (kind !== "empty") {
        const src = kind === "holdings" ? holdingsState.items.map(h => ({ uid: h.uid, units: Number(h.qty) || 0 }))
          : portfolioState.basketIds.map(uid => ({ uid, sek: portfolioState.capital * (Number(portfolioState.allocations[uid]) || 0) / 100 }));
        src.forEach(x => {
          const a = all.find(b => b.uid === x.uid), px = a ? labUnitSek(a) : null;
          const units = px === null ? 0 : (x.units !== undefined ? x.units : labRound(a, x.sek / px));
          if (units > 0) items.push({ uid: a.uid, name: a.name, units, cost: units * px }); else skipped++;
        });
        name = kind === "holdings" ? "My holdings, changed" : "60/40 basket";
      }
      if (!labCreateSim(name, items)) return;
      labCommit();
      if (skipped) showToast(skipped + " position(s) left out: no price, or the amount is under one share.");
    };
    window.labSelectSim = id => { labState.sim = id; labCommit(); };
    window.labRenameSim = v => { const n = v.trim(); if (n) labActiveSim().name = n.slice(0, 40); labCommit(); };
    window.labDeleteSim = () => {
      if (labConfirm !== "sim") { labConfirm = "sim"; renderLab(); return; }
      labState.sims = labState.sims.filter(s => s.id !== labState.sim);
      labState.sim = labState.sims[0] ? labState.sims[0].id : null; labCommit();
    };
    window.labToggleCompare = (id, on) => {
      const s = labState.sims.find(x => x.id === id);
      if (on && labState.sims.filter(x => x.compare).length >= LAB_MAX_COMPARE) showToast("Compare up to " + LAB_MAX_COMPARE + " simulations at a time.");
      else s.compare = on;
      labCommit();
    };

    // Buys use the simulation's cash first, then new money. Sales go to cash, so realised results are kept.
    function labTrade(sim, asset, newUnits) {
      const px = labUnitSek(asset);
      if (px === null) { showToast(asset.name + " has no price, so it cannot be simulated."); return false; }
      let x = sim.items.find(i => i.name === asset.name);
      const old = x ? x.units : 0, delta = newUnits - old;
      if (delta > 0) {
        const cost = delta * px, fromCash = Math.min(sim.cash, cost);
        sim.cash -= fromCash; sim.deposited += cost - fromCash;
        if (!x) { x = { uid: asset.uid, name: asset.name, units: 0, cost: 0 }; sim.items.push(x); }
        x.cost += cost; x.units = newUnits;
      } else if (delta < 0) {
        sim.cash += -delta * px; x.cost *= newUnits / old; x.units = newUnits;
        if (newUnits <= 0) sim.items = sim.items.filter(i => i !== x);
      }
      if (sim.cash < 0.005) sim.cash = 0;
      return true;
    }
    window.labSimBuyFromForm = () => {
      const e = document.getElementById("labSimPick"), s = labActiveSim(), a = labByName(getUnifiedAssets(), e.value), amt = labPos(document.getElementById("labSimAmount").value);
      if (!s) return;
      if (!a) { showToast("Pick a security from the suggestions."); return; }
      const px = labUnitSek(a);
      if (px === null) { showToast(a.name + " has no price, so it cannot be simulated."); return; }
      const units = labRound(a, amt / px);
      if (units <= 0) { showToast("One share of " + a.name + " costs about " + formatInt(px) + " " + HOME_CUR + ". Enter a larger amount."); return; }
      const held = s.items.find(i => i.name === a.name);
      labTrade(s, a, (held ? held.units : 0) + units);
      e.value = ""; labCommit();
      showToast("Bought " + formatNum(units, a.assetType === "Fund" ? 2 : 0) + " × " + a.name + " for " + formatInt(units * px) + " " + HOME_CUR + " (simulated).");
      e.focus();
    };
    window.labSimSetUnits = (i, v) => {
      const s = labActiveSim(), x = s.items[i], n = labNum(v), a = x && labFind(getUnifiedAssets(), x);
      if (a && n !== null && n >= 0) labTrade(s, a, n);
      labCommit();
    };
    window.labSimRemove = i => {
      const s = labActiveSim(), x = s.items[i], a = labFind(getUnifiedAssets(), x);
      if (a && labUnitSek(a) !== null) labTrade(s, a, 0);
      else { s.items.splice(i, 1); s.deposited = Math.max(0, s.deposited - x.cost); }
      labCommit();
    };
    window.labSimDropCash = () => { const s = labActiveSim(); s.deposited = Math.max(0, s.deposited - s.cash); s.cash = 0; labCommit(); };

    // Copies one simulated position into the real holdings list, after the user has made the trade.
    window.labRecord = uid => {
      if (labConfirm !== "rec" + uid) { labConfirm = "rec" + uid; renderLab(); return; }
      const a = getUnifiedAssets().find(x => x.uid === uid), x = labActiveSim().items.find(i => i.name === a.name), units = x ? x.units : 0;
      const h = holdingsState.items.find(i => i.uid === uid);
      if (units <= 0) holdingsState.items = holdingsState.items.filter(i => i.uid !== uid);
      else if (h) h.qty = units;
      else holdingsState.items.push({ uid, qty: units });
      savePersistedHoldings(); labCommit();
      showToast("Current Portfolio now has " + formatNum(units, a.assetType === "Fund" ? 2 : 0) + " × " + a.name + "." + (units > 0 ? " Check the price paid in My Portfolio." : ""));
    };

    // ---------------------------------------------------------------- backup file
    window.labExport = () => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(labState, null, 2)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url; a.download = "watchlists_simulations_" + labToday() + ".json"; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    window.labImport = async input => {
      const f = input.files[0]; input.value = "";
      if (!f) return;
      let next = null;
      try { next = labClean(JSON.parse(await f.text())); } catch (e) { /* reported below */ }
      if (!next) { showToast("That file is not a watchlist and simulation backup."); return; }
      labState = next; labCommit();
      showToast("Restored " + next.watchlists.length + " watchlist(s) and " + next.sims.length + " simulation(s).");
    };

    // ---------------------------------------------------------------- rendering
    const LAB_IN = "rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white focus:border-cyan-500 focus:outline-none";
    const LAB_BTN = "whitespace-nowrap rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-slate-800";
    const labPill = (on, label, click, dot) => '<button type="button" aria-pressed="' + on + '" onclick="' + click + '" class="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ' + (on ? "bg-cyan-500 text-slate-950" : "border border-slate-700 text-slate-300 hover:bg-slate-800") + '">' + (dot || "") + label + '</button>';
    const labDot = slot => '<span class="inline-block h-2.5 w-2.5 shrink-0 rounded-sm ring-1 ring-slate-950" style="background:' + LAB_COLORS[slot] + '"></span>';
    const labPct = (v, d = 1) => '<span class="' + getPctColorClass(v) + '">' + formatPct(v, d) + '</span>';
    const labTh = (t, r) => '<th scope="col" class="px-2 py-1.5' + (r ? " text-right" : "") + '">' + t + '</th>';
    const labTd = (t, c = "") => '<td class="whitespace-nowrap px-2 py-2 text-right font-mono text-slate-300 ' + c + '">' + t + '</td>';
    const labTable = (min, head, body) => '<table class="w-full border-collapse text-left text-xs" style="min-width:' + min + 'px"><thead><tr class="text-[10px] text-slate-400">' + head + '</tr></thead><tbody>' + body + '</tbody></table>';
    const labEmpty = t => '<p class="rounded-xl border border-dashed border-slate-700 px-4 py-6 text-center text-xs text-slate-400">' + t + '</p>';
    const labName = (a, owned) => '<div class="font-semibold text-white">' + dhEsc(a.name) + (owned.has(a.uid) ? ' <span class="ml-1 rounded bg-purple-500/20 px-1.5 text-[10px] text-purple-300">owned</span>' : "") + '</div><div class="text-[10px] text-slate-400">' + a.assetType + " | " + dhEsc(a.category) + '</div>';
    const labManage = (id, name, rename, del, confirming) => '<span class="ml-auto flex items-center gap-2"><input id="' + id + '" aria-label="Name" maxlength="40" value="' + dhEsc(name) + '" onchange="' + rename + '(this.value)" class="w-48 ' + LAB_IN + '"><button type="button" onclick="' + del + '()" class="whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] ' + (confirming ? "border-rose-500 bg-rose-500/20 font-semibold text-rose-200" : "border-slate-700 text-slate-300 hover:bg-slate-800") + '">' + (confirming ? "Click again to delete" : "Delete") + '</button></span>';

    function renderLab() {
      const all = getUnifiedAssets(), owned = new Set(holdingsState.items.map(h => h.uid));
      document.getElementById("labAssetNames").innerHTML = all.map(a => '<option value="' + dhEsc(a.name) + '">' + a.assetType + '</option>').join("");
      labRenderWatchlist(all, owned);
      labRenderSim(all, owned);
    }

    function labRenderWatchlist(all, owned) {
      const w = labActiveWl();
      document.getElementById("labWlTabs").innerHTML = labState.watchlists.map(x => labPill(x.id === w.id, dhEsc(x.name) + " (" + x.items.length + ")", "labSelectWl(" + x.id + ")")).join("") +
        '<button type="button" onclick="labNewWl()" class="' + LAB_BTN + '">+ New watchlist</button>' + labManage("labWlName", w.name, "labRenameWl", "labDeleteWl", labConfirm === "wl");
      const body = w.items.map((x, i) => {
        const a = labFind(all, x), rm = '<button type="button" aria-label="Remove ' + dhEsc(x.name) + '" onclick="labWlRemove(' + i + ')" class="' + LAB_BTN + '">✕</button>';
        if (!a) return '<tr class="border-t border-slate-800"><td class="px-2 py-2 text-slate-300">' + dhEsc(x.name) + '</td><td colspan="10" class="px-2 py-2 text-amber-300">No longer in the dashboard data</td><td class="px-2 py-2 text-right">' + rm + '</td></tr>';
        const r = a.raw, px = getHoldingUnitPrice(a), stock = a.assetType === "Stock";
        const hit = x.target && px !== null && px <= x.target, gap = x.target && px ? (x.target / px - 1) * 100 : null;
        return '<tr class="border-t border-slate-800"><td class="px-2 py-2">' + labName(a, owned) + '</td>' +
          labTd(px === null ? "—" : formatNum(px, 2) + ' <span class="text-[10px] text-slate-400">' + dhEsc(getHoldingCurrency(a)) + '</span>') +
          labTd(x.price && px !== null ? labPct((px / x.price - 1) * 100) + '<div class="text-[10px] text-slate-400">' + x.added + '</div>' : "—") +
          '<td class="px-2 py-2 text-right"><input type="number" min="0" step="any" aria-label="Target price for ' + dhEsc(x.name) + '" placeholder="set" value="' + (x.target || "") + '" onchange="labWlSet(' + i + ',\'target\',this.value)" class="w-24 text-right font-mono ' + LAB_IN + '"><div class="mt-0.5 text-[10px] ' + (hit ? "font-semibold text-emerald-300" : "text-slate-400") + '">' + (hit ? "✓ At or below target" : gap !== null ? "needs " + formatPct(gap, 1) : "") + '</div></td>' +
          labTd(a.assetType === "Fund" ? "—" : formatNum(r.divYield, 2) + "%") +
          labTd(stock ? (wn(r.pe) > 0 ? "P/E " + formatNum(r.pe, 1) : wn(r.pe) !== null ? '<span class="text-amber-300">Loss</span>' : "—") : "Fee " + formatNum(r.fee, 2) + "%") +
          labTd(labPct(r.y1T ?? r.y1)) + labTd(labPct(r.y3T ?? r.y3)) + labTd(labPct(r.y5T ?? r.y5)) + labTd(formatPct(r.ddHigh, 0)) +
          '<td class="px-2 py-2"><input aria-label="Note for ' + dhEsc(x.name) + '" maxlength="200" placeholder="Why it interests you" value="' + dhEsc(x.note) + '" onchange="labWlSet(' + i + ',\'note\',this.value)" class="w-44 ' + LAB_IN + '"></td>' +
          '<td class="whitespace-nowrap px-2 py-2 text-right"><button type="button" onclick="labWlToSim(' + i + ')" class="' + LAB_BTN + '">Simulate</button> ' + rm + '</td></tr>';
      }).join("");
      document.getElementById("labWlTable").innerHTML = w.items.length ? labTable(1120, labTh("Security") + labTh("Price", 1) + labTh("Since added", 1) + labTh("Target price", 1) + labTh("Yield", 1) + labTh("P/E or fee", 1) + labTh("1Y", 1) + labTh("3Y", 1) + labTh("5Y", 1) + labTh("vs 52w high", 1) + labTh("Note") + labTh(""), body)
        : labEmpty("Nothing in this list yet. Add a security above, or press Watch next to a result in Winner Finder.");
    }

    function labRenderSim(all, owned) {
      const s = labActiveSim(), show = (id, on) => document.getElementById(id).classList.toggle("hidden", !on);
      document.getElementById("labSimTabs").innerHTML = labState.sims.map(x => labPill(s && x.id === s.id, dhEsc(x.name), "labSelectSim(" + x.id + ")", labDot(x.slot))).join("") +
        '<span class="text-[11px] text-slate-400">New:</span><button type="button" onclick="labNewSim(\'holdings\')" class="' + LAB_BTN + '">Copy of my holdings</button><button type="button" onclick="labNewSim(\'basket\')" class="' + LAB_BTN + '">From 60/40 basket</button><button type="button" onclick="labNewSim(\'empty\')" class="' + LAB_BTN + '">Empty</button>' +
        (s ? labManage("labSimName", s.name, "labRenameSim", "labDeleteSim", labConfirm === "sim") : "");
      ["labSimBody", "labCompareSection"].forEach(id => show(id, Boolean(s)));
      if (!s) { show("labDiffSection", false); show("labAdvisorSection", false); return; }

      const v = labSimValue(all, s), m = labMetrics(v.p);
      const tile = (l, val, sub) => '<div class="rounded-xl border border-slate-800 bg-slate-950/60 p-3"><div class="text-[11px] text-slate-400">' + l + '</div><div class="mt-1 text-xl font-bold text-white">' + val + '</div><div class="mt-0.5 text-[11px] text-slate-400">' + sub + '</div></div>';
      document.getElementById("labSimTiles").innerHTML = '<div class="grid grid-cols-2 gap-3 lg:grid-cols-4">' +
        tile("Value", formatInt(v.total) + " " + HOME_CUR + "", formatInt(s.deposited) + " " + HOME_CUR + " put in") +
        tile("Result since " + s.created, v.gain === null ? "—" : '<span class="' + getPctColorClass(Math.round(v.gain)) + '">' + (v.gain >= 0.5 ? "+" : "") + formatInt(v.gain) + " " + HOME_CUR + "</span>", v.gain === null ? "A price is missing" : formatPct(v.gainPct, 2) + ", before dividends and brokerage") +
        tile("Dividends per year", formatInt(m.div) + " " + HOME_CUR + "", m.yld === null ? "—" : formatNum(m.yld, 2) + "% yield") +
        tile("Cash", formatInt(s.cash) + " " + HOME_CUR + "", s.cash > 0 ? 'Used first by the next buy. <button type="button" onclick="labSimDropCash()" class="text-cyan-300 underline">Take it out</button>' : "Simulated sales land here") + '</div>';

      const byItem = new Map(v.p.rows.map(r => [r.item, r]));
      document.getElementById("labSimTable").innerHTML = s.items.length ? labTable(860, labTh("Security") + labTh("Units", 1) + labTh("Value (" + HOME_CUR + ")", 1) + labTh("Weight", 1) + labTh("Since bought", 1) + labTh("Dividends/yr", 1) + labTh("Fee/yr", 1) + labTh(""), s.items.map((x, i) => {
        const r = byItem.get(x), rm = '<td class="px-2 py-2 text-right"><button type="button" aria-label="Sell all ' + dhEsc(x.name) + '" onclick="labSimRemove(' + i + ')" class="' + LAB_BTN + '">' + (r ? "Sell all" : "Remove") + '</button></td>';
        if (!r) return '<tr class="border-t border-slate-800"><td class="px-2 py-2 text-slate-300">' + dhEsc(x.name) + '</td><td colspan="6" class="px-2 py-2 text-amber-300">No price in the dashboard data, so it is left out of the totals</td>' + rm + '</tr>';
        return '<tr class="border-t border-slate-800"><td class="px-2 py-2">' + labName(r.asset, owned) + '</td><td class="px-2 py-2 text-right"><input type="number" min="0" step="any" aria-label="Units of ' + dhEsc(x.name) + '" value="' + x.units + '" onchange="labSimSetUnits(' + i + ',this.value)" class="w-24 text-right font-mono ' + LAB_IN + '"></td>' +
          labTd(formatInt(r.amountSek)) + labTd(formatNum(r.weightPct, 1) + "%") + labTd(x.cost > 0 ? labPct((r.amountSek / x.cost - 1) * 100) : "—") + labTd(formatInt(r.annualDivSek)) + labTd(formatInt(r.annualFeeSek)) + rm + '</tr>';
      }).join("")) : labEmpty("This simulation is empty. Add a security above to make the first buy.");

      const actual = labRows(all, holdingsState.items.map(h => ({ uid: h.uid, units: Number(h.qty) || 0 })).filter(h => h.units > 0));
      labRenderCompare(all, actual);
      labRenderDiff(s, v.p, actual);
      show("labDiffSection", true);
      show("labAdvisorSection", v.p.rows.length > 0);
      if (v.p.rows.length) {
        try { renderPortfolioAdvisor(v.p.rows, all, { totalWeight: 100, portfolioFee: m.feePct || 0, portfolioYield: m.yld || 0 }, { pre: "labAdvisor", holdings: true }); }
        catch (e) { console.error("Simulation advisor error", e); }
      }
    }

    function labRenderCompare(all, actual) {
      document.getElementById("labCompareToggles").innerHTML = '<span class="text-xs text-slate-400">Show:</span>' + labState.sims.map(x => '<label class="flex items-center gap-1.5 text-xs text-slate-200"><input type="checkbox" ' + (x.compare ? "checked" : "") + ' onchange="labToggleCompare(' + x.id + ',this.checked)">' + labDot(x.slot) + dhEsc(x.name) + '</label>').join("");
      const cols = [{ name: "Current portfolio", slot: 0, p: actual }].concat(labState.sims.filter(x => x.compare).map(x => ({ name: x.name, slot: x.slot, p: labRows(all, x.items) })));
      cols.forEach(c => { c.m = labMetrics(c.p); });
      const base = cols[0].m;
      const ret = k => c => { const r = c.m[k]; return r.v === null ? '<span class="text-slate-400">—</span><div class="text-[10px] text-slate-400">too little data</div>' : labPct(r.v) + (r.cov < 99.5 ? '<div class="text-[10px] text-amber-300">covers ' + formatNum(r.cov, 0) + "% of value</div>" : ""); };
      const pct = (k, d) => c => c.m[k] === null ? "—" : formatNum(c.m[k], d) + "%";
      const diff = (k, unit, d) => c => c.slot && c.m[k] !== null && base[k] !== null && Math.abs(c.m[k] - base[k]) >= 0.5 / Math.pow(10, d) ? '<div class="text-[10px] text-slate-400">' + (c.m[k] > base[k] ? "+" : "−") + formatNum(Math.abs(c.m[k] - base[k]), d) + unit + " vs now</div>" : "";
      const line = [
        ["Invested value", c => formatInt(c.m.total) + " " + HOME_CUR + "" + diff("total", " " + HOME_CUR + "", 0)(c)],
        ["Dividends per year", c => formatInt(c.m.div) + " " + HOME_CUR + "" + diff("div", " " + HOME_CUR + "", 0)(c)],
        ["Dividend yield", c => pct("yld", 2)(c) + diff("yld", " points", 2)(c)],
        ["Fund and ETF fees", c => c.m.feePct === null ? "—" : formatNum(c.m.feePct, 2) + "%" + '<div class="text-[10px] text-slate-400">' + formatInt(c.m.fee) + " " + HOME_CUR + " a year</div>"],
        ["1-year return", ret("y1")], ["3-year return", ret("y3")], ["5-year return", ret("y5")],
        ["If the market falls 20%", c => labPct(c.m.c20)],
        ["If the " + HOME_CUR + " strengthens 10%", c => labPct(c.m.sek)],
        ["Holdings", c => String(c.m.n)],
        ["Largest holding", c => c.m.top ? formatNum(c.m.top.weightPct, 1) + '%<div class="text-[10px] text-slate-400">' + dhEsc(c.m.top.asset.name) + "</div>" : "—"],
        ["Largest sector or category", c => c.m.grp ? formatNum(c.m.grp[1], 1) + '%<div class="text-[10px] text-slate-400">' + dhEsc(c.m.grp[0]) + "</div>" : "—"],
        ["Foreign exposure", pct("foreign", 0)]
      ];
      document.getElementById("labCompareTable").innerHTML = labTable(260 + cols.length * 170, labTh("Measure") + cols.map(c => '<th scope="col" class="px-2 py-1.5 text-right normal-case tracking-normal"><span class="inline-flex items-center gap-1.5 text-xs text-slate-200">' + labDot(c.slot) + dhEsc(c.name) + '</span></th>').join(""),
        line.map(([l, f]) => '<tr class="border-t border-slate-800"><th scope="row" class="px-2 py-2 text-left font-medium text-slate-300">' + l + '</th>' + cols.map(c => '<td class="px-2 py-2 text-right font-mono text-slate-200">' + f(c) + '</td>').join("") + '</tr>').join(""));
      const miss = [...new Set(cols.flatMap(c => c.p.missing))];
      document.getElementById("labCompareNote").textContent = (miss.length ? "Left out because there is no price: " + miss.join(", ") + ". " : "") + "Past returns use the securities you would hold today, so they flatter recent winners and do not predict the future. Simulated cash is not included in this comparison.";
      const filled = cols.filter(c => c.p.rows.length);
      labBarChart("labReturnChart", ["1 year", "3 years", "5 years"], filled.map(c => [c.m.y1.v, c.m.y3.v, c.m.y5.v]), filled, v => formatPct(v, 1), v => v + "%");
      labBarChart("labDividendChart", CALENDAR_MONTH_NAMES, filled.map(c => c.m.months), filled, v => formatInt(v) + " " + HOME_CUR + "", v => formatInt(v));
    }

    function labBarChart(id, labels, data, cols, tip, tick) {
      if (typeof Chart === "undefined") return;
      const canvas = document.getElementById(id), old = Chart.getChart(canvas);
      if (old) old.destroy();
      new Chart(canvas.getContext("2d"), {
        type: "bar",
        data: { labels, datasets: cols.map((c, i) => ({ label: c.name, data: data[i], backgroundColor: LAB_COLORS[c.slot], maxBarThickness: 24, borderRadius: 4, borderSkipped: "start", borderColor: "#0d1424", borderWidth: { left: 1, right: 1 }, categoryPercentage: 0.75, barPercentage: 1 })) },
        options: {
          responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: "index", intersect: false },
          plugins: { legend: { position: "bottom", labels: { color: "#cbd5e1", boxWidth: 10, boxHeight: 10, font: { size: 12 } } }, tooltip: { callbacks: { label: c => " " + c.dataset.label + ": " + (c.raw === null ? "too little data" : tip(c.raw)) } } },
          scales: { x: { grid: { display: false }, ticks: { color: "#94a3b8", font: { size: 12 } } }, y: { grid: { color: "#1e293b" }, border: { display: false }, ticks: { color: "#94a3b8", font: { size: 12 }, maxTicksLimit: 6, callback: tick } } }
        }
      });
    }

    function labRenderDiff(s, sim, actual) {
      const map = new Map();
      actual.rows.forEach(r => map.set(r.asset.uid, { a: r.asset, px: r.px, now: r.units, then: 0 }));
      sim.rows.forEach(r => { const e = map.get(r.asset.uid) || { a: r.asset, px: r.px, now: 0, then: 0 }; e.then = r.units; map.set(r.asset.uid, e); });
      const blocked = new Set(sim.missing.concat(actual.missing));
      const rows = [...map.values()].filter(e => Math.abs(e.then - e.now) > 1e-6 && !blocked.has(e.a.name)).map(e => ({ ...e, sek: (e.then - e.now) * e.px })).sort((a, b) => b.sek - a.sek);
      const buy = rows.filter(r => r.sek > 0).reduce((t, r) => t + r.sek, 0), sell = rows.filter(r => r.sek < 0).reduce((t, r) => t - r.sek, 0), net = buy - sell;
      document.getElementById("labDiffIntro").textContent = rows.length
        ? "To turn your current portfolio into \"" + s.name + "\": buy for " + formatInt(buy) + " " + HOME_CUR + " and sell for " + formatInt(sell) + " " + HOME_CUR + ", " + (Math.abs(net) < 1 ? "which needs no new money" : net > 0 ? "which needs " + formatInt(net) + " " + HOME_CUR + " of new money" : "which frees up " + formatInt(-net) + " " + HOME_CUR + "") + ". Brokerage and tax are not included. Nothing is traded from here; after you have made a trade yourself, press Record to update Current Portfolio."
        : "\"" + s.name + "\" matches your current portfolio.";
      const n = (r, v) => formatNum(v, r.a.assetType === "Fund" ? 2 : 0);
      document.getElementById("labDiffTable").innerHTML = rows.length ? labTable(720, labTh("Action") + labTh("Security") + labTh("Units now", 1) + labTh("Units after", 1) + labTh("Amount (" + HOME_CUR + ")", 1) + labTh(""), rows.map(r => {
        const label = r.sek > 0 ? (r.now ? "Buy more" : "Buy new") : (r.then ? "Sell some" : "Sell all"), ask = labConfirm === "rec" + r.a.uid;
        return '<tr class="border-t border-slate-800"><td class="whitespace-nowrap px-2 py-2 font-semibold ' + (r.sek > 0 ? "text-emerald-300" : "text-amber-300") + '">' + label + '</td><td class="px-2 py-2 font-semibold text-white">' + dhEsc(r.a.name) + '</td>' + labTd(n(r, r.now)) + labTd(n(r, r.then)) + labTd((r.sek > 0 ? "+" : "−") + formatInt(Math.abs(r.sek))) +
          '<td class="px-2 py-2 text-right"><button type="button" onclick="labRecord(' + r.a.uid + ')" class="' + (ask ? "whitespace-nowrap rounded-lg border border-amber-500 bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold text-amber-200" : LAB_BTN) + '">' + (ask ? "Click again to update holdings" : "Record") + '</button></td></tr>';
      }).join("")) : "";
    }
