// =========================================================================
    // WINNER FINDER: weighted ranking of all securities by your criteria
    // =========================================================================
    const wn = v => (v === null || v === undefined || isNaN(v)) ? null : Number(v);
    const WF_METRICS = [
      { k: "yield", label: "Dividend yield", unit: "%", dir: 1, types: ["Stock", "ETF"], get: a => wn(a.raw.divYield) },
      { k: "pe", label: "P/E (lower is better)", unit: "x", dir: -1, types: ["Stock"], get: a => { const v = wn(a.raw.pe); return v !== null && v > 0 ? v : null; } },
      { k: "roe", label: "Return on equity", unit: "%", dir: 1, types: ["Stock"], get: a => wn(a.raw.roe) },
      { k: "debt", label: "Net debt / EBITDA (lower)", unit: "x", dir: -1, types: ["Stock"], get: a => wn(a.raw.netDebtEbitda) },
      { k: "vol", label: "Volatility (lower)", unit: "%", dir: -1, types: ["Stock"], get: a => wn(a.raw.volatility) },
      { k: "y1", label: "1-year return (with dividends)", unit: "%", dir: 1, types: ["Stock", "Fund", "ETF"], get: a => wn(a.raw.y1T ?? a.raw.y1) },
      { k: "y3", label: "3-year return (with dividends)", unit: "%", dir: 1, types: ["Stock", "Fund", "ETF"], get: a => wn(a.raw.y3T ?? a.raw.y3) },
      { k: "y5", label: "5-year return (with dividends)", unit: "%", dir: 1, types: ["Stock", "Fund", "ETF"], get: a => wn(a.raw.y5T ?? a.raw.y5) },
      { k: "fee", label: "Fee (lower is better)", unit: "%", dir: -1, types: ["Fund", "ETF"], get: a => wn(a.raw.fee) },
      { k: "sharpe", label: "Sharpe ratio", unit: "", dir: 1, types: ["Fund"], get: a => wn(a.raw.sharpe) },
      { k: "rating", label: "Fund rating", unit: "", dir: 1, types: ["Fund"], get: a => wn(a.raw.rating) },
      { k: "payout", label: "Payout ratio (lower is safer)", unit: "%", dir: -1, types: ["Stock"], neutral: true, get: a => { const v = wn(a.raw.payoutRatio); return v === null ? null : (v < 0 ? 150 : Math.min(v, 150)); } },
      { k: "dg", label: "5-year dividend growth", unit: "%/yr", dir: 1, types: ["Stock"], neutral: true, get: a => wn(a.raw.divGrowth5y) },
      { k: "yrs", label: "Years of dividend increases", unit: " yrs", dir: 1, types: ["Stock"], neutral: true, get: a => wn(a.raw.divYearsUp) },
      { k: "dd", label: "Discount to 52-week high", unit: "%", dir: 1, types: ["Stock", "Fund", "ETF"], neutral: true, get: a => { const v = wn(a.raw.ddHigh); return v === null ? null : -v; } },
      { k: "v200", label: "Below 200-day average", unit: "%", dir: 1, types: ["Stock", "Fund", "ETF"], neutral: true, get: a => { const v = wn(a.raw.vs200); return v === null ? null : -v; } },
      { k: "season", label: "Months from usual seasonal low (lower)", unit: "", dir: -1, types: ["Stock", "Fund", "ETF"], neutral: true, get: a => wfSeasonDist(a) }
    ];
    function wfSeasonDist(a) {
      const r = a.raw, low = wn(r.lowMonth);
      if (low === null || wn(r.lowRate) === null || r.lowRate < 70 || (r.seasonYears || 0) < 7) return null;
      const d = Math.abs(new Date().getMonth() + 1 - low);
      return Math.min(d, 12 - d);
    }
    const WF_PRESETS = {
      mix: { name: "Growth + dividend mix", w: { yield: 5, roe: 5, y3: 4, y5: 5, pe: 3, debt: 3, vol: 1, fee: 3, sharpe: 3, dd: 3, v200: 2, season: 2, dg: 3, payout: 2, yrs: 1 }, f: { minYield: "1.5", maxPe: "30", maxDebt: "4" } },
      balanced: { name: "Balanced", w: { yield: 4, pe: 4, roe: 5, debt: 4, y3: 4, y5: 4, fee: 5, sharpe: 4 }, f: {} },
      income: { name: "Dividend compounder", w: { yield: 8, roe: 4, debt: 5, pe: 3, y5: 3, fee: 5, vol: 2, dg: 4, payout: 3, yrs: 2 }, f: { minYield: "2.5", maxPe: "30", maxDebt: "4" } },
      quality: { name: "Quality growth", w: { roe: 8, y3: 6, y5: 5, pe: 3, debt: 4, sharpe: 5 }, f: { minRoe: "12" } },
      value: { name: "Value", w: { pe: 9, debt: 5, yield: 4, roe: 3 }, f: { maxPe: "18" } },
      core: { name: "Low-cost core", w: { fee: 10, sharpe: 6, y5: 5, y3: 3, vol: 2 }, f: { maxFee: "0.4" } }
    };
    const WF_FILTERS = [["minYield", "Min yield %"], ["maxPe", "Max P/E"], ["minRoe", "Min ROE %"], ["maxDebt", "Max debt/EBITDA"], ["maxFee", "Max fee %"]];
    const wfState = { preset: "mix", weights: {}, filters: {}, types: { Stock: true, Fund: true, ETF: true }, hideOwned: false, built: false };

    function wfPass(a, f) {
      const r = a.raw, t = a.assetType;
      const has = k => f[k] !== undefined && f[k] !== "";
      if (has("minYield") && t !== "Fund") { const v = wn(r.divYield); if (v === null || v < +f.minYield) return false; }
      if (has("maxPe") && t === "Stock") { const v = wn(r.pe); if (v === null || v <= 0 || v > +f.maxPe) return false; }
      if (has("minRoe") && t === "Stock") { const v = wn(r.roe); if (v === null || v < +f.minRoe) return false; }
      if (has("maxDebt") && t === "Stock" && r.sector !== "Banks & Financials") { const v = wn(r.netDebtEbitda); if (v === null || v > +f.maxDebt) return false; }
      if (has("maxFee") && t !== "Stock") { const v = wn(r.fee); if (v === null || v > +f.maxFee) return false; }
      return true;
    }

    const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    function wfTimingHtml(a) {
      const x = a.raw, cur = new Date().getMonth() + 1;
      const chip = (t, c) => '<span class="mr-1 mb-1 inline-block rounded-md px-1.5 py-0.5 text-[10px] ' + c + '">' + t + '</span>';
      const good = "bg-emerald-500/15 text-emerald-300", plain = "bg-slate-800 text-slate-300";
      let out = "";
      if (wn(x.ddHigh) !== null) out += chip(formatNum(Math.abs(x.ddHigh), 0) + "% below 52w high", x.ddHigh <= -10 ? good : plain);
      if (wn(x.vs200) !== null) out += chip((x.vs200 < 0 ? "Below" : "Above") + " 200d avg " + formatNum(Math.abs(x.vs200), 0) + "%", x.vs200 < 0 ? good : plain);
      const idx = Array.isArray(x.seasonIdx) ? x.seasonIdx : null;
      if (idx && wn(x.lowMonth) !== null && (x.seasonYears || 0) >= 7) {
        const hits = Math.round(x.lowRate * x.seasonYears / 100), strong = x.lowRate >= 70;
        const mx = Math.max(1, ...idx.map(v => Math.abs(v || 0)));
        const bars = idx.map((v, i) => {
          const hgt = Math.round(Math.abs(v || 0) / mx * 11), up = (v || 0) >= 0, m = i + 1;
          return '<rect x="' + (i * 6) + '" y="' + (up ? 12 - hgt : 12) + '" width="5" height="' + Math.max(1, hgt) + '" fill="' + (m === x.lowMonth ? "#34d399" : "#64748b") + '"' + (m === cur ? ' stroke="#fff" stroke-width="1"' : "") + '><title>' + MONTHS[i] + ": " + (v === null ? "n/a" : v + "%") + '</title></rect>';
        }).join("");
        out += '<div class="mt-1 flex items-center gap-2"><svg width="72" height="24" viewBox="0 0 72 24" aria-label="Seasonal pattern">' + bars + '</svg><span class="text-[10px] ' + (strong ? "text-emerald-300" : "text-slate-500") + '">' + (strong ? "Usually cheapest in " + MONTHS[x.lowMonth - 1] + " (" + hits + " of " + x.seasonYears + " yrs)" : "No reliable seasonal pattern") + '</span></div>';
      }
      return out || '<span class="text-slate-600">Run the updater for timing data</span>';
    }

    const wfOpen = new Set(), wfRange = {};
    function wfMed(all, t, get) {
      const v = all.filter(a => a.assetType === t).map(get).filter(x => x !== null && x !== undefined && !isNaN(x)).sort((p, q) => p - q);
      return v.length ? v[Math.floor(v.length / 2)] : null;
    }

    function wfProsCons(a, all, owned) {
      const r = a.raw, t = a.assetType, P = [], C = [];
      const pro = (h, x) => P.push([h, x]), con = (h, x) => C.push([h, x]);
      const f = (v, d = 1) => formatNum(v, d);
      const med = fn => wfMed(all, t, a2 => wn(fn(a2)));
      const y = wn(r.divYield), y1 = wn(r.y1T ?? r.y1), y3 = wn(r.y3T ?? r.y3), y5 = wn(r.y5T ?? r.y5), fee = wn(r.fee);
      const my5 = med(a2 => a2.raw.y5), isBank = r.sector === "Banks & Financials";
      if (t === "Stock") {
        const pe = wn(r.pe), roe = wn(r.roe), debt = wn(r.netDebtEbitda), vol = wn(r.volatility), cap = wn(r.marketCapSek);
        const mY = med(a2 => a2.raw.divYield), mPe = med(a2 => a2.raw.pe > 0 ? a2.raw.pe : null), mV = med(a2 => a2.raw.volatility);
        if (y !== null && y >= 3 && y <= 7) pro("Solid dividend income", `Yield ${f(y)}% versus a median of ${f(mY)}% across your stocks, paid ${(r.divFreq || 1) === 1 ? "once" : r.divFreq + " times"} a year.`);
        else if (y > 7) con("Very high yield", `A ${f(y)}% yield is often a sign the market expects a cut. Check that earnings cover the dividend before relying on it.`);
        else if (y !== null && y < 1) con("Little dividend income", `Yield is ${f(y)}%, so returns depend almost entirely on the share price rising.`);
        if (pe !== null && pe > 0 && mPe && pe <= mPe * 0.85) pro("Cheaper than peers", `P/E of ${f(pe)} versus a median of ${f(mPe)} among your stocks.`);
        else if (pe !== null && pe > 0 && mPe && pe >= mPe * 1.3) con("Expensive versus peers", `P/E of ${f(pe)} versus a median of ${f(mPe)}, so it needs strong growth to justify the price.`);
        else if (pe !== null && pe <= 0) con("Loss-making", `Earnings are negative (P/E ${f(pe)}), which leaves no valuation anchor and puts any dividend at risk.`);
        if (roe !== null && roe >= 15) pro("Earns strong returns on equity", `ROE of ${f(roe, 0)}% shows the company turns shareholder capital into profit efficiently.`);
        else if (roe !== null && roe < 8) con("Low profitability", `ROE of ${f(roe, 0)}% is modest, so growth funded from profits may be slow.`);
        if (isBank) con("Check bank capital, not debt", "Net debt/EBITDA does not apply to banks. Look at capital ratios and credit losses in the latest report.");
        else if (debt !== null && debt <= 1) pro("Strong balance sheet", debt < 0 ? `Net cash position (net debt/EBITDA ${f(debt)}x) gives room to keep paying dividends in a downturn.` : `Low debt at ${f(debt)}x EBITDA.`);
        else if (debt !== null && debt > 3) con("High debt", `Net debt is ${f(debt)}x EBITDA, which is risky if interest rates stay high${/real estate/i.test(r.sector || "") ? " (common for property companies, but still worth monitoring)" : ""}.`);
        if (vol !== null && mV && vol <= mV * 0.85) pro("Calmer than most", `Volatility of ${f(vol)}% versus a median of ${f(mV)}%.`);
        else if (vol !== null && mV && vol >= mV * 1.25) con("Bumpier ride", `Volatility of ${f(vol)}% versus a median of ${f(mV)}%, so expect larger swings.`);
        if (cap !== null && cap >= 100000) pro("Large, liquid company", `Market value of about ${formatNum(sekToHome(cap) / 1000, 0)} billion ${HOME_CUR} makes it easy to buy and sell.`);
        else if (cap !== null && cap < 5000) con("Small company", `Market value of about ${formatNum(sekToHome(cap) / 1000, 1)} billion ${HOME_CUR} means thinner trading and bigger price swings.`);
        const pr = wn(r.payoutRatio), dg = wn(r.divGrowth5y), up = wn(r.divYearsUp), cuts = wn(r.divCuts10y);
        if (pr !== null && y !== null && y > 0) {
          if (pr > 100) con("Pays out more than it earns", `Payout ratio of ${f(pr, 0)}% means the dividend is not covered by profit, so a cut is a real risk unless earnings recover.`);
          else if (pr > 80 && !isBank && !/real estate|investment/i.test(r.sector || "")) con("High payout ratio", `${f(pr, 0)}% of earnings go to dividends, leaving little room to reinvest or absorb a weak year.`);
          else if (pr >= 25 && pr <= 70) pro("Sustainable payout", `Payout ratio of ${f(pr, 0)}% leaves room to keep growing the dividend.`);
        }
        if (dg !== null && dg >= 7) pro("Growing dividend", `Dividend has grown about ${f(dg, 1)}% a year over the last 5 full years.`);
        else if (dg !== null && dg < 0) con("Shrinking dividend", `Dividend fell about ${f(Math.abs(dg), 1)}% a year over the last 5 full years.`);
        if (up !== null && up >= 5) pro("Long run of raises", `Dividend has risen for ${f(up, 0)} years in a row (special dividends can inflate this).`);
        if (cuts !== null && cuts >= 1) con("Has cut the dividend before", `The yearly dividend fell more than 10% in ${f(cuts, 0)} of the last 10 years.`);
      } else if (t === "Fund" || t === "ETF") {
        const mFee = med(a2 => a2.raw.fee);
        if (fee !== null && fee <= 0.2) pro("Very low fee", `${f(fee, 2)}% a year versus a median of ${mFee === null ? "n/a" : f(mFee, 2) + "%"}, so more of the return stays with you.`);
        else if (fee !== null && fee >= 0.8) con("Expensive", `A ${f(fee, 2)}% annual fee compounds into a large drag over 10 years. Check cheaper funds in the same category.`);
        if (t === "Fund") {
          const sh = wn(r.sharpe), rt = wn(r.rating), mSh = med(a2 => a2.raw.sharpe);
          if (sh !== null && mSh !== null && sh >= mSh * 1.15) pro("Good return for the risk", `Sharpe ratio ${f(sh, 2)} versus a median of ${f(mSh, 2)} among your funds.`);
          else if (sh !== null && mSh !== null && sh <= mSh * 0.7) con("Weak risk-adjusted return", `Sharpe ratio ${f(sh, 2)} versus a median of ${f(mSh, 2)}.`);
          if (rt !== null && rt >= 4) pro("Highly rated", `Rating of ${f(rt, 0)} out of 5.`);
          else if (rt !== null && rt <= 2) con("Low rating", `Rating of ${f(rt, 0)} out of 5.`);
        } else {
          const sp = wn(r.spread);
          if (y !== null && y >= 2.5) pro("Pays a dividend", `Yield of ${f(y)}%.`);
          if (sp !== null && sp > 0.3) con("Wide trading spread", `A spread of ${f(sp, 2)}% adds cost every time you buy or sell.`);
          if (r.direction === "Short" || (r.leverageFactor && r.leverageFactor !== "1x")) con("Short or leveraged", "These products reset daily and tend to lose value over long holding periods. They suit short trades, not a long-term plan.");
          if (/option/i.test(r.category || "")) con("Capped upside", "Option-income strategies give up most of the gains in rising markets and can return your own capital as income.");
          if (y > 8) con("Very high yield", `A ${f(y)}% yield on an ETF often comes from selling upside or returning capital.`);
        }
        if (/global|world|all-world/i.test((r.category || "") + " " + a.name)) pro("Broad diversification", "Spreads your money across many companies and countries, which lowers single-stock risk.");
        if (/small/i.test(r.category || "")) con("Small-cap risk", "Smaller companies fall harder in downturns and can stay out of favour for years.");
        if (/emerging/i.test(r.category || "")) con("Emerging-market risk", "Higher political, currency and liquidity risk than developed markets.");
      }
      if (y5 !== null && my5 !== null && y5 >= my5 * 1.2 && y5 > 0) pro("Strong long-term record", `${f(y5, 0)}% over 5 years versus a median of ${f(my5, 0)}% for its type.`);
      else if (y5 !== null && my5 !== null && y5 <= my5 * 0.6) con("Lagging long-term record", `${f(y5, 0)}% over 5 years versus a median of ${f(my5, 0)}% for its type.`);
      else if (y5 === null) con("Short history", "No 5-year return is available, so there is less track record to judge.");
      if (y1 !== null && y1 < 0) con("Down over the past year", `${f(y1, 1)}% over 12 months. Find out whether it is the business or just the market.`);
      const dd = wn(r.ddHigh), v2 = wn(r.vs200);
      if (dd !== null && dd <= -10) pro("Trading at a discount", `${f(Math.abs(dd), 0)}% below its 52-week high, which can be a better entry than buying at the top.`);
      else if (dd !== null && dd > -3) con("Near its 52-week high", "Little discount to recent prices, so consider buying in tranches.");
      if (v2 !== null && v2 > 20) con("Stretched above its 200-day average", `${f(v2, 0)}% above the average, so a pullback would not be unusual.`);
      else if (v2 !== null && v2 < 0) pro("Below its 200-day average", `${f(Math.abs(v2), 0)}% under the long-term average price.`);
      const d = wfSeasonDist(a);
      if (d === 0) pro("In its usual seasonal low", `This is historically one of its cheapest months (${r.lowRate}% of years over ${r.seasonYears} years).`);
      const same = all.filter(b => b.uid !== a.uid && owned.has(b.uid) && b.category === a.category).length;
      if (same > 0) con("Adds to a group you already hold", `You already own ${same} other ${same === 1 ? "holding" : "holdings"} in ${a.category}, which increases concentration.`);
      if (owned.has(a.uid)) pro("Already in your portfolio", "You hold this, so adding more increases your position instead of diversifying.");
      return { P: P.slice(0, 6), C: C.slice(0, 6) };
    }

    function wfChartSvg(a) {
      const r = a.raw, M = Array.isArray(r.histM) && r.histM.length > 5 ? r.histM : null, Wk = Array.isArray(r.histW) && r.histW.length > 5 ? r.histW : null;
      if (!M && !Wk) return '<p class="text-xs text-slate-500">No price history yet. Run the updater to fetch it (funds without a ticker never have history).</p>';
      const ranges = [Wk || M ? "1Y" : null, M && M.length > 24 ? "5Y" : null, M && M.length > 72 ? "10Y" : null].filter(Boolean);
      let rg = wfRange[a.uid] || (ranges.includes("5Y") ? "5Y" : ranges[0]);
      if (!ranges.includes(rg)) rg = ranges[0];
      let pts, monthly = true;
      if (rg === "1Y") { if (Wk) { pts = Wk; monthly = false; } else pts = M.slice(-12); }
      else pts = rg === "5Y" ? M.slice(-60) : M;
      const [sy, sm] = (r.histStart || "2000-01").split("-").map(Number);
      const off = M ? M.length - pts.length : 0;
      const dateOf = i => { const k = sm - 1 + off + i; return (sy + Math.floor(k / 12)) + "-" + String((k % 12) + 1).padStart(2, "0"); };
      const W = 560, H = 175, L = 46, R = 8, T = 10, B = 20;
      const lo0 = Math.min(...pts), hi0 = Math.max(...pts), pad = (hi0 - lo0) * 0.06 || 1, lo = lo0 - pad, hi = hi0 + pad;
      const X = i => L + i / (pts.length - 1) * (W - L - R), Y = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
      const line = pts.map((v, i) => (i ? "L" : "M") + X(i).toFixed(1) + "," + Y(v).toFixed(1)).join("");
      const area = line + "L" + X(pts.length - 1).toFixed(1) + "," + (H - B) + "L" + L + "," + (H - B) + "Z";
      let grid = "";
      [lo0, (lo0 + hi0) / 2, hi0].forEach(v => { grid += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" stroke="#1e293b"/><text x="' + (L - 4) + '" y="' + (Y(v) + 3).toFixed(1) + '" text-anchor="end" font-size="9" fill="#94a3b8">' + formatNum(v, v >= 100 ? 0 : 1) + '</text>'; });
      let xl = "";
      if (monthly) {
        const years = new Set(); let lastY = null;
        pts.forEach((v, i) => { const [yy, mm] = dateOf(i).split("-"); if (mm === "01" || i === 0) { if (!years.has(yy)) { years.add(yy); if (lastY === null || X(i) - lastY > 34) { xl += '<text x="' + X(i).toFixed(1) + '" y="' + (H - 6) + '" font-size="9" fill="#94a3b8">' + yy + '</text>'; lastY = X(i); } } } });
      } else xl = '<text x="' + L + '" y="' + (H - 6) + '" font-size="9" fill="#94a3b8">1 year ago</text><text x="' + (W - R) + '" y="' + (H - 6) + '" font-size="9" text-anchor="end" fill="#94a3b8">now</text>';
      let marks = "";
      const lm = wn(r.lowMonth), reliable = lm !== null && r.lowRate >= 70 && (r.seasonYears || 0) >= 7;
      if (monthly && reliable) pts.forEach((v, i) => { if (Number(dateOf(i).split("-")[1]) === lm) marks += '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(v).toFixed(1) + '" r="3" fill="#34d399"><title>Usual low month ' + dateOf(i) + ': ' + formatNum(v, 2) + '</title></circle>'; });
      const hit = pts.map((v, i) => '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(v).toFixed(1) + '" r="5" fill="transparent"><title>' + (monthly ? dateOf(i) : "week " + (i + 1) + " of " + pts.length) + ': ' + formatNum(v, 2) + '</title></circle>').join("");
      const chg = (pts[pts.length - 1] / pts[0] - 1) * 100;
      const btns = ranges.map(x => '<button onclick="wfSetRange(' + a.uid + ',\'' + x + '\')" class="rounded-md px-2 py-0.5 text-[10px] ' + (x === rg ? "bg-cyan-500 font-semibold text-slate-950" : "border border-slate-700 text-slate-300") + '">' + x + '</button>').join(" ");
      return '<div class="mb-1 flex items-center justify-between"><span class="text-[11px] font-semibold text-slate-400">Price history</span><span class="flex gap-1">' + btns + '</span></div>' +
        '<svg viewBox="0 0 ' + W + ' ' + H + '" class="w-full" role="img" aria-label="Price history chart">' + grid + xl + '<path d="' + area + '" fill="#22d3ee" fill-opacity="0.12"/><path d="' + line + '" fill="none" stroke="#22d3ee" stroke-width="1.6"/>' + marks + hit + '<circle cx="' + X(pts.length - 1).toFixed(1) + '" cy="' + Y(pts[pts.length - 1]).toFixed(1) + '" r="3.5" fill="#fff"/></svg>' +
        '<p class="mt-1 text-[11px] text-slate-400">Latest ' + formatNum(pts[pts.length - 1], 2) + ' | range low ' + formatNum(lo0, 2) + ', high ' + formatNum(hi0, 2) + ' | <span class="' + (chg >= 0 ? "text-emerald-300" : "text-rose-300") + '">' + (chg >= 0 ? "+" : "") + formatNum(chg, 1) + '% over ' + rg + '</span>' + (marks ? ' | <span class="text-emerald-300">green dots = usual seasonal low month</span>' : "") + '</p>';
    }

    window.wfToggleDetail = function (uid) { if (wfOpen.has(uid)) wfOpen.delete(uid); else wfOpen.add(uid); wfUpdate(); };
    window.wfSetRange = function (uid, r) { wfRange[uid] = r; if (activeTab === "overview") renderOverview(); else wfUpdate(); };

    function wfDetailHtml(a, all, owned) {
      const pc = wfProsCons(a, all, owned);
      const list = (items, icon, cls, empty) => items.length ? items.map(([h, x]) => '<li class="flex gap-2"><span class="font-mono font-bold ' + cls + '">' + icon + '</span><span><span class="font-semibold text-white">' + h + '.</span> <span class="text-slate-400">' + x + '</span></span></li>').join("") : '<li class="text-slate-500">' + empty + '</li>';
      const bottom = pc.P.length || pc.C.length ? '<p class="mt-3 border-t border-slate-800 pt-2 text-[11px] text-slate-400"><span class="font-semibold text-slate-300">Bottom line:</span> ' + (pc.P[0] ? "biggest plus is \"" + pc.P[0][0] + "\"" : "no standout plus") + "; " + (pc.C[0] ? "biggest watch-out is \"" + pc.C[0][0] + "\"" : "no major red flags on this data") + ". Based on your dashboard data only. Read the company or fund report before buying.</p>" : "";
      return '<tr class="bg-slate-950/60"><td colspan="11" class="px-3 py-4"><div class="grid gap-5 lg:grid-cols-5"><div class="lg:col-span-2">' + wfChartSvg(a) + '</div>' +
        '<div class="grid gap-4 md:grid-cols-2 lg:col-span-3"><div><div class="mb-1.5 text-[11px] font-semibold text-emerald-300">Pros (' + pc.P.length + ')</div><ul class="space-y-2 text-xs">' + list(pc.P, "+", "text-emerald-300", "Nothing stands out on this data.") + '</ul></div>' +
        '<div><div class="mb-1.5 text-[11px] font-semibold text-rose-300">Cons (' + pc.C.length + ')</div><ul class="space-y-2 text-xs">' + list(pc.C, "-", "text-rose-300", "No red flags on this data.") + '</ul></div></div></div>' + bottom + '</td></tr>';
    }

    function wfRank(all, st, ownedIds) {
      const pct = {};
      WF_METRICS.forEach(m => m.types.forEach(t => {
        const vals = all.filter(a => a.assetType === t).map(a => m.get(a)).filter(v => v !== null);
        pct[m.k + t] = v => {
          if (v === null) return m.neutral ? 50 : 30;
          const lo = vals.filter(x => x < v).length, eq = vals.filter(x => x === v).length;
          const p = vals.length ? (lo + eq / 2) / vals.length * 100 : 50;
          return m.dir > 0 ? p : 100 - p;
        };
      }));
      const rows = [];
      all.forEach(a => {
        if (!st.types[a.assetType] || (st.hideOwned && ownedIds.has(a.uid)) || !wfPass(a, st.filters)) return;
        let sum = 0, wsum = 0; const parts = [];
        WF_METRICS.forEach(m => {
          const w = Number(st.weights[m.k]) || 0;
          if (!w) return;
          if (!m.types.includes(a.assetType)) { sum += w * 30; wsum += w; return; }
          const fin = m.k === "debt" && a.raw.sector === "Banks & Financials";
          const v = fin ? null : m.get(a), p = fin ? 50 : pct[m.k + a.assetType](v);
          sum += w * p; wsum += w; if (!fin) parts.push({ m, v, p, w });
        });
        if (!wsum) return;
        const flags = [];
        if (a.assetType === "Stock" && wn(a.raw.pe) !== null && a.raw.pe <= 0) flags.push("Loss-making");
        if (a.assetType !== "Fund" && wn(a.raw.divYield) > 8) flags.push("Yield above 8%");
        if (a.assetType === "Stock" && wn(a.raw.netDebtEbitda) > 4) flags.push("High debt");
        if (a.assetType === "ETF" && (a.raw.direction === "Short" || (a.raw.leverageFactor && a.raw.leverageFactor !== "1x"))) flags.push("Leveraged/short");
        rows.push({ a, score: sum / wsum, parts, flags, missing: parts.filter(x => x.v === null).length });
      });
      return rows.sort((x, y) => y.score - x.score);
    }

    function wfSyncControls() {
      WF_METRICS.forEach(m => {
        const s = document.getElementById("wfW_" + m.k), l = document.getElementById("wfWL_" + m.k);
        const v = wfState.weights[m.k] || 0;
        if (s) s.value = v; if (l) l.textContent = v;
      });
      WF_FILTERS.forEach(([k]) => { const e = document.getElementById("wfF_" + k); if (e) e.value = wfState.filters[k] || ""; });
      document.querySelectorAll(".wf-preset").forEach(b => {
        b.className = "wf-preset rounded-lg px-3 py-1.5 text-xs font-semibold " + (b.dataset.p === wfState.preset ? "bg-cyan-500 text-slate-950" : "border border-slate-700 text-slate-300 hover:bg-slate-800");
      });
    }

    window.wfApplyPreset = function (p) {
      wfState.preset = p; wfState.weights = Object.assign({}, WF_PRESETS[p].w); wfState.filters = Object.assign({}, WF_PRESETS[p].f);
      wfSyncControls(); wfUpdate();
    };
    window.wfSetWeight = function (k, v) { wfState.weights[k] = Number(v); wfState.preset = ""; const l = document.getElementById("wfWL_" + k); if (l) l.textContent = v; wfSyncControls(); wfUpdate(); };
    window.wfSetFilter = function (k, v) { wfState.filters[k] = v; wfState.preset = ""; wfSyncControls(); wfUpdate(); };
    window.wfToggleType = function (t) { wfState.types[t] = !wfState.types[t]; wfUpdate(); };
    window.wfToggleOwned = function (v) { wfState.hideOwned = v; wfUpdate(); };
    window.wfToggleBasket = function (uid) { togglePortfolioBasketItem(uid); wfUpdate(); };

    function renderWinnerFinder() {
      if (!wfState.built) {
        const box = document.getElementById("wfControls");
        if (!box) return;
        const presets = Object.entries(WF_PRESETS).map(([k, p]) => '<button class="wf-preset" data-p="' + k + '" onclick="wfApplyPreset(\'' + k + '\')">' + p.name + '</button>').join("");
        const sliders = WF_METRICS.map(m => '<label class="block text-[11px] text-slate-300"><span class="flex justify-between"><span>' + m.label + '</span><span id="wfWL_' + m.k + '" class="font-mono text-cyan-300">0</span></span><input id="wfW_' + m.k + '" type="range" min="0" max="10" step="1" value="0" class="w-full" oninput="wfSetWeight(\'' + m.k + '\', this.value)"></label>').join("");
        const filters = WF_FILTERS.map(([k, l]) => '<label class="block text-[11px] text-slate-300">' + l + '<input id="wfF_' + k + '" type="number" step="any" placeholder="off" class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white" oninput="wfSetFilter(\'' + k + '\', this.value)"></label>').join("");
        const types = ["Stock", "Fund", "ETF"].map(t => '<label class="flex items-center gap-1.5 text-xs text-slate-300"><input type="checkbox" checked onchange="wfToggleType(\'' + t + '\')">' + t + 's</label>').join("");
        box.innerHTML = '<div class="flex flex-wrap gap-2">' + presets + '</div>' +
          '<div class="mt-4 grid gap-5 lg:grid-cols-2"><div><div class="mb-2 text-[11px] font-semibold text-slate-400">How much does each criterion matter? (0 = ignore)</div><div class="grid gap-3 sm:grid-cols-2">' + sliders + '</div></div>' +
          '<div><div class="mb-2 text-[11px] font-semibold text-slate-400">Hard filters (blank = off)</div><div class="grid grid-cols-2 gap-3 sm:grid-cols-3">' + filters + '</div>' +
          '<div class="mt-4 flex flex-wrap items-center gap-4">' + types + '<label class="flex items-center gap-1.5 text-xs text-slate-300"><input type="checkbox" onchange="wfToggleOwned(this.checked)">Hide what I own</label></div></div></div>';
        wfState.built = true;
        wfApplyPreset(wfState.preset || "mix");
        return;
      }
      wfUpdate();
    }

    function wfUpdate() {
      const all = getUnifiedAssets();
      const owned = new Set((holdingsState.items || []).map(h => h.uid));
      const rows = wfRank(all, wfState, owned);
      const sum = document.getElementById("wfSummary"), res = document.getElementById("wfResults");
      if (!res) return;
      sum.textContent = rows.length + " of " + all.length + " securities pass your filters. Showing the top " + Math.min(25, rows.length) + ". Click a name for its price history, pros and cons. A metric that is missing or does not apply to a security type counts as a low score. Net debt/EBITDA is ignored for banks, where debt is part of the business.";
      if (!rows.length) { res.innerHTML = '<p class="py-6 text-center text-xs text-slate-500">Nothing matches. Loosen a filter or give more criteria a weight.</p>'; return; }
      const fmt = (v, d, u) => v === null || v === undefined ? "-" : formatNum(v, d) + u;
      const body = rows.slice(0, 25).map((r, i) => {
        const a = r.a, x = a.raw, inB = portfolioState.basketIds.includes(a.uid), own = owned.has(a.uid), watched = labActiveWl().items.some(w => w.name === a.name);
        const strong = r.parts.filter(p => p.p >= 75 && p.v !== null).sort((p, q) => q.p * q.w - p.p * p.w).slice(0, 3).map(p => p.m.label.split(" (")[0] + " " + formatNum(p.v, 1) + p.m.unit);
        const weak = r.parts.filter(p => p.p <= 25 && p.w >= 4).slice(0, 2).map(p => p.m.label.split(" (")[0] + (p.v === null ? " n/a" : " " + formatNum(p.v, 1) + p.m.unit));
        const chip = (t, c) => '<span class="mr-1 mb-1 inline-block rounded-md px-1.5 py-0.5 text-[10px] ' + c + '">' + t + '</span>';
        const sc = r.score;
        return '<tr class="border-t border-slate-800 align-top"><td class="px-2 py-2 font-mono text-slate-500">' + (i + 1) + '</td>' +
          '<td class="px-2 py-2"><div class="cursor-pointer font-semibold text-white hover:text-cyan-300" onclick="wfToggleDetail(' + a.uid + ')">' + (wfOpen.has(a.uid) ? "▾ " : "▸ ") + a.name + (own ? ' <span class="ml-1 rounded bg-purple-500/20 px-1.5 text-[10px] text-purple-300">owned</span>' : '') + '</div><div class="text-[10px] text-slate-500">' + a.assetType + ' | ' + a.category + '</div></td>' +
          '<td class="px-2 py-2"><div class="flex items-center gap-2"><div class="h-2 w-20 rounded bg-slate-800"><div class="h-2 rounded bg-cyan-400" style="width:' + sc.toFixed(0) + '%"></div></div><span class="font-mono text-sm font-bold text-white">' + sc.toFixed(0) + '</span></div></td>' +
          '<td class="px-2 py-2">' + (strong.map(t => chip(t, "bg-emerald-500/15 text-emerald-300")).join("") || '<span class="text-slate-600">-</span>') + '</td>' +
          '<td class="px-2 py-2">' + r.flags.map(t => chip(t, "bg-rose-500/20 text-rose-300")).join("") + weak.map(t => chip(t, "bg-amber-500/15 text-amber-300")).join("") + '</td>' +
          '<td class="px-2 py-2">' + wfTimingHtml(a) + '</td>' +
          '<td class="px-2 py-2 text-right font-mono text-slate-300">' + (a.assetType === "Fund" ? "-" : fmt(wn(x.divYield), 1, "%")) + '</td>' +
          '<td class="px-2 py-2 text-right font-mono text-slate-300">' + (a.assetType === "Stock" ? fmt(wn(x.pe) > 0 ? wn(x.pe) : null, 1, "x") : "-") + '</td>' +
          '<td class="px-2 py-2 text-right font-mono text-slate-300">' + (a.assetType === "Stock" ? fmt(wn(x.roe), 0, "%") : "-") + '</td>' +
          '<td class="px-2 py-2 text-right font-mono text-slate-300">' + (a.assetType === "Stock" ? "-" : fmt(wn(x.fee), 2, "%")) + '</td>' +
          '<td class="px-2 py-2 text-right font-mono text-slate-300">' + fmt(wn(x.y5T ?? x.y5), 0, "%") + '</td>' +
          '<td class="whitespace-nowrap px-2 py-2 text-right"><button onclick="labToggleWatch(' + a.uid + ')" class="mr-1 rounded-lg border px-2 py-1 text-[11px] ' + (watched ? 'border-emerald-500/50 text-emerald-300' : 'border-slate-700 text-slate-200 hover:bg-slate-800') + '">' + (watched ? 'Watching ✓' : '+ Watch') + '</button><button onclick="wfToggleBasket(' + a.uid + ')" class="whitespace-nowrap rounded-lg border px-2 py-1 text-[11px] ' + (inB ? 'border-emerald-500/50 text-emerald-300' : 'border-slate-700 text-slate-200 hover:bg-slate-800') + '">' + (inB ? 'In basket ✓' : '+ Basket') + '</button></td></tr>' + (wfOpen.has(a.uid) ? wfDetailHtml(a, all, owned) : "");
      }).join("");
      res.innerHTML = '<table class="w-full min-w-[1050px] border-collapse text-left text-xs"><thead><tr class="text-[10px] text-slate-500"><th class="px-2 py-1.5">#</th><th class="px-2 py-1.5">Security</th><th class="px-2 py-1.5">Score</th><th class="px-2 py-1.5">Why it ranks</th><th class="px-2 py-1.5">Watch out</th><th class="px-2 py-1.5">Entry timing</th><th class="px-2 py-1.5 text-right">Yield</th><th class="px-2 py-1.5 text-right">P/E</th><th class="px-2 py-1.5 text-right">ROE</th><th class="px-2 py-1.5 text-right">Fee</th><th class="px-2 py-1.5 text-right">5Y total</th><th></th></tr></thead><tbody>' + body + '</tbody></table>';
    }
