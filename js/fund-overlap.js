    // =========================================================================
    // FUND OVERLAP CHECK (My Portfolio): do your funds and ETFs own the same companies?
    // Uses each fund's ten biggest holdings ("top", fetched weekly by the updater) where they exist,
    // and otherwise an estimate from the fund's region. Uses portfolio-health.js helpers, so it loads after it.
    // A broad index-like fund without a list gets the companies in the top ten of the index its region most likely follows
    // (FO_INDEX_TOP), so "Companies you own more than once" can name companies for it too, marked as estimated.
    // =========================================================================
    const FO_LEVELS = { high: 3, medium: 2, low: 1 };
    const FO_LABEL = { high: "High", medium: "Medium", low: "Low" };
    const FO_CLASS = { high: "bg-rose-500/15 text-rose-300", medium: "bg-amber-500/15 text-amber-300", low: "bg-emerald-500/15 text-emerald-300" };
    // Regions a global fund normally holds a big part of. Sweden, the Nordics and emerging markets are small parts of the world.
    const FO_IN_GLOBAL_BIG = ["USA", "Europe"];

    // The companies in the top ten of the index a broad fund of each region most likely follows, in percent of it.
    // These are partial lists, often fewer than ten rows: share classes of one company are added together
    // (Alphabet A and C, Atlas Copco A and B), and only MSCI's published top ten is used, so nothing below it is added.
    // From MSCI's factsheets of 30 November 2026 (msci.com). Global is MSCI ACWI; USA is the US part of ACWI
    // (each weight divided by the US share, 64.66%; TSMC is not American, so it is left out); Sweden is MSCI Sweden without Spotify, which Stockholm
    // funds rarely own as it is listed in New York (the rest scaled up to make up for it). Update now and then.
    const FO_INDEX_TOP = {
      asOf: "30 Nov 2026",
      Global: { index: "MSCI ACWI", top: [["Apple", 5.32], ["NVIDIA", 3.59], ["Microsoft", 3.52], ["Amazon", 2.56], ["Alphabet", 3.17],
        ["Taiwan Semiconductor (TSMC)", 1.74], ["Broadcom", 1.50], ["Meta Platforms", 1.42], ["Tesla", 1.21]] },
      USA: { index: "the US part of MSCI ACWI", top: [["Apple", 8.23], ["NVIDIA", 5.55], ["Microsoft", 5.44], ["Amazon", 3.96], ["Alphabet", 4.90],
        ["Broadcom", 2.32], ["Meta Platforms", 2.20], ["Tesla", 1.87]] },
      Europe: { index: "MSCI Europe", top: [["ASML", 3.88], ["Roche", 2.53], ["HSBC", 2.12], ["Shell", 2.09], ["Novartis", 2.05],
        ["AstraZeneca", 2.05], ["Nestlé", 1.99], ["SAP", 1.59], ["Siemens", 1.50], ["Allianz", 1.45]] },
      Sweden: { index: "MSCI Sweden without Spotify", top: [["Investor B", 10.98], ["Atlas Copco", 10.93], ["Volvo B", 7.69], ["Assa Abloy B", 5.82],
        ["Sandvik", 5.26], ["Swedbank A", 5.09], ["SEB A", 4.55], ["Ericsson B", 4.25]] }
    };
    // Bond, money market, mixed and small-company funds do not hold the big index companies.
    const FO_NOT_INDEX = /bond|obligation|ränt|penningmarknad|money market|mixed|blandfond|small ?cap|småbolag|micro ?cap|\bhigh yield/i;

    // The fund's list as [[symbol, name, percent]], marked est: true when it is the estimate from its region.
    function foList(a) {
      const t = a.raw && Array.isArray(a.raw.top) ? a.raw.top.filter(x => Array.isArray(x) && x[1] && Number(x[2]) > 0) : [];
      if (t.length) return { list: t, est: false };
      const idx = FO_INDEX_TOP[phCountry(a).key];
      if (!idx || !phIsBroad(a) || FO_NOT_INDEX.test(a.name + " " + (a.category || ""))) return null;
      return { list: idx.top.map(x => ["", x[0], x[1]]), est: true, index: idx.index };
    }

    // "Apple Inc", "AB Volvo Class B" and "Volvo B" become "apple" and "volvo", so the same company matches.
    function foKey(name) {
      const drop = new Set(["inc", "corp", "corporation", "co", "company", "ab", "publ", "plc", "ltd", "limited", "sa", "nv", "ag", "se", "asa", "oyj", "as",
        "class", "ser", "series", "a", "b", "c", "r", "the", "reg", "shs", "ord", "adr"]);
      return String(name).toLowerCase().replace(/[.,()/'&-]/g, " ").split(/\s+/).filter(w => w && !drop.has(w)).join(" ");
    }

    // The fund's own top holdings as { key: percent }, or null when it has no list (estimates are left out).
    function foTop(a) {
      const l = foList(a);
      if (!l || l.est) return null;
      const m = {};
      l.list.forEach(x => { const k = foKey(x[1]); if (k) m[k] = (m[k] || 0) + Number(x[2]); });
      return Object.keys(m).length ? m : null;
    }

    // Overlap level guessed from the regions in the names.
    function foEstimate(a, b) {
      if (!phIsBroad(a) || !phIsBroad(b)) return { level: "low", why: "At least one of them follows one industry or works differently, so they rarely hold the same companies." };
      const ra = phCountry(a).key, rb = phCountry(b).key;
      if (ra === "Region not known" || rb === "Region not known") return { level: null, why: "The region of one of them is not known." };
      if (ra === rb) return { level: "high", why: "Both invest broadly in " + (ra === "Global" ? "the whole world" : ra) + ", so they mostly own the same big companies." };
      const other = ra === "Global" ? rb : (rb === "Global" ? ra : null);
      if (other && FO_IN_GLOBAL_BIG.includes(other)) return { level: "medium", why: "A global fund already has a large part in " + other + ", so the " + other + " fund repeats much of it." };
      if (other) return { level: "low", why: other + " is only a small part of a global fund." };
      return { level: "low", why: "They invest in different regions (" + ra + " and " + rb + ")." };
    }

    function foPairs(funds) {
      const out = [];
      for (let i = 0; i < funds.length; i++) for (let j = i + 1; j < funds.length; j++) {
        const a = funds[i], b = funds[j], ta = a.top, tb = b.top, est = foEstimate(a.asset, b.asset);
        let shared = null, common = [];
        if (ta && tb) {
          shared = 0;
          Object.keys(ta).forEach(k => { if (tb[k]) { shared += Math.min(ta[k], tb[k]); common.push(k); } });
        }
        const fromNumber = shared === null ? null : (shared >= 40 ? "high" : (shared >= 15 ? "medium" : "low"));
        const level = [est.level, fromNumber].filter(Boolean).sort((x, y) => FO_LEVELS[y] - FO_LEVELS[x])[0] || null;
        out.push({ a, b, shared, common, level, why: est.why, value: Math.min(a.value, b.value) });
      }
      return out.sort((x, y) => (FO_LEVELS[y.level] || 0) - (FO_LEVELS[x.level] || 0) || y.value - x.value);
    }

    function renderFundOverlap(rows) {
      const box = document.getElementById("foBody");
      if (!box) return;
      const esc = typeof dhEsc === "function" ? dhEsc : String;
      const items = (rows || []).filter(r => r.valueSek > 0);
      const total = items.reduce((s, r) => s + r.valueSek, 0);

      // One entry per fund or ETF (the same one can be on more than one account).
      const byUid = new Map();
      items.filter(r => r.asset.assetType !== "Stock").forEach(r => {
        const l = foList(r.asset);
        const e = byUid.get(r.asset.uid) || { asset: r.asset, value: 0, top: foTop(r.asset), est: !!(l && l.est), list: l };
        e.value += r.valueSek; byUid.set(r.asset.uid, e);
      });
      const funds = [...byUid.values()].sort((x, y) => y.value - x.value);
      if (funds.length < 2 && !funds.some(f => f.list) && !items.some(r => r.asset.assetType === "Stock")) {
        box.innerHTML = '<p class="text-xs text-slate-400">You have ' + (funds.length ? "one fund or ETF" : "no funds or ETFs") + ', so there is nothing to compare. The check starts when you own two or more.</p>';
        return;
      }

      // Each pair of funds.
      const pairs = foPairs(funds), fee = f => Number(f.asset.raw.fee);
      const pairRows = pairs.map(p => {
        const lvl = p.level ? '<span class="rounded-md px-1.5 py-0.5 text-xs font-semibold ' + FO_CLASS[p.level] + '">' + FO_LABEL[p.level] + '</span>' : '<span class="text-slate-500">Not known</span>';
        const shared = p.shared === null ? '<span class="text-slate-500">No holdings list</span>' : '<span class="font-mono text-white">' + formatNum(p.shared, 1) + '%</span>';
        let tip = esc(p.why);
        if (p.level === "high" && isFinite(fee(p.a)) && isFinite(fee(p.b)) && fee(p.a) !== fee(p.b)) {
          const cheap = fee(p.a) < fee(p.b) ? p.a : p.b;
          tip += ' You pay two fees for much the same thing; ' + esc(cheap.asset.name) + ' is the cheaper one (' + formatNum(fee(cheap), 2) + '% a year).';
        }
        return '<tr class="border-t border-slate-800 align-top">' +
          '<td class="px-2 py-1.5"><div class="text-white">' + esc(p.a.asset.name) + '</div><div class="text-white">' + esc(p.b.asset.name) + '</div></td>' +
          '<td class="px-2 py-1.5">' + lvl + '</td><td class="px-2 py-1.5 text-right">' + shared + '</td>' +
          '<td class="px-2 py-1.5 text-slate-300">' + tip + '</td></tr>';
      }).join("");

      // Biggest companies through everything you own: funds' top holdings plus stocks you own directly.
      const exp = new Map();
      // Each company: the money in it through each holding (a stock owned directly, or a fund's share of it).
      const addExp = (key, name, value, via, est) => {
        const e = exp.get(key) || { name, value: 0, via: [], est: false };
        const v = e.via.find(x => x.name === via);
        if (v) v.value += value; else e.via.push({ name: via, value, est: !!est });
        e.value += value; e.est = e.est || !!est;
        if (name.length < e.name.length) e.name = name;
        exp.set(key, e);
      };
      items.filter(r => r.asset.assetType === "Stock").forEach(r => addExp(foKey(r.asset.name) || r.asset.name, r.asset.name, r.valueSek, "owned directly"));
      funds.forEach(f => {
        if (f.list) f.list.list.forEach(x => addExp(foKey(x[1]) || x[1], String(x[1]), f.value * Number(x[2]) / 100, f.asset.name, f.list.est));
      });
      const multiAll = [...exp.values()].filter(e => e.via.length > 1).sort((x, y) => y.value - x.value);
      const multi = multiAll.slice(0, 15);
      const withList = funds.filter(f => f.list && !f.list.est).length, estimated = funds.filter(f => f.est);

      const expRows = multi.map(e => '<tr class="border-t border-slate-800 align-top">' +
        '<td class="px-2 py-1.5 font-semibold text-white">' + esc(e.name) + '</td>' +
        '<td class="px-2 py-1.5 text-right font-mono text-white">' + e.via.length + '</td>' +
        '<td class="whitespace-nowrap px-2 py-1.5 text-right font-mono text-white">' + (e.est ? "≈ " : "") + formatInt(e.value) + ' ' + HOME_CUR + '</td>' +
        '<td class="px-2 py-1.5 text-right font-mono text-slate-300">' + formatNum(total > 0 ? e.value / total * 100 : 0, 1) + '%</td>' +
        '<td class="px-2 py-1.5 text-slate-400">' + e.via.sort((x, y) => y.value - x.value).map(v => esc(v.name) + ' <span class="font-mono text-slate-300">' + formatInt(v.value) + '</span>' + (v.est ? ' <span class="text-amber-200">(estimate)</span>' : "")).join("<br>") + '</td></tr>').join("");
      const top = multiAll[0];
      const expIntro = multiAll.length
        ? '<p class="mt-1 text-xs text-slate-300"><span class="font-semibold text-white">' + multiAll.length + (multiAll.length === 1 ? ' company shows' : ' companies show') + ' up in two or more of your holdings.</span> The biggest is ' + esc(top.name) +
          ': about ' + formatInt(top.value) + ' ' + HOME_CUR + ' through ' + top.via.length + ' holdings, ' + formatNum(total > 0 ? top.value / total * 100 : 0, 1) + '% of your portfolio. ' +
          'Owning a company through several funds is normal for index funds; it matters when one company ends up a larger part of your money than you meant.' + (multiAll.length > multi.length ? ' The 15 biggest are shown.' : '') + '</p>'
        : '';

      const head = cols => '<thead><tr class="text-xs text-slate-500">' + cols.map(c => '<th class="px-2 py-1.5' + (c[1] ? " text-right" : "") + '">' + c[0] + '</th>').join("") + '</tr></thead>';
      const highCount = pairs.filter(p => p.level === "high").length;
      box.innerHTML =
        // 1. The companies first: what you own several times. 2. Then the pairs of funds.
        '<div class="text-xs font-semibold text-cyan-300">Companies you own through more than one holding</div>' + expIntro +
        (multi.length ? '<div class="table-scroll mt-1"><table class="w-full min-w-[720px] border-collapse text-left text-xs">' +
          head([["Company"], ["Holdings", 1], ["Your money in it", 1], ["Of portfolio", 1], ["Through (" + HOME_CUR + ")"]]) + '<tbody>' + expRows + '</tbody></table></div>'
          : '<p class="mt-1 text-xs text-slate-400">' + (withList || estimated.length ? 'No company shows up in more than one of your holdings.' : 'No holdings lists yet.') + '</p>') +
        (pairs.length ? '<div class="mt-4 text-xs font-semibold text-cyan-300">Funds that own the same companies</div>' +
          '<p class="mt-1 text-xs text-slate-300">' + (highCount
          ? '<span class="font-semibold text-amber-300">' + highCount + (highCount === 1 ? ' pair' : ' pairs') + ' of your funds overlap a lot.</span> Owning both is not wrong, but you are less spread out than the number of funds suggests, and you may pay two fees for much the same thing.'
          : 'None of your funds seem to overlap a lot.') + '</p>' +
          '<div class="table-scroll mt-2"><table class="w-full min-w-[720px] border-collapse text-left text-xs">' +
          head([["Funds and ETFs"], ["Overlap"], ["Same companies in top 10", 1], ["Why"]]) + '<tbody>' + pairRows + '</tbody></table></div>' : '') +
        '<p class="mt-2 text-xs text-slate-400">How it works: "Same companies in top 10" adds up, for each company in both funds\' ten biggest holdings, the smaller of its two shares. ' +
        'Only the top 10 are known, so the real overlap is usually higher. "Overlap" also uses the region in the names, because two world index funds own almost the same companies even when their lists differ a little. ' +
        withList + ' of your ' + funds.length + ' funds and ETFs have a holdings list. The updater fetches them from Yahoo once a week; funds Yahoo has no list for are estimated from their region.' +
        (estimated.length ? ' In the companies table, "(estimate)" and ≈ mean the fund has no list, so the dashboard uses the companies in the top ten of the index a broad fund of its region most likely follows, with share classes such as Alphabet A and C counted as one company (' +
          [...new Set(estimated.map(f => f.list.index))].map(esc).join(", ") + ', MSCI factsheets of ' + FO_INDEX_TOP.asOf + '). Your fund can hold them in other amounts.' : '') +
        ' A check, not investment advice.</p>';
    }
