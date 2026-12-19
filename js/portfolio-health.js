    // =========================================================================
    // PORTFOLIO HEALTH CHECK (My Portfolio): how much sits in one holding, one sector and one country,
    // and what the funds and ETFs cost in fees each year. Uses advisor.js helpers, so it loads after it.
    // =========================================================================
    // Limits come from "healthLimits" in settings.js. Above a limit is "worth a look"; above 1.5 times it is "high".
    const PH_LIMITS = Object.assign({ holding: 10, sector: 30, country: 60, cheapFee: 0.2 },
      (window.DASHBOARD_SETTINGS && window.DASHBOARD_SETTINGS.healthLimits) || {});
    const PH_GROWTH = 0.07, PH_YEARS = 10; // for "fees over 10 years": 7% a year growth before fees, no new money
    const phEsc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const PH_COUNTRY_NAMES = { SE: "Sweden", US: "USA", FI: "Finland", NO: "Norway", DK: "Denmark", DE: "Germany", FR: "France", NL: "Netherlands",
      GB: "United Kingdom", UK: "United Kingdom", CH: "Switzerland", IT: "Italy", ES: "Spain", BE: "Belgium", IE: "Ireland", AT: "Austria", PT: "Portugal",
      PL: "Poland", CA: "Canada", JP: "Japan", CN: "China" };

    // A fund or ETF holds many companies, unless it follows one industry or is short/leveraged.
    const phIsBroad = a => a.assetType !== "Stock" && !advisorIsSector(a) && a.raw.direction !== "Short" &&
      !(a.raw.leverageFactor && a.raw.leverageFactor !== "1x");

    // Sector of a holding. Broad funds count as spread over many sectors; bond and mixed funds as their own group.
    function phSector(a) {
      if (a.assetType === "Stock") return { key: a.raw.sector || a.category || "Sector not known", spread: false };
      const t = a.name + " " + (a.category || "");
      if (advisorIsSector(a)) {
        const map = [[/defen[cs]e|försvar/i, "Defense & Tech"], [/health|hälsa|hälsovård|läkemedel|biotech/i, "Healthcare & Pharmacy"],
          [/real estate|fastighet/i, "Real Estate"], [/energy|energi/i, "Energy"], [/mining|gruv/i, "Mining"],
          [/infrastru/i, "Infrastructure"], [/technolog|teknik|teknologi|semiconductor|robot|cyber/i, "Technology"]];
        const hit = map.find(m => m[0].test(t));
        return { key: hit ? hit[1] : "Sector fund", spread: false };
      }
      if (advisorIsBondLike(a)) return { key: "Bonds and mixed funds", spread: true };
      return { key: "Spread over many sectors (funds and ETFs)", spread: true };
    }

    // Country or region. Regions (Global, Europe, Emerging markets) hold many countries and are not flagged.
    function phCountry(a) {
      if (a.assetType === "Stock") {
        const c = String(a.raw.country || "SE").toUpperCase();
        return { key: PH_COUNTRY_NAMES[c] || c, spread: false };
      }
      // "Global X" and "Swedbank Robur" are fund companies, not regions.
      const t = (a.category || "") + " " + a.name.replace(/global x/i, "").replace(/swedbank( robur)?/i, "");
      const rules = [[/emerging|tillväxtmarknad/i, "Emerging markets", true], [/global|world|acwi|all-world|international/i, "Global", true],
        [/europe|europa|euro stoxx|stoxx|\beuro\b|\beur\b|eurozone/i, "Europe", true], [/nordic|norden|nordisk|scandinav/i, "Nordic countries", true],
        [/asia|asien|pacific/i, "Asia", true], [/\bjapan/i, "Japan", false], [/\bindia|indien/i, "India", false], [/\bchina|kina/i, "China", false],
        [/\bdax\b|germany|tyskland/i, "Germany", false],
        [/\busa\b|\bus\b|s&p|nasdaq|amerika|north america|russell/i, "USA", false],
        [/swed|sverige|svensk|omx|stockholm/i, "Sweden", false]];
      const hit = rules.find(r => r[0].test(t));
      if (hit) return { key: hit[1], spread: hit[2] };
      // Small-cap funds without a region in the name are mostly Swedish here; other funds and ETFs stay unknown.
      if (a.assetType === "Fund" && /small cap/i.test(a.category || "")) return { key: "Sweden", spread: false };
      return { key: "Region not known", spread: true };
    }

    function phLevel(pct, limit) { return pct > limit * 1.5 ? "bad" : pct > limit ? "warn" : "good"; }

    function phGroupRows(items, total, keyFn) {
      const m = new Map();
      items.forEach(r => {
        const g = keyFn(r.asset);
        const e = m.get(g.key) || { key: g.key, spread: g.spread, valueSek: 0, names: [] };
        e.valueSek += r.valueSek; e.names.push(r.asset.name); m.set(g.key, e);
      });
      return [...m.values()].map(e => ({ ...e, pct: total > 0 ? e.valueSek / total * 100 : 0 })).sort((a, b) => b.valueSek - a.valueSek);
    }

    function renderPortfolioHealth(rows) {
      const box = document.getElementById("phBody");
      if (!box) return;
      const items = (rows || []).filter(r => r.valueSek > 0);
      const total = items.reduce((s, r) => s + r.valueSek, 0);
      if (!items.length || total <= 0) {
        box.innerHTML = '<p class="text-xs text-slate-400">Add your holdings above to see the health check.</p>';
        return;
      }
      const pct = v => formatNum(v, 1) + "%";
      const money = v => formatInt(Math.round(v)) + " " + HOME_CUR;
      const L = PH_LIMITS;

      // 1. Single holdings
      const hold = items.map(r => ({ r, pct: r.valueSek / total * 100, broad: phIsBroad(r.asset) })).sort((a, b) => b.pct - a.pct);
      const sectors = phGroupRows(items, total, phSector);
      const countries = phGroupRows(items, total, phCountry);

      // 2. Fees (funds and ETFs). Stocks have no yearly fee.
      const feeRows = items.filter(r => r.asset.assetType !== "Stock").map(r => {
        const rawFee = r.asset.raw.fee, fee = Number(rawFee);
        const known = rawFee !== null && rawFee !== undefined && rawFee !== "" && isFinite(fee) && fee >= 0;
        const f = known ? fee / 100 : 0;
        const tenYr = known ? r.valueSek * (Math.pow(1 + PH_GROWTH, PH_YEARS) - Math.pow(1 + PH_GROWTH - f, PH_YEARS)) : 0;
        return { r, fee: known ? fee : null, perYear: r.valueSek * f, tenYr };
      }).sort((a, b) => b.perYear - a.perYear);
      const feeTotal = feeRows.reduce((s, x) => s + x.perYear, 0);
      const feeTen = feeRows.reduce((s, x) => s + x.tenYr, 0);
      const fundValue = feeRows.reduce((s, x) => s + x.r.valueSek, 0);
      const pricey = feeRows.filter(x => x.fee !== null && x.fee > L.cheapFee + 0.15);
      const saving = pricey.reduce((s, x) => s + x.r.valueSek * (x.fee - L.cheapFee) / 100, 0);
      const unknownFee = feeRows.filter(x => x.fee === null);

      // Findings, worst first
      const F = [];
      const add = (type, title, detail) => F.push({ type, title, detail });
      hold.filter(h => !h.broad).forEach(h => {
        const lv = phLevel(h.pct, L.holding);
        if (lv !== "good") add(lv, h.r.asset.name + " is " + pct(h.pct) + " of your portfolio",
          "Your limit for one " + (h.r.asset.assetType === "Stock" ? "company" : "sector fund") + " is " + L.holding + "%. If it fell by half, your whole portfolio would drop about " + pct(h.pct / 2) + ".");
      });
      sectors.filter(s => !s.spread).forEach(s => {
        const lv = phLevel(s.pct, L.sector);
        if (lv !== "good") add(lv, pct(s.pct) + " is in " + s.key, "Your sector limit is " + L.sector + "%. News that hits this sector (rates, rules, demand) would hit " + s.names.length + " of your holdings at once: " + s.names.slice(0, 4).join(", ") + (s.names.length > 4 ? " and more" : "") + ".");
      });
      countries.filter(c => !c.spread).forEach(c => {
        const lv = phLevel(c.pct, L.country);
        if (lv !== "good") add(lv, pct(c.pct) + " is in " + c.key, "Your country limit is " + L.country + "%. One economy and one currency then drive most of your result." +
          (c.key === "Sweden" ? " Sweden is only about 1% of the world's stock market, so a global fund is an easy way to spread this." : ""));
      });
      if (pricey.length) add("warn", "You could save about " + money(saving) + " a year in fees",
        "That is if the " + pricey.length + " fund" + (pricey.length > 1 ? "s" : "") + " costing more than " + formatNum(L.cheapFee + 0.15, 2) + "% (" + pricey.slice(0, 3).map(x => x.r.asset.name).join(", ") + (pricey.length > 3 ? ", ..." : "") + ") cost " + formatNum(L.cheapFee, 2) + "%, like a cheap index fund. A higher fee can be fine if the fund does something an index fund cannot.");
      if (!F.length) add("good", "Nothing above your limits", "No single company above " + L.holding + "%, no sector above " + L.sector + "% and no country above " + L.country + "%.");
      F.sort((a, b) => ({ bad: 0, warn: 1, good: 2 }[a.type] - { bad: 0, warn: 1, good: 2 }[b.type]));

      // Summary cards
      const topStock = hold.find(h => !h.broad), topSector = sectors.find(s => !s.spread), topCountry = countries.find(c => !c.spread);
      const tone = { good: "text-emerald-300", warn: "text-amber-300", bad: "text-rose-300" };
      const card = (label, value, sub, lv) => '<div class="rounded-2xl border border-slate-800 bg-slate-900/75 p-3"><div class="text-xs font-medium text-slate-400">' + label + '</div>' +
        '<div class="mt-1 font-mono text-xl font-bold ' + (lv ? tone[lv] : "text-white") + '">' + value + '</div><p class="mt-1 text-xs text-slate-400">' + sub + '</p></div>';
      const cards = '<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">' +
        card("Largest single company", topStock ? pct(topStock.pct) : "–", topStock ? phEsc(topStock.r.asset.name) + " (limit " + L.holding + "%)" : "Only broad funds, no single companies", topStock ? phLevel(topStock.pct, L.holding) : "good") +
        card("Largest sector", topSector ? pct(topSector.pct) : "–", topSector ? phEsc(topSector.key) + " (limit " + L.sector + "%)" : "Spread through funds", topSector ? phLevel(topSector.pct, L.sector) : "good") +
        card("Largest country", topCountry ? pct(topCountry.pct) : "–", topCountry ? phEsc(topCountry.key) + " (limit " + L.country + "%)" : "Spread through regional funds", topCountry ? phLevel(topCountry.pct, L.country) : "good") +
        card("Fund and ETF fees", money(feeTotal) + "/yr", fundValue > 0 ? formatNum(feeTotal / fundValue * 100, 2) + "% of " + money(fundValue) + " in funds and ETFs" : "No funds or ETFs", null) + '</div>';

      const styles = { good: ["border-emerald-500/30 bg-emerald-500/5", "text-emerald-300", "✓"], warn: ["border-amber-500/30 bg-amber-500/5", "text-amber-300", "!"], bad: ["border-rose-500/40 bg-rose-500/10", "text-rose-300", "✕"] };
      const finding = f => { const s = styles[f.type]; return '<div class="flex gap-2.5 rounded-xl border p-2.5 ' + s[0] + '"><span class="mt-0.5 font-mono text-sm font-bold ' + s[1] + '">' + s[2] + '</span><div class="min-w-0"><div class="text-xs font-semibold text-white">' + phEsc(f.title) + '</div><div class="mt-0.5 text-xs leading-relaxed text-slate-400">' + phEsc(f.detail) + '</div></div></div>'; };

      // Share tables with a small bar; spread groups are shown but never flagged
      const bar = (p, lv) => '<div class="h-1.5 w-full min-w-[60px] overflow-hidden rounded bg-slate-800"><div class="h-full ' + ({ good: "bg-cyan-500", warn: "bg-amber-400", bad: "bg-rose-500", spread: "bg-slate-500" }[lv]) + '" style="width:' + Math.min(100, p).toFixed(1) + '%"></div></div>';
      const status = lv => lv === "spread" ? '<span class="text-xs text-slate-400">Spread out</span>' : lv === "good" ? '<span class="text-xs text-emerald-300">OK</span>' : lv === "warn" ? '<span class="text-xs font-semibold text-amber-300">Above limit</span>' : '<span class="text-xs font-semibold text-rose-300">High</span>';
      const th = (t, right) => '<th class="px-2 py-2 text-xs font-semibold text-slate-300 ' + (right ? "text-right" : "text-left") + '">' + t + '</th>';
      const shareTable = (title, list, limit, nameOf, spreadOf, extra) => '<div class="rounded-xl border border-slate-800 bg-slate-900/50"><div class="px-3 pt-2.5 text-xs font-semibold text-white">' + title + ' <span class="font-normal text-slate-400">(limit ' + limit + '%)</span></div>' +
        '<div class="table-scroll" style="max-height:320px"><table class="w-full text-xs"><thead><tr>' + th("Name") + th("Value", true) + th("Share", true) + th("") + th("Status", true) + '</tr></thead><tbody>' +
        list.map(x => { const lv = spreadOf(x) ? "spread" : phLevel(x.pct, limit); return '<tr class="border-t border-slate-800"><td class="px-2 py-1.5 text-slate-200">' + phEsc(nameOf(x)) + (extra ? extra(x) : "") + '</td><td class="px-2 py-1.5 text-right font-mono text-slate-300">' + formatInt(Math.round(x.valueSek)) + '</td><td class="px-2 py-1.5 text-right font-mono text-white">' + pct(x.pct) + '</td><td class="w-24 px-2 py-1.5">' + bar(x.pct, lv) + '</td><td class="px-2 py-1.5 text-right">' + status(lv) + '</td></tr>'; }).join("") +
        '</tbody></table></div></div>';
      const holdList = hold.map(h => ({ name: h.r.asset.name, valueSek: h.r.valueSek, pct: h.pct, broad: h.broad, type: h.r.asset.assetType }));
      const tables = '<div class="grid gap-3 xl:grid-cols-3">' +
        shareTable("One holding", holdList, L.holding, x => x.name, x => x.broad, x => x.broad ? '<div class="text-[12px] text-slate-500">Broad ' + (x.type === "ETF" ? "ETF" : "fund") + ', holds many companies</div>' : "") +
        shareTable("Sector", sectors, L.sector, x => x.key, x => x.spread, x => '<div class="text-[12px] text-slate-500">' + x.names.length + ' holding' + (x.names.length > 1 ? "s" : "") + '</div>') +
        shareTable("Country or region", countries, L.country, x => x.key, x => x.spread, x => '<div class="text-[12px] text-slate-500">' + x.names.length + ' holding' + (x.names.length > 1 ? "s" : "") + '</div>') + '</div>';

      const feeTable = feeRows.length ? '<div class="rounded-xl border border-slate-800 bg-slate-900/50"><div class="px-3 pt-2.5 text-xs font-semibold text-white">Yearly fees on your funds and ETFs</div>' +
        '<div class="table-scroll" style="max-height:320px"><table class="w-full text-xs"><thead><tr>' + th("Fund or ETF") + th("Value", true) + th("Fee a year", true) + th("Cost a year", true) + th("Cost over " + PH_YEARS + " years", true) + '</tr></thead><tbody>' +
        feeRows.map(x => '<tr class="border-t border-slate-800"><td class="px-2 py-1.5 text-slate-200">' + phEsc(x.r.asset.name) + '</td><td class="px-2 py-1.5 text-right font-mono text-slate-300">' + formatInt(Math.round(x.r.valueSek)) + '</td>' +
          '<td class="px-2 py-1.5 text-right font-mono ' + (x.fee === null ? "text-slate-500" : x.fee > L.cheapFee + 0.15 ? "text-amber-300" : "text-white") + '">' + (x.fee === null ? "not known" : formatNum(x.fee, 2) + "%") + '</td>' +
          '<td class="px-2 py-1.5 text-right font-mono text-white">' + (x.fee === null ? "–" : formatInt(Math.round(x.perYear))) + '</td><td class="px-2 py-1.5 text-right font-mono text-slate-300">' + (x.fee === null ? "–" : formatInt(Math.round(x.tenYr))) + '</td></tr>').join("") +
        '<tr class="border-t border-slate-700 font-semibold"><td class="px-2 py-1.5 text-white">Total</td><td class="px-2 py-1.5 text-right font-mono text-white">' + formatInt(Math.round(fundValue)) + '</td><td class="px-2 py-1.5 text-right font-mono text-white">' + (fundValue > 0 ? formatNum(feeTotal / fundValue * 100, 2) + "%" : "–") + '</td>' +
        '<td class="px-2 py-1.5 text-right font-mono text-white">' + formatInt(Math.round(feeTotal)) + '</td><td class="px-2 py-1.5 text-right font-mono text-white">' + formatInt(Math.round(feeTen)) + '</td></tr></tbody></table></div>' +
        '<p class="px-3 pb-2.5 pt-1.5 text-xs leading-relaxed text-slate-400">Amounts in ' + HOME_CUR + '. The fee is taken from the fund every day, so you never see a bill. "Cost over ' + PH_YEARS + ' years" is how much less you would have after ' + PH_YEARS + ' years because of the fee, if the fund grew ' + Math.round(PH_GROWTH * 100) + '% a year before fees and you added no new money. Stocks have no yearly fee; you pay courtage when you buy or sell.' +
        (unknownFee.length ? ' The fee is not known for ' + unknownFee.length + ' holding' + (unknownFee.length > 1 ? "s" : "") + '; add it in manual_overrides.json to include it.' : "") + '</p></div>'
        : '<p class="text-xs text-slate-400">You hold no funds or ETFs, so there are no yearly fund fees. Stocks only cost courtage when you buy or sell.</p>';

      box.innerHTML = cards + '<div class="space-y-2">' + F.map(finding).join("") + '</div>' + tables + feeTable;
    }
