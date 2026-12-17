    // =========================================================================
    // REFRESH BUTTON & AUTO-REFRESH: asks refresh_helper.py (started by
    // "Start dashboard.bat") to run the updater, then loads the new data.js.
    // =========================================================================
    const STORAGE_AUTO_REFRESH_KEY = "dashboard_auto_refresh_v1";
    const rf = { minutes: 60, lastTry: 0, busy: false, waiting: false };
    const rfLoadedAt = () => Number((window.DASHBOARD_DATA || {}).generatedAtMs) || 0;
    const rfSleep = ms => new Promise(r => setTimeout(r, ms));

    async function rfCall(path, method) {
      const h = window.DASHBOARD_HELPER;
      if (!h) throw new Error("no helper");
      const res = await fetch("http://127.0.0.1:" + h.port + path, { method, headers: { "X-Dashboard-Key": h.token }, cache: "no-store" });
      if (!res.ok) throw new Error("helper answered " + res.status);
      return res.json();
    }

    function rfShow(text, tone) {
      const el = document.getElementById("refreshStatus"), btn = document.getElementById("refreshNowBtn");
      if (el) {
        const at = rfLoadedAt();
        el.textContent = text || (at ? "Data from " + new Date(at).toLocaleString("sv-SE", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }) : "");
        el.className = "text-[11px] " + (tone === "bad" ? "text-amber-300" : "text-slate-400");
      }
      if (btn) { btn.disabled = rf.busy; btn.classList.toggle("opacity-60", rf.busy); }
    }

    // New data wins, except for securities the updater did not refresh and the ones you added yourself.
    function rfMerge(next) {
      const skip = new Set((next.meta && next.meta.notRefreshed) || []), cur = [STOCKS_DATA, FUNDS_DATA, ETFS_DATA];
      let kept = 0;
      const rows = [next.stocks, next.funds, next.etfs].map((list, k) => {
        const mine = new Map(cur[k].filter(r => !r.own).map(r => [r.name, r]));
        return list.map(r => {
          const c = mine.get(r.name);
          if (!c || !skip.has(r.name)) return r;
          const row = Object.assign({}, c, { id: r.id });
          if (JSON.stringify(Object.assign({}, row, { holding: r.holding })) !== JSON.stringify(Object.assign({}, r, { holding: r.holding }))) kept++;
          return row;
        });
      });
      const res = addOwnSecurities(rows, cur.map(l => l.filter(r => r.own)));
      [STOCKS_DATA, FUNDS_DATA, ETFS_DATA] = res.rows;
      applyMovedIds(res.moved);
      return kept + res.added + res.moved.size;
    }

    const rfTyping = () => { const e = document.activeElement; return Boolean(e && e.matches("main input:not([type=checkbox]):not([type=range]), main textarea, main select, [id^=view-] input:not([type=checkbox]):not([type=range]), #dataSyncModal input, #dataSyncModal textarea")); };

    async function rfLoadNewData() {
      if (rf.waiting) return;
      rf.waiting = true;
      try {
        while (rfTyping()) await rfSleep(1500); // do not redraw a field while it is being edited
        const before = rfLoadedAt();
        await new Promise((ok, fail) => {
          const s = document.createElement("script");
          s.src = "data.js?t=" + Date.now();
          s.onload = () => { s.remove(); ok(); };
          s.onerror = () => { s.remove(); fail(new Error("data.js could not be read")); };
          document.head.appendChild(s);
        });
        for (const file of ["news.js", "news_summary.js"]) { // optional: a missing file is fine
          await new Promise(ok => {
            const n = document.createElement("script");
            n.src = file + "?t=" + Date.now();
            n.onload = n.onerror = () => { n.remove(); ok(); };
            document.head.appendChild(n);
          });
        }
        if (rfLoadedAt() === before) return;
        const next = window.DASHBOARD_DATA;
        if (rfMerge(next)) savePersistedMarketData("Updater data " + next.generatedAt + " + your own entries");
        else updateSyncStatusUI("Updater data " + next.generatedAt, true);
        applyLiveFx();
        refreshActiveViewsAfterDataChange();
        if (activeTab === "winners") wfUpdate();
        else if (activeTab === "health") renderDataHealth();
      } finally { rf.waiting = false; }
    }

    async function rfRefresh(manual) {
      if (rf.busy) return;
      rf.busy = true; rf.lastTry = Date.now();
      let text = "", tone = "";
      try {
        rfShow("Starting…");
        let s = await rfCall("/refresh", "POST");
        while (s.running) {
          rfShow(s.total ? "Updating " + s.done + " of " + s.total + "…" : "Starting…");
          await rfSleep(1500);
          s = await rfCall("/status", "GET");
        }
        if (s.error) { text = "Update failed: " + s.error; tone = "bad"; }
        else {
          await rfLoadNewData();
          const m = window.DASHBOARD_DATA.meta || {}, fails = (m.failures || []).length;
          const n = [window.DASHBOARD_DATA.stocks, window.DASHBOARD_DATA.funds, window.DASHBOARD_DATA.etfs].flat().length - (m.notRefreshed || []).length;
          if (manual || fails) showToast("Updated " + n + " securities." + (fails ? " " + fails + " could not be refreshed; see Data Health." : ""));
        }
      } catch (e) {
        console.info("Refresh helper:", e.message);
        if (manual) { text = "To refresh, open the dashboard with “Start dashboard.bat”"; tone = "bad"; }
      }
      rf.busy = false;
      rfShow(text, tone);
    }

    // Outside Mon-Fri 08:00-23:00 prices rarely change, so only catch up if the data is over 12 hours old.
    function rfDue(now) {
      if (!rf.minutes) return false;
      const d = new Date(now), open = d.getDay() >= 1 && d.getDay() <= 5 && d.getHours() >= 8 && d.getHours() < 23;
      const wait = Math.max(rf.minutes * 60000, open ? 0 : 12 * 3600000);
      return now - Math.max(rfLoadedAt(), rf.lastTry) >= wait;
    }

    async function rfTick() {
      if (document.hidden || rf.busy || !window.DASHBOARD_HELPER) return;
      if (rfDue(Date.now())) { rfRefresh(false); return; }
      try {
        const s = await rfCall("/status", "GET"); // another tab may have refreshed
        if (!s.running && s.generatedAtMs > rfLoadedAt()) { await rfLoadNewData(); rfShow(); }
      } catch (e) { /* helper not running: the button explains what to do */ }
    }

    function initRefresh() {
      const sel = document.getElementById("autoRefreshSelect");
      try { const v = localStorage.getItem(STORAGE_AUTO_REFRESH_KEY); if (v !== null && [...sel.options].some(o => o.value === v)) rf.minutes = Number(v); } catch (e) {}
      sel.value = String(rf.minutes);
      sel.addEventListener("change", () => {
        rf.minutes = Number(sel.value);
        try { localStorage.setItem(STORAGE_AUTO_REFRESH_KEY, sel.value); } catch (e) {}
        rfTick();
      });
      document.getElementById("refreshNowBtn").addEventListener("click", () => rfRefresh(true));
      document.addEventListener("visibilitychange", rfTick);
      setInterval(rfTick, 60000);
      rfShow();
      setTimeout(rfTick, 1500);
    }
