    // =========================================================================
    // FULL BACKUP: everything saved in this browser in one file, and restoring it.
    // Holdings, watchlists, simulations, portfolio history, rebalancing targets, own market data, savings plan, emergency fund, language, account calculator, chosen index, trade history, tax report choices, accounts, news keywords, price alerts, fee calculator, monthly reminder, setup answers, Avanza import choices, settings.
    // =========================================================================
    const STORAGE_LAST_BACKUP_KEY = "dashboard_last_backup_v1";
    const BK_TYPE = "dashboard-full-backup";
    let bkPending = null; // a checked file waiting for confirmation

    const bkRead = key => { try { return JSON.parse(localStorage.getItem(key) || "null"); } catch (e) { return null; } };
    const bkRows = m => [m.stocks, m.funds, m.etfs].flat();

    window.bkExport = () => {
      const names = {};
      getUnifiedAssets().forEach(a => { names[a.uid] = a.name; });
      const history = histLoad() || [], used = new Set([...holdingsState.items.map(h => h.uid), ...history.flatMap(e => e.h.map(x => x[0])), pfState.uid, ...tdState.items.map(x => x.uid), ...Object.keys(axState.assign).map(Number)]);
      const body = { type: BK_TYPE, v: 1, savedAt: new Date().toLocaleString("sv-SE").slice(0, 16),
        names: Object.fromEntries(Object.entries(names).filter(([uid]) => used.has(Number(uid)))), // ids can change, names do not
        holdings: { items: holdingsState.items, usdSek: holdingsState.usdSek, eurSek: holdingsState.eurSek, fxManual: holdingsState.fxManual },
        lab: labState, history, buyNext: { monthly: bnState.monthly }, rebalance: { amount: rbState.amount, targets: rbState.targets, alert: rbState.alert, snooze: rbState.snooze }, market: bkRead(STORAGE_DATA_KEY), sheets: bkRead(STORAGE_SHEETS_KEY), autoRefresh: rf.minutes, savings: spState, goal: gtState, buffer: bfState, fire: fiState, language: bkRead(STORAGE_LANGUAGE_KEY), tour: bkRead(STORAGE_TOUR_KEY), accountCompare: acState, benchmark: pfState, trades: tdState, taxReport: txState, accounts: axState, newsKeywords: nwSavedWords(), priceAlerts: paState, feeCalc: fcState, monthReminder: rmState, autopilot: { src: apState.src, amount: apState.amount, minOrder: apState.minOrder }, tradeImport: tiState, setup: bkRead(STORAGE_SETUP_KEY) };
      const url = URL.createObjectURL(new Blob([JSON.stringify(body)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url; a.download = "dashboard_backup_" + labToday() + ".json"; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      try { localStorage.setItem(STORAGE_LAST_BACKUP_KEY, labToday()); } catch (e) {}
      renderBackup();
      showToast("Backup file sent to your Downloads folder.");
    };

    // Checks a backup file and returns what to store under each key (null = remove), or null if it is not one.
    function bkClean(d) {
      if (!d || d.type !== BK_TYPE || d.v !== 1 || !d.holdings || !Array.isArray(d.holdings.items)) return null;
      const lab = labClean(d.lab);
      if (!lab) return null;

      // Own market data: kept as it is when newer than data.js. Otherwise data.js wins and only
      // securities that exist nowhere else are added to it.
      const isRow = r => r && typeof r === "object" && isFinite(Number(r.id)) && isValidSecurityName(r.name);
      const kinds = ["stocks", "funds", "etfs"], ext = window.DASHBOARD_DATA;
      const base = ext && kinds.every(k => Array.isArray(ext[k])) ? ext : { stocks: STOCKS_DATA, funds: FUNDS_DATA, etfs: ETFS_DATA };
      let market = d.market && kinds.every(k => Array.isArray(d.market[k])) ? Object.assign({}, d.market) : null;
      if (market) {
        kinds.forEach(k => { market[k] = market[k].filter(isRow); });
        if (!(Number(market.savedAt) >= (Number(base.generatedAtMs) || 0))) {
          const ids = new Set(bkRows(base).map(r => Number(r.id))), known = new Set(bkRows(base).map(r => r.name));
          let added = 0;
          const merged = { label: "Restored from backup", savedAt: Date.now() };
          kinds.forEach(k => {
            merged[k] = base[k].concat(market[k].filter(r => !known.has(r.name)).map(r => {
              // A clashing id gets the next free id of the securities you add yourself (from OWN_FIRST_ID, 900001), never
              // the next number after the automatic lists, which a later price update could give to a real security.
              let id = Number(r.id);
              if (ids.has(id)) id = Math.max(OWN_FIRST_ID - 1, ...ids) + 1;
              ids.add(id); added++;
              return Object.assign({}, r, { id, own: true });
            }));
          });
          market = added ? merged : null;
        }
      }
      const idOf = new Map(bkRows(market || base).map(r => [r.name, Number(r.id)])), names = d.names || {};
      const uid = v => idOf.get(names[v]) ?? Number(v);

      const fx = d.holdings.fxManual || {};
      const holdings = { items: d.holdings.items.filter(x => x && isFinite(Number(x.uid))).map(x => Object.assign(holdingClean(x), { uid: uid(x.uid) })),
        usdSek: labPos(d.holdings.usdSek) || 10.5, eurSek: labPos(d.holdings.eurSek) || 11.4, fxManual: { usdSek: Boolean(fx.usdSek), eurSek: Boolean(fx.eurSek) } };
      const history = histClean(d.history).map(e => Object.assign(e, { h: e.h.map(([id, qty]) => [uid(id), qty]) }));
      const s = d.sheets, url = v => typeof v === "string" ? v : "";
      return { savedAt: String(d.savedAt || "an unknown date"), holdings, lab, history, store: {
        [STORAGE_HOLDINGS_KEY]: holdings, [STORAGE_LAB_KEY]: lab, [STORAGE_HISTORY_KEY]: history, [STORAGE_DATA_KEY]: market,
        [STORAGE_BUYNEXT_KEY]: d.buyNext ? bnClean(d.buyNext) : null,
        [STORAGE_REBALANCE_KEY]: d.rebalance ? (r => ({ amount: r.amount, alert: r.alert, snooze: r.snooze, targets: Object.fromEntries(Object.entries(r.targets).map(([id, t]) => [uid(id), t])) }))(rbClean(d.rebalance)) : null,
        [STORAGE_SHEETS_KEY]: s ? { sUrl: url(s.sUrl), fUrl: url(s.fUrl), eUrl: url(s.eUrl), autoSync: Boolean(s.autoSync) } : null,
        [STORAGE_AUTO_REFRESH_KEY]: isFinite(Number(d.autoRefresh ?? NaN)) ? Number(d.autoRefresh) : null,
        [STORAGE_SAVINGS_KEY]: d.savings ? spClean(d.savings) : null,
        [STORAGE_GOAL_KEY]: d.goal ? gtClean(d.goal) : null,
        [STORAGE_BUFFER_KEY]: d.buffer ? bfClean(d.buffer) : null,
        [STORAGE_FIRE_KEY]: d.fire ? fiClean(d.fire) : null,
        ...(i18nClean(d.language) ? { [STORAGE_LANGUAGE_KEY]: i18nClean(d.language) } : {}),
        ...(d.tour && d.tour.seen ? { [STORAGE_TOUR_KEY]: { seen: true } } : {}),
        [STORAGE_ACCOUNT_COMPARE_KEY]: d.accountCompare ? acClean(d.accountCompare) : null,
        [STORAGE_BENCHMARK_KEY]: d.benchmark ? (b => b.uid ? { uid: uid(b.uid) } : null)(pfClean(d.benchmark)) : null,
        [STORAGE_TRADES_KEY]: d.trades ? (t => ({ nextId: t.nextId, items: t.items.map(x => Object.assign(x, { uid: uid(x.uid) })),
          start: Object.fromEntries(Object.entries(t.start).map(([id, v]) => [uid(id), v])) }))(tdClean(d.trades)) : null,
        [STORAGE_TAX_REPORT_KEY]: d.taxReport ? (t => ({ year: t.year, depa: Object.fromEntries(Object.entries(t.depa).map(([id, v]) => [uid(id), v])),
          section: Object.fromEntries(Object.entries(t.section).map(([id, v]) => [uid(id), v])) }))(txClean(d.taxReport)) : null,
        [STORAGE_ACCOUNTS_KEY]: d.accounts ? (a => ({ accounts: a.accounts, assign: Object.fromEntries(Object.entries(a.assign).map(([id, v]) => [uid(id), v])) }))(axClean(d.accounts)) : null,
        [STORAGE_NEWS_KEYWORDS_KEY]: Array.isArray(d.newsKeywords) ? nwCleanWords(d.newsKeywords) : null,
        [STORAGE_PRICE_ALERTS_KEY]: d.priceAlerts ? paClean(d.priceAlerts) : null,
        [STORAGE_FEE_CALC_KEY]: d.feeCalc ? fcClean(d.feeCalc) : null,
        [STORAGE_MONTH_REMINDER_KEY]: d.monthReminder ? rmClean(d.monthReminder) : null,
        [STORAGE_AUTOPILOT_KEY]: d.autopilot ? apClean(d.autopilot) : null,
        [STORAGE_TRADE_IMPORT_KEY]: d.tradeImport ? (t => ({ names: Object.fromEntries(Object.entries(t.names).map(([k, v]) => [k, uid(v)])) }))(tiClean(d.tradeImport)) : null,
        // Older backups have no setup answers: keep the ones in this browser.
        ...(d.setup ? { [STORAGE_SETUP_KEY]: setupClean(d.setup) } : {}) } };
    }

    window.bkPick = async input => {
      const f = input.files[0]; input.value = "";
      if (!f) return;
      bkPending = null;
      try { bkPending = bkClean(JSON.parse(await f.text())); } catch (e) { console.warn("Could not read the backup file:", e); }
      if (!bkPending) showToast("That file is not a full dashboard backup. Nothing was changed.");
      renderBackup();
    };
    // Removes everything the dashboard saved in this browser (for a shared computer, or to start fresh).
    // First a warning box that says what will go and offers a backup; nothing is removed until "Clear everything" is pressed.
    // In demo mode only the demo's own data goes (and the demo starts over); your own data is never touched there.
    const bkDemo = () => typeof DEMO_MODE !== "undefined" && DEMO_MODE;
    let bkBackedUp = false; // a backup was saved since the warning box opened
    window.bkClearAsk = () => { bkBackedUp = false; renderClearConfirm(true); };
    window.bkClearBackup = () => { bkExport(); bkBackedUp = true; renderClearConfirm(true); };
    window.bkClearCancel = () => renderClearConfirm(false);
    function renderClearConfirm(open) {
      const box = document.getElementById("bkClearConfirm");
      if (!box) return;
      box.classList.toggle("hidden", !open);
      if (!open) { box.innerHTML = ""; return; }
      const L = (en, sv) => (typeof I18N_LANG !== "undefined" && I18N_LANG === "sv" ? sv : en);
      const count = (n, one, many) => n + " " + (n === 1 ? one : many);
      const what = '<span class="font-mono text-white">' + [count(holdingsState.items.length, L("holding", "innehav"), L("holdings", "innehav")),
        count(tdState.items.length, L("trade", "affär"), L("trades", "affärer")), count(labState.watchlists.length, L("watchlist", "bevakningslista"), L("watchlists", "bevakningslistor")),
        count((histLoad() || []).length, L("day of history", "dag med historik"), L("days of history", "dagar med historik"))].join(", ") + '</span>';
      const btn = "rounded-lg px-3 py-1.5 text-xs font-semibold ";
      box.innerHTML = bkDemo()
        ? '<p class="text-sm font-semibold text-white">Clear the demo data?</p>' +
          '<p class="mt-1 text-xs text-slate-300">' + what + '</p><p class="mt-1 text-xs text-slate-300">This removes only what is saved in the demo and starts the demo over. Your own data is not touched.</p>' +
          '<div class="mt-3 flex flex-wrap gap-2"><button type="button" onclick="bkClearAll()" class="' + btn + 'bg-amber-400 text-slate-950 hover:bg-amber-300">Clear the demo</button>' +
          '<button type="button" onclick="bkClearCancel()" class="' + btn + 'border border-slate-700 text-slate-300 hover:bg-slate-800">Cancel</button></div>'
        : '<p class="text-sm font-semibold text-white">Remove everything saved in this browser?</p>' +
          '<p class="mt-1 text-xs text-slate-300">' + what + '</p><p class="mt-1 text-xs text-slate-300"><span>This removes all of it, plus your plans, goals, accounts and settings. It cannot be undone.</span> ' +
          (bkBackedUp ? '<strong class="text-emerald-300">A backup file was sent to your Downloads folder.</strong> <span>Check that it is there before you go on.</span>'
            : '<span>Save a full backup first if you might want any of it back: you can restore it later with "Restore full backup".</span>') + '</p>' +
          '<div class="mt-3 flex flex-wrap gap-2">' +
          (bkBackedUp ? '' : '<button type="button" onclick="bkClearBackup()" class="' + btn + 'bg-cyan-500 text-slate-950 hover:bg-cyan-400">Save a backup first</button>') +
          '<button type="button" onclick="bkClearAll()" class="' + btn + 'border border-rose-500/60 text-rose-200 hover:bg-rose-500/20">' + (bkBackedUp ? "Clear everything" : "Clear without a backup") + '</button>' +
          '<button type="button" onclick="bkClearCancel()" class="' + btn + 'border border-slate-700 text-slate-300 hover:bg-slate-800">Cancel</button></div>';
    }
    window.bkClearAll = () => {
      const prefix = bkDemo() ? "demo_" : "dashboard_";
      try { Object.keys(localStorage).filter(k => k.indexOf(prefix) === 0).forEach(k => localStorage.removeItem(k)); }
      catch (e) { console.warn("Could not clear the saved data:", e); showToast("The saved data could not be removed."); return; }
      window.location.reload();
    };
    window.bkCancel = () => { bkPending = null; renderBackup(); };

    // All or nothing: if the browser cannot store everything, the old contents are put back.
    window.bkRestore = () => {
      if (!bkPending) return;
      const put = (key, text) => text === null ? localStorage.removeItem(key) : localStorage.setItem(key, text);
      const entries = Object.entries(bkPending.store), before = entries.map(([key]) => [key, localStorage.getItem(key)]);
      try {
        entries.forEach(([key, value]) => put(key, value === null ? null : JSON.stringify(value)));
      } catch (e) {
        console.warn("Could not restore the backup:", e);
        entries.forEach(([key]) => localStorage.removeItem(key)); // make room first
        before.forEach(([key, text]) => put(key, text));
        showToast("The backup could not be stored in this browser. Nothing was changed.");
        return;
      }
      window.location.reload();
    };

    function renderBackup() {
      let last = null;
      try { last = localStorage.getItem(STORAGE_LAST_BACKUP_KEY); } catch (e) {}
      document.getElementById("bkStatus").textContent = last ? "Last backup file made " + last + "." : "No backup file made in this browser yet.";
      const box = document.getElementById("bkConfirm"), p = bkPending, count = (n, one, many) => n + " " + (n === 1 ? one : many);
      box.classList.toggle("hidden", !p);
      box.innerHTML = !p ? "" : '<p class="text-sm font-semibold text-white">Restore the backup from ' + dhEsc(p.savedAt) + '?</p>' +
        '<p class="mt-1 text-xs text-slate-300">It contains ' + [count(p.holdings.items.length, "holding", "holdings"), count(p.lab.watchlists.length, "watchlist", "watchlists"), count(p.lab.sims.length, "simulation", "simulations"), count(p.history.length, "day of history", "days of history")].join(", ") +
        '. It replaces everything the dashboard has saved in this browser now, which cannot be undone. If unsure, make a backup of the current contents first.</p>' +
        '<div class="mt-3 flex flex-wrap gap-2"><button type="button" onclick="bkRestore()" class="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-300">Replace and restore</button>' +
        '<button type="button" onclick="bkCancel()" class="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800">Cancel</button></div>';
    }
