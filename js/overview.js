    // =========================================================================
    // OVERVIEW (start page): find a security, portfolio summary, things that need
    // attention, movers, upcoming dividends and watchlist targets.
    // =========================================================================
    const OV_PERIODS = [["d1", "1D"], ["w1", "1W"], ["m1", "1M"], ["ytd", "YTD"]];
    const OV_BIG_MOVE = 3, OV_BIG_STOCK = 20; // % day move and % of portfolio in one stock that get flagged
    const OV_UPDATE_DAYS = 3.5; // the evening update runs on weekdays, so a weekend is normal
    const ovState = { scope: "mine", period: "d1", open: null };

    const ovSek = (v, sign) => (sign && Math.round(v) > 0 ? "+" : "") + formatInt(v) + " " + HOME_CUR + "";
    const ovPill = (on, label, click) => '<button type="button" aria-pressed="' + on + '" onclick="' + click + '" class="rounded-lg px-2.5 py-1 text-xs font-semibold ' + (on ? "bg-cyan-500 text-slate-950" : "border border-slate-700 text-slate-300 hover:bg-slate-800") + '">' + label + '</button>';
    const ovName = a => '<button type="button" onclick="ovOpen(' + a.uid + ')" class="block max-w-full truncate text-left font-semibold text-white hover:text-cyan-300" title="' + dhEsc(a.name) + '">' + dhEsc(a.name) + '</button>';
    const ovEmpty = t => '<p class="rounded-xl border border-dashed border-slate-700 px-4 py-6 text-center text-xs text-slate-400">' + t + '</p>';

    window.ovSet = (key, value) => { ovState[key] = value; renderOverview(); };

    // ---------------------------------------------------------------- find a security
    function ovMatches(all) {
      const q = document.getElementById("ovSearch").value.trim().toLowerCase();
      if (!q) return null;
      const rank = a => { const n = a.name.toLowerCase(); return n.startsWith(q) ? 0 : n.includes(" " + q) ? 1 : 2; };
      return all.filter(a => a.name.toLowerCase().includes(q)).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)).slice(0, 8);
    }

    function ovRenderSearch() {
      const hits = ovMatches(getUnifiedAssets()), el = document.getElementById("ovResults");
      el.classList.toggle("hidden", !hits);
      if (!hits) { el.innerHTML = ""; return; }
      el.innerHTML = hits.map(a => {
        const px = getHoldingUnitPrice(a);
        return '<button type="button" onclick="ovOpen(' + a.uid + ')" class="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-xs hover:bg-slate-800 focus:bg-slate-800 focus:outline-none">' +
          '<span class="min-w-0"><span class="block truncate font-semibold text-white">' + dhEsc(a.name) + '</span><span class="text-[11px] text-slate-400">' + a.assetType + " • " + dhEsc(a.category) + '</span></span>' +
          '<span class="shrink-0 text-right font-mono text-slate-200">' + (px === null ? "—" : formatNum(px, 2) + " " + dhEsc(getHoldingCurrency(a))) + '<span class="block ' + getPctColorClass(a.raw.d1) + '">' + formatPct(a.raw.d1) + '</span></span></button>';
      }).join("") || '<p class="px-3 py-2 text-xs text-slate-400">No stock, fund or ETF in the dashboard matches that name.</p>';
    }

    window.ovOpen = uid => {
      const input = document.getElementById("ovSearch");
      input.value = "";
      input.blur(); // a focused field holds back new prices
      ovState.open = uid;
      renderOverview();
      window.scrollTo({ top: 0, behavior: "smooth" }); // the details sit right under the search field
    };

    // Opens the security's own tab with only that security showing.
    window.ovGoToTab = uid => {
      const a = getUnifiedAssets().find(x => x.uid === uid);
      if (!a) return;
      const kind = a.assetType === "Stock" ? "stock" : a.assetType === "Fund" ? "fund" : "etf";
      document.getElementById({ stock: "resetStockFiltersBtn", fund: "resetFundFiltersBtn", etf: "resetEtfFiltersBtn" }[kind]).click();
      ({ stock: stockState, fund: fundState, etf: etfState })[kind].search = a.name;
      document.getElementById(kind + "SearchInput").value = a.name;
      switchTab(kind + "s");
      setTimeout(() => document.getElementById(kind + "sTableBody").scrollIntoView({ block: "center" }), 60);
    };

    window.ovCompare = uid => {
      const slots = compareState.slots;
      if (!slots.includes(uid)) {
        const free = slots.findIndex(x => !x);
        slots[free < 0 ? 0 : free] = uid;
        populateCompareDropdowns();
      }
      switchTab("compare");
    };

    function ovRenderDetail(all, owned) {
      const el = document.getElementById("ovDetail"), a = all.find(x => x.uid === ovState.open);
      el.classList.toggle("hidden", !a);
      if (!a) { el.innerHTML = ""; return; }
      const r = a.raw, px = getHoldingUnitPrice(a), held = holdingsState.items.find(h => h.uid === a.uid && h.qty > 0);
      const watched = labActiveWl().items.some(w => w.name === a.name);
      const fact = (k, v, c = "text-white") => '<div><div class="text-[11px] text-slate-400">' + k + '</div><div class="font-mono text-sm font-semibold ' + c + '">' + v + '</div></div>';
      el.innerHTML = '<div class="flex flex-wrap items-start justify-between gap-3"><div class="min-w-0"><h2 class="text-base font-bold text-white">' + dhEsc(a.name) + '</h2><p class="text-xs text-slate-400">' + a.assetType + " • " + dhEsc(a.category) + (held ? " • You own " + formatNum(held.qty, held.qty % 1 ? 2 : 0) : "") + '</p></div>' +
        '<div class="flex flex-wrap gap-2"><button type="button" onclick="labToggleWatch(' + a.uid + ')" class="' + LAB_BTN + '">' + (watched ? "Watching ✓" : "+ Watch") + '</button>' +
        '<button type="button" onclick="ovCompare(' + a.uid + ')" class="' + LAB_BTN + '">Compare</button>' +
        '<button type="button" onclick="ovGoToTab(' + a.uid + ')" class="' + LAB_BTN + '">Show in ' + a.assetType + 's tab</button>' +
        '<button type="button" aria-label="Close details" onclick="ovSet(\'open\', null)" class="' + LAB_BTN + '">✕</button></div></div>' +
        '<div class="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">' +
        fact(a.assetType === "Fund" ? "NAV" : "Price", px === null ? "—" : formatNum(px, 2) + " " + dhEsc(getHoldingCurrency(a))) +
        OV_PERIODS.map(([k, l]) => fact(l, formatPct(r[k]), getPctColorClass(r[k]))).join("") +
        (a.assetType === "Fund" ? fact("Sharpe", formatNum(r.sharpe, 2)) : fact("Yield", formatNum(r.divYield, 2) + "%")) +
        (a.assetType === "Stock" ? fact("P/E", wn(r.pe) > 0 ? formatNum(r.pe, 1) : "—") : fact("Fee", formatNum(r.fee, 2) + "%")) + '</div>' +
        '<table class="mt-3 block w-full lg:table"><tbody class="block lg:table-row-group">' + wfDetailHtml(a, all, owned) + '</tbody></table>';
    }

    // ---------------------------------------------------------------- summary cards
    function ovPayoutMonths(rows) {
      // The same expected payments as the calendar on My Portfolio (divPaymentsAhead in shared.js).
      const pays = divPaymentsAhead(rows), now = new Date();
      return [0, 1, 2, 3].map(step => {
        const d = new Date(now.getFullYear(), now.getMonth() + step, 1), month = d.getMonth();
        const key = d.getFullYear() + "-" + String(month + 1).padStart(2, "0"), byAsset = new Map();
        pays.filter(p => p.monthKey === key).forEach(p => {
          const e = byAsset.get(p.asset) || { asset: p.asset, sek: 0 };
          e.sek += p.amountSek; byAsset.set(p.asset, e);
        });
        const payers = [...byAsset.values()].sort((a, b) => b.sek - a.sek);
        return { label: CALENDAR_MONTH_NAMES[month], payers, sek: payers.reduce((s, p) => s + p.sek, 0) };
      });
    }

    function ovRenderCards(rows, total, months) {
      const sum = k => rows.reduce((s, r) => s + r[k], 0), day = sum("dayChangeSek"), div = sum("annualDivSek");
      const share = t => Math.round(rows.filter(r => r.asset.assetType === t).reduce((s, r) => s + r.valueSek, 0) / total * 100);
      const g = getGainSummary(rows);
      const prev = total - day, next = months.slice(1).find(m => m.sek > 0);
      // A thin bar split into stocks, funds and ETFs, in the same colours as the charts.
      const mixBar = total > 0 ? '<span class="mb-1.5 flex h-1.5 w-full overflow-hidden rounded-full bg-slate-800" aria-hidden="true">' +
        ["Stock", "Fund", "ETF"].map(t => '<span style="width:' + share(t) + '%;background:' + TYPE_COLORS[t] + '"></span>').join("") + '</span>' : "";
      const card = (label, main, cls, sub) => '<button type="button" onclick="switchTab(\'holdings\')" class="flex flex-col justify-start rounded-2xl border border-slate-800 bg-slate-900/75 p-4 text-left shadow-lg transition hover:border-cyan-500/50"><span class="block text-xs font-medium text-slate-400">' + label + '</span><span class="mt-2 block font-mono text-2xl font-bold ' + cls + '">' + main + '</span><span class="mt-1.5 block text-xs text-slate-400">' + sub + '</span></button>';
      document.getElementById("ovCards").innerHTML = total > 0
        ? card("Portfolio value", ovSek(total), "text-white", mixBar + share("Stock") + "% stocks • " + share("Fund") + "% funds • " + share("ETF") + "% ETFs" +
            (g.known ? '<span class="block">' + ovSek(g.gain, true) + " (" + formatPct(g.pct) + ") since purchase" + (g.known < g.held ? ", " + g.known + " of " + g.held + " holdings" : "") + "</span>" : "")) +
          card("Latest day", ovSek(day, true), getPctColorClass(Math.round(day)), formatPct(prev > 0 ? day / prev * 100 : 0) + " • funds use their last published NAV") +
          card("Dividends per year", ovSek(div), "text-white", formatNum(div / total * 100, 2) + "% yield before tax") +
          card("Next dividends", next ? ovSek(next.sek) : "—", "text-white", next ? "Expected in " + next.label + " from " + next.payers.length + (next.payers.length === 1 ? " holding" : " holdings") : "None expected in the next 3 months")
        : '<div class="sm:col-span-2 xl:col-span-4">' + ovEmpty('Your portfolio is empty. <button type="button" onclick="switchTab(\'holdings\')" class="font-semibold text-cyan-300 hover:underline">Add your holdings</button> to see its value, day change and dividends here.') + '</div>';
    }

    // ---------------------------------------------------------------- needs attention
    function ovWatchItems(all) {
      return labState.watchlists.flatMap(w => w.items.map(x => {
        const a = labFind(all, x), px = a ? getHoldingUnitPrice(a) : null;
        return a && px > 0 ? { list: w, a, px, target: x.target, gap: x.target ? (x.target / px - 1) * 100 : null, hit: Boolean(x.target) && px <= x.target } : null;
      }).filter(Boolean));
    }

    function ovAlerts(all, rows, total, watch) {
      const out = [], add = (rank, tone, title, text, click) => out.push({ rank, tone, title, text, click });
      const open = a => "ovOpen(" + a.uid + ")";
      watch.filter(w => w.hit).forEach(w => add(1, "good", w.a.name + " is at your target", "Price " + formatNum(w.px, 2) + ", target " + formatNum(w.target, 2) + " in " + w.list.name + ".", open(w.a)));
      const gone = holdingsState.items.filter(h => h.qty > 0 && !all.some(a => a.uid === h.uid)).length;
      if (gone) add(0, "bad", gone + (gone === 1 ? " holding is" : " holdings are") + " missing from the data", "The portfolio value above does not include " + (gone === 1 ? "it." : "them."), "switchTab('holdings')");
      rows.forEach(r => {
        const a = r.asset, d = wn(a.raw.d1), h = dhAnalyse(a), w = total > 0 ? r.valueSek / total * 100 : 0;
        if (r.unitPrice === null) add(0, "bad", a.name + " has no price", "It counts as 0 " + HOME_CUR + " in your portfolio.", open(a));
        if (d !== null && Math.abs(d) >= OV_BIG_MOVE) add(2, d > 0 ? "good" : "bad", a.name + (d > 0 ? " rose " : " fell ") + formatNum(Math.abs(d), 1) + "%", "Changed your portfolio by " + ovSek(r.dayChangeSek, true) + " on the latest day.", open(a));
        if (a.assetType === "Stock" && w >= OV_BIG_STOCK) add(3, "warn", a.name + " is " + formatNum(w, 0) + "% of your portfolio", "One company has a large effect on your result.", open(a));
        if (h.ageState === "stale") add(4, "warn", a.name + " has old data", "Last updated " + formatNum(h.age, 0) + " days ago.", "switchTab('health')");
        h.warns.forEach(x => add(5, "warn", a.name, x[1] + ".", open(a)));
      });
      // Backup reminder: the backup card is behind the header's Backup button, so say so here
      let lastBk = null; try { lastBk = localStorage.getItem(STORAGE_LAST_BACKUP_KEY); } catch (e) {}
      if (rows.length && (!lastBk || (Date.now() - new Date(lastBk).getTime()) / 864e5 > 30))
        add(6, "warn", "No backup file in the last 30 days", "Your holdings and history are only saved in this browser. Press Backup at the top to save a file.", "document.getElementById('bkDialog').showModal()");
      const news = newsAboutHoldings(all);
      if (news.length) add(2, "warn", news.length + (news.length === 1 ? " news headline mentions" : " news headlines mention") + " your holdings",
        [...new Set(news.flatMap(x => x.mine.map(a => a.name)))].slice(0, 4).join(", ") + ". Read them in News below.", "nwShowMine()");
      const data = window.DASHBOARD_DATA || {}, meta = data.meta || {}, fails = (meta.failures || []).length;
      const days = data.generatedAtMs ? (Date.now() - data.generatedAtMs) / 864e5 : 0;
      if (days > OV_UPDATE_DAYS) add(0, "warn", "Prices were last updated " + formatNum(days, 0) + " days ago", "The weekday evening update may have stopped. Press Refresh, or ask Claude to check the scheduled task.", "switchTab('health')");
      const listsFailed = meta.autoListsFailed || (meta.usLookupFailed ? ["US"] : []);
      const listsUnsaved = meta.autoListsUnsaved || (meta.usListUnsaved ? ["us_stocks.json"] : []);
      if (listsFailed.length) add(6, "warn", "The list of largest " + listsFailed.join(", ") + " companies could not be checked", "Saved companies still update. If this stays for several days, ask Claude to check the updater.", "switchTab('health')");
      if (listsUnsaved.length) add(6, "warn", "The automatic stock " + (listsUnsaved.length === 1 ? "list is" : "lists are") + " not saved to GitHub", "Ask Claude to \"commit and push " + listsUnsaved.join(", ") + "\". This disappears at the next refresh after that.", "switchTab('health')");
      if (fails) add(6, "warn", fails + (fails === 1 ? " security" : " securities") + " could not be refreshed", "See which ones in Data Health.", "switchTab('health')");
      return out.sort((a, b) => a.rank - b.rank);
    }

    function ovRenderAlerts(list) {
      const mark = { good: ["✓", "bg-emerald-500/15 text-emerald-300"], warn: ["!", "bg-amber-500/15 text-amber-300"], bad: ["!", "bg-rose-500/20 text-rose-300"] };
      document.getElementById("ovAlertCount").textContent = list.length ? String(list.length) : "";
      document.getElementById("ovAlerts").innerHTML = list.length ? list.map(x =>
        '<button type="button" onclick="' + x.click + '" class="flex w-full items-start gap-3 rounded-xl px-2 py-2 text-left text-xs hover:bg-slate-800/70"><span aria-hidden="true" class="flex h-5 w-5 shrink-0 items-center justify-center rounded-md font-bold ' + mark[x.tone][1] + '">' + mark[x.tone][0] + '</span><span class="min-w-0"><span class="block font-semibold text-white">' + dhEsc(x.title) + '</span><span class="block text-slate-400">' + dhEsc(x.text) + '</span></span></button>').join("")
        : ovEmpty("Nothing needs your attention. No targets reached, large moves or data problems in your holdings.");
    }

    // ---------------------------------------------------------------- movers, dividends, watchlists
    function ovRenderMovers(all, rows) {
      const k = ovState.period, mine = ovState.scope === "mine";
      document.getElementById("ovMoverControls").innerHTML = ovPill(mine, "My holdings", "ovSet('scope','mine')") + ovPill(!mine, "All", "ovSet('scope','all')") +
        '<span class="mx-1 w-px self-stretch bg-slate-700"></span>' + OV_PERIODS.map(([p, l]) => ovPill(p === k, l, "ovSet('period','" + p + "')")).join("");
      const list = (mine ? rows.filter(r => r.qty > 0).map(r => r.asset) : all).filter(a => wn(a.raw[k]) !== null).sort((a, b) => b.raw[k] - a.raw[k]);
      const max = Math.max(0.01, ...list.map(a => Math.abs(a.raw[k])));
      const col = (title, items, none) => '<div class="min-w-0"><h4 class="mb-2 text-xs font-semibold text-slate-400">' + title + '</h4>' + (items.length ? '<div class="space-y-2.5">' + items.map(a =>
        '<div class="text-xs"><div class="flex items-center justify-between gap-2"><span class="min-w-0">' + ovName(a) + '</span><span class="shrink-0 font-mono font-semibold ' + getPctColorClass(a.raw[k]) + '">' + formatPct(a.raw[k]) + '</span></div>' +
        '<div class="mt-1 h-1 rounded bg-slate-800"><div class="h-1 rounded ' + (a.raw[k] > 0 ? "bg-emerald-400" : "bg-rose-400") + '" style="width:' + Math.max(2, Math.abs(a.raw[k]) / max * 100).toFixed(0) + '%"></div></div></div>').join("") + '</div>' : '<p class="text-xs text-slate-500">' + none + '</p>') + '</div>';
      document.getElementById("ovMovers").innerHTML = list.length
        ? col("Up most", list.filter(a => a.raw[k] > 0).slice(0, 5), "Nothing rose in this period.") + col("Down most", list.filter(a => a.raw[k] < 0).reverse().slice(0, 5), "Nothing fell in this period.")
        : '<div class="sm:col-span-2">' + ovEmpty(mine ? "Add holdings to see how they moved, or choose All." : "No price changes available.") + '</div>';
    }

    function ovRenderPayouts(months) {
      document.getElementById("ovPayouts").innerHTML = months.some(m => m.sek > 0) ? months.map((m, i) =>
        '<div class="flex items-start justify-between gap-3 border-t border-slate-800 py-2.5 text-xs first:border-t-0"><div class="min-w-0"><div class="font-semibold text-white">' + m.label + (i ? "" : ' <span class="font-normal text-slate-400">(this month)</span>') + '</div><div class="mt-0.5 text-slate-400">' +
        (m.payers.map(p => dhEsc(p.asset.name) + " " + formatInt(p.sek)).join(" • ") || "No dividends expected") + '</div></div><span class="shrink-0 font-mono font-semibold ' + (m.sek > 0 ? "text-emerald-300" : "text-slate-500") + '">' + ovSek(m.sek) + '</span></div>').join("")
        : ovEmpty("No dividends expected from your holdings in the next few months.");
    }

    function ovRenderWatch(watch) {
      const rows = [...watch].sort((a, b) => (b.gap ?? -1e9) - (a.gap ?? -1e9)).slice(0, 8);
      document.getElementById("ovWatch").innerHTML = rows.length ? rows.map(w =>
        '<div class="flex items-center justify-between gap-3 border-t border-slate-800 py-2.5 text-xs first:border-t-0"><div class="min-w-0">' + ovName(w.a) + '<div class="text-slate-400">' + dhEsc(w.list.name) + '</div></div><div class="shrink-0 text-right"><div class="font-mono text-slate-200">' + formatNum(w.px, 2) + " " + dhEsc(getHoldingCurrency(w.a)) + ' <span class="' + getPctColorClass(w.a.raw.d1) + '">' + formatPct(w.a.raw.d1) + '</span></div><div class="' + (w.hit ? "font-semibold text-emerald-300" : "text-slate-400") + '">' +
        (w.hit ? "✓ At or below target" : w.target ? "Target " + formatNum(w.target, 2) + " (" + formatPct(w.gap, 1) + ")" : "No target set") + '</div></div></div>').join("") + (watch.length > rows.length ? '<p class="pt-2 text-xs text-slate-400">' + (watch.length - rows.length) + " more in Watchlists.</p>" : "")
        : ovEmpty("Your watchlists are empty. Find a security above and press + Watch, then set a target price in Watchlists.");
    }

    function renderOverview() {
      histRecord();
      const all = getUnifiedAssets(), rows = getHoldingRows(all), total = rows.reduce((s, r) => s + r.valueSek, 0);
      const held = rows.filter(r => r.qty > 0), months = ovPayoutMonths(held), watch = ovWatchItems(all);
      ovRenderSearch();
      ovRenderDetail(all, new Set(holdingsState.items.map(h => h.uid)));
      ovRenderCards(held, total, months);
      msRender();
      renderHistory();
      ovRenderAlerts(ovAlerts(all, held, total, watch));
      rbAlertRender();
      ovRenderMovers(all, held);
      ovRenderPayouts(months);
      ovRenderWatch(watch);
      renderNewsSummary();
      renderNews();
      renderBackup();
    }

    function initOverview() {
      const input = document.getElementById("ovSearch");
      input.addEventListener("input", ovRenderSearch);
      input.addEventListener("keydown", e => {
        if (e.key === "Escape") { input.value = ""; ovRenderSearch(); }
        if (e.key === "Enter") { const hits = ovMatches(getUnifiedAssets()); if (hits && hits.length) ovOpen(hits[0].uid); }
      });
    }
