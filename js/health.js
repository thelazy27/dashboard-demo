// =========================================================================
    // DATA HEALTH: freshness, completeness and sanity checks for every security
    // =========================================================================
    const DH_REQ = {
      Stock: [["price", "Price"], ["divYield", "Yield"], ["pe", "P/E"], ["roe", "ROE"], ["netDebtEbitda", "Net debt/EBITDA", a => a.raw.sector !== "Banks & Financials"],
        ["marketCapSek", "Market cap"], ["y1", "1Y return"], ["y5", "5Y return"], ["histM", "Price history"], ["y5T", "Total return"],
        ["payoutRatio", "Payout ratio", a => wn(a.raw.divYield) > 0], ["divGrowth5y", "Dividend growth", a => wn(a.raw.divYield) > 0]],
      Fund: [["nav", "NAV"], ["fee", "Fee"], ["y1", "1Y return"], ["y3", "3Y return"], ["y5", "5Y return"], ["sharpe", "Sharpe"], ["rating", "Rating"]],
      ETF: [["price", "Price"], ["fee", "Fee"], ["divYield", "Yield"], ["y1", "1Y return"], ["y5", "5Y return"], ["histM", "Price history"], ["y5T", "Total return"]]
    };
    const dhState = { onlyIssues: true };
    const dhEsc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const dhPresent = v => v !== null && v !== undefined && !(typeof v === "number" && isNaN(v)) && !(Array.isArray(v) && !v.length);

    function dhAnalyse(a) {
      const r = a.raw, req = (DH_REQ[a.assetType] || []).filter(x => !x[2] || x[2](a));
      const fields = req.map(x => [x[1], dhPresent(r[x[0]])]);
      const missing = fields.filter(f => !f[1]).map(f => f[0]);
      const warns = [];
      const y = wn(r.divYield), pe = wn(r.pe), pr = wn(r.payoutRatio), roe = wn(r.roe), fee = wn(r.fee), y1 = wn(r.y1), nd = wn(r.netDebtEbitda);
      const px = a.assetType === "Fund" ? wn(r.nav) : wn(r.price);
      if (px !== null && px <= 0) warns.push(["bad", "Price is zero or negative"]);
      if (y !== null && y > 15) warns.push(["warn", "Yield " + formatNum(y, 1) + "% looks too high to be right"]);
      if (pe !== null && pe > 150) warns.push(["warn", "P/E " + formatNum(pe, 0) + " is extreme"]);
      if (roe !== null && Math.abs(roe) > 100) warns.push(["warn", "ROE " + formatNum(roe, 0) + "% is extreme"]);
      if (pr !== null && pr > 100) warns.push(["warn", "Payout " + formatNum(pr, 0) + "% exceeds earnings"]);
      if (fee !== null && fee > 3) warns.push(["warn", "Fee " + formatNum(fee, 2) + "% is unusually high"]);
      if (nd !== null && nd > 10) warns.push(["warn", "Debt " + formatNum(nd, 1) + "x EBITDA is extreme"]);
      if (y1 !== null && Math.abs(y1) > 200) warns.push(["warn", "1Y return " + formatNum(y1, 0) + "% (check for a split or bad price)"]);
      const t = r.updatedAt ? Date.parse(String(r.updatedAt).replace(" ", "T")) : NaN;
      const age = isNaN(t) ? null : (Date.now() - t) / 864e5;
      const ageState = age === null ? "none" : age <= 3 ? "fresh" : age <= 7 ? "aging" : "stale";
      const sev = (ageState === "stale" ? 3 : ageState === "aging" ? 1 : 0) + warns.reduce((s, w) => s + (w[0] === "bad" ? 3 : 1), 0) + missing.length * 0.5;
      return { a, fields, missing, warns, age, ageState, sev, pct: fields.length ? Math.round((fields.length - missing.length) / fields.length * 100) : 100 };
    }

    window.dhSetFilter = function (v) { dhState.onlyIssues = v; renderDataHealth(); };

    function renderDataHealth() {
      const sumEl = document.getElementById("dhSummary");
      if (!sumEl) return;
      const rows = getUnifiedAssets().map(dhAnalyse), n = rows.length || 1;
      const ext = window.DASHBOARD_DATA, meta = (ext && ext.meta) || {}, fails = meta.failures || [];
      const fresh = rows.filter(r => r.ageState === "fresh").length;
      const stale = rows.filter(r => r.ageState === "stale" || r.ageState === "aging").length;
      const avg = Math.round(rows.reduce((s, r) => s + r.pct, 0) / n);
      const warned = rows.filter(r => r.warns.length).length;
      const tile = (label, val, cls, sub) => '<div class="rounded-xl border border-slate-800 bg-slate-950/60 p-3"><div class="text-[10px] text-slate-500">' + label + '</div><div class="mt-1 font-mono text-xl font-bold ' + cls + '">' + val + '</div>' + (sub ? '<div class="mt-0.5 text-[10px] text-slate-500">' + sub + '</div>' : "") + '</div>';
      const newMissing = !rows.some(r => dhPresent(r.a.raw.payoutRatio) || dhPresent(r.a.raw.y5T));
      sumEl.innerHTML = '<div class="grid grid-cols-2 gap-3 md:grid-cols-4">' +
        tile("Securities", rows.length, "text-white", rows.filter(r => r.a.assetType === "Stock").length + " stocks, " + rows.filter(r => r.a.assetType === "Fund").length + " funds, " + rows.filter(r => r.a.assetType === "ETF").length + " ETFs") +
        tile("Fresh (3 days or less)", fresh + " / " + rows.length, fresh === rows.length ? "text-emerald-300" : (fresh / n >= 0.8 ? "text-amber-300" : "text-rose-300"), stale + " older than 3 days") +
        tile("Average completeness", avg + "%", avg >= 90 ? "text-emerald-300" : avg >= 75 ? "text-amber-300" : "text-rose-300", "share of expected fields present") +
        tile("Suspicious values", warned, warned ? "text-amber-300" : "text-emerald-300", "securities with a warning") + '</div>' +
        '<p class="mt-3 text-[11px] text-slate-400">' + (ext
          ? "Data file <span class=\"font-mono text-slate-300\">data.js</span> generated " + dhEsc(ext.generatedAt) + (meta.updated !== undefined ? ": " + meta.updated + " updated, " + (meta.added || 0) + " added, " + fails.length + " failed." : ".")
          : "Using the snapshot embedded in this HTML file. Run the updater to create <span class=\"font-mono text-slate-300\">data.js</span>.") + '</p>' +
        (fails.length ? '<div class="mt-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-[11px] text-rose-200"><div class="mb-1 font-semibold">The last updater run could not refresh:</div>' + fails.slice(0, 12).map(f => '<div>' + dhEsc(f.kind) + ": " + dhEsc(f.name) + " (" + dhEsc(f.error) + ")</div>").join("") + '</div>' : "") +
        (newMissing ? '<div class="mt-2 rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-3 text-[11px] text-cyan-200">Payout ratio, dividend growth and total return are new fields. They appear after the next run of the updated updater.</div>' : "");

      // coverage by field
      const cov = {};
      rows.forEach(r => r.fields.forEach(f => { const c = cov[f[0]] || (cov[f[0]] = { ok: 0, tot: 0 }); c.tot++; if (f[1]) c.ok++; }));
      const worst = Object.entries(cov).filter(([, c]) => c.ok < c.tot).sort((a, b) => a[1].ok / a[1].tot - b[1].ok / b[1].tot).slice(0, 8);
      document.getElementById("dhCoverage").innerHTML = '<div class="mb-2 text-[11px] font-semibold text-slate-400">Fields with the most gaps</div>' +
        (worst.length ? '<div class="grid gap-2 sm:grid-cols-2">' + worst.map(([k, c]) => { const p = Math.round(c.ok / c.tot * 100); return '<div class="flex items-center gap-2 text-xs"><span class="w-32 shrink-0 text-slate-300">' + dhEsc(k) + '</span><div class="h-2 flex-1 rounded bg-slate-800"><div class="h-2 rounded ' + (p >= 90 ? "bg-emerald-400" : p >= 70 ? "bg-amber-400" : "bg-rose-400") + '" style="width:' + p + '%"></div></div><span class="w-24 shrink-0 text-right font-mono text-slate-400">' + c.ok + "/" + c.tot + " (" + p + '%)</span></div>'; }).join("") + '</div>' : '<p class="text-xs text-emerald-300">Every expected field is filled in.</p>');

      // table
      const shown = rows.filter(r => !dhState.onlyIssues || r.sev > 0).sort((a, b) => b.sev - a.sev || a.a.name.localeCompare(b.a.name));
      const btn = (lbl, v) => '<button onclick="dhSetFilter(' + v + ')" class="rounded-lg px-3 py-1.5 text-xs font-semibold ' + (dhState.onlyIssues === v ? "bg-cyan-500 text-slate-950" : "border border-slate-700 text-slate-300 hover:bg-slate-800") + '">' + lbl + '</button>';
      document.getElementById("dhFilter").innerHTML = btn("Needs attention", true) + btn("All securities", false);
      document.getElementById("dhCount").textContent = "Showing " + shown.length + " of " + rows.length + " securities, worst first.";
      const chip = (t, c) => '<span class="mr-1 mb-1 inline-block rounded-md px-1.5 py-0.5 text-[10px] ' + c + '">' + t + '</span>';
      const ageChip = r => r.ageState === "none" ? chip("No timestamp", "bg-slate-800 text-slate-400") : chip(r.age < 1 ? "Today" : formatNum(r.age, 0) + " days ago", r.ageState === "fresh" ? "bg-emerald-500/15 text-emerald-300" : r.ageState === "aging" ? "bg-amber-500/15 text-amber-300" : "bg-rose-500/20 text-rose-300");
      document.getElementById("dhTable").innerHTML = shown.length ? '<table class="w-full min-w-[820px] border-collapse text-left text-xs"><thead><tr class="text-[10px] text-slate-500"><th class="px-2 py-1.5">Security</th><th class="px-2 py-1.5">Updated</th><th class="px-2 py-1.5">Complete</th><th class="px-2 py-1.5">Missing</th><th class="px-2 py-1.5">Warnings</th></tr></thead><tbody>' +
        shown.map(r => '<tr class="border-t border-slate-800 align-top"><td class="px-2 py-2"><div class="font-semibold text-white">' + dhEsc(r.a.name) + '</div><div class="text-[10px] text-slate-500">' + r.a.assetType + '</div></td>' +
          '<td class="px-2 py-2">' + ageChip(r) + '</td>' +
          '<td class="px-2 py-2"><div class="flex items-center gap-2"><div class="h-2 w-16 rounded bg-slate-800"><div class="h-2 rounded ' + (r.pct >= 90 ? "bg-emerald-400" : r.pct >= 70 ? "bg-amber-400" : "bg-rose-400") + '" style="width:' + r.pct + '%"></div></div><span class="font-mono text-slate-300">' + r.pct + '%</span></div></td>' +
          '<td class="px-2 py-2">' + (r.missing.slice(0, 4).map(m => chip(dhEsc(m), "bg-amber-500/15 text-amber-300")).join("") + (r.missing.length > 4 ? chip("+" + (r.missing.length - 4) + " more", "bg-slate-800 text-slate-400") : "") || '<span class="text-slate-600">-</span>') + '</td>' +
          '<td class="px-2 py-2">' + (r.warns.map(w => chip(dhEsc(w[1]), w[0] === "bad" ? "bg-rose-500/20 text-rose-300" : "bg-amber-500/15 text-amber-300")).join("") || '<span class="text-slate-600">-</span>') + '</td></tr>').join("") + '</tbody></table>'
        : '<p class="py-6 text-center text-xs text-emerald-300">No problems found. Everything is fresh and complete.</p>';
    }
