    // PORTFOLIO ADVISOR: feedback and stress scenarios, used by Current Portfolio, 60/40 and Simulator.
    const ADVISOR_SCENARIOS = [
      { id: "c20", name: "Market correction (-20%)", desc: "Equities fall 20%; each holding moves with its beta.", v: a => advisorBeta(a) * -0.20, i: a => 1 },
      { id: "b35", name: "Bear market (-35%)", desc: "Deep downturn; payers trim dividends (10%, or 20% above 8% yield).", v: a => advisorBeta(a) * -0.35, i: a => ((Number(a.raw.divYield) || 0) > 8 ? 0.8 : 0.9) },
      { id: "rate", name: "Interest rates +1.5 points", desc: "Hurts real estate, indebted and expensive stocks; banks gain slightly.", v: a => advisorRateShock(a), i: a => (/real estate/i.test(a.raw.sector || a.category || "") ? 0.9 : 1) },
      { id: "sek", name: HOME_CUR + " strengthens 10%", desc: "Foreign holdings lose 10% of their " + HOME_CUR + " value and income.", v: a => advisorIsForeign(a) ? -0.10 : 0, i: a => advisorIsForeign(a) ? 0.9 : 1 },
      { id: "div", name: "Dividend cuts", desc: "Payers cut 30% (50% above 8% yield); their prices dip 5%.", v: a => (Number(a.raw.divYield) || 0) > 0 ? -0.05 : 0, i: a => { const y = Number(a.raw.divYield) || 0; return y > 8 ? 0.5 : (y > 0 ? 0.7 : 1); } }
    ];

    // Funds and ETFs that follow one industry (defence, technology and so on) are share funds. The fund category
    // "Fixed Income / Balanced / Sector" mixes them with bond funds, so the name and category text decide.
    const advisorIsSector = a => a.assetType !== "Stock" && !/bond|obligation|ränt|high yield|credit|kredit/i.test(a.name) &&
      /defen[cs]e|försvar|technolog|teknik|semiconductor|health|hälsa|läkemedel|biotech|energy|energi|mining|gruv|real estate|fastighet|infrastru|robot|cyber/i.test(a.name + " " + (a.category || ""));
    const advisorIsBondLike = a => a.assetType !== "Stock" && /fixed|balanced/i.test(a.category || "") && !advisorIsSector(a);

    function advisorBeta(a) {
      const r = a.raw, c = a.category || "";
      if (a.assetType === "Stock") { const b = Number(r.beta); return isFinite(b) && b > 0 ? Math.max(0.5, Math.min(1.6, b)) : 1; }
      if (a.assetType === "ETF" && r.direction === "Short") return -1;
      if (advisorIsBondLike(a)) return 0.35;
      if (/option|dividend/i.test(c)) return 0.8;
      return 1;
    }

    function advisorIsForeign(a) {
      if (a.assetType !== "Stock") return /global|world|\bus\b|usa|emerging|europe|asia|japan|nasdaq|s&p/i.test((a.category || "") + " " + a.name) || (a.raw.currency || "SEK") !== HOME_CUR;
      return (a.raw.currency && a.raw.currency !== HOME_CUR) || (a.raw.country === "US" && HOME_CUR !== "USD");
    }

    // Currency the holding is exposed to; broad foreign funds count as "FOREIGN" (look-through).
    function advisorCurrency(a) {
      if (a.assetType !== "Stock" && /global|world|\bus\b|usa|emerging|europe|asia|japan|nasdaq|s&p/i.test((a.category || "") + " " + a.name)) return "FOREIGN";
      return a.raw.currency || (a.raw.country === "US" ? "USD" : (a.raw.country === "DE" || a.raw.country === "FI" ? "EUR" : "SEK"));
    }
    const advisorFee = a => Number(a.raw.fee) || 0;
    // Broad, cheap fund or ETF that can anchor a portfolio.
    const advisorIsCore = a => (a.assetType === "Fund" || a.assetType === "ETF") && advisorFee(a) <= 0.35 && !advisorIsSector(a) && a.raw.direction !== "Short" && !/option|small|emerging|short|lever|dividend/i.test(a.category || "");
    // Group used for sector concentration: sector for stocks, category for funds and ETFs.
    const advisorGroup = a => a.assetType === "Stock" ? (a.raw.sector || a.category) :
      /fixed|balanced/i.test(a.category || "") ? (advisorIsSector(a) ? "Sector Fund" : "Fixed Income / Balanced") : a.category;

    function advisorRateShock(a) {
      const r = a.raw, c = a.category || "";
      if (a.assetType === "ETF" && r.direction === "Short") return 0.06;
      if (a.assetType !== "Stock") return advisorIsBondLike(a) ? -0.04 : -0.06;
      if (/real estate/i.test(r.sector || c)) return -0.15;
      if (/bank/i.test(r.sector || c)) return 0.03;
      if ((Number(r.netDebtEbitda) || 0) > 4) return -0.10;
      if ((Number(r.pe) || 0) > 30) return -0.10;
      return -0.04;
    }

    function advisorRun(items, s) {
      let nv = 0, ni = 0, nc = 0, tot = 0, inc = 0, cred = 0, worst = null;
      items.forEach(r => {
        const a = r.asset, ch = s.v(a), val = r.amountSek * (1 + ch), lev = (Number(a.leverage) || 0) / 100;
        nv += val; tot += r.amountSek; ni += r.annualDivSek * s.i(a); inc += r.annualDivSek;
        nc += val * lev; cred += r.amountSek * lev;
        if (!worst || val - r.amountSek < worst.d) worst = { n: a.name, d: val - r.amountSek, p: ch * 100 };
      });
      return { nv, ni, nc, tot, inc, cred, worst };
    }

    function advisorCustomText(pre, val) {
      const it = (window.__advItems || {})[pre] || [];
      let tot = 0, d = 0;
      it.forEach(x => { tot += x.v; d += x.v * advisorBeta(x.a) * (val / 100); });
      const p = tot > 0 ? d / tot * 100 : 0;
      const col = d < 0 ? "text-rose-300" : "text-emerald-300";
      return '<span class="font-mono font-bold ' + col + '">' + (d >= 0 ? "+" : "") + formatNum(p, 1) + "% (" + (d >= 0 ? "+" : "") + formatInt(d) + ' ' + HOME_CUR + ')</span> <span class="text-slate-400">→ value ' + formatInt(tot + d) + " " + HOME_CUR + "</span>";
    }

    window.updateAdvisorShock = function (pre, val) {
      window.__advShock = window.__advShock || {};
      window.__advShock[pre] = Number(val);
      const l = document.getElementById(pre + "ShockLbl"), o = document.getElementById(pre + "Custom");
      if (l) l.textContent = (Number(val) > 0 ? "+" : "") + val + "%";
      if (o) o.innerHTML = advisorCustomText(pre, Number(val));
    };

    function advisorScenarioHtml(items, pre) {
      window.__advItems = window.__advItems || {};
      window.__advItems[pre] = items.map(r => ({ a: r.asset, v: r.amountSek }));
      const sh = ((window.__advShock || {})[pre]);
      const shock = sh === undefined ? -20 : sh;
      const fmtD = (n, o) => { const d = n - o, p = o > 0 ? d / o * 100 : 0, c = d < -0.5 ? "text-rose-300" : (d > 0.5 ? "text-emerald-300" : "text-slate-300"); return '<span class="font-mono ' + c + '">' + (d > 0 ? "+" : "") + formatNum(p, 1) + "%</span>"; };
      const rows = ADVISOR_SCENARIOS.map(s => {
        const x = advisorRun(items, s), d = x.nv - x.tot;
        return '<tr class="border-t border-slate-800"><td class="px-2 py-2"><div class="font-semibold text-white">' + s.name + '</div><div class="text-[10px] text-slate-500">' + s.desc + '</div></td>' +
          '<td class="whitespace-nowrap px-2 py-2 text-right">' + fmtD(x.nv, x.tot) + '<div class="font-mono text-[10px] text-slate-500">' + (d > 0 ? "+" : "") + formatInt(d) + ' ' + HOME_CUR + '</div></td>' +
          '<td class="whitespace-nowrap px-2 py-2 text-right">' + fmtD(x.ni, x.inc) + '<div class="font-mono text-[10px] text-slate-500">' + formatInt(x.ni) + ' ' + HOME_CUR + '/yr</div></td>' +
          '<td data-avanza class="whitespace-nowrap px-2 py-2 text-right">' + fmtD(x.nc, x.cred) + '<div class="font-mono text-[10px] text-slate-500">' + formatInt(x.nc) + ' ' + HOME_CUR + '</div></td>' +
          '<td class="px-2 py-2 text-slate-300">' + (x.worst && x.worst.d < -0.5 ? x.worst.n + ' <span class="font-mono text-rose-300">' + formatNum(x.worst.p, 0) + '%</span>' : "None") + '</td></tr>';
      }).join("");
      return '<div class="rounded-xl border border-slate-800 bg-slate-900/50 p-3"><div class="mb-1 text-[11px] font-semibold text-purple-300">Stress tests: what if...</div>' +
        '<p class="mb-2 text-[11px] text-slate-500">Simple what-if estimates based on each holding\'s beta, sector and currency. Real markets can move differently.</p>' +
        '<div class="overflow-x-auto"><table class="w-full min-w-[560px] border-collapse text-left text-xs"><thead><tr class="text-[10px] text-slate-500"><th class="px-2 py-1.5">Scenario</th><th class="px-2 py-1.5 text-right">Value</th><th class="px-2 py-1.5 text-right">Dividends</th><th data-avanza class="px-2 py-1.5 text-right">Credit space</th><th class="px-2 py-1.5">Hardest hit</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '<div class="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-800 pt-3"><label class="text-xs font-medium text-slate-300" for="' + pre + 'Shock">Custom market move</label>' +
        '<input id="' + pre + 'Shock" type="range" min="-50" max="30" step="5" value="' + shock + '" oninput="updateAdvisorShock(\'' + pre + '\', this.value)" class="w-48" />' +
        '<span id="' + pre + 'ShockLbl" class="w-12 font-mono text-xs text-slate-200">' + (shock > 0 ? "+" : "") + shock + '%</span>' +
        '<span id="' + pre + 'Custom" class="text-xs">' + advisorCustomText(pre, shock) + '</span></div></div>';
    }

    function renderPortfolioAdvisor(items, all, m, opts) {
      const pre = (opts && opts.pre) || "p6040Advisor";
      const box = document.getElementById(pre + "Body");
      const scoreEl = document.getElementById(pre + "Score");
      const labelEl = document.getElementById(pre + "Label");
      if (!box) return;
      if (!items.length) {
        box.innerHTML = '<p class="text-xs text-slate-400">Add securities to the basket to get feedback.</p>';
        if (scoreEl) scoreEl.textContent = "–";
        if (labelEl) labelEl.textContent = "";
        return;
      }
      const tw = items.reduce((s, r) => s + r.weightPct, 0) || 1;
      const W = r => (r.weightPct / tw) * 100;
      const A = r => r.asset;
      const pct = v => formatNum(v, 1) + "%";
      const inBasket = new Set(items.map(r => A(r).uid));
      const cur = advisorCurrency, feeOf = advisorFee, isCore = advisorIsCore;
      const pick = (fn, score, n = 2) => all.filter(a => !inBasket.has(a.uid) && fn(a)).sort((x, y) => score(y) - score(x)).slice(0, n).map(a => a.name);
      const F = [];
      const add = (type, title, detail, alts, step) => F.push({ type, title, detail, alts: alts || [], step });

      // 1. Allocation total
      if (opts && opts.holdings) { /* real holdings are always fully weighted */ } else if (Math.abs(m.totalWeight - 100) < 0.5) add("good", "Fully allocated", "Weights add up to 100%, so the numbers above reflect your whole plan.");
      else if (m.totalWeight > 100) add("bad", "Over-allocated at " + pct(m.totalWeight), "You are planning to invest more than your capital, so income and fee figures are overstated.", [], "Press Normalize to rescale weights to 100%.");
      else add("warn", pct(100 - m.totalWeight) + " of capital is unallocated", "Unallocated money earns nothing here and the totals understate the final portfolio.", [], "Allocate the remainder or press Normalize.");

      // 2. 60/40 split
      const g = (items.filter(r => A(r).role === "Growth").reduce((s, r) => s + r.weightPct, 0) / tw) * 100;
      const gap = Math.abs(g - 60);
      if (gap <= 5) add("good", "Close to your 60/40 target", "Growth " + pct(g) + " / Dividend " + pct(100 - g) + ".");
      else add(gap <= 15 ? "warn" : "bad", "Split is " + pct(g) + " growth / " + pct(100 - g) + " dividend", "That is " + formatNum(gap, 0) + " points away from the 60/40 target.", [], (opts && opts.holdings ? (g > 60 ? "Direct new purchases toward dividend holdings." : "Direct new purchases toward growth holdings.") : "Use Auto 60/40 or shift weight " + (g > 60 ? "from growth to dividend holdings." : "from dividend to growth holdings.")));

      // 3. Concentration
      const ws = items.map(W).sort((a, b) => b - a);
      const top = ws[0], top3 = ws.slice(0, 3).reduce((s, v) => s + v, 0);
      const effN = 1 / ws.reduce((s, v) => s + (v / 100) * (v / 100), 0);
      if (items.length < 5) add("bad", "Only " + items.length + " holdings", "A small basket makes one bad outcome very costly.", [], "Aim for 8 or more positions, using a broad fund as the core.");
      else if (items.length < 8) add("warn", items.length + " holdings is on the thin side", "Effective diversification is about " + formatNum(effN, 1) + " equal-sized positions.", [], "Add 2 or 3 positions in sectors you do not own yet.");
      else add("good", items.length + " holdings, effective diversification " + formatNum(effN, 1), "Your risk is spread across enough positions.");
      if (top > 35) add("bad", "One holding is " + pct(top), "The largest position dominates the result.", [], "Cut any single position to 25% or less.");
      else if (top > 25) add("warn", "Largest holding is " + pct(top), "Top 3 holdings make up " + pct(top3) + ".", [], "Consider trimming the largest position below 25%.");

      // 4. Sector / category concentration
      const grp = {};
      items.forEach(r => { const k = advisorGroup(A(r)); grp[k] = (grp[k] || 0) + W(r); });
      const topGrp = Object.entries(grp).sort((a, b) => b[1] - a[1])[0];
      if (topGrp[1] > 40 && Object.keys(grp).length > 1) {
        const alts = pick(a => a.assetType === "Stock" && (a.raw.sector || a.category) !== topGrp[0] && a.raw.divYield >= 2 && a.raw.pe > 0 && a.raw.pe < 25 && (a.raw.roe || 0) > 8, a => (a.raw.roe || 0) - a.raw.pe / 2 + a.raw.divYield);
        add(topGrp[1] > 55 ? "bad" : "warn", pct(topGrp[1]) + " sits in " + topGrp[0], "Sector shocks (rates, regulation) would hit most of the basket at once.", alts, "Shift some weight into another sector.");
      } else add("good", "No sector above 40%", "Largest group is " + topGrp[0] + " at " + pct(topGrp[1]) + ".");

      // 5. Low-cost diversified core
      const coreW = items.filter(r => isCore(A(r))).reduce((s, r) => s + W(r), 0);
      if (coreW >= 25) add("good", "Low-cost diversified core: " + pct(coreW), "Broad funds or ETFs with fees at or under 0.35% anchor the portfolio.");
      else add("warn", "Little low-cost diversified core (" + pct(coreW) + ")", "Without a broad index anchor, results depend on individual stock picks.", pick(isCore, a => Number(a.raw.sharpe) || 0), "Build a 30 to 50% core from a cheap global or index fund.");

      // 6. Fees
      const pricey = items.filter(r => (A(r).assetType !== "Stock") && feeOf(A(r)) > 0.5 && W(r) > 3).slice(0, 2);
      pricey.forEach(r => {
        const a = A(r);
        const alts = pick(b => b.assetType === a.assetType && advisorGroup(b) === advisorGroup(a) && feeOf(b) < feeOf(a) - 0.1, b => -feeOf(b), 2);
        add("warn", a.name + " costs " + formatNum(feeOf(a), 2) + "% a year", "That is about " + formatInt(r.annualFeeSek) + " " + HOME_CUR + " a year on this position.", alts, alts.length ? "Compare with the cheaper options listed for " + a.name + "." : "Check whether a cheaper alternative exists in this category.");
      });
      if (m.portfolioFee <= 0.3 && !pricey.length) add("good", "Fees are low at " + formatNum(m.portfolioFee, 2) + "%", "Cost drag is small, which compounds in your favour.");

      // 7. Dividend quality
      const stocks = items.filter(r => A(r).assetType === "Stock");
      const lossMakers = stocks.filter(r => (Number(A(r).raw.pe) || 0) <= 0 && W(r) > 2);
      if (lossMakers.length) add("bad", "Loss-making: " + lossMakers.map(r => A(r).name).join(", "), "Negative earnings means no valuation anchor, and any dividend may not be sustainable.", [], "Hold these only as small, deliberate bets, or replace them.");
      const overPay = stocks.filter(r => Number(A(r).raw.payoutRatio) > 100 && W(r) > 2);
      if (overPay.length) add("warn", "Payout above 100%: " + overPay.map(r => A(r).name).join(", "), "These companies pay out more than they earn, so the dividend may be cut unless earnings recover.", [], "Check free cash flow and the latest outlook before relying on this income.");
      const hiYield = items.filter(r => r.yieldPct > 8 && W(r) > 3).slice(0, 2);
      hiYield.forEach(r => {
        const a = A(r);
        const alts = pick(b => b.assetType === "Stock" && b.raw.divYield >= 3 && b.raw.divYield <= 7 && b.raw.pe > 0 && b.raw.pe < 22 && (b.raw.roe || 0) >= 10 && (Number(b.raw.netDebtEbitda) || 0) < 3, b => b.raw.divYield + (b.raw.roe || 0) / 5);
        add("warn", a.name + " yields " + formatNum(r.yieldPct, 1) + "%", a.assetType === "ETF" ? "Option-income and very high-yield ETFs usually cap upside and can return your own capital." : "Yields above 8% often mean the market expects a cut.", alts, "Check the payout history before relying on this income.");
      });
      if (m.portfolioYield >= 2) add("good", "Income of " + formatNum(m.portfolioYield, 2) + "% (about " + formatInt(items.reduce((s, r) => s + r.annualDivSek, 0)) + " " + HOME_CUR + " a year)", "A meaningful cash flow from dividends.");
      const income = items.map(r => ({ n: A(r).name, v: r.annualDivSek })).sort((a, b) => b.v - a.v);
      const incTot = income.reduce((s, x) => s + x.v, 0);
      if (incTot > 0 && income[0].v / incTot > 0.4) add("warn", Math.round(income[0].v / incTot * 100) + "% of income comes from " + income[0].n, "One dividend cut would remove a large part of your cash flow.", [], "Spread income across more payers.");

      // 8. Valuation, risk, leverage products
      const richPe = stocks.filter(r => A(r).raw.pe > 40 && W(r) > 5);
      if (richPe.length) add("warn", "High valuation: " + richPe.map(r => A(r).name + " (P/E " + formatNum(A(r).raw.pe, 0) + ")").join(", "), "Expensive stocks need strong growth to justify the price.", [], "Size these modestly or pair them with cheaper holdings.");
      const bw = stocks.filter(r => Number(A(r).raw.beta) > 0 || Number(A(r).raw.beta) < 0);
      const bwT = bw.reduce((s, r) => s + W(r), 0);
      const beta = bwT > 0 ? bw.reduce((s, r) => s + A(r).raw.beta * W(r), 0) / bwT : null;
      if (beta !== null && beta > 1.25) add("warn", "Stock beta is " + formatNum(beta, 2), "Your stocks tend to swing more than the market.", [], "Add lower-beta dividend payers or a broad fund.");
      const heavy = stocks.filter(r => Number(A(r).raw.netDebtEbitda) > 4 && W(r) > 5);
      if (heavy.length) add("warn", "High debt: " + heavy.map(r => A(r).name).join(", "), "Net debt above 4x EBITDA is risky when rates rise (normal for some real estate, but still worth watching).", [], "Check interest coverage in the latest report.");
      const lev = items.filter(r => A(r).assetType === "ETF" && (A(r).raw.direction === "Short" || (A(r).raw.leverageFactor && A(r).raw.leverageFactor !== "1x")));
      if (lev.length) add("bad", "Short or leveraged ETF: " + lev.map(r => A(r).name).join(", "), "These reset daily and lose value over long holds, so they do not suit a buy-and-hold 60/40 plan.", [], "Remove them or treat them as a short-term trade outside the model.");

      // 9. Currency mix
      const fx = items.filter(r => cur(A(r)) !== HOME_CUR).reduce((s, r) => s + W(r), 0);
      if (fx === 0) add("warn", "No international exposure", "Everything is in " + HOME_CUR + ", so one economy drives the whole result.", pick(a => isCore(a) && /global|world|us|usa/i.test(a.category || a.name), a => Number(a.raw.sharpe) || 0), "Add a global fund or ETF for international exposure.");
      else if (fx > 60) add("warn", pct(fx) + " in foreign currencies", "A stronger " + HOME_CUR + " would reduce the " + HOME_CUR + " value of most of the portfolio.", [], "Keep some " + HOME_CUR + " holdings to balance currency risk.");
      else add("good", "Healthy currency mix", pct(fx) + " foreign and " + pct(100 - fx) + " in " + HOME_CUR + " (look-through for global funds).");

      // Stress-test feedback
      const c20 = advisorRun(items, ADVISOR_SCENARIOS[0]);
      const c20p = c20.tot > 0 ? (c20.nv / c20.tot - 1) * 100 : 0;
      if (c20p < -22) add("warn", "Falls harder than the market", "A 20% market drop would cost about " + formatNum(-c20p, 0) + "% here, mainly from high-beta holdings.", [], "Add lower-beta holdings (broad funds, steady dividend payers) to soften drawdowns.");
      else if (c20p > -15) add("good", "Defensive in a sell-off", "A 20% market fall would cost roughly " + formatNum(-c20p, 0) + "% of the portfolio.");

      // Score
      const nb = F.filter(f => f.type === "bad").length, nw = F.filter(f => f.type === "warn").length;
      const score = Math.max(0, Math.min(100, 100 - nb * 14 - nw * 6));
      const label = score >= 80 ? "Strong" : score >= 60 ? "Solid, with gaps" : score >= 40 ? "Needs work" : "High risk";
      const col = score >= 80 ? "text-emerald-300" : score >= 60 ? "text-cyan-300" : score >= 40 ? "text-amber-300" : "text-rose-300";
      if (scoreEl) { scoreEl.textContent = score + "/100"; scoreEl.className = "rounded-xl border border-slate-700 bg-slate-900 px-3 py-1 font-mono text-lg font-bold " + col; }
      if (labelEl) labelEl.textContent = label;

      // Next steps (current holdings not in the model)
      const steps = [...F.filter(f => f.type === "bad"), ...F.filter(f => f.type === "warn")].map(f => f.step).filter(Boolean);
      const missing = (holdingsState.items || []).filter(h => !inBasket.has(h.uid)).map(h => (all.find(a => a.uid === h.uid) || {}).name).filter(Boolean);
      if (missing.length) steps.push(missing.length + " of your current holdings are not in this model (" + missing.slice(0, 3).join(", ") + (missing.length > 3 ? ", ..." : "") + "). Decide whether to keep, sell or add them.");

      const styles = { good: ["border-emerald-500/30 bg-emerald-500/5", "text-emerald-300", "✓"], warn: ["border-amber-500/30 bg-amber-500/5", "text-amber-300", "!"], bad: ["border-rose-500/40 bg-rose-500/10", "text-rose-300", "✕"] };
      const row = f => {
        const s = styles[f.type];
        const alts = f.alts.length ? '<div class="mt-1.5 flex flex-wrap items-center gap-1.5"><span class="text-[10px] text-slate-500">Consider</span>' + f.alts.map(n => '<span class="rounded-lg border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] text-slate-200">' + n + '</span>').join("") + '</div>' : "";
        return '<div class="flex gap-2.5 rounded-xl border p-2.5 ' + s[0] + '"><span class="mt-0.5 font-mono text-sm font-bold ' + s[1] + '">' + s[2] + '</span><div class="min-w-0"><div class="text-xs font-semibold text-white">' + f.title + '</div><div class="mt-0.5 text-[11px] leading-relaxed text-slate-400">' + f.detail + '</div>' + alts + '</div></div>';
      };
      const goods = F.filter(f => f.type === "good"), issues = F.filter(f => f.type !== "good").sort((a, b) => (a.type === "bad" ? 0 : 1) - (b.type === "bad" ? 0 : 1));
      box.innerHTML =
        '<div class="grid gap-3 lg:grid-cols-2">' +
        '<div><div class="mb-1.5 text-[11px] font-semibold text-emerald-300">What is working (' + goods.length + ')</div><div class="space-y-2">' + (goods.map(row).join("") || '<p class="text-xs text-slate-500">Nothing stands out yet.</p>') + '</div></div>' +
        '<div><div class="mb-1.5 text-[11px] font-semibold text-amber-300">Needs attention (' + issues.length + ')</div><div class="space-y-2">' + (issues.map(row).join("") || '<p class="text-xs text-slate-500">No issues found.</p>') + '</div></div></div>' +
        (steps.length ? '<div class="rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-3"><div class="mb-1.5 text-[11px] font-semibold text-cyan-300">Next steps</div><ol class="list-decimal space-y-1 pl-5 text-xs text-slate-200">' + steps.slice(0, 7).map(s => '<li>' + s + '</li>').join("") + '</ol></div>' : "") + advisorScenarioHtml(items, pre);
    }
