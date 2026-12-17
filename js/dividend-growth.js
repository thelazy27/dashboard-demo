    // =========================================================================
    // PASSIVE INCOME (My Portfolio, under the dividend calendar): the dividends your holdings pay
    // in a year, how that has grown (from the saved portfolio history in history.js) and where it
    // could be in the years ahead. The inputs are not saved; the monthly saving starts from the
    // Savings Plan. Runs from renderCurrentPortfolio(), so it may use any file loaded before app.js.
    // =========================================================================
    const DG_YEARS = [1, 2, 3, 5, 10, 15, 20, 25, 30];
    const dgState = { monthly: null, yield: null, growth: 4, reinvest: true, last: null };

    // Yearly dividend in the home currency for a number of units, the same way as the holdings table:
    // the yearly dividend per share for stocks, otherwise the value times the dividend yield. Funds: 0.
    function dgAnnualDiv(asset, qty) {
      if (!asset || !(qty > 0) || asset.assetType === "Fund") return 0;
      const raw = asset.raw || {}, fx = getFxRateToHome(getHoldingCurrency(asset));
      if (asset.assetType === "Stock" && Number(raw.divAmount) > 0) return Number(raw.divAmount) * qty * fx;
      const px = getHoldingUnitPrice(asset);
      return px !== null && Number(raw.divYield) > 0 ? px * qty * fx * Number(raw.divYield) / 100 : 0;
    }

    // Yearly dividends at the end of each saved month, oldest first: [{ month: "2026-11", div }].
    function dgHistory() {
      const list = typeof histLoad === "function" ? histLoad() : null;
      if (!list || !list.length) return [];
      const byId = new Map(getUnifiedAssets().map(a => [a.uid, a])), lastOfMonth = new Map();
      list.forEach(e => lastOfMonth.set(e.d.slice(0, 7), e)); // oldest first, so the last day of each month wins
      return [...lastOfMonth.entries()].map(([month, e]) => ({ month, div: e.h.reduce((s, [uid, qty]) => s + dgAnnualDiv(byId.get(uid), qty), 0) }));
    }

    // Year by year: existing dividends rise by "growth" %, each year's saving buys shares at "yield" %,
    // and with reinvesting the year's dividends buy more shares at the same yield.
    function dgProject(startDiv, startValue, p) {
      const y = p.yield / 100, g = p.growth / 100, rows = [];
      let div = startDiv, paidIn = startValue;
      for (let t = 1; t <= DG_YEARS[DG_YEARS.length - 1]; t++) {
        div = div * (1 + g) + y * 12 * p.monthly + (p.reinvest ? y * div : 0);
        paidIn += 12 * p.monthly;
        if (DG_YEARS.includes(t)) rows.push({ t, div, paidIn });
      }
      return rows;
    }

    window.dgSet = (k, v) => {
      if (k === "reinvest") dgState.reinvest = Boolean(v);
      else {
        const n = Number(String(v).replace(/[\s,]/g, ""));
        const lim = { monthly: [0, 1e8], yield: [0, 15], growth: [-10, 20] }[k];
        if (isFinite(n) && String(v).trim() !== "") dgState[k] = Math.min(lim[1], Math.max(lim[0], n));
      }
      if (dgState.last) renderDividendGrowth(dgState.last);
    };

    const dgMoney = v => formatInt(v) + " " + HOME_CUR;
    const dgMonthName = ym => CALENDAR_MONTH_NAMES[Number(ym.slice(5, 7)) - 1] + " " + ym.slice(0, 4);
    const dgBar = (v, max) => '<div class="h-2 w-full min-w-[3rem] rounded bg-slate-800"><div class="h-2 rounded bg-emerald-400" style="width:' +
      (max > 0 ? Math.max(1, v / max * 100) : 0).toFixed(0) + '%"></div></div>';

    // rows: the enriched holdings of My Portfolio ({ asset, qty, valueSek, annualDivSek }).
    function renderDividendGrowth(rows) {
      const kpiEl = document.getElementById("dgKpis"), histEl = document.getElementById("dgHistory"), projEl = document.getElementById("dgProjection");
      if (!kpiEl || !histEl || !projEl) return;
      dgState.last = rows;
      const div = rows.reduce((s, r) => s + (Number(r.annualDivSek) || 0), 0);
      const value = rows.reduce((s, r) => s + (Number(r.valueSek) || 0), 0);
      const nowYield = value > 0 ? div / value * 100 : 0;

      // Starting values: the Savings Plan's monthly saving and today's portfolio yield.
      const p = {
        monthly: dgState.monthly ?? (typeof spState !== "undefined" ? spState.monthly : (typeof bnState !== "undefined" ? bnState.monthly : 3000)),
        yield: dgState.yield ?? (nowYield > 0 ? Math.round(nowYield * 10) / 10 : 3),
        growth: dgState.growth, reinvest: dgState.reinvest
      };
      const setVal = (id, v) => { const el = document.getElementById(id); if (el && document.activeElement !== el) el.value = v; };
      setVal("dgMonthly", Math.round(p.monthly)); setVal("dgYield", p.yield); setVal("dgGrowth", p.growth);
      const box = document.getElementById("dgReinvest");
      if (box) box.checked = p.reinvest;

      // So far
      const hist = dgHistory(), first = hist[0], diff = first ? div - first.div : 0;
      if (hist.length < 2) {
        histEl.innerHTML = '<p class="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400">' +
          (hist.length ? "The dashboard has saved your portfolio since " + dgMonthName(first.month) + ". Come back next month to see how your passive income has grown."
            : "Nothing saved yet. The dashboard saves your holdings once a day after a price update, so this fills in month by month.") + '</p>';
      } else {
        const shown = hist.slice(-12).reverse(), max = Math.max(...shown.map(h => h.div));
        histEl.innerHTML = '<div class="table-scroll max-h-80 rounded-xl border border-slate-800"><table class="w-full text-xs"><thead><tr class="bg-slate-900 text-slate-400">' +
          '<th class="px-3 py-2 text-left">Month</th><th class="px-3 py-2 text-right">Per year</th><th class="px-3 py-2 text-right">Per month</th><th class="px-3 py-2 text-right">Change</th><th class="px-3 py-2"></th></tr></thead><tbody>' +
          shown.map((h, i) => {
            const prev = shown[i + 1], ch = prev ? h.div - prev.div : null;
            return '<tr class="border-t border-slate-800"><td class="whitespace-nowrap px-3 py-2 text-slate-200">' + dgMonthName(h.month) + '</td>' +
              '<td class="whitespace-nowrap px-3 py-2 text-right font-mono text-emerald-300">' + dgMoney(h.div) + '</td>' +
              '<td class="whitespace-nowrap px-3 py-2 text-right font-mono text-slate-300">' + dgMoney(h.div / 12) + '</td>' +
              '<td class="whitespace-nowrap px-3 py-2 text-right font-mono ' + (ch === null ? "text-slate-500" : getPctColorClass(ch)) + '">' + (ch === null ? "—" : (ch > 0 ? "+" : "") + formatInt(ch)) + '</td>' +
              '<td class="w-1/4 px-3 py-2">' + dgBar(h.div, max) + '</td></tr>';
          }).join("") + '</tbody></table></div>';
      }

      // Where it could go
      const proj = dgProject(div, value, p), max = Math.max(...proj.map(r => r.div)), year = new Date().getFullYear();
      const in10 = proj.find(r => r.t === 10);
      projEl.innerHTML = '<div class="table-scroll max-h-80 rounded-xl border border-slate-800"><table class="w-full text-xs"><thead><tr class="bg-slate-900 text-slate-400">' +
        '<th class="px-3 py-2 text-left">Year</th><th class="px-3 py-2 text-right">Put in</th><th class="px-3 py-2 text-right">Per year</th><th class="px-3 py-2 text-right">Per month</th><th class="px-3 py-2"></th></tr></thead><tbody>' +
        proj.map(r => '<tr class="border-t border-slate-800"><td class="whitespace-nowrap px-3 py-2 text-slate-200">' + (year + r.t) + ' <span class="text-slate-400">(' + r.t + (r.t === 1 ? " year" : " years") + ')</span></td>' +
          '<td class="whitespace-nowrap px-3 py-2 text-right font-mono text-slate-400">' + dgMoney(r.paidIn) + '</td>' +
          '<td class="whitespace-nowrap px-3 py-2 text-right font-mono text-emerald-300">' + dgMoney(r.div) + '</td>' +
          '<td class="whitespace-nowrap px-3 py-2 text-right font-mono text-slate-200">' + dgMoney(r.div / 12) + '</td>' +
          '<td class="w-1/4 px-3 py-2">' + dgBar(r.div, max) + '</td></tr>').join("") + '</tbody></table></div>' +
        '<p class="mt-2 text-xs text-slate-400">"Put in" is your portfolio today plus your monthly savings' + (p.reinvest ? "; reinvested dividends come on top." : ".") +
        ' Each year your holdings raise their dividends by ' + formatNum(p.growth, 1) + '%, and new money buys shares paying ' + formatNum(p.yield, 1) + '%. ' +
        'Before tax and not adjusted for inflation. Companies can also cut their dividends. A planning estimate, not a promise or financial advice.</p>';

      // Summary cards
      const card = (label, val, sub) => '<div class="rounded-xl border border-slate-800 bg-slate-950/60 p-3"><div class="text-xs font-medium text-slate-400">' + label +
        '</div><div class="mt-1 font-mono text-lg font-bold text-white">' + val + '</div><div class="mt-0.5 text-xs text-slate-400">' + sub + '</div></div>';
      kpiEl.innerHTML =
        card("Dividends per year", dgMoney(div), value > 0 ? formatNum(nowYield, 2) + "% of your portfolio, before tax" : "Add holdings to see this") +
        card("Per month on average", dgMoney(div / 12), "Real months vary, see the calendar") +
        card("Growth so far", first && hist.length > 1 ? (diff >= 0 ? "+" : "") + dgMoney(diff) : "—", first && hist.length > 1 ? "Per year, since " + dgMonthName(first.month) : "Builds up month by month") +
        card("In 10 years", in10 ? dgMoney(in10.div / 12) + "/mo" : "—", "If you save " + dgMoney(p.monthly) + " a month");
    }
