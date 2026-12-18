    // =========================================================================
    // YEARLY SUMMARY (Savings Plan tab, "Year" sub-tab of the Monthly and yearly report): for one calendar
    // year, the money you put in, the return, the fees you paid and a rough ISK tax. Made for December,
    // when the year is nearly done, and for January, to look back on the year before.
    // Read from the daily portfolio history (history.js: value, money in and units held each day), the trade
    // history (trades.js: courtage and dividends logged), the accounts (accounts.js: which holdings are on an
    // ISK or KF) and the Swedish tax rules (AC_RULES in account-compare.js, used only when it is drawn).
    // Saves nothing.
    // =========================================================================
    const yrState = { year: null, text: "" };

    // ISK and KF tax per income year: [tax in % of the capital base (30% of the standard rate), tax-free capital base in SEK].
    // From Skatteverket (skatteverket.se/investeringssparkonto). accountTax in settings.js wins for its own year.
    const YR_ISK_RULES = { 2023: [0.882, 0], 2024: [1.086, 0], 2025: [0.888, 150000], 2026: [1.065, 300000], 2027: [1.164, 300000] };

    function yrIskRule(year) {
      if (typeof AC_RULES !== "undefined" && Number(AC_RULES.year) === year) return { rate: AC_RULES.standardRate, free: AC_RULES.taxFree, exact: true };
      if (YR_ISK_RULES[year]) return { rate: YR_ISK_RULES[year][0], free: YR_ISK_RULES[year][1], exact: true };
      // A year not in the table: the newest rule known, marked as a guess.
      const last = Math.max(...Object.keys(YR_ISK_RULES).map(Number));
      return { rate: YR_ISK_RULES[last][0], free: YR_ISK_RULES[last][1], exact: false };
    }

    // The value of a list of [uid, units] at today's prices, split into fund fees per year and the ISK/KF part.
    // Used as weights: the history saves only the total value of each day, not each holding's price that day.
    function yrMix(h, byId) {
      let all = 0, fee = 0, wrapped = 0;
      h.forEach(([uid, qty]) => {
        const a = byId.get(uid), px = a ? getHoldingUnitPrice(a) : null;
        if (px === null) return;
        const v = px * qty * getFxRateToHome(getHoldingCurrency(a));
        all += v;
        if (a.assetType !== "Stock") fee += v * (Number(a.raw.fee) || 0) / 100;
        const acct = typeof axOf === "function" ? axOf(uid) : null;
        if (acct && (acct.type === "isk" || acct.type === "kf")) wrapped += v;
      });
      return all > 0 ? { feeRate: fee / all, wrappedShare: wrapped / all } : { feeRate: 0, wrappedShare: 0 };
    }

    const yrNextDay = d => new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10);
    const yrDays = (a, b) => Math.max(0, (Date.parse(b) - Date.parse(a)) / 864e5);

    // One summary per year that has history, oldest first.
    function yrYears() {
      const list = typeof histLoad === "function" ? (histLoad() || []) : [];
      if (!list.length) return [];
      const byId = new Map(getUnifiedAssets().map(a => [a.uid, a])), today = labToday();
      const trades = typeof tdState !== "undefined" ? tdState.items : [];
      const swedish = typeof AX_SWEDISH === "function" && AX_SWEDISH();
      const years = [...new Set(list.map(e => Number(e.d.slice(0, 4))))];
      return years.map(y => {
        const from = y + "-01-01", to = (y + 1) + "-01-01", inYear = list.filter(e => e.d >= from && e.d < to);
        const before = list.filter(e => e.d < from).pop(), start = before || inYear[0], end = inYear[inYear.length - 1];
        const flows = inYear.filter(e => e !== start);
        const added = flows.reduce((s, e) => s + e.flow, 0), deposits = flows.reduce((s, e) => s + Math.max(0, e.flow), 0);
        const market = end.v - start.v - added;
        const divs = trades.filter(x => x.t === "div" && x.d >= from && x.d < to).reduce((s, x) => s + x.amt, 0);
        const courtage = trades.filter(x => x.t !== "div" && x.d >= from && x.d < to).reduce((s, x) => s + (x.fee || 0), 0);
        // Return on the money that was in it: the change not from your own money, plus dividends paid out to you,
        // against the start value plus half of what you put in (money added during the year was in it for about half of it).
        const base = start.v + added / 2, gain = market + divs;
        const finished = today >= to, periodEnd = finished ? to : yrNextDay(today);

        // Fund fees: each saved day's value times the fee of what was held that day, for the days until the next value.
        const points = [{ d: before ? from : start.d, e: start }, ...flows.map(e => ({ d: e.d, e }))];
        let fundFees = 0;
        const mixes = new Map();
        const mixOf = e => { if (!mixes.has(e.d)) mixes.set(e.d, yrMix(e.h, byId)); return mixes.get(e.d); };
        points.forEach((p, i) => {
          const until = i + 1 < points.length ? points[i + 1].d : periodEnd;
          fundFees += p.e.v * mixOf(p.e).feeRate * yrDays(p.d, until) / 365;
        });

        // ISK and KF tax: (value at the start of each quarter + money put in during the year) / 4, minus the tax-free amount,
        // times the rate. Only the ISK and KF part of each value counts. A quarter still to come uses the latest value.
        let isk = null;
        if (swedish) {
          const quarters = ["-01-01", "-04-01", "-07-01", "-10-01"].map(q => y + q).map(q => {
            const e = list.filter(x => x.d < q).pop() || inYear.find(x => x.d >= q) || end;
            return { q, v: e.v * mixOf(e).wrappedShare, guess: !list.some(x => x.d < q) || q > today };
          });
          const share = inYear.length ? flows.reduce((s, e) => s + Math.max(0, e.flow) * mixOf(e).wrappedShare, 0) : 0;
          const rule = yrIskRule(y), baseSum = quarters.reduce((s, q) => s + q.v, 0) + share, capital = baseSum / 4;
          isk = { quarters, deposits: share, capital, rule, tax: Math.max(0, capital - rule.free) * rule.rate / 100, any: quarters.some(q => q.v > 0) || share > 0 };
        }
        return { year: y, start, end, added, deposits, market, divs, courtage, fundFees, gain, base, pct: base > 0 ? gain / base * 100 : null,
          finished, firstYear: !before, days: inYear.length, miss: inYear.some(e => e.miss > 0), isk };
      });
    }

    window.yrPick = y => { yrState.year = Number(y); renderYearReport(); };

    // The summary as plain sentences, for the page and for "Copy as text".
    function yrLines(r) {
      const money = v => formatInt(Math.round(v)) + " " + HOME_CUR;
      const lines = [];
      lines.push((r.finished ? "At the end of " + r.year : "On " + r.end.d) + " your portfolio was worth " + money(r.end.v) +
        (r.firstYear ? ", against " + money(r.start.v) + " on " + r.start.d + ", the first day this browser saved." : ", against " + money(r.start.v) + " when the year began."));
      const plan = Number(spState.monthly) || 0, months = r.finished ? 12 : Number(r.end.d.slice(5, 7));
      if (r.added > 0.5) lines.push("You put in " + money(r.added) + (plan > 0 ? ". Your plan says " + money(plan) + " a month, so " + money(plan * months) + (r.finished ? " for the year" : " so far this year") +
        (r.added >= plan * months * 0.95 ? "; you kept to it. Well done." : "; you are " + money(plan * months - r.added) + " short.") : "."));
      else if (r.added < -0.5) lines.push("You took out (sold for) about " + money(-r.added) + " more than you put in.");
      else lines.push("No new money went in" + (r.finished ? "." : " yet this year."));
      lines.push("The market " + (r.market >= 0 ? "added " : "took away ") + money(Math.abs(r.market)) + (r.divs > 0 ? " and you got " + money(r.divs) + " in dividends you logged" : "") +
        (r.pct !== null ? ", a return of about " + (r.gain >= 0 ? "+" : "−") + formatNum(Math.abs(r.pct), 1) + "% on your money" : "") + "." + (r.gain < 0 ? " Down years happen; what counts is the long run." : ""));
      const fees = r.fundFees + r.courtage;
      if (fees > 0.5) lines.push("You paid about " + money(fees) + " in fees: " + money(r.fundFees) + " in yearly fund and ETF fees (taken from the fund price, so you never see a bill)" +
        (r.courtage > 0.5 ? " and " + money(r.courtage) + " in courtage on your trades." : ". Courtage is counted for trades you logged in the trade history."));
      if (r.isk && r.isk.any) lines.push("ISK and KF tax for " + r.year + ": about " + money(r.isk.tax) + " (" + formatNum(r.isk.rule.rate, 3) + "% of a capital base of " + money(r.isk.capital) +
        (r.isk.rule.free > 0 ? " above the tax-free " + money(r.isk.rule.free) : "") + "). " + (r.finished ? "It is paid early next year." : "The final figure depends on the rest of the year."));
      return lines;
    }

    function renderYearReport() {
      const box = document.getElementById("yrBody"), sel = document.getElementById("yrYear");
      if (!box) return;
      const rows = yrYears();
      if (!rows.length) {
        if (sel) sel.innerHTML = "";
        box.innerHTML = '<p class="text-xs text-slate-400">No summary yet. The dashboard saves your portfolio\'s value each day you open it with fresh prices. Once a few days are saved, your year shows up here.</p>';
        return;
      }
      const today = labToday(), thisYear = Number(today.slice(0, 4));
      if (!rows.some(r => r.year === yrState.year)) {
        // In January, look back on the year that just ended; otherwise show this year.
        const last = rows[rows.length - 1];
        yrState.year = today.slice(5, 7) === "01" && rows.some(r => r.year === thisYear - 1) ? thisYear - 1 : last.year;
      }
      if (sel) sel.innerHTML = rows.slice().reverse().map(r => '<option value="' + r.year + '"' + (r.year === yrState.year ? " selected" : "") + '>' + r.year + (r.finished ? "" : " (so far)") + '</option>').join("");
      const r = rows.find(x => x.year === yrState.year);
      const money = v => formatInt(Math.round(v)) + " " + HOME_CUR, signed = v => (v >= 0 ? "+" : "−") + formatInt(Math.round(Math.abs(v)));
      const card = (title, big, sub, cls) => '<div class="rounded-2xl border border-slate-800 bg-slate-900/75 p-4"><div class="text-xs font-medium text-slate-400">' + title + '</div>' +
        '<div class="mt-1 font-mono text-xl font-bold ' + (cls || "text-white") + '">' + big + '</div><div class="mt-1 text-xs text-slate-400">' + sub + '</div></div>';
      const lines = yrLines(r), fees = r.fundFees + r.courtage;
      yrState.text = "My year " + r.year + (r.finished ? "" : " (so far)") + "\n\n" + lines.map(t => "- " + t).join("\n") + "\n\nFrom my dashboard. An estimate, not financial or tax advice.";
      const showIsk = r.isk && r.isk.any;

      const td = (t, c) => '<td class="whitespace-nowrap px-3 py-1.5 text-right font-mono ' + (c || "text-slate-200") + '">' + t + '</td>';
      box.innerHTML =
        (!r.finished && today.slice(5, 7) === "12" ? '<p class="mb-3 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-100">December: a good time to look back on the year. The numbers are final once the year is over; open this again in January.</p>' : '') +
        '<div class="kpi-row grid gap-3 sm:grid-cols-2 lg:grid-cols-4">' +
          card("You put in", money(r.added), Number(spState.monthly) > 0 ? "Plan: " + money(spState.monthly * 12) + " a year" : "Money bought minus sold", r.added > 0.5 ? "text-emerald-300" : "text-white") +
          card("Return", signed(r.gain) + " " + HOME_CUR, r.pct !== null ? "About " + (r.gain >= 0 ? "+" : "−") + formatNum(Math.abs(r.pct), 1) + "% on your money" : "Market change plus dividends", r.gain >= 0 ? "text-emerald-300" : "text-rose-300") +
          card("Fees paid", "≈ " + money(fees), "Fund fees " + formatInt(Math.round(r.fundFees)) + ", courtage " + formatInt(Math.round(r.courtage))) +
          (showIsk ? card("ISK and KF tax", "≈ " + money(r.isk.tax), formatNum(r.isk.rule.rate, 3) + "% above " + formatInt(r.isk.rule.free) + (r.isk.rule.exact ? "" : " (last known rule)"))
            : card("Value at year end", money(r.end.v), r.firstYear ? "First saved: " + money(r.start.v) : "Start of year: " + money(r.start.v))) +
        '</div>' +
        '<ul class="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-200">' + lines.map(t => '<li>' + dhEsc(t) + '</li>').join("") + '</ul>' +
        (r.firstYear ? '<p class="mt-2 text-xs text-amber-300">This browser started saving values on ' + r.start.d + ', so the summary covers only part of ' + r.year + '.</p>' : '') +
        (r.miss ? '<p class="mt-2 text-xs text-amber-300">Some holdings had no price on some days, so the values may be a bit low.</p>' : '') +
        (showIsk ? '<div class="mt-4 text-xs font-semibold text-cyan-300">How the ISK and KF tax is worked out</div>' +
          '<div class="table-scroll mt-1 max-w-xl"><table class="w-full border-collapse text-left text-xs" style="min-width:420px"><tbody>' +
          r.isk.quarters.map(q => '<tr class="border-t border-slate-800"><td class="px-3 py-1.5 text-slate-300">Value on ' + q.q + (q.guess ? ' <span class="text-amber-200">(estimate)</span>' : '') + '</td>' + td(formatInt(Math.round(q.v))) + '</tr>').join("") +
          '<tr class="border-t border-slate-800"><td class="px-3 py-1.5 text-slate-300">Money put in during the year</td>' + td(formatInt(Math.round(r.isk.deposits))) + '</tr>' +
          '<tr class="border-t border-slate-800"><td class="px-3 py-1.5 font-semibold text-white">Capital base (the sum divided by 4)</td>' + td(formatInt(Math.round(r.isk.capital)), "text-white") + '</tr>' +
          '<tr class="border-t border-slate-800"><td class="px-3 py-1.5 font-semibold text-white">Tax: ' + formatNum(r.isk.rule.rate, 3) + '% of the capital base above ' + formatInt(r.isk.rule.free) + '</td>' + td(formatInt(Math.round(r.isk.tax)), "text-white") + '</tr>' +
          '</tbody></table></div>' : '') +
        (rows.length > 1 ? '<div class="mt-4 text-xs font-semibold text-cyan-300">Year by year</div>' +
          '<div class="table-scroll mt-1"><table class="w-full border-collapse text-left text-xs" style="min-width:640px"><thead><tr class="bg-slate-900 text-slate-400">' +
          '<th class="px-3 py-2">Year</th><th class="px-3 py-2 text-right">You put in</th><th class="px-3 py-2 text-right">Return</th><th class="px-3 py-2 text-right">Return %</th><th class="px-3 py-2 text-right">Fees</th>' +
          (showIsk || rows.some(x => x.isk && x.isk.any) ? '<th class="px-3 py-2 text-right">ISK/KF tax</th>' : '') + '<th class="px-3 py-2 text-right">Value at end</th></tr></thead><tbody>' +
          rows.slice().reverse().map(x => '<tr class="border-t border-slate-800"><td class="whitespace-nowrap px-3 py-1.5 text-slate-200">' + x.year + (x.finished ? "" : " (so far)") + '</td>' +
            td(formatInt(Math.round(x.added))) + td(signed(x.gain), x.gain >= 0 ? "text-emerald-300" : "text-rose-300") + td(x.pct !== null ? formatNum(x.pct, 1) + "%" : "–") +
            td(formatInt(Math.round(x.fundFees + x.courtage))) + (showIsk || rows.some(z => z.isk && z.isk.any) ? td(x.isk && x.isk.any ? formatInt(Math.round(x.isk.tax)) : "–") : '') + td(formatInt(Math.round(x.end.v))) + '</tr>').join("") +
          '</tbody></table></div>' : '') +
        '<p class="mt-2 text-xs text-slate-400">How it works: "You put in" is what you bought minus what you sold, from the values the dashboard saves each day you open it. ' +
        '"Return" is the rest of the change in value plus the dividends you logged in the trade history (dividends paid out in cash leave your holdings). The percent compares it with the value at the start plus half of what you put in, since new money was in for about half the year. ' +
        'Fund fees are each fund\'s yearly fee on what you held each day; they are taken from the fund price, so they are already in the return. Courtage comes from the trade history. ' +
        'The ISK and KF tax follows Skatteverket\'s method on the holdings set to an ISK or KF under Accounts; the tax-free amount is per person and shared with accounts at other banks, and money put in is estimated from what you bought. ' +
        'Amounts in ' + HOME_CUR + '. An estimate, not financial or tax advice: check the tax against your broker\'s yearly statement.</p>';
    }

    window.yrCopy = () => {
      if (!yrState.text) return;
      const done = () => showToast("Summary copied. Paste it into a note or an e-mail to yourself.");
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(yrState.text).then(done, () => showToast("Could not copy. Select the text and copy it by hand."));
      else showToast("Could not copy. Select the text and copy it by hand.");
    };
