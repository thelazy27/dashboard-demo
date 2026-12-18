    // =========================================================================
    // TRADE HISTORY (My Portfolio, under the holdings form): the buys, sells and
    // dividends you log, the gain on each sale, and the money you put in and took
    // out, which "Your return vs an index" (performance.js) uses for an exact
    // yearly return. Saved in this browser and in the full backup (backup.js).
    //
    // A new trade also updates the holding on My Portfolio. A past trade
    // ("already in My Portfolio") is only added to the history. The units a
    // holding has that the trades do not explain are its starting position:
    // bought at the price and date the holding had when its first trade was
    // logged (kept in "start", so later buys do not change it).
    // Gains on sales use the average cost method (genomsnittsmetoden): the cost
    // of the units sold is the average price paid for all units held, fees included.
    // =========================================================================
    const STORAGE_TRADES_KEY = "dashboard_trades_v1";
    const TD_TYPES = ["buy", "sell", "div"];
    const tdState = { nextId: 1, items: [], start: {} };

    const tdNum = v => { const n = Number(v); return isFinite(n) && n > 0 ? n : null; };
    const tdRound = v => Math.round(v * 1e6) / 1e6;
    const tdDay = v => /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v)) ? v : null;
    const tdCur = v => /^([A-Z]{3}|GBp)$/.test(String(v || "")) ? String(v) : null;

    // One trade: id, uid, t (buy, sell or div), d (date), q (units) and p (price per unit, in cur),
    // fx (home currency per unit of cur that day; missing = today's rate), fee (home currency), amt (dividend received, home currency),
    // acct (the broker account's name, from an imported file; missing for trades logged by hand).
    function tdCleanItem(x) {
      if (!x || !TD_TYPES.includes(x.t) || !tdDay(x.d) || !isFinite(Number(x.uid))) return null;
      const out = { id: Number(x.id) || 0, uid: Number(x.uid), t: x.t, d: x.d };
      if (typeof x.acct === "string" && x.acct.trim()) out.acct = x.acct.trim().slice(0, 60);
      if (x.t === "div") { out.amt = tdNum(x.amt); return out.amt ? out : null; }
      out.q = tdNum(x.q); out.p = tdNum(x.p); out.cur = tdCur(x.cur) || HOME_CUR;
      if (!out.q || !out.p) return null;
      if (tdNum(x.fx) && out.cur !== HOME_CUR) out.fx = tdNum(x.fx);
      if (tdNum(x.fee)) out.fee = tdNum(x.fee);
      return out;
    }
    function tdCleanStart(s) {
      if (!s || typeof s !== "object") return null;
      const out = {};
      if (tdNum(s.cost)) out.cost = tdNum(s.cost);
      if (tdCur(s.costCur)) out.costCur = tdCur(s.costCur);
      if (tdNum(s.costFx)) out.costFx = tdNum(s.costFx);
      if (tdDay(s.bought)) out.bought = s.bought;
      return out;
    }
    function tdClean(d) {
      const out = { nextId: 1, items: [], start: {} };
      if (!d || typeof d !== "object") return out;
      (Array.isArray(d.items) ? d.items : []).map(tdCleanItem).filter(Boolean).forEach(x => {
        if (!x.id || out.items.some(y => y.id === x.id)) x.id = 0;
        out.items.push(x);
      });
      let next = Math.max(1, Number(d.nextId) || 1, ...out.items.map(x => x.id + 1));
      out.items.forEach(x => { if (!x.id) x.id = next++; });
      out.nextId = next;
      Object.entries(d.start && typeof d.start === "object" ? d.start : {}).forEach(([uid, s]) => {
        const c = tdCleanStart(s);
        if (c && isFinite(Number(uid))) out.start[Number(uid)] = c;
      });
      return out;
    }
    try { Object.assign(tdState, tdClean(JSON.parse(localStorage.getItem(STORAGE_TRADES_KEY) || "null"))); }
    catch (e) { console.warn("Could not load the trade history:", e); }

    function tdSave() {
      try { localStorage.setItem(STORAGE_TRADES_KEY, JSON.stringify({ nextId: tdState.nextId, items: tdState.items, start: tdState.start })); }
      catch (e) { console.warn("Could not save the trade history:", e); showToast("The trade history could not be saved in this browser."); }
    }

    // Home currency per unit of cur on the trade day (today's rate when not given).
    const tdRate = (cur, fx) => cur === HOME_CUR ? 1 : fx || getFxRateToHome(cur);

    // Every money movement of one security, oldest first, with the starting position first:
    // { d, t, q, home } where home is the amount in the home currency (money in < 0), or null when not known.
    function tdLedger(uid) {
      const trades = tdState.items.filter(x => x.uid === uid).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : a.id - b.id);
      if (!trades.length) return null;
      const h = holdingsState.items.find(x => x.uid === uid), held = h ? h.qty : 0;
      const net = trades.reduce((s, x) => s + (x.t === "buy" ? x.q : x.t === "sell" ? -x.q : 0), 0);
      const startQty = tdRound(held - net), s = tdState.start[uid] || {};
      const rows = [];
      if (startQty > 1e-6) {
        // Price per unit from when the first trade was logged, otherwise the price on My Portfolio now.
        const cost = s.cost || (h && h.cost) || null, costCur = s.cost ? s.costCur || HOME_CUR : h && h.cost ? h.costCur || HOME_CUR : HOME_CUR;
        const rate = tdRate(costCur, s.cost ? s.costFx : h && h.costFx), day = s.bought || (h && h.bought) || (trades[0].d < labToday() ? trades[0].d : labToday());
        rows.push({ id: 0, t: "start", d: day <= trades[0].d ? day : trades[0].d, q: startQty, home: cost ? -startQty * cost * rate : null, known: Boolean(cost && (s.bought || (h && h.bought))) });
      }
      trades.forEach(x => {
        const rate = x.t === "div" ? 1 : tdRate(x.cur, x.fx), gross = x.t === "div" ? x.amt : x.q * x.p * rate, fee = x.fee || 0;
        rows.push({ id: x.id, t: x.t, d: x.d, q: x.q || 0, home: x.t === "buy" ? -(gross + fee) : gross - (x.t === "sell" ? fee : 0), known: true, acct: x.acct || "" });
      });
      return { rows, held, startQty, short: startQty < -1e-6 ? -startQty : 0 };
    }

    // Average cost method: gain on each sale (id -> amount, null when the cost is not known), and the average cost left.
    function tdGains(ledger) {
      const gains = new Map();
      let units = 0, cost = 0, known = true;
      ledger.rows.forEach(r => {
        if (r.t === "start" || r.t === "buy") { units += r.q; if (r.home === null) known = false; else cost += -r.home; }
        else if (r.t === "sell") {
          const avg = units > 0 ? cost / units : null, q = Math.min(r.q, units);
          gains.set(r.id, known && avg !== null && r.q <= units + 1e-6 ? r.home - avg * r.q : null);
          if (avg !== null) cost -= avg * q;
          units = Math.max(0, units - r.q);
          if (units < 1e-6) { units = 0; cost = 0; known = true; } // sold everything: a later buy starts afresh
        }
      });
      return { gains, avg: known && units > 0 ? cost / units : null };
    }

    // For performance.js: the money put in and taken out of every security with logged trades.
    // byUid = uid -> [[day, amount]] (money in < 0); unknown = securities whose starting price or date is missing.
    function tdFlows() {
      const byUid = new Map(), unknown = new Set();
      [...new Set(tdState.items.map(x => x.uid))].forEach(uid => {
        const l = tdLedger(uid);
        if (!l) return;
        if (l.short || l.rows.some(r => r.home === null || !r.known)) { unknown.add(uid); return; }
        byUid.set(uid, l.rows.map(r => [r.d, r.home]));
      });
      return { byUid, unknown };
    }

    // Applies a new trade to the holding on My Portfolio (units, and the average price for a buy).
    function tdApplyToHolding(x) {
      let h = holdingsState.items.find(y => y.uid === x.uid);
      if (x.t === "div") return "";
      if (x.t === "sell") {
        if (!h) return "";
        h.qty = tdRound(Math.max(0, h.qty - x.q));
        if (h.qty > 0) return "You now own " + formatNum(h.qty, h.qty % 1 ? 2 : 0) + " units.";
        holdingsState.items = holdingsState.items.filter(y => y !== h);
        return "That was all of it, so it is no longer on My Portfolio.";
      }
      if (!h) { h = { uid: x.uid, qty: 0 }; holdingsState.items.push(h); }
      const old = h.qty, rate = tdRate(x.cur, x.fx), fee = x.fee || 0;
      const costCur = h.cost ? h.costCur || HOME_CUR : x.cur, costRate = h.cost ? tdRate(costCur, h.costFx) : rate;
      const pricePaid = (x.q * x.p * rate + fee) / x.q / costRate; // per unit in the holding's price currency, fee included
      if (h.cost && old > 0) h.cost = Math.round((old * h.cost + x.q * pricePaid) / (old + x.q) * 1e4) / 1e4;
      else { h.cost = Math.round(pricePaid * 1e4) / 1e4; if (costCur !== HOME_CUR) { h.costCur = costCur; if (x.fx) h.costFx = x.fx; } }
      if (!h.bought || x.d < h.bought) h.bought = x.d;
      h.qty = tdRound(old + x.q);
      return "You now own " + formatNum(h.qty, h.qty % 1 ? 2 : 0) + " units.";
    }

    // The holding as it is before its first logged trade, so its starting position keeps its price and date.
    function tdKeepStart(uid) {
      if (tdState.start[uid] || tdState.items.some(x => x.uid === uid)) return;
      const h = holdingsState.items.find(x => x.uid === uid);
      tdState.start[uid] = h ? tdCleanStart(h) : {};
    }

    // "Bought more" on the holdings table logs the purchase here too. Called before the holding changes.
    function tdLogBuy(uid, q, p, cur, fx, day) {
      tdKeepStart(uid);
      const x = tdCleanItem({ id: tdState.nextId, uid, t: "buy", d: day || labToday(), q, p, cur, fx });
      if (!x) return;
      tdState.nextId++;
      tdState.items.push(x);
      tdSave();
    }

    const tdEl = id => document.getElementById(id);
    const tdAsset = uid => getUnifiedAssets().find(a => a.uid === uid) || null;

    // Shows the fields that fit the chosen type and security.
    window.tdFormMode = () => {
      const div = tdEl("tdType").value === "div", a = tdAsset(Number(tdEl("tdUid").value)), cur = a ? getHoldingCurrency(a) : HOME_CUR;
      document.querySelectorAll("#tdForm .td-trade").forEach(el => el.classList.toggle("hidden", div));
      document.querySelectorAll("#tdForm .td-div").forEach(el => el.classList.toggle("hidden", !div));
      tdEl("tdPriceCur").textContent = cur;
      tdEl("tdFxBox").classList.toggle("hidden", div || cur === HOME_CUR);
      tdEl("tdFxLabel").textContent = HOME_CUR + " per " + cur + " that day";
      tdEl("tdFx").placeholder = cur === HOME_CUR ? "" : formatNum(getFxRateToHome(cur), getFxRateToHome(cur) < 1 ? 4 : 2);
      if (a && !tdEl("tdPrice").value) tdEl("tdPrice").placeholder = getHoldingUnitPrice(a) === null ? "" : formatNum(getHoldingUnitPrice(a), 2);
    };

    window.tdAdd = event => {
      if (event) event.preventDefault();
      const t = tdEl("tdType").value, uid = Number(tdEl("tdUid").value), day = tdEl("tdDate").value || labToday();
      const isNew = tdEl("tdNew").checked, a = tdAsset(uid);
      if (!a) { showToast("Choose a security first. Add it to My Portfolio above if it is not in the list."); return; }
      if (!tdDay(day) || day > labToday()) { showToast("Enter a date that is not in the future."); return; }
      const x = tdCleanItem({ id: tdState.nextId, uid, t, d: day, q: tdEl("tdQty").value, p: tdEl("tdPrice").value, cur: getHoldingCurrency(a),
        fx: tdEl("tdFx").value, fee: tdEl("tdFee").value, amt: tdEl("tdAmt").value });
      if (!x) { showToast(t === "div" ? "Enter the amount you received in " + HOME_CUR + "." : "Enter the number of units and the price per unit, both above 0."); return; }
      const h = holdingsState.items.find(y => y.uid === uid);
      if (t === "sell" && isNew && (!h || x.q > h.qty + 1e-6)) { showToast("You own " + formatNum(h ? h.qty : 0, 2) + " units on My Portfolio, so you cannot sell " + formatNum(x.q, 2) + "."); return; }
      tdKeepStart(uid);
      tdState.nextId++;
      tdState.items.push(x);
      tdSave();
      const note = isNew ? tdApplyToHolding(x) : "";
      ["tdQty", "tdPrice", "tdFx", "tdFee", "tdAmt"].forEach(id => { tdEl(id).value = ""; });
      if (isNew && t !== "div") savePersistedHoldings();
      renderCurrentPortfolioView();
      showToast("Added to the trade history." + (note ? " " + note : ""));
    };

    window.tdDelete = id => {
      const x = tdState.items.find(y => y.id === id);
      if (!x || !confirm("Delete this " + (x.t === "buy" ? "purchase" : x.t === "sell" ? "sale" : "dividend") + " from " + x.d + " from the history? My Portfolio is not changed.")) return;
      tdState.items = tdState.items.filter(y => y !== x);
      if (!tdState.items.some(y => y.uid === x.uid)) delete tdState.start[x.uid];
      tdSave();
      renderCurrentPortfolioView();
      showToast("Deleted. If the units on My Portfolio are now wrong, change them in the holdings table.");
    };

    function renderTrades() {
      const sel = tdEl("tdUid");
      if (!sel) return;
      const assets = new Map(getUnifiedAssets().map(a => [a.uid, a]));
      const held = holdingsState.items.filter(h => h.qty > 0).map(h => h.uid), past = [...new Set(tdState.items.map(x => x.uid))].filter(u => !held.includes(u));
      const opt = uid => assets.has(uid) ? '<option value="' + uid + '">' + dhEsc(assets.get(uid).name) + "</option>" : "";
      const was = sel.value;
      sel.innerHTML = (held.length ? '<optgroup label="On My Portfolio">' + held.map(opt).join("") + "</optgroup>" : '<option value="">Add a holding above first</option>') +
        (past.length ? '<optgroup label="Sold earlier">' + past.map(opt).join("") + "</optgroup>" : "");
      if ([...sel.options].some(o => o.value === was)) sel.value = was;
      tdEl("tdDate").max = labToday();
      tdFormMode();

      const body = tdEl("tdBody");
      if (!tdState.items.length) {
        body.innerHTML = '<p class="rounded-xl border border-dashed border-slate-700 px-4 py-6 text-center text-xs text-slate-400">No trades yet. Log each buy, sale and dividend above, newest or oldest first, it does not matter.</p>';
        return;
      }
      const ledgers = new Map(), gains = new Map(), warn = [];
      [...new Set(tdState.items.map(x => x.uid))].forEach(uid => {
        const l = tdLedger(uid);
        ledgers.set(uid, l);
        tdGains(l).gains.forEach((g, id) => gains.set(id, g));
        const name = assets.has(uid) ? assets.get(uid).name : "A removed security";
        if (l.short) warn.push(dhEsc(name) + ": the trades add up to " + formatNum(l.short, 2) + " more units than My Portfolio has. Check the units in the holdings table, or a sale that is missing.");
        if (l.rows.some(r => r.t === "start" && r.home === null)) warn.push(dhEsc(name) + ": " + formatNum(l.startQty, 2) + " units are from before your first logged trade and have no price. Enter the price you paid in the holdings table, or log the purchases they came from as past trades.");
      });
      // Realised gain per calendar year (sales only; dividends listed separately).
      const years = {};
      tdState.items.forEach(x => {
        const y = x.d.slice(0, 4), row = years[y] || (years[y] = { gain: 0, unknown: 0, sales: 0, div: 0 });
        if (x.t === "sell") { row.sales++; const g = gains.get(x.id); if (g === null || g === undefined) row.unknown++; else row.gain += g; }
        if (x.t === "div") row.div += x.amt;
      });
      const yearRows = Object.keys(years).filter(y => years[y].sales || years[y].div).sort().reverse().map(y => { const r = years[y];
        return '<tr class="border-t border-slate-800"><td class="px-2 py-2 font-mono text-slate-200">' + y + '</td>' +
          labTd(r.sales ? '<span class="' + getPctColorClass(r.gain) + '">' + ovSek(r.gain, true) + "</span>" + (r.unknown ? " *" : "") : "—") + labTd(r.sales || "—") + labTd(r.div ? ovSek(r.div) : "—") + "</tr>"; }).join("");
      const typeName = { buy: "Bought", sell: "Sold", div: "Dividend" };
      const list = [...tdState.items].sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : b.id - a.id);
      const rows = list.map(x => {
        const a = assets.get(x.uid), r = ledgers.get(x.uid).rows.find(y => y.id === x.id), g = gains.get(x.id);
        return '<tr class="border-t border-slate-800"><td class="whitespace-nowrap px-2 py-2 font-mono text-slate-200">' + x.d + '</td><td class="px-2 py-2 text-white">' + dhEsc(a ? a.name : "Removed security") + '</td><td class="px-2 py-2 ' + (x.t === "sell" ? "text-amber-300" : x.t === "div" ? "text-emerald-300" : "text-cyan-300") + '">' + typeName[x.t] + "</td>" +
          labTd(x.q ? formatNum(x.q, x.q % 1 ? 2 : 0) : "—") + labTd(x.p ? formatNum(x.p, 2) + " " + x.cur : "—") + labTd(x.fee ? formatInt(x.fee) : "—") + labTd(ovSek(Math.abs(r.home))) +
          labTd(x.t !== "sell" ? "" : g === null || g === undefined ? "—" : '<span class="' + getPctColorClass(g) + '">' + ovSek(g, true) + "</span>") +
          '<td class="px-2 py-2 text-right"><button type="button" onclick="tdDelete(' + x.id + ')" class="text-xs text-slate-400 hover:text-rose-300" aria-label="Delete this trade">Delete</button></td></tr>';
      }).join("");
      const starts = [...ledgers.entries()].map(([uid, l]) => l.rows.find(r => r.t === "start") ? { uid, r: l.rows.find(r => r.t === "start") } : null).filter(Boolean);
      body.innerHTML = (warn.length ? '<div class="mb-3 space-y-1 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-100">' + warn.map(w => "<p>" + w + "</p>").join("") + "</div>" : "") +
        (!yearRows ? "" : '<h4 class="text-xs font-semibold text-white">Realised gain per year</h4>' +
        '<div class="table-scroll mt-1"><table class="w-full border-collapse text-left text-xs" style="min-width:420px"><thead><tr class="text-slate-400">' + labTh("Year") + labTh("Gain on sales", 1) + labTh("Sales", 1) + labTh("Dividends received", 1) + "</tr></thead><tbody>" + yearRows + "</tbody></table></div>") +
        (Object.values(years).some(r => r.unknown) ? '<p class="mt-1 text-xs text-slate-400">* Some sales are left out because the price paid for the units is not known.</p>' : "") +
        '<h4 class="mt-4 text-xs font-semibold text-white">All trades</h4>' +
        '<div class="table-scroll mt-1" style="max-height:24rem"><table class="w-full border-collapse text-left text-xs" style="min-width:760px"><thead><tr class="text-slate-400">' + labTh("Date") + labTh("Security") + labTh("Type") + labTh("Units", 1) + labTh("Price per unit", 1) + labTh("Fee (" + HOME_CUR + ")", 1) + labTh("Amount (" + HOME_CUR + ")", 1) + labTh("Gain on sale", 1) + labTh("") + "</tr></thead><tbody>" + rows + "</tbody></table></div>" +
        (starts.length ? '<p class="mt-2 text-xs text-slate-400">Starting positions, from the price and date on My Portfolio when you logged the first trade: ' + starts.map(s => dhEsc(assets.has(s.uid) ? assets.get(s.uid).name : "Removed security") + " " + formatNum(s.r.q, s.r.q % 1 ? 2 : 0) + " units, " + s.r.d + (s.r.home === null ? ", no price" : ", " + ovSek(-s.r.home))).join("; ") + ".</p>" : "") +
        '<p class="mt-2 text-xs text-slate-400">Gain on sale = what you got minus the fee, minus the average price you paid for all the units you held (fees included). This is the average cost method that Swedish tax rules use. Amounts in another currency use the exchange rate you entered, or today\'s rate. On an ISK or KF you pay no tax on sales; in a regular account you do. Check your broker\'s figures before filing tax. A tool, not tax advice.</p>';
    }
