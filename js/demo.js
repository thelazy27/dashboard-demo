    // =========================================================================
    // DEMO MODE: lets people try the dashboard with made-up holdings, for example
    // on a GitHub Pages site. It is on when the page runs on *.github.io or the
    // address ends with ?demo (open dashboard.html?demo to try it at home).
    // ?demo=0 switches it off.
    //
    // In demo mode everything the dashboard saves goes under keys that start
    // with "demo_" instead of "dashboard_", so a demo never reads or changes
    // your real holdings, watchlists or history in the same browser.
    // The sample portfolio below is invented and is not a recommendation.
    // Loaded after the data files and before state.js.
    // =========================================================================
    const DEMO_MODE = (() => {
      const q = new URLSearchParams(location.search);
      if (q.has("demo")) return q.get("demo") !== "0";
      return /\.github\.io$/i.test(location.hostname);
    })();
    const DEMO_VERSION = 4; // raise this when the sample data below changes, so old demo copies are replaced

    if (DEMO_MODE) {
      // The demo already has holdings, so the first-run setup wizard stays closed.
      window.DASHBOARD_SETTINGS = Object.assign({}, window.DASHBOARD_SETTINGS, { setupWizard: false });
      // Send every dashboard_* key to its demo_* twin. Other keys are left alone.
      const demoKey = k => (typeof k === "string" && k.indexOf("dashboard_") === 0 ? "demo_" + k.slice(10) : k);
      const sp = Storage.prototype, get = sp.getItem, set = sp.setItem, del = sp.removeItem;
      sp.getItem = function (k) { return get.call(this, demoKey(k)); };
      sp.setItem = function (k, v) { return set.call(this, demoKey(k), v); };
      sp.removeItem = function (k) { return del.call(this, demoKey(k)); };
      // Throws away what was changed in the demo and starts it over with the sample data. Only demo_* keys.
      window.demoReset = () => {
        if (!confirm("Start the demo over with the original made-up data? What you changed in the demo is removed. Your own data is not touched.")) return;
        Object.keys(localStorage).filter(k => k.indexOf("demo_") === 0).forEach(k => del.call(localStorage, k));
        location.reload();
      };
      try { if (Number(localStorage.getItem("dashboard_demo_seeded")) !== DEMO_VERSION) demoSeed(); }
      catch (e) { console.warn("Could not set up the demo data:", e); }
    }

    // Writes the sample portfolio, watchlist, history, dividends, savings plan, goal and emergency fund.
    function demoSeed() {
      const d = window.DASHBOARD_DATA;
      const rows = d && Array.isArray(d.stocks) ? [d.stocks, d.funds, d.etfs] : [STOCKS_DATA, FUNDS_DATA, ETFS_DATA];
      const find = (list, name) => list.find(r => r && r.name === name) || null;
      const fx = ((d || {}).meta || {}).fx || {}, usd = Number(fx.USDSEK) || 10.5, eur = Number(fx.EURSEK) || 11.4;
      const unit = (r, isFund) => { const p = Number(isFund ? r.nav : r.price); return p > 0 ? p * (r.currency === "USD" ? usd : r.currency === "EUR" ? eur : 1) : 0; };
      const today = new Date(), iso = t => new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
      const ago = months => iso(new Date(today.getFullYear(), today.getMonth() - months, Math.min(today.getDate(), 28)));

      // [list, name, units, paid per unit as a share of today's price, months since first bought]
      const sample = [
        [1, "Länsförsäkringar Global Index", 160, 0.78, 30],
        [1, "Avanza Global", 120, 0.85, 18],
        [0, "Investor B", 60, 0.82, 26],
        [0, "Volvo B", 40, 0.95, 14],
        [0, "Nordea", 90, 0.9, 10],
        [0, "Assa Abloy B", 15, 1.04, 6],
        [2, "XACT Sverige (UCITS ETF)", 12, 0.88, 22],
        [2, "Vanguard FTSE All-World UCITS ETF", 25, 0.8, 28]
      ];
      const items = [], held = [];
      let value = 0;
      sample.forEach(([li, name, qty, paid, months]) => {
        const r = find(rows[li], name);
        if (!r) return;
        const cost = Math.round((li === 1 ? Number(r.nav) : Number(r.price)) * paid * 100) / 100;
        const item = { uid: Number(r.id), qty, bought: ago(months) };
        if (cost > 0) { item.cost = cost; if (li !== 1 && r.currency && r.currency !== "SEK") item.costCur = r.currency; }
        items.push(item);
        held.push([Number(r.id), qty]);
        value += unit(r, li === 1) * qty;
      });

      // A watchlist with target prices a little under today's price, so the price alerts have something to show.
      const watch = [[0, "SAAB B", 0.92, "Wait for a dip after the report"], [0, "Atlas Copco B", 0.95, ""], [1, "Spiltan Aktiefond Investmentbolag", 0, "Compare fee with Investor"], [2, "XACT Nordic High Dividend Low Volatility (UCITS ETF)", 0.97, "Dividend idea"]]
        .map(([li, name, t, note]) => {
          const r = find(rows[li], name), px = r ? Number(li === 1 ? r.nav : r.price) : 0;
          return r ? { uid: Number(r.id), name: r.name, added: ago(2), price: px || null, target: t && px ? Math.round(px * t * 10) / 10 : null, note } : null;
        }).filter(Boolean);

      // A made-up year of portfolio values (one per month, growing with some ups and downs).
      const history = [];
      if (value > 0) for (let m = 12; m >= 1; m--) {
        const v = value * (0.8 + 0.2 * (12 - m) / 12 + 0.03 * Math.sin(m * 1.7));
        history.push({ d: ago(m), v: Math.round(v), flow: 0, miss: 0, h: held });
      }

      // Made-up dividends of the last two years, so Dividends > Received has something to show.
      // [name, months paid (0 = January), amount in SEK last year]
      const divs = [["Investor B", [1, 4, 7, 10], 70], ["Volvo B", [3], 680], ["Nordea", [2], 800], ["XACT Sverige (UCITS ETF)", [5], 140], ["Vanguard FTSE All-World UCITS ETF", [2, 5, 8, 11], 135]];
      const trades = [], idOf = name => { const r = rows.flat().find(x => x && x.name === name); return r ? Number(r.id) : null; };
      [today.getFullYear() - 1, today.getFullYear()].forEach((y, yi) => divs.forEach(([name, months, amt]) => {
        const uid = idOf(name);
        if (uid !== null && held.some(h => h[0] === uid)) months.forEach(m => {
          const d = iso(new Date(y, m, 15));
          if (d < iso(today)) trades.push({ id: trades.length + 1, uid, t: "div", d, amt: Math.round(amt * (1 + 0.08 * yi)) });
        });
      }));

      const put = (k, v) => localStorage.setItem(k, JSON.stringify(v));
      put("dashboard_trades_v1", { nextId: trades.length + 1, items: trades, start: {} });
      put("dashboard_current_holdings_v1", { items, usdSek: usd, eurSek: eur, fxManual: { usdSek: false, eurSek: false } });
      put("dashboard_lab_v1", { v: 1, nextId: 3, wl: 1, sim: null, watchlists: [{ id: 1, name: "Ideas", items: watch }], sims: [] });
      put("dashboard_history_v1", history);
      put("dashboard_buy_next_v1", { monthly: 3000 });
      // The same target share for each holding, so the rebalancing helper and the monthly autopilot have a mix to steer toward.
      put("dashboard_rebalance_v1", { amount: 3000, targets: Object.fromEntries(held.map(h => [h[0], Math.round(1000 / held.length) / 10])) });
      put("dashboard_savings_plan_v1", { start: Math.round(value / 1000) * 1000, monthly: 3000, years: 15, goal: 1000000 });
      put("dashboard_goal_tracker_v1", { name: "1 million", amount: 1000000, year: today.getFullYear() + 12, source: "portfolio", start: value > 0 ? { d: ago(6), v: Math.round(value * 0.88), monthly: 3000 } : null });
      put("dashboard_buffer_v1", { expenses: 18000, cash: 30000, months: 3, toBuffer: 2000, updated: iso(today) });
      localStorage.setItem("dashboard_demo_seeded", String(DEMO_VERSION));
    }

    // The same page with demo mode on or off. On a GitHub Pages site the demo is on by default, so leaving it needs ?demo=0.
    function demoUrl(on) {
      const u = new URL(location.href);
      u.searchParams.delete("demo");
      if (on) u.searchParams.set("demo", "1");
      else if (/\.github\.io$/i.test(location.hostname)) u.searchParams.set("demo", "0");
      return u.toString();
    }
    // "Try with demo data": opens the same page in demo mode. Nothing of your own is changed, so no warning is needed.
    window.demoStart = () => { location.href = demoUrl(true); };
    // "Leave the demo": back to your own data, which the demo never read or changed. The demo data stays for next time.
    window.demoLeave = () => { location.href = demoUrl(false); };

    // Parts of the page marked data-demo-only show only in demo mode, data-demo-hide only outside it.
    function demoMarkPage() {
      document.querySelectorAll("[data-demo-only]").forEach(el => el.classList.toggle("hidden", !DEMO_MODE));
      document.querySelectorAll("[data-demo-hide]").forEach(el => el.classList.toggle("hidden", DEMO_MODE));
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", demoMarkPage); else demoMarkPage();

    // On a GitHub Pages site (name.github.io/repo/) the code lives at github.com/name/repo.
    function demoRepoUrl() {
      const user = (location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i) || [])[1], repo = location.pathname.split("/").filter(Boolean)[0];
      return user && repo && !/\.html?$/i.test(repo) ? "https://github.com/" + user + "/" + repo : "";
    }

    // The banner at the top of the page.
    function renderDemoBanner() {
      if (!DEMO_MODE || document.getElementById("demoBanner")) return;
      const bar = document.createElement("div");
      bar.id = "demoBanner";
      bar.className = "bg-amber-500/15 border-b border-amber-500/40 text-amber-100 text-sm px-4 py-2 flex flex-wrap items-center gap-x-4 gap-y-1";
      bar.innerHTML = '<span><strong class="text-amber-300">Demo.</strong> <span>The holdings, watchlist and history are made up. ' +
        "Prices are from the last saved update, not live. What you change is saved only in this browser, apart from your own data. This is a tool, not financial advice.</span></span>" +
        '<button type="button" onclick="demoReset()" class="underline hover:text-white" title="Start the demo over with the original made-up data">Reset demo</button>' +
        '<button type="button" onclick="demoLeave()" class="font-semibold underline hover:text-white" title="Back to your own holdings, which the demo did not touch">Leave the demo, use my own data</button>' +
        (demoRepoUrl() ? '<a href="' + demoRepoUrl() + '#readme" class="underline hover:text-white" target="_blank" rel="noopener">Get your own copy</a>' : "");
      document.body.prepend(bar);
    }
    if (DEMO_MODE) {
      if (document.body) renderDemoBanner(); else document.addEventListener("DOMContentLoaded", renderDemoBanner);
    }
