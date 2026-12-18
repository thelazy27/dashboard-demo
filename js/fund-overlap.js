    // =========================================================================
    // FUND OVERLAP CHECK (My Portfolio): do your funds and ETFs own the same companies?
    // Uses each fund's ten biggest holdings ("top", fetched weekly by the updater) where they exist,
    // and otherwise an estimate from the fund's region. Uses portfolio-health.js helpers, so it loads after it.
    // =========================================================================
    const FO_LEVELS = { high: 3, medium: 2, low: 1 };
    const FO_LABEL = { high: "High", medium: "Medium", low: "Low" };
    const FO_CLASS = { high: "bg-rose-500/15 text-rose-300", medium: "bg-amber-500/15 text-amber-300", low: "bg-emerald-500/15 text-emerald-300" };
    // Regions a global fund normally holds a big part of. Sweden, the Nordics and emerging markets are small parts of the world.
    const FO_IN_GLOBAL_BIG = ["USA", "Europe"];

    // "Apple Inc", "AB Volvo Class B" and "Volvo B" become "apple" and "volvo", so the same company matches.
    function foKey(name) {
      const drop = new Set(["inc", "corp", "corporation", "co", "company", "ab", "publ", "plc", "ltd", "limited", "sa", "nv", "ag", "se", "asa", "oyj", "as",
        "class", "ser", "series", "a", "b", "c", "r", "the", "reg", "shs", "ord", "adr"]);
      return String(name).toLowerCase().replace(/[.,()/'&-]/g, " ").split(/\s+/).filter(w => w && !drop.has(w)).join(" ");
    }

    // The fund's top holdings as { key: percent }, or null when there is no list.
    function foTop(a) {
      const t = a.raw && Array.isArray(a.raw.top) ? a.raw.top : null;
      if (!t || !t.length) return null;
      const m = {};
      t.forEach(x => { if (Array.isArray(x) && x[1] && Number(x[2]) > 0) { const k = foKey(x[1]); if (k) m[k] = (m[k] || 0) + Number(x[2]); } });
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
        const e = byUid.get(r.asset.uid) || { asset: r.asset, value: 0, top: foTop(r.asset) };
        e.value += r.valueSek; byUid.set(r.asset.uid, e);
      });
      const funds = [...byUid.values()].sort((x, y) => y.value - x.value);
      if (funds.length < 2 && !funds.some(f => f.top)) {
        box.innerHTML = '<p class="text-xs text-slate-400">You have ' + (funds.length ? "one fund or ETF" : "no funds or ETFs") + ', so there is nothing to compare. The check starts when you own two or more.</p>';
        return;
      }

      // 1. Each pair of funds.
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

      // 2. Biggest companies through everything you own: funds' top holdings plus stocks you own directly.
      const exp = new Map();
      const addExp = (key, name, value, via) => {
        const e = exp.get(key) || { name, value: 0, via: [] };
        e.value += value; if (!e.via.includes(via)) e.via.push(via);
        if (name.length < e.name.length) e.name = name;
        exp.set(key, e);
      };
      items.filter(r => r.asset.assetType === "Stock").forEach(r => addExp(foKey(r.asset.name) || r.asset.name, r.asset.name, r.valueSek, "owned directly"));
      funds.forEach(f => {
        const t = f.asset.raw.top;
        if (f.top) t.forEach(x => { if (Array.isArray(x) && x[1] && Number(x[2]) > 0) addExp(foKey(x[1]) || x[1], String(x[1]), f.value * Number(x[2]) / 100, f.asset.name); });
      });
      const multi = [...exp.values()].filter(e => e.via.length > 1).sort((x, y) => y.value - x.value).slice(0, 10);
      const withList = funds.filter(f => f.top).length;

      const expRows = multi.map(e => '<tr class="border-t border-slate-800 align-top">' +
        '<td class="px-2 py-1.5 font-semibold text-white">' + esc(e.name) + '</td>' +
        '<td class="whitespace-nowrap px-2 py-1.5 text-right font-mono text-white">' + formatInt(e.value) + ' ' + HOME_CUR + '</td>' +
        '<td class="px-2 py-1.5 text-right font-mono text-slate-300">' + formatNum(total > 0 ? e.value / total * 100 : 0, 1) + '%</td>' +
        '<td class="px-2 py-1.5 text-slate-400">' + e.via.map(esc).join(", ") + '</td></tr>').join("");

      const head = cols => '<thead><tr class="text-xs text-slate-500">' + cols.map(c => '<th class="px-2 py-1.5' + (c[1] ? " text-right" : "") + '">' + c[0] + '</th>').join("") + '</tr></thead>';
      const highCount = pairs.filter(p => p.level === "high").length;
      box.innerHTML =
        '<p class="text-xs text-slate-300">' + (highCount
          ? '<span class="font-semibold text-amber-300">' + highCount + (highCount === 1 ? ' pair' : ' pairs') + ' of your funds overlap a lot.</span> Owning both is not wrong, but you are less spread out than the number of funds suggests, and you may pay two fees for much the same thing.'
          : 'None of your funds seem to overlap a lot.') + '</p>' +
        (pairs.length ? '<div class="table-scroll mt-2"><table class="w-full min-w-[720px] border-collapse text-left text-xs">' +
          head([["Funds and ETFs"], ["Overlap"], ["Same companies in top 10", 1], ["Why"]]) + '<tbody>' + pairRows + '</tbody></table></div>' : '') +
        '<div class="mt-3 text-xs font-semibold text-cyan-300">Companies you own through more than one holding</div>' +
        (multi.length ? '<div class="table-scroll mt-1"><table class="w-full min-w-[640px] border-collapse text-left text-xs">' +
          head([["Company"], ["Your money in it", 1], ["Of portfolio", 1], ["Through"]]) + '<tbody>' + expRows + '</tbody></table></div>'
          : '<p class="mt-1 text-xs text-slate-400">' + (withList ? 'No company shows up in more than one of your holdings.' : 'No holdings lists yet.') + '</p>') +
        '<p class="mt-2 text-xs text-slate-400">How it works: "Same companies in top 10" adds up, for each company in both funds\' ten biggest holdings, the smaller of its two shares. ' +
        'Only the top 10 are known, so the real overlap is usually higher. "Overlap" also uses the region in the names, because two world index funds own almost the same companies even when their lists differ a little. ' +
        withList + ' of your ' + funds.length + ' funds and ETFs have a holdings list. The updater fetches them from Yahoo once a week; funds Yahoo has no list for are estimated from their region. A check, not investment advice.</p>';
    }
