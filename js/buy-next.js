    // =========================================================================
    // BUY NEXT: a short buy list for this month's savings on My Portfolio.
    // Starts from the Winner Finder score, then adds or subtracts points for how well each
    // security fills the advisor's gaps in your holdings (concentration, sector, currency, fees, 60/40).
    // =========================================================================
    const STORAGE_BUYNEXT_KEY = "dashboard_buy_next_v1";
    const BN_MAX_POSITION = 20; // % of the portfolio: no more buying above this
    const bnState = { monthly: 3000, args: null };

    function bnClean(d) {
      const raw = d ? d.monthly : null, m = raw === null || raw === undefined || raw === "" ? NaN : Number(raw);
      return { monthly: isFinite(m) && m >= 0 ? Math.min(m, 10000000) : 3000 };
    }
    (function bnLoad() {
      try { bnState.monthly = bnClean(JSON.parse(localStorage.getItem(STORAGE_BUYNEXT_KEY) || "null")).monthly; } catch (e) {}
    })();

    window.bnSetMonthly = function (v) {
      bnState.monthly = bnClean({ monthly: String(v).replace(/[\s,]/g, "") }).monthly;
      try { localStorage.setItem(STORAGE_BUYNEXT_KEY, JSON.stringify({ monthly: bnState.monthly })); } catch (e) {}
      if (bnState.args) renderBuyNext(bnState.args.items, bnState.args.all, true);
    };

    // What the advisor sees in the current holdings, in % of portfolio value.
    function bnGaps(items) {
      const tot = items.reduce((s, r) => s + r.amountSek, 0);
      const W = r => tot > 0 ? r.amountSek / tot * 100 : 0;
      const pos = {}, grp = {};
      let fx = 0, core = 0, growth = 0;
      items.forEach(r => {
        const a = r.asset, w = W(r);
        pos[a.uid] = (pos[a.uid] || 0) + w;
        grp[advisorGroup(a)] = (grp[advisorGroup(a)] || 0) + w;
        if (advisorCurrency(a) !== HOME_CUR) fx += w;
        if (advisorIsCore(a)) core += w;
        if (a.role === "Growth") growth += w;
      });
      return { n: items.length, tot, pos, grp, fx, core, growth };
    }

    // Points added to the Winner Finder score, with the reason for each.
    function bnFit(a, g) {
      const fits = [], cautions = [];
      let adj = 0;
      const add = (p, text) => { adj += p; (p >= 0 ? fits : cautions).push(text); };
      const pct = v => formatNum(v, 0) + "%";
      const own = g.pos[a.uid] || 0, grpKey = advisorGroup(a), grpW = g.grp[grpKey] || 0;
      const foreign = advisorCurrency(a) !== HOME_CUR, fee = advisorFee(a);

      if (own >= BN_MAX_POSITION) return null;
      if (own > 0) fits.push("Tops up a holding (" + pct(own) + " now)");
      else if (g.n < 8) add(6, "New position (you have " + g.n + ")");

      if (grpW > 30) add(-Math.min(20, (grpW - 30) / 2), "Adds to " + grpKey + " (" + pct(grpW) + " already)");
      else if (!grpW && g.n) add(5, "New sector: " + grpKey);

      if (g.core < 25 && advisorIsCore(a)) add(12, "Low-cost broad core (you have " + pct(g.core) + ")");
      if (a.assetType !== "Stock" && fee > 0.5) add(-8, "Fee " + formatNum(fee, 2) + "%");

      if (g.fx < 20 && foreign) add(10, "Adds foreign exposure (" + pct(g.fx) + " now)");
      else if (g.fx > 60) { if (foreign) add(-6, "Already " + pct(g.fx) + " foreign"); else add(8, "Balances currency (" + pct(g.fx) + " foreign)"); }

      if (g.n) {
        const isG = a.role === "Growth";
        if (g.growth < 55) add(isG ? 6 : -4, (isG ? "Moves split toward 60/40" : "Adds to dividend side") + " (growth " + pct(g.growth) + ")");
        else if (g.growth > 65) add(isG ? -4 : 6, (isG ? "Adds to growth side" : "Moves split toward 60/40") + " (growth " + pct(g.growth) + ")");
      }
      return { adj, fits, cautions };
    }

    // Winner Finder settings in use: the user's own if the tab has been opened, otherwise the mix preset.
    function bnWinnerSettings() {
      const own = wfState.built && Object.values(wfState.weights).some(v => Number(v) > 0);
      const p = WF_PRESETS[wfState.preset];
      return {
        st: { weights: own ? wfState.weights : WF_PRESETS.mix.w, filters: own ? wfState.filters : WF_PRESETS.mix.f, types: { Stock: true, Fund: true, ETF: true }, hideOwned: false },
        label: own ? (p ? p.name : "your own Winner Finder settings") : WF_PRESETS.mix.name
      };
    }

    function bnPick(all, items, monthly) {
      const g = bnGaps(items), ws = bnWinnerSettings();
      const scored = wfRank(all, ws.st, new Set()).filter(r => !r.flags.length).map(r => {
        const f = bnFit(r.a, g);
        return f ? Object.assign({ total: r.score + f.adj }, r, f) : null;
      }).filter(Boolean).sort((x, y) => y.total - x.total);

      const count = monthly >= 3000 ? 3 : (monthly >= 1000 ? 2 : 1);
      const shares = { 1: [100], 2: [60, 40], 3: [50, 30, 20] }[count];
      const picks = [], groups = new Set(), tooDear = new Set();
      let left = monthly, part = 0;
      for (let i = 0; i < count; i++) {
        part += monthly * shares[i] / 100;
        const budget = part - (monthly - left); // this pick's part, plus what earlier picks did not use
        const r = scored.find(x => {
          if (groups.has(advisorGroup(x.a))) return false; // one per sector or category keeps the list diversified
          const price = getHoldingUnitPrice(x.a);
          x.unitSek = price !== null && price > 0 ? price * getFxRateToHome(getHoldingCurrency(x.a)) : null;
          if (x.a.assetType === "Fund") return true; // funds can be bought for any amount
          if (!x.unitSek) return false;
          if (x.unitSek > budget) { tooDear.add(x); return false; }
          return true;
        });
        if (!r) continue;
        groups.add(advisorGroup(r.a)); picks.push(r);
        r.qty = r.a.assetType === "Fund" ? null : Math.floor(budget / r.unitSek + 1e-9);
        r.amount = r.qty === null ? Math.min(left, Math.round(budget / 50) * 50 || budget) : r.qty * r.unitSek;
        left -= r.amount;
      }
      // Money that is left over goes to the first fund, otherwise to more whole shares of the picks.
      const fund = picks.find(r => r.qty === null);
      if (fund) { fund.amount += left; left = 0; }
      else picks.forEach(r => { const n = Math.floor(left / r.unitSek + 1e-9); r.qty += n; r.amount += n * r.unitSek; left -= n * r.unitSek; });
      const lowest = picks.length ? Math.min(...picks.map(r => r.total)) : -Infinity;
      const skipped = [...tooDear].filter(x => !picks.includes(x) && x.total > lowest);
      return { g, picks, left, skipped, label: ws.label, considered: scored.length };
    }

    // Portfolio shape after the buys, to show the gap each one closes.
    function bnAfter(items, picks) {
      const more = picks.map(r => ({ asset: r.a, amountSek: r.amount }));
      return bnGaps(items.concat(more));
    }

    function renderBuyNext(items, all, keepInput) {
      const box = document.getElementById("bnBody");
      if (!box) return;
      bnState.args = { items, all };
      const inp = document.getElementById("bnMonthly");
      if (inp && !keepInput && document.activeElement !== inp) inp.value = Math.round(bnState.monthly);
      const monthly = bnState.monthly;
      if (!(monthly > 0)) { box.innerHTML = '<p class="text-xs text-slate-400">Type how much you save this month to get a buy list.</p>'; return; }

      const res = bnPick(all, items, monthly), esc = typeof dhEsc === "function" ? dhEsc : String;
      const dear = res.skipped.slice(0, 3).map(r => esc(r.a.name) + " (" + formatInt(r.unitSek) + " " + HOME_CUR + " a share)").join(", ");
      if (!res.picks.length && dear) { box.innerHTML = '<p class="text-xs text-slate-400">' + formatInt(monthly) + ' ' + HOME_CUR + ' is not enough for one share of anything on the list. Highest ranked: ' + dear + '. You can save the money for next month.</p>'; return; }
      if (!res.picks.length) { box.innerHTML = '<p class="text-xs text-slate-400">No security passes the Winner Finder filters and the checks here. Loosen the filters on the Winner Finder tab.</p>'; return; }

      const chip = (t, c) => '<span class="mr-1 mb-1 inline-block rounded-md px-1.5 py-0.5 text-xs ' + c + '">' + esc(t) + '</span>';
      const rows = res.picks.map((r, i) => {
        const a = r.a;
        let qty = '<span class="text-slate-500">Any amount (fund)</span>';
        if (r.qty !== null) qty = '<span class="font-mono text-slate-200">' + r.qty + ' × ' + formatNum(r.unitSek, r.unitSek < 100 ? 2 : 0) + ' ' + HOME_CUR + '</span>';
        const adj = r.total - r.score;
        return '<tr class="border-t border-slate-800 align-top">' +
          '<td class="px-2 py-2 font-mono text-slate-500">' + (i + 1) + '</td>' +
          '<td class="px-2 py-2"><div class="font-semibold text-white">' + esc(a.name) + '</div><div class="text-xs text-slate-500">' + a.assetType + ' | ' + esc(a.category || "") + '</div></td>' +
          '<td class="px-2 py-2 text-right font-mono text-slate-300">' + r.score.toFixed(0) + '</td>' +
          '<td class="px-2 py-2 text-right font-mono ' + (adj > 0.5 ? "text-emerald-300" : (adj < -0.5 ? "text-rose-300" : "text-slate-400")) + '">' + (adj >= 0 ? "+" : "") + adj.toFixed(0) + '</td>' +
          '<td class="px-2 py-2">' + r.fits.map(t => chip(t, "bg-emerald-500/15 text-emerald-300")).join("") + r.cautions.map(t => chip(t, "bg-amber-500/15 text-amber-300")).join("") + '</td>' +
          '<td class="whitespace-nowrap px-2 py-2 text-right font-mono font-bold text-white">' + formatInt(r.amount) + ' ' + HOME_CUR + '</td>' +
          '<td class="whitespace-nowrap px-2 py-2 text-right text-xs">' + qty + '</td></tr>';
      }).join("");

      const g = res.g, after = bnAfter(items, res.picks), pct = v => formatNum(v, 0) + "%";
      const shift = (label, a, b) => '<li>' + label + ': <span class="font-mono">' + pct(a) + '</span> → <span class="font-mono text-white">' + pct(b) + '</span></li>';
      box.innerHTML =
        '<div class="table-scroll"><table class="w-full min-w-[820px] border-collapse text-left text-xs"><thead><tr class="text-xs text-slate-500">' +
        '<th class="px-2 py-1.5">#</th><th class="px-2 py-1.5">Security</th><th class="px-2 py-1.5 text-right">Winner score</th><th class="px-2 py-1.5 text-right">Fit</th><th class="px-2 py-1.5">Why it fits your portfolio</th><th class="px-2 py-1.5 text-right">Amount</th><th class="px-2 py-1.5 text-right">Shares</th>' +
        '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
        (res.left >= 0.5 || dear ? '<p class="mt-2 text-xs text-slate-300">' + (res.left >= 0.5 ? 'Left over: <span class="font-mono text-white">' + formatInt(res.left) + ' ' + HOME_CUR + '</span>, because only whole shares are counted. Save it for next month. ' : '') +
          (dear ? 'Ranked higher, but one share costs more than its part of this month\'s money: ' + dear + '.' : '') + '</p>' : '') +
        '<div class="mt-3 grid gap-3 lg:grid-cols-2"><div class="rounded-xl border border-slate-800 bg-slate-900/50 p-3"><div class="mb-1 text-xs font-semibold text-cyan-300">After these buys</div><ul class="space-y-0.5 text-xs text-slate-300">' +
        shift("Foreign currency", g.fx, after.fx) + shift("Low-cost core", g.core, after.core) + shift("Growth side (target 60)", g.growth, after.growth) +
        '<li>Holdings: <span class="font-mono">' + g.n + '</span> → <span class="font-mono text-white">' + new Set(Object.keys(after.pos)).size + '</span></li></ul></div>' +
        '<div class="rounded-xl border border-slate-800 bg-slate-900/50 p-3 text-xs text-slate-400">Ranked with <span class="text-slate-200">' + esc(res.label) + '</span> from the Winner Finder, among ' + res.considered + ' securities without warning flags. ' +
        'Fit adds or removes points for how well each one fills the gaps above. Positions already at ' + BN_MAX_POSITION + '% or more are left out, and only one pick per sector or category is shown. ' +
        'This is a starting point for your own research, not investment advice.</div></div>';
    }
