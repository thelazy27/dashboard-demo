    // =========================================================================
    // FEE CHECK ON YOUR OWN FUNDS (My Portfolio > Check-up > Cheaper funds): each fund and ETF you own,
    // most expensive first by what its fee costs you a year in money (fee % × value today), and a cheaper
    // fund or ETF of the same kind from the dashboard's own lists: the same region, and the same style
    // (broad, small companies, one industry, option or dividend strategy). Shows what you would keep each
    // year and over 10 years, and what switching means for tax on the holding's account.
    // Uses portfolio-health.js (phCountry, phIsBroad, PH_GROWTH, PH_YEARS), fee-calc.js (fcValue),
    // fund-overlap.js (foEstimate, foTop) and fund-score.js (fsScore, fsBadge), so it loads after them.
    // Reads the holdings from the page; saves nothing.
    // =========================================================================
    const FK_MIN_DIFF = 0.05;    // a fund must be at least 0.05 percentage points cheaper a year to be suggested
    const FK_SHOW_ALSO = 2;      // other cheaper choices named under the suggestion

    // The holding's region: from its category and name together, but when the name alone names
    // another region (an Asia fund in the emerging markets category), both are kept, so only funds
    // with the same mix match.
    function fkRegion(a) {
      const both = phCountry(a).key;
      // "Swedbank" in a fund company's name is not a region.
      const own = phCountry(Object.assign({}, a, { category: "", name: a.name.replace(/swedbank( robur)?/i, "") })).key;
      return own === "Region not known" || own === both ? both : both + " / " + own;
    }

    // What kind of fund it is. Only funds of the same kind are compared; null means no fair match.
    function fkKind(a) {
      if (a.assetType === "Stock") return null;
      if (a.raw.direction === "Short" || (a.raw.leverageFactor && a.raw.leverageFactor !== "1x")) return null;
      const region = fkRegion(a);
      if (region.startsWith("Region not known")) return null;
      const t = a.name + " " + (a.category || "");
      if (advisorIsSector(a)) return { key: "sector|" + phSector(a).key + "|" + region, label: phSector(a).key };
      if (/bond|obligation|ränt|penningmarknad|money market|high yield|credit|kredit|mixed|blandfond|balanced|strategifond|fixed/i.test(t)) return null;
      if (/option|covered call|premium income|buffer/i.test(t)) return { key: "options|" + region, label: "Option strategy" };
      if (/dividend|utdelning|low vol/i.test(t)) return { key: "dividend|" + region, label: "Dividend strategy" };
      if (/small ?cap|småbolag|micro ?cap/i.test(t)) return { key: "small|" + region, label: "Small companies" };
      return { key: "broad|" + region, label: "Broad" };
    }

    const fkFee = a => { const f = Number(a.raw.fee); return a.raw.fee === null || a.raw.fee === undefined || a.raw.fee === "" || !isFinite(f) ? null : f; };
    const fkHasHistory = a => [a.raw.y3, a.raw.y5].some(v => v !== null && v !== undefined && isFinite(Number(v)));
    // What a fee costs over the years on an amount, with no new money (same growth for both funds).
    const fkCost = (value, fee) => fcValue(value, 0, PH_GROWTH * 100, 0, PH_YEARS) - fcValue(value, 0, PH_GROWTH * 100, fee, PH_YEARS);

    // Do two funds own much the same companies? The same test as the fund score's "Pick one".
    function fkOverlaps(a, b) {
      if (typeof foEstimate !== "function" || typeof foTop !== "function") return null;
      if (foEstimate(a, b).level === "high") return true;
      const ta = foTop(a), tb = foTop(b);
      if (!ta || !tb) return null;
      let shared = 0;
      Object.keys(ta).forEach(k => { if (tb[k]) shared += Math.min(ta[k], tb[k]); });
      return shared >= 40;
    }

    // Cheaper funds and ETFs of the same kind, best first: those with 3 or more years of history before
    // younger ones, then the cheapest.
    function fkChoices(a, fee, all) {
      const kind = fkKind(a);
      if (!kind || fee === null) return [];
      return all.filter(b => b.uid !== a.uid && b.assetType !== "Stock" && fkFee(b) !== null && fee - fkFee(b) >= FK_MIN_DIFF - 1e-9)
        .filter(b => { const k = fkKind(b); return k && k.key === kind.key && fkOverlaps(a, b) !== false; })
        .sort((x, y) => (fkHasHistory(y) - fkHasHistory(x)) || fkFee(x) - fkFee(y) || String(x.name).localeCompare(y.name));
    }

    // Tax when you sell to switch, from the holding's account (accounts.js).
    const acc0 = uid => typeof axOf === "function" ? axOf(uid) : null;
    function fkTaxNote(uid, gain, save) {
      const swedish = HOME_CUR === "SEK" && TAX_COUNTRY === "SE";
      const def = TAX_GENERIC && acc0(uid) ? taxAccountDef(TAX_COUNTRY, acc0(uid).type) : null; // Norway, Denmark, Finland
      const acc = typeof axOf === "function" ? axOf(uid) : null;
      const esc = typeof dhEsc === "function" ? dhEsc : String;
      const name = acc ? '<span class="text-slate-400">' + esc(acc.name) + ':</span> ' : '';
      if (def && !def.regular) return { html: name + '<span class="text-emerald-300">No tax when you switch inside the ' + esc(def.short) + '.</span>' +
        (def.stocksOnly ? ' <span>It holds only shares, though.</span>' : def.stocksAndFundsOnly ? ' <span>Check that the new fund is allowed on it.</span>' : ''), tax: 0 };
      if (!(swedish || def) || !acc) return { html: '<span>Selling may be taxed, depending on the account. Check before you switch.</span>', tax: 0 };
      if (acc.type === "isk" || acc.type === "kf") return { html: name + '<span class="text-emerald-300">No tax when you switch inside an ISK or KF.</span>', tax: 0 };
      if (acc.type === "depa" || def) {
        const rate = Number(TAX_RULES.gainsTax) || 0; // the lower rate where there are two (Denmark, Finland)
        if (gain === null) return { html: name + '<span class="text-amber-200">Regular account: selling taxes the gain</span> <span class="font-mono">(' + formatNum(rate, 0) + '%)</span><span>. Add what you paid to see how much.</span>', tax: 0 };
        if (gain <= 0) return { html: name + '<span>Regular account, but no gain today, so no tax on the sale. A loss can lower the tax on other gains.</span>', tax: 0 };
        const tax = gain * rate / 100;
        const years = save > 0 ? tax / save : null;
        return { html: name + '<span class="text-amber-200">Regular account: selling taxes the gain, about</span> <span class="font-mono text-amber-200">' + formatInt(Math.round(tax)) + ' ' + HOME_CUR + '</span> <span>now.</span>' +
          (years !== null ? ' <span>The fee saving takes about</span> <span class="font-mono">' + (years < 1 ? "<1" : formatNum(years, years < 10 ? 1 : 0)) + '</span> <span>years to make up for that.</span>' : ''), tax };
      }
      return { html: name + '<span>Check the tax rules for this account before you switch.</span>', tax: 0 };
    }

    function renderFeeCheck(rows) {
      const box = document.getElementById("fkBody");
      if (!box) return;
      const esc = typeof dhEsc === "function" ? dhEsc : String;
      const cur = " " + HOME_CUR;
      const all = typeof getUnifiedAssets === "function" ? getUnifiedAssets() : [];

      // One entry per fund or ETF (the same one can be on more than one row).
      const byUid = new Map();
      (rows || []).filter(r => r.valueSek > 0 && r.asset.assetType !== "Stock").forEach(r => {
        const e = byUid.get(r.asset.uid) || { asset: r.asset, value: 0, gain: 0, gainKnown: true };
        e.value += r.valueSek;
        if (r.gainSek === null || r.gainSek === undefined) e.gainKnown = false; else e.gain += r.gainSek;
        byUid.set(r.asset.uid, e);
      });
      const funds = [...byUid.values()].map(e => {
        const fee = fkFee(e.asset), perYear = fee === null ? null : e.value * fee / 100;
        const choices = fkChoices(e.asset, fee, all), best = choices[0] || null;
        const save = best ? e.value * (fee - fkFee(best)) / 100 : 0;
        const save10 = best ? fkCost(e.value, fee) - fkCost(e.value, fkFee(best)) : 0;
        const tax = fkTaxNote(e.asset.uid, e.gainKnown ? e.gain : null, save);
        return Object.assign(e, { fee, perYear, choices, best, save, save10, tax });
      }).sort((x, y) => (y.perYear ?? -1) - (x.perYear ?? -1));

      if (!funds.length) {
        box.innerHTML = '<p class="text-xs text-slate-400">You hold no funds or ETFs, so there are no yearly fund fees to check. Stocks only cost courtage when you buy or sell.</p>';
        return;
      }

      const ownedIds = new Set(funds.map(f => f.asset.uid));
      const feeTotal = funds.reduce((s, f) => s + (f.perYear || 0), 0), value = funds.reduce((s, f) => s + f.value, 0);
      const withBest = funds.filter(f => f.best), saveTotal = withBest.reduce((s, f) => s + f.save, 0), save10Total = withBest.reduce((s, f) => s + f.save10, 0);
      const card = (label, val, note, tone) => '<div class="rounded-xl border border-slate-800 bg-slate-900/60 p-3"><div class="text-xs text-slate-400">' + label + '</div>' +
        '<div class="mt-1 font-mono text-lg font-bold ' + (tone || "text-white") + '">' + val + '</div><div class="mt-0.5 text-xs text-slate-400">' + note + '</div></div>';
      const cards = '<div class="kpi-row grid grid-cols-1 gap-3 sm:grid-cols-3">' +
        card('<span>Your funds and ETFs cost you</span>', formatInt(Math.round(feeTotal)) + cur + ' <span class="text-xs font-normal text-slate-400">/yr</span>',
          (value > 0 ? '<span class="font-mono">' + formatNum(feeTotal / value * 100, 2) + '%</span> <span>of</span> <span class="font-mono">' + formatInt(Math.round(value)) + cur + '</span>' : '')) +
        card('<span>You could keep each year</span>', (saveTotal > 0 ? '+' : '') + formatInt(Math.round(saveTotal)) + cur,
          withBest.length ? '<span>If you switched</span> <span class="font-mono">' + withBest.length + '</span> <span>of</span> <span class="font-mono">' + funds.length + '</span> <span>to the suggestion below</span>' : '<span>No cheaper fund of the same kind found</span>', saveTotal > 0 ? "text-emerald-300" : null) +
        card('<span>Over ' + PH_YEARS + ' years</span>', (save10Total > 0 ? '+' : '') + formatInt(Math.round(save10Total)) + cur,
          '<span>With</span> <span class="font-mono">' + Math.round(PH_GROWTH * 100) + '%</span> <span>growth a year before fees and no new money</span>', save10Total > 0 ? "text-emerald-300" : null) + '</div>';

      const ret = v => v === null || v === undefined || !isFinite(Number(v)) ? '<span class="text-slate-500">—</span>' : '<span class="font-mono ' + getPctColorClass(Number(v)) + '">' + formatPct(Number(v), 1) + '</span>';
      const badge = a => a.assetType === "Fund" && typeof fsScore === "function" ? ' ' + fsBadge(fsScore(a.raw)) : '';
      const typeTag = a => '<span class="ml-1 rounded bg-slate-800 px-1.5 py-0.5 text-xs text-slate-300">' + (a.assetType === "ETF" ? "ETF" : '<span>Fund</span>') + '</span>';

      const body = funds.map((f, i) => {
        const a = f.asset, kind = fkKind(a);
        let alt;
        if (f.fee === null) alt = '<span class="text-slate-500">The fee is not known. Add it in manual_overrides.json to include it.</span>';
        else if (!kind) alt = '<span class="text-slate-500">No fair match: the dashboard cannot tell its region or kind, or it is a bond, mixed, short or leveraged fund.</span>';
        else if (!f.best) alt = '<span class="text-emerald-300">Already among the cheapest of its kind here.</span>';
        else {
          const b = f.best;
          const notes = [];
          if (ownedIds.has(b.uid)) notes.push('<span class="text-cyan-300">You already own it, so switching also means one fund less to follow.</span>');
          if (!fkHasHistory(b)) notes.push('<span>Less than 3 years of history.</span>');
          if (b.assetType === "ETF" && a.assetType === "Fund") notes.push('<span>An ETF is bought like a stock: courtage and a small price spread on each buy.</span>');
          // A big fee gap usually means an actively managed fund against an index fund.
          if (f.fee >= 0.7 && fkFee(b) <= 0.4) notes.push('<span>The cheaper one most likely follows an index; yours may try to beat the market. Compare the 5-year returns, but past returns do not promise future ones.</span>');
          const also = f.choices.slice(1, 1 + FK_SHOW_ALSO);
          alt = '<div class="font-semibold text-white">' + esc(b.name) + typeTag(b) + badge(b) + '</div>' +
            '<div class="text-xs text-slate-400"><span>Fee</span> <span class="font-mono text-cyan-300">' + formatNum(fkFee(b), 2) + '%</span> · <span>5 years</span> ' + ret(b.raw.y5) + '</div>' +
            '<div class="mt-0.5 text-xs text-emerald-300"><span>You keep about</span> <span class="font-mono">+' + formatInt(Math.round(f.save)) + cur + '</span> <span>a year, </span><span class="font-mono">+' + formatInt(Math.round(f.save10)) + cur + '</span> <span>over ' + PH_YEARS + ' years</span></div>' +
            (notes.length ? '<div class="mt-0.5 text-xs text-slate-400">' + notes.join(" ") + '</div>' : '') +
            (also.length ? '<div class="mt-0.5 text-xs text-slate-500"><span>Also cheaper:</span> ' + also.map(c => esc(c.name) + ' <span class="font-mono">' + formatNum(fkFee(c), 2) + '%</span>').join(", ") + '</div>' : '');
        }
        return '<tr class="border-t border-slate-800 align-top">' +
          '<td class="px-2 py-2 font-mono text-slate-400">' + (i + 1) + '</td>' +
          '<td class="px-2 py-2"><div class="font-semibold text-white">' + esc(a.name) + typeTag(a) + badge(a) + '</div>' +
            '<div class="text-xs text-slate-400">' + (kind ? '<span>' + esc(kind.label) + '</span> · <span>' + esc(fkRegion(a)) + '</span>' : '<span>' + esc(a.category || "") + '</span>') + ' · <span>5 years</span> ' + ret(a.raw.y5) + '</div></td>' +
          '<td class="whitespace-nowrap px-2 py-2 text-right font-mono text-slate-200">' + formatInt(Math.round(f.value)) + '</td>' +
          '<td class="whitespace-nowrap px-2 py-2 text-right font-mono ' + (f.fee === null ? "text-slate-500" : f.fee > PH_LIMITS.cheapFee + 0.15 ? "text-amber-300" : "text-white") + '">' + (f.fee === null ? "–" : formatNum(f.fee, 2) + "%") + '</td>' +
          '<td class="whitespace-nowrap px-2 py-2 text-right font-mono font-semibold text-amber-300">' + (f.perYear === null ? "–" : formatInt(Math.round(f.perYear))) + '</td>' +
          '<td class="min-w-[280px] px-2 py-2 text-slate-300">' + alt + '</td>' +
          '<td class="min-w-[200px] px-2 py-2 text-xs text-slate-300">' + (f.best ? f.tax.html : '<span class="text-slate-500">—</span>') + '</td></tr>';
      }).join("");

      const th = (t, right) => '<th class="px-2 py-2 text-xs font-semibold text-slate-300 ' + (right ? "text-right" : "text-left") + '">' + t + '</th>';
      const taxed = withBest.filter(f => f.tax.tax > 0);
      box.innerHTML = cards +
        '<div class="table-scroll mt-3"><table class="w-full min-w-[980px] border-collapse text-left text-xs"><thead><tr>' +
        th("#") + th("Your fund or ETF") + th('<span>Value</span> (' + HOME_CUR + ')', true) + th("Fee a year", true) + th('<span>Costs you a year</span> (' + HOME_CUR + ')', true) + th("Cheaper of the same kind") + th("Tax if you switch") +
        '</tr></thead><tbody>' + body + '</tbody></table></div>' +
        '<div class="mt-3 space-y-1.5 text-xs leading-relaxed text-slate-400">' +
          '<p><span class="font-semibold text-slate-200">How it works.</span> <span>The fee is taken from the fund a little every day, so you never see a bill, but it is money that stops growing for you. "Costs you a year" is the fee times what the holding is worth today. A suggestion is a cheaper fund or ETF from the dashboard\'s own lists that invests in the same region and the same way (broad, small companies, one industry, or an option or dividend strategy), so it should own much the same kind of companies. Funds with 3 or more years of history come first, then the cheapest. The score badge is the fund score from the Funds tab.</span></p>' +
          '<p><span class="font-semibold text-slate-200">Tax.</span> <span>Inside an ISK or KF you can sell and buy as often as you like with no tax on the sale. In a regular account (depå) selling taxes the gain, and that tax leaves your savings at once, so a small fee saving can take years to make up for it. Set each holding\'s account under Accounts & tax.</span>' +
            (taxed.length ? ' <span class="text-amber-200"><span>Suggestions in a regular account with a gain:</span> <span class="font-mono">' + taxed.length + '</span></span>' : '') + '</p>' +
          '<p><span>Only the fee is compared: the cheaper fund can still go up or down differently. Check its holdings and fact sheet before you switch. A tool, not financial advice.</span></p>' +
        '</div>';
    }
