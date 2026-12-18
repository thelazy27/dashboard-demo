    // =========================================================================
    // YOUR RETURN VS AN INDEX (Overview, under "Portfolio value over time"):
    // the return with your own deposits taken out, per year, and what the same
    // money would be worth in an index fund or ETF you choose.
    // Part 1 reads the saved daily history (history.js), part 2 the trade history
    // (trades.js) and the purchase prices and dates on My Portfolio. Index prices come from each security's
    // price history (histW weekly for the last year, histM month-end before that).
    // The chosen index is saved in this browser and in the full backup (backup.js).
    // =========================================================================
    const STORAGE_BENCHMARK_KEY = "dashboard_benchmark_v1";
    const PF_DAY = 864e5, PF_YEAR = 365.25 * PF_DAY;
    // Suggested indexes from settings.js ("benchmarks"); the first one found is the default.
    const PF_SUGGESTED = Array.isArray(SETTINGS.benchmarks) ? SETTINGS.benchmarks.map(String)
      : ["Länsförsäkringar Global Index", "Vanguard FTSE All-World UCITS ETF", "XACT OMXS30 ESG (UCITS ETF)"];
    const pfState = { uid: null };

    const pfClean = d => ({ uid: d && isFinite(Number(d.uid)) && Number(d.uid) > 0 ? Number(d.uid) : null });
    try { Object.assign(pfState, pfClean(JSON.parse(localStorage.getItem(STORAGE_BENCHMARK_KEY) || "null"))); }
    catch (e) { console.warn("Could not load the chosen index:", e); }

    const pfMs = day => Date.parse(day + "T00:00:00Z");
    const pfHasHistory = a => Array.isArray(a.raw.histM) && a.raw.histM.length > 1 && /^\d{4}-\d{2}$/.test(String(a.raw.histStart || ""));

    // Funds and ETFs with a price history, suggested ones first.
    function pfCandidates() {
      const all = getUnifiedAssets().filter(a => (a.assetType === "Fund" || a.assetType === "ETF") && pfHasHistory(a));
      const sugg = PF_SUGGESTED.map(n => all.find(a => a.name === n)).filter(Boolean);
      return { sugg, all, byId: new Map(all.map(a => [a.uid, a])) };
    }

    function pfBench() {
      const c = pfCandidates();
      return c.byId.get(pfState.uid) || c.sugg[0] || c.all[0] || null;
    }

    window.pfSetBench = uid => {
      pfState.uid = Number(uid) || null;
      try { localStorage.setItem(STORAGE_BENCHMARK_KEY, JSON.stringify({ uid: pfState.uid })); }
      catch (e) { console.warn("Could not save the chosen index:", e); }
      renderHistory(); // redraws the chart line and this section
    };

    // Price on any day, from the price history: weekly points for the last year, month-end points
    // before that, today's price at the end, straight lines in between. null before the history starts.
    function pfPricer(a) {
      const r = a.raw, gen = String((window.DASHBOARD_DATA || {}).generatedAt || "").slice(0, 10);
      const end = pfMs(/^\d{4}-\d{2}-\d{2}$/.test(gen) ? gen : labToday()), now = Number(r.price) > 0 ? Number(r.price) : null;
      const [sy, sm] = String(r.histStart || "").split("-").map(Number);
      let pts = [];
      if (Array.isArray(r.histM) && sy && sm) r.histM.forEach((v, i) => { if (Number(v) > 0) pts.push([Math.min(end, Date.UTC(sy, sm + i, 0)), Number(v)]); });
      const W = Array.isArray(r.histW) ? r.histW : [];
      if (W.length > 1) {
        const first = end - (W.length - 1) * 7 * PF_DAY; // the updater keeps every 5th trading day, about one a week
        pts = pts.filter(p => p[0] < first);
        W.forEach((v, i) => { if (Number(v) > 0) pts.push([end - (W.length - 1 - i) * 7 * PF_DAY, Number(v)]); });
      }
      if (now) pts = pts.filter(p => p[0] < end).concat([[end, now]]);
      pts.sort((x, y) => x[0] - y[0]);
      return day => {
        const t = pfMs(day);
        if (!pts.length || t < pts[0][0]) return null;
        if (t >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
        let j = 0;
        while (pts[j + 1][0] <= t) j++;
        const [t0, v0] = pts[j], [t1, v1] = pts[j + 1];
        return v0 + (v1 - v0) * (t - t0) / (t1 - t0);
      };
    }

    // Money-weighted yearly return (internal rate of return): the yearly interest rate that turns the
    // money put in, on the days it was put in, into the value at the end. flows = [[ms, amount]], money in < 0.
    function pfIrr(flows) {
      if (!flows.some(f => f[1] < 0) || !flows.some(f => f[1] > 0)) return null;
      const t0 = Math.min(...flows.map(f => f[0]));
      const npv = r => flows.reduce((s, [t, x]) => s + x / Math.pow(1 + r, (t - t0) / PF_YEAR), 0);
      let lo = -0.99, hi = 10;
      if (npv(lo) * npv(hi) > 0) return null;
      for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (npv(lo) * npv(mid) <= 0) hi = mid; else lo = mid; }
      return (lo + hi) / 2 * 100;
    }
    const pfPerYear = (pct, days) => (Math.pow(1 + pct / 100, 365.25 / days) - 1) * 100;

    // Part 1: the same deposits and withdrawals as the saved history, put into the index on the same days.
    // Returns the index value on each saved day, or null when the index has no price that far back.
    function pfHistoryIndex(list, a) {
      if (!a || list.length < 2) return null;
      const px = pfPricer(a), prices = list.map(e => px(e.d));
      if (prices.some(p => !(p > 0))) return null;
      let units = 0;
      return list.map((e, i) => { units += (i ? e.flow : e.v) / prices[i]; return Math.max(0, units * prices[i]); });
    }

    // For the history chart: a grey line with the same money in the index (null = no line).
    function pfChartLine(list) {
      const a = pfBench(), vals = pfHistoryIndex(list, a);
      return vals ? { name: a.name, points: list.map((e, i) => ({ x: pfMs(e.d), y: Math.round(vals[i]) })) } : null;
    }

    const pfTd = (t, c = "") => '<td class="whitespace-nowrap px-2 py-2 text-right font-mono ' + (c || "text-slate-200") + '">' + t + '</td>';
    const pfRowName = (t, sub) => '<td class="px-2 py-2"><div class="font-semibold text-white">' + t + '</div>' + (sub ? '<div class="text-xs text-slate-400">' + sub + '</div>' : "") + '</td>';
    const pfTable = (head, rows) => '<div class="table-scroll mt-2"><table class="w-full border-collapse text-left text-xs" style="min-width:520px"><thead><tr class="text-slate-400">' +
      head.map((h, i) => labTh(h, i > 0)).join("") + '</tr></thead><tbody>' + rows.map(r => '<tr class="border-t border-slate-800">' + r + '</tr>').join("") + '</tbody></table></div>';
    const pfPct = v => '<span class="' + getPctColorClass(v) + '">' + formatPct(v, 1) + '</span>';
    const pfVerdict = (mine, theirs, what) => {
      const d = mine - theirs;
      if (Math.abs(d) < 0.05) return '<p class="mt-2 text-sm text-slate-200"><span>' + what + '</span> <span>about the same as the index.</span></p>';
      // Kept in separate pieces so the language switch can translate the words around the number.
      const tone = d > 0 ? "text-emerald-300" : "text-amber-300";
      return '<p class="mt-2 text-sm text-slate-200"><span>' + what + '</span> <span class="font-mono font-semibold ' + tone + '">' + formatNum(Math.abs(d), 1) + '</span> <span class="font-semibold ' + tone + '">' + (d > 0 ? "percentage points better than the index." : "percentage points worse than the index.") + "</span></p>";
    };

    function pfRenderHistory(list, a) {
      const el = document.getElementById("pfHistory");
      if (list.length < 2) { el.innerHTML = ovEmpty("This part needs at least two saved days. The dashboard saves your portfolio value each day you refresh prices."); return; }
      const first = list[0], last = list[list.length - 1], steps = list.slice(1), days = (pfMs(last.d) - pfMs(first.d)) / PF_DAY;
      // Time-weighted: each day's change with that day's purchases and sales taken out, chained together.
      const mine = (steps.reduce((f, e, i) => f * Math.max(0, e.v - e.flow) / list[i].v, 1) - 1) * 100;
      const vals = pfHistoryIndex(list, a);
      if (!vals) { el.innerHTML = ovEmpty("The chosen index has no price history back to " + first.d + ". Pick another one above."); return; }
      const px = pfPricer(a), theirs = (px(last.d) / px(first.d) - 1) * 100, year = days >= 365;
      const flows = list.map((e, i) => [pfMs(e.d), -(i ? e.flow : e.v)]);
      const irrMine = year ? pfIrr(flows.concat([[pfMs(last.d), last.v]])) : null, irrIdx = year ? pfIrr(flows.concat([[pfMs(last.d), vals[vals.length - 1]]])) : null;
      const yr = v => year ? pfPct(pfPerYear(v, days)) : "—";
      el.innerHTML = '<p class="text-xs text-slate-400">' + first.d + " to " + last.d + ", the period chosen in the chart above.</p>" +
        pfTable(["", "Return", "Per year", "Money-weighted per year", "Value at the end"], [
          pfRowName("Your portfolio", "Deposits and sales taken out") + pfTd(pfPct(mine)) + pfTd(yr(mine)) + pfTd(irrMine === null ? "—" : pfPct(irrMine)) + pfTd(ovSek(last.v)),
          pfRowName("Same money in the index", dhEsc(a.name)) + pfTd(pfPct(theirs)) + pfTd(yr(theirs)) + pfTd(irrIdx === null ? "—" : pfPct(irrIdx)) + pfTd(ovSek(vals[vals.length - 1]))]) +
        pfVerdict(mine, theirs, "Over this period your holdings did") +
        (year ? "" : '<p class="mt-1 text-xs text-slate-400">Per year is shown once the period is at least a year long. A few weeks or months say little about a whole year.</p>');
    }

    // Part 2: from the trade history (trades.js) where you have logged trades, otherwise from the purchase price
    // and first purchase date on My Portfolio. The index gets exactly the same money in and out on the same days.
    function pfRenderPurchase(a) {
      const el = document.getElementById("pfPurchase"), today = labToday();
      const rows = getHoldingRows(getUnifiedAssets()), held = rows.filter(r => r.qty > 0).length, tf = tdFlows();
      const flows = [];
      let value = 0, fromTrades = 0, fromPrice = 0, left = 0;
      tf.byUid.forEach((f, uid) => {
        const r = rows.find(x => x.asset.uid === uid && x.qty > 0);
        if (r && r.unitPrice === null) { left++; return; }
        flows.push(...f);
        value += r ? r.valueSek : 0;
        fromTrades++;
      });
      rows.filter(r => r.qty > 0 && !tf.byUid.has(r.asset.uid)).forEach(r => {
        if (tf.unknown.has(r.asset.uid) || !(r.costSek > 0) || !r.bought || r.unitPrice === null) { left++; return; }
        flows.push([r.bought, -r.costSek]);
        value += r.valueSek;
        fromPrice++;
      });
      if (!flows.length) {
        el.innerHTML = ovEmpty(held ? "Enter the price you paid and the first purchase date for your holdings on My Portfolio, or log your trades in the trade history there, to see this part."
          : "Add your holdings on My Portfolio, with the price you paid and the first purchase date, to see this part.");
        return;
      }
      flows.sort((x, y) => x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0);
      const putIn = flows.reduce((s, f) => s + Math.max(0, -f[1]), 0), out = flows.reduce((s, f) => s + Math.max(0, f[1]), 0);
      const firstDay = flows[0][0], days = (pfMs(today) - pfMs(firstDay)) / PF_DAY, year = days >= 365;
      const asMs = flows.map(([d, x]) => [pfMs(d), x]), gainPct = v => (v + out - putIn) / putIn * 100;
      const irrMine = year ? pfIrr(asMs.concat([[pfMs(today), value]])) : null;
      const what = [fromTrades ? fromTrades + " from the trade history" : "", fromPrice ? fromPrice + " from the purchase price" : ""].filter(Boolean).join(", ");
      const tableRows = [pfRowName("Your holdings", what) + pfTd(ovSek(putIn)) + pfTd(out ? ovSek(out) : "—") + pfTd(ovSek(value)) + pfTd(pfPct(gainPct(value))) + pfTd(irrMine === null ? "—" : pfPct(irrMine))];
      // The index: buy units with the money put in, sell units for the money taken out, on the same days.
      const px = pfPricer(a), now = px(today);
      let units = 0, ok = now > 0;
      flows.forEach(([d, x]) => { const p = px(d); if (!(p > 0)) { ok = false; return; } units = Math.max(0, units - x / p); });
      let verdict = "", missing = "";
      if (ok) {
        const idxValue = units * now, irrIdx = year ? pfIrr(asMs.concat([[pfMs(today), idxValue]])) : null;
        tableRows.push(pfRowName("Same money in the index", dhEsc(a.name)) + pfTd(ovSek(putIn)) + pfTd(out ? ovSek(out) : "—") + pfTd(ovSek(idxValue)) + pfTd(pfPct(gainPct(idxValue))) + pfTd(irrIdx === null ? "—" : pfPct(irrIdx)));
        verdict = year && irrMine !== null && irrIdx !== null ? pfVerdict(irrMine, irrIdx, "Per year your money has done") : pfVerdict(gainPct(value), gainPct(idxValue), "So far your holdings have done");
      } else missing = '<p class="mt-2 text-xs text-amber-300">The chosen index has no price history back to your first purchase (' + firstDay + "), so it cannot be compared. Pick another one above.</p>";
      el.innerHTML = '<p class="text-xs text-slate-400">First money put in ' + firstDay + ". Taken out = sales and dividends you logged in the trade history.</p>" +
        pfTable(["", "Put in", "Taken out", "Value now", "Gain", "Money-weighted per year"], tableRows) + verdict + missing +
        (year ? "" : '<p class="mt-1 text-xs text-slate-400">Per year is shown once your first purchase is at least a year old.</p>') +
        (left ? '<p class="mt-1 text-xs text-amber-300">' + left + (left === 1 ? " holding is" : " holdings are") + " left out: no price paid, purchase date or current price, or the trade history does not match My Portfolio (see the trade history).</p>" : "") +
        (fromPrice ? '<p class="mt-1 text-xs text-slate-400">Holdings without logged trades count as one purchase, at the average price on the first purchase date. If you bought bit by bit, your real yearly return is higher than shown. Log the trades in the trade history on My Portfolio for an exact figure.</p>' : "");
    }

    function renderPerformance(list) {
      const sel = document.getElementById("pfBench");
      if (!sel) return;
      const c = pfCandidates(), a = pfBench();
      const opt = x => '<option value="' + x.uid + '"' + (a && x.uid === a.uid ? " selected" : "") + ">" + dhEsc(x.name) + "</option>";
      const group = (label, list) => list.length ? '<optgroup label="' + label + '">' + list.map(opt).join("") + "</optgroup>" : "";
      const rest = t => c.all.filter(x => x.assetType === t && !c.sugg.includes(x)).sort((x, y) => x.name.localeCompare(y.name));
      sel.innerHTML = group("Suggested", c.sugg) + group("Funds", rest("Fund")) + group("ETFs", rest("ETF"));
      if (!a) {
        ["pfHistory", "pfPurchase"].forEach(id => { document.getElementById(id).innerHTML = ovEmpty("No fund or ETF has a price history yet. Run the updater to fetch it."); });
        return;
      }
      pfRenderHistory(list || [], a);
      pfRenderPurchase(a);
    }
