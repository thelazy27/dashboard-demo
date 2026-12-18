    // =========================================================================
    // FEE CALCULATOR (Find investments > Funds, "Side by side and charts"):
    // what each fund's yearly fee costs in money over 10 and 20 years, for the
    // amount you have and what you save each month, and a cheaper fund of the
    // same kind. Every fund gets the same growth before fees, so only the fee
    // differs. The funds are the ones the fund filters show.
    // The inputs are saved in this browser (dashboard_fee_calc_v1) and in the full backup.
    // =========================================================================
    const STORAGE_FEE_CALC_KEY = "dashboard_fee_calc_v1";
    const FC_SORTS = ["cost", "sharpe", "y5"];
    let fcState = { amount: 100000, monthly: 1000, growth: 7, sort: "cost" };

    function fcClean(d) {
      const out = { amount: 100000, monthly: 1000, growth: 7, sort: "cost" };
      if (!d || typeof d !== "object") return out;
      const num = (v, lo, hi) => { const n = Number(v); return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null; };
      const a = num(d.amount, 0, 1e10), m = num(d.monthly, 0, 1e8), g = num(d.growth, -10, 20);
      if (a !== null) out.amount = a;
      if (m !== null) out.monthly = m;
      if (g !== null) out.growth = g;
      if (FC_SORTS.includes(d.sort)) out.sort = d.sort;
      return out;
    }
    try { fcState = fcClean(JSON.parse(localStorage.getItem(STORAGE_FEE_CALC_KEY) || "null")); } catch (e) {}
    function fcSave() {
      try { localStorage.setItem(STORAGE_FEE_CALC_KEY, JSON.stringify(fcState)); } catch (e) { console.warn("Could not save the fee calculator:", e); }
    }

    // Value after the given years, month by month: growth first, then the fee, then the month's saving.
    function fcValue(amount, monthly, growthPct, feePct, years) {
      const g = Math.pow(1 + growthPct / 100, 1 / 12), f = Math.pow(1 - feePct / 100, 1 / 12);
      let v = amount;
      for (let i = 0; i < years * 12; i++) v = v * g * f + monthly;
      return v;
    }
    // How much less you have with this fee than with no fee at all.
    const fcCost = (feePct, years) => fcValue(fcState.amount, fcState.monthly, fcState.growth, 0, years) - fcValue(fcState.amount, fcState.monthly, fcState.growth, feePct, years);

    function renderFeeCalc() {
      const body = document.getElementById("fcBody");
      if (!body) return;
      const esc = typeof dhEsc === "function" ? dhEsc : String;
      ["Amount", "Monthly", "Growth"].forEach(k => {
        const el = document.getElementById("fc" + k), v = fcState[k.toLowerCase()];
        if (el && document.activeElement !== el) el.value = v;
      });
      const sortEl = document.getElementById("fcSort");
      if (sortEl) sortEl.value = fcState.sort;

      const funds = (typeof getFilteredFunds === "function" ? getFilteredFunds() : FUNDS_DATA).filter(f => isFinite(Number(f.fee)));
      const rows = funds.map(f => ({ f, fee: Number(f.fee), c10: fcCost(Number(f.fee), 10), c20: fcCost(Number(f.fee), 20) }));
      // The cheapest fund of the same category (only when it is cheaper).
      const cheapest = {};
      FUNDS_DATA.forEach(f => {
        if (!isFinite(Number(f.fee))) return;
        const c = cheapest[f.category];
        if (!c || Number(f.fee) < Number(c.fee)) cheapest[f.category] = f;
      });
      const key = fcState.sort;
      rows.sort((a, b) => {
        if (key === "cost") return a.fee - b.fee || String(a.f.name).localeCompare(b.f.name);
        const va = a.f[key], vb = b.f[key];
        if (va === null || va === undefined) return 1;
        if (vb === null || vb === undefined) return -1;
        return vb - va;
      });

      const cur = " " + HOME_CUR;
      if (!rows.length) {
        body.innerHTML = '<tr><td colspan="9" class="px-3 py-6 text-center text-slate-400">No funds match the filters above the fund list.</td></tr>';
      } else {
        body.innerHTML = rows.map((r, i) => {
          const c = cheapest[r.f.category];
          const alt = c && c.id !== r.f.id && Number(c.fee) < r.fee
            ? esc(c.name) + ' <span class="font-mono text-slate-400">' + formatNum(c.fee, 2) + '%</span><div class="text-emerald-300"><span>You keep</span> <span class="font-mono">+' + formatInt(r.c20 - fcCost(Number(c.fee), 20)) + cur + '</span> <span>over 20 years</span></div>'
            : '<span class="text-slate-500">This is the cheapest</span>';
          return '<tr class="hover:bg-slate-800/40">' +
            '<td class="px-3 py-2 font-mono text-slate-400">' + (i + 1) + '</td>' +
            '<td class="whitespace-nowrap px-3 py-2 font-semibold text-white">' + esc(r.f.name) +
              (r.f.holding ? ' <span class="ml-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-xs font-bold text-amber-300">OWNED</span>' : '') +
              '<div class="text-xs font-normal text-slate-400">' + esc(r.f.category || "") + '</div></td>' +
            '<td class="whitespace-nowrap px-3 py-2 text-right font-mono ' + (r.fee <= 0.3 ? 'text-cyan-300' : 'text-slate-200') + '">' + formatNum(r.fee, 2) + '%</td>' +
            '<td class="whitespace-nowrap px-3 py-2 text-right font-mono text-slate-200">' + formatInt(fcState.amount * r.fee / 100) + cur + '</td>' +
            '<td class="whitespace-nowrap px-3 py-2 text-right font-mono text-amber-300">' + formatInt(r.c10) + cur + '</td>' +
            '<td class="whitespace-nowrap px-3 py-2 text-right font-mono font-semibold text-amber-300">' + formatInt(r.c20) + cur + '</td>' +
            '<td class="whitespace-nowrap px-3 py-2 text-right font-mono text-slate-200">' + (r.f.sharpe !== null && r.f.sharpe !== undefined ? formatNum(r.f.sharpe, 2) : '—') + '</td>' +
            '<td class="whitespace-nowrap px-3 py-2 text-right font-mono ' + getPctColorClass(r.f.y5) + '">' + formatPct(r.f.y5, 1) + '</td>' +
            '<td class="min-w-[220px] px-3 py-2 text-slate-300">' + alt + '</td></tr>';
        }).join("");
      }

      const sum = document.getElementById("fcSummary");
      if (sum) {
        const paid = fcState.amount + fcState.monthly * 12 * 20;
        const byFee = [...rows].sort((a, b) => a.fee - b.fee), lo = byFee[0], hi = byFee[byFee.length - 1];
        const card = (label, value, note) => '<div class="rounded-xl border border-slate-800 bg-slate-950/70 p-3"><div class="text-xs text-slate-400">' + label + '</div><div class="mt-1 font-mono text-lg font-bold text-white">' + value + '</div><div class="mt-0.5 text-xs text-slate-400">' + note + '</div></div>';
        sum.innerHTML = !rows.length ? "" :
          card("You put in over 20 years", formatInt(paid) + cur, "Amount now plus every monthly saving") +
          card('<span>Cost over 20 years, cheapest fund</span>', formatInt(lo.c20) + cur, esc(lo.f.name) + ', ' + formatNum(lo.fee, 2) + '% <span>a year</span>') +
          card('<span>Cost over 20 years, most expensive fund</span>', formatInt(hi.c20) + cur, esc(hi.f.name) + ', ' + formatNum(hi.fee, 2) + '% <span>a year</span>');
      }
    }

    (function fcInit() {
      const on = (id, key) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener("input", () => {
          fcState = fcClean(Object.assign({}, fcState, { [key]: key === "sort" ? el.value : labNum(el.value) }));
          fcSave();
          renderFeeCalc();
        });
      };
      on("fcAmount", "amount"); on("fcMonthly", "monthly"); on("fcGrowth", "growth"); on("fcSort", "sort");
    })();
