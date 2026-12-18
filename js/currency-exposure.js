    // =========================================================================
    // CURRENCY EXPOSURE (My Portfolio, under the health check): how much of your
    // money is really in dollars, euros and other currencies. What counts is the
    // currency of the companies a holding owns, not the currency you pay in: a
    // global index fund bought in SEK is still mostly US dollars underneath.
    // Stocks use their country; funds and ETFs their region (phCountry in
    // portfolio-health.js) with a rough split per region below. Currency-hedged
    // funds count as the home currency. An estimate: saves nothing.
    // =========================================================================
    const CX_BY_COUNTRY = { Sweden: "SEK", USA: "USD", Finland: "EUR", Germany: "EUR", France: "EUR", Netherlands: "EUR", Italy: "EUR", Spain: "EUR",
      Belgium: "EUR", Ireland: "EUR", Austria: "EUR", Portugal: "EUR", Norway: "NOK", Denmark: "DKK", "United Kingdom": "GBP", Switzerland: "CHF",
      Poland: "PLN", Canada: "CAD", Japan: "JPY", China: "CNY", India: "INR" };
    // Rough currency split of a broad region, in percent (from the country weights of the big world and European indexes).
    const CX_BY_REGION = {
      Global: { USD: 64, EUR: 9, JPY: 5, GBP: 3, CAD: 3, CHF: 2, "Emerging market currencies": 10, Other: 4 },
      Europe: { EUR: 52, GBP: 22, CHF: 14, SEK: 5, DKK: 5, NOK: 2 },
      "Nordic countries": { SEK: 50, DKK: 25, EUR: 15, NOK: 10 },
      "Emerging markets": { "Emerging market currencies": 100 },
      Asia: { "Asian currencies": 100 }
    };
    const CX_COLORS = { USD: "#3b82f6", EUR: "#a855f7", SEK: "#10b981", GBP: "#f59e0b", CHF: "#ec4899", JPY: "#f43f5e", DKK: "#14b8a6", NOK: "#06b6d4" };

    // Currency split of one holding: [[currency, share 0-1], ...]
    function cxSplit(a) {
      const t = a.name + " " + (a.category || "");
      if (/hedged|valutasäkr|\bSEK H\b|\(H\)/i.test(t)) return [[HOME_CUR, 1]]; // hedged back to the home currency
      if (a.assetType !== "Stock" && advisorIsBondLike(a)) return [[getHoldingCurrency(a), 1]]; // bonds and mixed funds: their own currency
      const c = phCountry(a);
      if (CX_BY_COUNTRY[c.key]) return [[CX_BY_COUNTRY[c.key], 1]];
      if (CX_BY_REGION[c.key]) return Object.entries(CX_BY_REGION[c.key]).map(([k, v]) => [k, v / 100]);
      if (a.assetType === "Stock") return [[getHoldingCurrency(a), 1]];
      return [["Not known (" + getHoldingCurrency(a) + " fund)", 1]];
    }

    function renderCurrencyExposure(rows) {
      const box = document.getElementById("cxBody");
      if (!box) return;
      const items = (rows || []).filter(r => r.valueSek > 0), total = items.reduce((s, r) => s + r.valueSek, 0);
      if (!items.length) { box.innerHTML = '<p class="text-xs text-slate-400">Add your holdings above to see your currency exposure.</p>'; return; }
      const m = new Map();
      items.forEach(r => cxSplit(r.asset).forEach(([cur, w]) => {
        const e = m.get(cur) || { cur, value: 0, names: new Set() };
        e.value += r.valueSek * w; e.names.add(r.asset.name); m.set(cur, e);
      }));
      const list = [...m.values()].map(e => ({ ...e, pct: e.value / total * 100 })).sort((a, b) => b.value - a.value);
      const home = (m.get(HOME_CUR) || { value: 0 }).value, foreign = (total - home) / total * 100;
      const unknown = list.filter(e => /^Not known/.test(e.cur)).reduce((s, e) => s + e.pct, 0);
      const rowsHtml = list.map(e => '<tr class="border-t border-slate-800"><td class="px-2 py-1.5 text-slate-200">' + dhEsc(e.cur) + (e.cur === HOME_CUR ? ' <span class="text-xs text-slate-400">(home currency)</span>' : "") +
        '<div class="text-[12px] text-slate-500">' + e.names.size + (e.names.size === 1 ? " holding" : " holdings") + '</div></td><td class="px-2 py-1.5 text-right font-mono text-slate-300">' + formatInt(e.value) + '</td><td class="px-2 py-1.5 text-right font-mono text-white">' + formatNum(e.pct, 1) + '%</td>' +
        '<td class="w-32 px-2 py-1.5"><div class="h-1.5 w-full overflow-hidden rounded bg-slate-800"><div class="h-full" style="width:' + Math.min(100, e.pct).toFixed(1) + "%;background:" + (CX_COLORS[e.cur] || "#64748b") + '"></div></div></td></tr>').join("");
      box.innerHTML = '<div class="grid gap-3 sm:grid-cols-2">' +
        '<div class="rounded-2xl border border-slate-800 bg-slate-900/75 p-3"><div class="text-xs font-medium text-slate-400">Not in ' + HOME_CUR + '</div><div class="mt-1 font-mono text-xl font-bold text-white">' + formatNum(foreign, 0) + '%</div><p class="mt-1 text-xs text-slate-400">' + formatInt(total - home) + " " + HOME_CUR + ' of ' + formatInt(total) + " " + HOME_CUR + '</p></div>' +
        '<div class="rounded-2xl border border-slate-800 bg-slate-900/75 p-3"><div class="text-xs font-medium text-slate-400">If the ' + HOME_CUR + ' rose 10% against all of them</div><div class="mt-1 font-mono text-xl font-bold text-amber-300">' + formatPct(-foreign * (1 - 1 / 1.1), 1) + '</div><p class="mt-1 text-xs text-slate-400">About ' + formatInt((total - home) * (1 - 1 / 1.1)) + " " + HOME_CUR + ' less, with the same share prices abroad. A weaker ' + HOME_CUR + ' works the other way.</p></div></div>' +
        '<div class="table-scroll mt-3" style="max-height:320px"><table class="w-full text-xs" style="min-width:420px"><thead><tr>' + labTh("Currency") + labTh("Value (" + HOME_CUR + ")", 1) + labTh("Share", 1) + labTh("") + "</tr></thead><tbody>" + rowsHtml + "</tbody></table></div>" +
        (unknown > 0 ? '<p class="mt-2 text-xs text-amber-300">' + formatNum(unknown, 0) + "% is in funds whose region the dashboard cannot tell from the name.</p>" : "") +
        '<p class="mt-2 text-xs leading-relaxed text-slate-400">What counts is where the companies are, not the currency you pay in. A global index fund bought in ' + HOME_CUR + ' is about two thirds US dollars underneath, so its value moves with the dollar. Broad funds are split with a rough estimate for their region; funds with "hedged" (valutasäkrad) in the name count as ' + HOME_CUR + '. Owning other currencies is normal and spreads risk; it just means part of your result depends on exchange rates. An estimate, not financial advice.</p>';
    }
