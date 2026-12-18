    // =========================================================================
    // PORTFOLIO HISTORY: saves the portfolio's value once per day in this browser
    // and shows it on the Overview tab. Included in the full backup (backup.js).
    // =========================================================================
    const STORAGE_HISTORY_KEY = "dashboard_history_v1";
    const HIST_RANGES = [[1, "1M"], [3, "3M"], [12, "1Y"], [0, "All"]]; // months, 0 = everything
    const histState = { months: 0 };

    // One entry per day, oldest first:
    // d = date, v = value in SEK, flow = net bought (+) or sold (-) since the previous entry,
    // miss = holdings without a price, h = [[uid, units], ...] held that day.
    function histClean(list) {
      const days = new Map();
      (Array.isArray(list) ? list : []).forEach(e => {
        if (!e || !/^\d{4}-\d{2}-\d{2}$/.test(e.d) || isNaN(Date.parse(e.d)) || !(Number(e.v) > 0)) return;
        days.set(e.d, { d: e.d, v: Number(e.v), flow: Number(e.flow) || 0, miss: Math.max(0, Number(e.miss) || 0),
          h: (Array.isArray(e.h) ? e.h : []).filter(x => Array.isArray(x) && isFinite(Number(x[0])) && Number(x[1]) > 0).map(x => [Number(x[0]), Number(x[1])]) });
      });
      return [...days.values()].sort((a, b) => a.d < b.d ? -1 : 1);
    }

    function histLoad() {
      try { return histClean(JSON.parse(localStorage.getItem(STORAGE_HISTORY_KEY) || "[]")); }
      catch (e) { console.warn("Could not load the portfolio history:", e); return null; }
    }

    // Saves today's value. Runs whenever prices or holdings change; the last one of the day stays.
    // Prices from an earlier day are not saved under today's date.
    function histRecord() {
      const today = labToday();
      if (String((window.DASHBOARD_DATA || {}).generatedAt || "").slice(0, 10) !== today) return;
      const list = histLoad();
      if (!list) return; // unreadable: leave it alone rather than overwrite it
      const byId = new Map(getUnifiedAssets().map(a => [a.uid, a]));
      const worth = h => h.reduce((sum, [uid, qty]) => {
        const a = byId.get(uid), px = a ? getHoldingUnitPrice(a) : null;
        return sum + (px === null ? 0 : px * qty * getFxRateToHome(getHoldingCurrency(a)));
      }, 0);
      const h = holdingsState.items.filter(x => x.qty > 0).map(x => [x.uid, x.qty]), v = worth(h);
      if (!(v > 0)) return;
      const past = list.filter(e => e.d < today), later = list.filter(e => e.d > today), prev = past[past.length - 1];
      const flow = prev && prev.h.length ? Math.round(v - worth(prev.h)) : 0;
      const miss = h.filter(([uid]) => !byId.has(uid) || getHoldingUnitPrice(byId.get(uid)) === null).length;
      try { localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify([...past, { d: today, v: Math.round(v), flow, miss, h }, ...later])); }
      catch (e) { console.warn("Could not save the portfolio history:", e); }
    }

    // The chosen period, starting from the last value on or before its first day.
    function histPeriod(list, months) {
      if (!months || !list.length) return list;
      const t = new Date(), from = new Date(Date.UTC(t.getFullYear(), t.getMonth() - months, t.getDate())).toISOString().slice(0, 10);
      const at = list.filter(e => e.d <= from).length - 1;
      return list.slice(Math.max(0, at));
    }

    window.histSet = months => { histState.months = months; renderHistory(); };

    function renderHistory() {
      const all = histLoad(), list = histPeriod(all || [], histState.months), el = id => document.getElementById(id);
      const enough = list.length > 1;
      el("histControls").innerHTML = (all || []).length > 1 ? HIST_RANGES.map(([m, l]) => ovPill(m === histState.months, l, "histSet(" + m + ")")).join("") : "";
      el("histPlot").classList.toggle("hidden", !enough);
      el("histTableBox").classList.toggle("hidden", !enough);
      const old = typeof Chart === "undefined" ? null : Chart.getChart(el("histChart"));
      if (old) old.destroy();
      if (!enough) {
        el("histSummary").innerHTML = ovEmpty(!all ? "The saved history could not be read, so nothing new is being added to it."
          : !list.length ? "No values saved yet. The first one is saved when you have holdings and have refreshed prices today."
          : "First value saved " + list[0].d + ": " + ovSek(list[0].v) + ". The chart appears after the next day you refresh prices.");
        el("histNote").textContent = "";
        renderPerformance(list);
        return;
      }
      const first = list[0], last = list[list.length - 1], steps = list.slice(1);
      const flow = steps.reduce((s, e) => s + e.flow, 0), change = last.v - first.v, price = change - flow;
      const ret = (steps.reduce((f, e, i) => f * Math.max(0, e.v - e.flow) / list[i].v, 1) - 1) * 100; // purchases and sales do not affect it
      const fact = (label, v, sub, tone) => '<div><div class="text-xs text-slate-400">' + label + '</div><div class="font-mono text-base font-semibold ' + (tone ? getPctColorClass(v) : "text-white") + '">' + ovSek(v, true) + '</div><div class="text-xs text-slate-400">' + sub + '</div></div>';
      el("histSummary").innerHTML = '<div class="grid gap-4 sm:grid-cols-3">' +
        fact("Change in value", change, "Since " + first.d) +
        fact("From price changes", price, formatPct(ret) + ", dividends not included", true) +
        fact("Bought minus sold", flow, "At prices on the day it was saved") + '</div>';
      const gaps = list.filter(e => e.miss).length;
      el("histNote").textContent = gaps ? gaps + (gaps === 1 ? " day leaves" : " days leave") + " out a holding that had no price, so the value is too low there." : "";
      el("histTable").innerHTML = '<table class="w-full border-collapse text-left text-xs"><thead><tr class="text-slate-400">' + labTh("Date") + labTh("Value (" + HOME_CUR + ")", 1) + labTh("Bought minus sold", 1) + '</tr></thead><tbody>' +
        [...list].reverse().map(e => '<tr class="border-t border-slate-800"><td class="whitespace-nowrap px-2 py-2 font-mono text-slate-200">' + e.d + (e.miss ? " *" : "") + '</td>' + labTd(formatInt(e.v)) + labTd(e.flow ? (e.flow > 0 ? "+" : "") + formatInt(e.flow) : "—") + '</tr>').join("") + '</tbody></table>';
      histDraw(list);
      renderPerformance(list);
    }

    function histDraw(list) {
      if (typeof Chart === "undefined") return;
      const color = LAB_COLORS[0], grey = "#94a3b8"; // same blue as the actual portfolio in the simulator; the index line is grey
      const points = list.map(e => ({ x: Date.parse(e.d), y: e.v }));
      const bench = pfChartLine(list); // the same money in the chosen index (performance.js), or null
      const sets = [{ label: "Your portfolio", data: points, borderColor: color, backgroundColor: color + "1a", fill: true, borderWidth: 2, tension: 0,
        pointRadius: list.length > 40 ? 0 : 4, pointHoverRadius: 5, pointBackgroundColor: color, pointBorderColor: "#0d1424", pointBorderWidth: 2 }];
      if (bench) sets.push({ label: "Same money in " + bench.name, data: bench.points, borderColor: grey, borderDash: [6, 4], borderWidth: 1.5, fill: false, tension: 0, pointRadius: 0, pointHoverRadius: 4 });
      new Chart(document.getElementById("histChart").getContext("2d"), {
        type: "line",
        data: { datasets: sets },
        options: {
          responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: "index", intersect: false },
          plugins: { legend: { display: Boolean(bench), labels: { color: grey, boxHeight: 2 } }, tooltip: { displayColors: Boolean(bench), callbacks: {
            title: items => list[items[0].dataIndex].d,
            label: c => { const e = list[c.dataIndex]; if (c.datasetIndex) return "Same money in the index: " + ovSek(c.parsed.y); return [ovSek(e.v)].concat(e.flow && c.dataIndex ? ["Bought minus sold: " + ovSek(e.flow, true)] : [], e.miss ? ["Some holdings had no price"] : []); } } } },
          scales: {
            // A true time scale, so days that were not saved show as longer steps. Labels sit on saved days.
            x: { type: "linear", min: points[0].x, max: points[points.length - 1].x, grid: { display: false },
              afterBuildTicks: axis => {
                const n = Math.min(points.length, axis.width < 500 ? 3 : 6), span = points[points.length - 1].x - points[0].x;
                const near = i => points.reduce((b, p) => Math.abs(p.x - points[0].x - span * i / (n - 1)) < Math.abs(b.x - points[0].x - span * i / (n - 1)) ? p : b).x;
                axis.ticks = [...new Set(Array.from({ length: n }, (_, i) => near(i)))].map(value => ({ value }));
              },
              ticks: { color: grey, maxRotation: 0, autoSkip: true, align: "inner", callback: v => new Date(v).toISOString().slice(0, 10) } },
            y: { grid: { color: "#1e293b" }, border: { display: false }, ticks: { color: grey, maxTicksLimit: 5, callback: v => formatInt(v) } }
          }
        }
      });
    }
