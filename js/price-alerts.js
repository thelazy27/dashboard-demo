    // =========================================================================
    // PRICE ALERTS: a notice when a watched security falls to or below the target
    // price set for it in Watchlists. The targets live in the watchlists (lab.js);
    // this file only remembers which alerts have fired and been seen, so each one
    // shows once per drop. When the price rises above the target again, the alert
    // is armed again. Saved in this browser only.
    // =========================================================================
    const STORAGE_PRICE_ALERTS_KEY = "dashboard_price_alerts_v1";
    // fired: "watchlistId:uid" -> { on: "YYYY-MM-DD", px: price when it fired, target, seen }
    let paState = { v: 1, fired: {} };
    let paLoaded = false;

    // Rebuilds state from untrusted JSON (localStorage or a backup file).
    function paClean(d) {
      const out = { v: 1, fired: {} };
      if (!d || typeof d.fired !== "object" || !d.fired) return out;
      Object.entries(d.fired).slice(0, 2000).forEach(([k, x]) => {
        if (!/^\d+:\d+$/.test(k) || !x) return;
        const px = labNum(x.px), target = labNum(x.target);
        if (!(target > 0)) return;
        out.fired[k] = { on: /^\d{4}-\d{2}-\d{2}$/.test(x.on) ? x.on : labToday(), px, target, seen: Boolean(x.seen) };
      });
      return out;
    }
    function paLoad() {
      try { paState = paClean(JSON.parse(localStorage.getItem(STORAGE_PRICE_ALERTS_KEY) || "null")); } catch (e) { paState = paClean(null); }
      paLoaded = true;
    }
    function paSave() {
      try { localStorage.setItem(STORAGE_PRICE_ALERTS_KEY, JSON.stringify(paState)); } catch (e) { console.warn("Could not save price alerts:", e); }
    }

    // Every watchlist item with a target and a price, and whether the price is at or below the target.
    function paItems(all) {
      return labState.watchlists.flatMap(w => w.items.filter(x => x.target > 0).map(x => {
        const a = labFind(all, x), px = a ? getHoldingUnitPrice(a) : null;
        return { key: w.id + ":" + x.uid, list: w, x, a, px, hit: px > 0 && px <= x.target };
      }));
    }

    // Compares prices with targets and updates the banner and tab badge.
    // quiet: the user just changed a target, so a target that is already met is not news
    // (the Watchlists table shows it); new price data (startup, Refresh) is not quiet.
    function paCheck(quiet) {
      if (!paLoaded) paLoad();
      const all = getUnifiedAssets(), items = paItems(all), keep = {}, fresh = [];
      items.forEach(i => {
        const old = paState.fired[i.key];
        if (i.hit) {
          // A changed target counts as a new alert, the same target keeps its first date.
          if (old && old.target === i.x.target) keep[i.key] = old;
          else { keep[i.key] = { on: labToday(), px: i.px, target: i.x.target, seen: Boolean(quiet) }; if (!quiet) fresh.push(i); }
        } else if (old && !(i.px > 0) && old.target === i.x.target) keep[i.key] = old; // no price right now: wait
      });
      const changed = JSON.stringify(keep) !== JSON.stringify(paState.fired);
      paState.fired = keep;
      if (changed) paSave();
      if (fresh.length && paCheck.ran) showToast(fresh.length === 1 ? "Price alert: " + fresh[0].x.name + " is at or below your target." : fresh.length + " new price alerts.");
      paCheck.ran = true;
      paRender(items);
    }

    function paRender(items) {
      const hits = items.filter(i => i.hit && paState.fired[i.key]);
      const news = hits.filter(i => !paState.fired[i.key].seen);
      const btn = document.querySelector('.main-tab-btn[data-tab="lab"]');
      if (btn) {
        let b = btn.querySelector(".pa-badge");
        if (!b && hits.length) { b = document.createElement("span"); b.className = "pa-badge ml-1.5 rounded-full px-1.5 py-0.5 font-mono text-xs font-bold"; btn.appendChild(b); }
        if (b) {
          b.classList.toggle("hidden", !hits.length);
          b.classList.toggle("bg-emerald-400", news.length > 0); b.classList.toggle("text-slate-950", news.length > 0);
          b.classList.toggle("bg-slate-700", !news.length); b.classList.toggle("text-slate-200", !news.length);
          b.textContent = hits.length;
          b.title = hits.length + (hits.length === 1 ? " watched security is" : " watched securities are") + " at or below your target price" + (news.length ? ", " + news.length + " new" : "");
        }
      }
      const box = document.getElementById("paBanner");
      if (!box) return;
      box.classList.toggle("hidden", !news.length);
      if (!news.length) { box.innerHTML = ""; return; }
      const cur = i => " " + dhEsc(getHoldingCurrency(i.a));
      box.innerHTML = '<div class="flex flex-wrap items-start justify-between gap-3"><div class="min-w-0"><h2 class="text-sm font-bold text-white"><span aria-hidden="true">🔔 </span>' +
        (news.length === 1 ? "Price alert" : news.length + " price alerts") + '</h2><ul class="mt-1.5 space-y-1 text-xs text-slate-200">' +
        news.map(i => '<li><button type="button" onclick="switchTab(\'overview\'); ovOpen(' + i.a.uid + ')" class="font-semibold text-white hover:underline">' + dhEsc(i.x.name) + '</button> is at <span class="font-mono">' + formatNum(i.px, 2) + cur(i) +
          '</span>, at or below your target <span class="font-mono">' + formatNum(i.x.target, 2) + '</span> <span class="text-slate-400">(' + dhEsc(i.list.name) + ", since " + paState.fired[i.key].on + ')</span></li>').join("") +
        '</ul><p class="mt-2 text-xs text-slate-400">The price reached the level you chose. That is a reason to take a fresh look, not a buy signal: check why it fell before you decide. This is a tool, not financial advice.</p></div>' +
        '<div class="flex shrink-0 gap-2"><button type="button" onclick="switchTab(\'lab\')" class="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800">Open watchlists</button>' +
        '<button type="button" onclick="paDismiss()" class="rounded-lg bg-emerald-400 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-300">Got it</button></div></div>';
    }

    // Hides the banner. The alerts stay in Needs attention and the tab badge while the price is at or below the target.
    window.paDismiss = () => {
      Object.values(paState.fired).forEach(x => { x.seen = true; });
      paSave();
      paRender(paItems(getUnifiedAssets()));
    };
