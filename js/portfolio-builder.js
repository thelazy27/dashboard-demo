    // 60/40 PORTFOLIO BUILDER: basket, weights and the builder view.
    window.togglePortfolioBasketItem = function(uid) {
      const numId = Number(uid);
      const idx = portfolioState.basketIds.indexOf(numId);
      if (idx !== -1) {
        portfolioState.basketIds.splice(idx, 1);
        delete portfolioState.allocations[numId];
      } else {
        portfolioState.basketIds.push(numId);
        if (portfolioState.allocations[numId] === undefined) {
          portfolioState.allocations[numId] = 10;
        }
      }
      renderPortfolioBuilderView();
    };

    window.setPortfolioItemWeight = function(uid, rawPct) {
      const numId = Number(uid);
      const cleanPct = Math.max(0, Math.min(100, parseFloat(String(rawPct).replace(",", ".")) || 0));
      portfolioState.allocations[numId] = Math.round(cleanPct * 100) / 100;
      renderPortfolioBuilderView();
    };

    window.setPortfolioItemAmount = function(uid, rawSek) {
      const numId = Number(uid);
      const cap = Math.max(1, Number(portfolioState.capital) || 100000);
      const cleanSek = Math.max(0, parseFloat(String(rawSek).replace(",", ".")) || 0);
      const pct = Math.min(100, (cleanSek / cap) * 100);
      portfolioState.allocations[numId] = Math.round(pct * 100) / 100;
      renderPortfolioBuilderView();
    };

    function applyAuto6040Weights() {
      const allAssets = getUnifiedAssets();
      const items = portfolioState.basketIds
        .map(id => allAssets.find(a => a.uid === id))
        .filter(Boolean);
      if (items.length === 0) return;

      const growthItems = items.filter(a => a.role === "Growth");
      const divItems = items.filter(a => a.role === "Dividend");

      if (growthItems.length > 0 && divItems.length > 0) {
        const gEach = Math.round((60 / growthItems.length) * 100) / 100;
        const dEach = Math.round((40 / divItems.length) * 100) / 100;
        growthItems.forEach(a => { portfolioState.allocations[a.uid] = gEach; });
        divItems.forEach(a => { portfolioState.allocations[a.uid] = dEach; });
      } else {
        const each = Math.round((100 / items.length) * 100) / 100;
        items.forEach(a => { portfolioState.allocations[a.uid] = each; });
      }
      renderPortfolioBuilderView();
    }

    function applyEqualPortfolioWeights() {
      const ids = portfolioState.basketIds;
      if (ids.length === 0) return;
      const each = Math.round((100 / ids.length) * 100) / 100;
      ids.forEach(id => { portfolioState.allocations[id] = each; });
      renderPortfolioBuilderView();
    }

    function normalizePortfolioWeights() {
      const ids = portfolioState.basketIds;
      if (ids.length === 0) return;
      const sum = ids.reduce((s, id) => s + (Number(portfolioState.allocations[id]) || 0), 0);
      if (sum <= 0) {
        applyEqualPortfolioWeights();
        return;
      }
      ids.forEach(id => {
        const w = Number(portfolioState.allocations[id]) || 0;
        portfolioState.allocations[id] = Math.round(((w / sum) * 100) * 100) / 100;
      });
      renderPortfolioBuilderView();
    }

    function renderPortfolioBuilderView() {
      const allAssets = getUnifiedAssets();
      const cap = Math.max(1000, Number(portfolioState.capital) || 100000);

      const basketItems = portfolioState.basketIds
        .map(id => {
          const asset = allAssets.find(a => a.uid === id);
          if (!asset) return null;
          const weightPct = Math.max(0, Number(portfolioState.allocations[id]) || 0);
          const amountSek = cap * (weightPct / 100);
          const yieldPct = (asset.assetType === "Stock" || asset.assetType === "ETF") ? (Number(asset.raw.divYield) || 0) : 0;
          const feePct = (asset.assetType === "Fund" || asset.assetType === "ETF") ? (Number(asset.raw.fee) || 0) : 0;
          const annualDivSek = amountSek * (yieldPct / 100);
          const annualFeeSek = amountSek * (feePct / 100);
          const creditSek = amountSek * ((Number(asset.leverage) || 0) / 100);
          return { asset, weightPct, amountSek, yieldPct, feePct, annualDivSek, annualFeeSek, creditSek };
        })
        .filter(Boolean);

      const totalWeight = basketItems.reduce((s, r) => s + r.weightPct, 0);
      const totalAllocatedSek = basketItems.reduce((s, r) => s + r.amountSek, 0);

      const growthRows = basketItems.filter(r => r.asset.role === "Growth");
      const divRows = basketItems.filter(r => r.asset.role === "Dividend");

      const growthPct = growthRows.reduce((s, r) => s + r.weightPct, 0);
      const divPct = divRows.reduce((s, r) => s + r.weightPct, 0);
      const growthSek = growthRows.reduce((s, r) => s + r.amountSek, 0);
      const divSek = divRows.reduce((s, r) => s + r.amountSek, 0);

      const avgGrowthFee = growthSek > 0
        ? (growthRows.reduce((s, r) => s + r.annualFeeSek, 0) / growthSek) * 100
        : 0;
      const avgDivYield = divSek > 0
        ? (divRows.reduce((s, r) => s + r.annualDivSek, 0) / divSek) * 100
        : 0;

      const totalAnnualDiv = basketItems.reduce((s, r) => s + r.annualDivSek, 0);
      const totalAnnualFee = basketItems.reduce((s, r) => s + r.annualFeeSek, 0);
      const totalCredit = basketItems.reduce((s, r) => s + r.creditSek, 0);

      const portfolioYield = totalAllocatedSek > 0 ? (totalAnnualDiv / totalAllocatedSek) * 100 : 0;
      const portfolioFee = totalAllocatedSek > 0 ? (totalAnnualFee / totalAllocatedSek) * 100 : 0;
      const avgLtv = totalAllocatedSek > 0 ? (totalCredit / totalAllocatedSek) * 100 : 0;

      const splitDenom = Math.max(1, growthPct + divPct);
      const normGrowthBar = Math.round((growthPct / splitDenom) * 100);
      const normDivBar = 100 - normGrowthBar;

      const setTxt = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
      setTxt("p6040ActualSplitLabel", `Actual split: ${Math.round(growthPct)}% Growth / ${Math.round(divPct)}% Dividend`);
      const gBar = document.getElementById("p6040GrowthBar");
      const dBar = document.getElementById("p6040DivBar");
      if (gBar) gBar.style.width = `${normGrowthBar}%`;
      if (dBar) dBar.style.width = `${normDivBar}%`;

      setTxt("p6040GrowthPctBadge", `${formatNum(growthPct, 0)}%`);
      setTxt("p6040GrowthAmount", `${formatInt(growthSek)} ${HOME_CUR}`);
      setTxt("p6040GrowthMeta", `Avg. fee: ${formatNum(avgGrowthFee, 2)}%`);

      setTxt("p6040DivPctBadge", `${formatNum(divPct, 0)}%`);
      setTxt("p6040DivAmount", `${formatInt(divSek)} ${HOME_CUR}`);
      setTxt("p6040DivMeta", `Avg. yield: ${formatNum(avgDivYield, 2)}%`);

      const statusBadge = document.getElementById("p6040AllocStatusBadge");
      if (statusBadge) {
        const isExact = Math.abs(totalWeight - 100) < 0.25;
        statusBadge.textContent = `Allocated: ${formatNum(totalWeight, 1)}% (${formatInt(totalAllocatedSek)} ${HOME_CUR})`;
        statusBadge.className = isExact
          ? "rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 font-mono text-xs font-semibold text-emerald-300"
          : "rounded-xl border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 font-mono text-xs font-semibold text-amber-300";
      }

      setTxt("p6040AnnualDiv", `${formatInt(totalAnnualDiv)} ${HOME_CUR}/yr`);
      setTxt("p6040MonthlyDiv", `~${formatInt(totalAnnualDiv / 12)} ${HOME_CUR}/mo`);
      setTxt("p6040TotalYield", `${formatNum(portfolioYield, 2)}%`);
      setTxt("p6040WeightedFee", `${formatNum(portfolioFee, 2)}%`);
      setTxt("p6040AnnualFeeSek", `~${formatInt(totalAnnualFee)} ${HOME_CUR}/yr in fees`);
      setTxt("p6040CreditSpace", `${formatInt(totalCredit)} ${HOME_CUR}`);
      setTxt("p6040AvgLeverage", `Avg. ${Math.round(avgLtv)}% LTV`);
      try { renderPortfolioAdvisor(basketItems, allAssets, { totalWeight, portfolioFee, portfolioYield }); } catch (err) { console.error("Advisor error", err); }

      const allocTbody = document.getElementById("p6040AllocationTbody");
      if (allocTbody) {
        if (basketItems.length === 0) {
          allocTbody.innerHTML = `<tr><td colspan="7" class="px-3 py-5 text-center text-xs text-slate-400">No securities in model basket. Check items in the table below or load a preset.</td></tr>`;
        } else {
          allocTbody.innerHTML = basketItems.map(r => `
            <tr class="hover:bg-slate-800/40">
              <td class="whitespace-nowrap px-3 py-2 font-semibold text-white">
                ${r.asset.name}
                <span class="ml-1 text-[10px] font-normal text-slate-400">(${r.asset.assetType})</span>
              </td>
              <td class="whitespace-nowrap px-2 py-2">
                ${r.asset.role === "Dividend"
                  ? '<span class="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">Dividend</span>'
                  : '<span class="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-300">Growth</span>'}
              </td>
              <td class="whitespace-nowrap px-2 py-2 text-right">
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value="${r.weightPct}"
                  onchange="setPortfolioItemWeight(${r.asset.uid}, this.value)"
                  onkeydown="if(event.key==='Enter'){this.blur();}"
                  class="w-16 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-right font-mono text-xs font-bold text-cyan-300 focus:border-cyan-500 focus:outline-none"
                />
              </td>
              <td class="whitespace-nowrap px-2 py-2 text-right">
                <input
                  type="number"
                  min="0"
                  step="500"
                  value="${Math.round(r.amountSek)}"
                  onchange="setPortfolioItemAmount(${r.asset.uid}, this.value)"
                  onkeydown="if(event.key==='Enter'){this.blur();}"
                  class="w-24 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-right font-mono text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
                />
              </td>
              <td class="whitespace-nowrap px-2 py-2 text-right font-mono text-emerald-400">${formatInt(r.annualDivSek)} ${HOME_CUR}</td>
              <td data-avanza class="whitespace-nowrap px-2 py-2 text-right font-mono text-purple-300">${formatInt(r.creditSek)} ${HOME_CUR}</td>
              <td class="whitespace-nowrap px-2 py-2 text-center">
                <button type="button" onclick="togglePortfolioBasketItem(${r.asset.uid})" class="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] text-slate-400 hover:bg-rose-500/20 hover:text-rose-300">✕</button>
              </td>
            </tr>
          `).join("");
        }
      }

      const filteredAll = allAssets.filter(a => {
        if (portfolioState.search && !a.name.toLowerCase().includes(portfolioState.search.toLowerCase())) return false;
        const f = portfolioState.filter;
        if (f === "US_STOCKS") return a.assetType === "Stock" && isUsStock(a.raw);
        if (f === "BANKS") return a.assetType === "Stock" && a.category === "Banks & Financials";
        if (f === "DIVIDEND_ALL") return (a.assetType === "Stock" || a.assetType === "ETF") && (Number(a.raw.divYield) || 0) >= 3.0;
        if (f === "HIGH_DIV_80") return (a.assetType === "Stock" || a.assetType === "ETF") && (Number(a.raw.divYield) || 0) >= 3.0 && a.leverage >= 80;
        if (f === "INVESTMENT") return a.assetType === "Stock" && a.category === "Investment Companies";
        if (f === "REAL_ESTATE") return a.assetType === "Stock" && a.category === "Real Estate";
        if (f === "CHEAP_INDEX") return (a.assetType === "Fund" || a.assetType === "ETF") && (Number(a.raw.fee) || 0) <= 0.33;
        if (f === "SMALL_CAP") return a.assetType === "Fund" && a.category === "Small Cap";
        if (f === "ETFS_ONLY") return a.assetType === "ETF";
        if (f === "MY_HOLDINGS") return a.holding === true || holdingsState.items.some(h => h.uid === a.uid);
        return true;
      });

      setTxt("p6040ShownCount", String(filteredAll.length));
      const pTbody = document.getElementById("p6040TableBody");
      if (pTbody) {
        if (filteredAll.length === 0) {
          pTbody.innerHTML = `<tr><td colspan="10" class="px-4 py-6 text-center text-xs text-slate-400">No securities match your current filter.</td></tr>`;
        } else {
          const basketSet = new Set(portfolioState.basketIds);
          pTbody.innerHTML = filteredAll.map(a => {
            const inBasket = basketSet.has(a.uid);
            const divY = Number(a.raw.divYield) || 0;
            const yieldCol = (a.assetType === "Stock" || (a.assetType === "ETF" && divY > 0))
              ? `<span class="font-bold ${divY >= 3 ? 'text-emerald-400' : 'text-slate-300'}">${formatNum(divY, 2)}% yield</span>`
              : `<span class="${getPctColorClass(a.raw.y5)}">${formatPct(a.raw.y5)} (5Y)</span>`;

            const peFeeCol = a.assetType === "Stock"
              ? (a.raw.pe !== null && a.raw.pe !== undefined ? `${formatNum(a.raw.pe, 1)}x P/E` : '—')
              : `${formatNum(a.raw.fee ?? 0, 2)}% fee`;

            const thirdMetricCol = a.assetType === "Stock"
              ? (a.raw.roe !== null && a.raw.roe !== undefined ? `${formatNum(a.raw.roe, 1)}% ROE` : '—')
              : (a.assetType === "Fund"
                ? (a.raw.sharpe !== null && a.raw.sharpe !== undefined ? `${formatNum(a.raw.sharpe, 2)} Sharpe` : '—')
                : `${formatNum(a.raw.spread ?? 0, 2)}% spread`);

            return `
              <tr class="hover:bg-slate-800/40 transition-colors ${inBasket ? 'bg-cyan-950/15' : ''}">
                <td class="sticky left-0 z-10 bg-slate-900/95 px-3 py-2.5 text-center">
                  <input type="checkbox" ${inBasket ? 'checked' : ''} onchange="togglePortfolioBasketItem(${a.uid})" class="h-4 w-4 rounded border-slate-600 bg-slate-800 text-cyan-500 focus:ring-0" />
                </td>
                <td class="sticky left-12 z-10 whitespace-nowrap bg-slate-900/95 px-3 py-2.5 font-semibold text-white">
                  ${a.assetType === 'Stock' && isUsStock(a.raw) ? '<span class="tag-us">US</span> ' : ''}${a.name}
                  ${a.holding ? '<span class="ml-1.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">OWNED</span>' : ''}
                </td>
                <td class="whitespace-nowrap px-3 py-2.5 text-slate-300">${a.assetType}</td>
                <td class="whitespace-nowrap px-3 py-2.5">
                  ${a.role === "Dividend"
                    ? '<span class="rounded bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">Dividend (40%)</span>'
                    : '<span class="rounded bg-cyan-500/20 px-2 py-0.5 text-[11px] font-semibold text-cyan-300">Growth (60%)</span>'}
                </td>
                <td class="whitespace-nowrap px-3 py-2.5 text-slate-400">${a.category}</td>
                <td class="whitespace-nowrap px-3 py-2.5 text-right font-mono">${yieldCol}</td>
                <td class="whitespace-nowrap px-3 py-2.5 text-right font-mono text-slate-300">${peFeeCol}</td>
                <td class="whitespace-nowrap px-3 py-2.5 text-right font-mono text-slate-300">${thirdMetricCol}</td>
                <td data-avanza class="whitespace-nowrap px-3 py-2.5 text-right font-mono font-semibold text-purple-300">${a.leverage}%</td>
                <td data-avanza class="whitespace-nowrap px-3 py-2.5 text-center">${a.rateDiscount ? '<span class="rounded bg-emerald-500/20 px-1.5 py-0.5 font-semibold text-emerald-300">Yes</span>' : '<span class="text-slate-500">No</span>'}</td>
              </tr>
            `;
          }).join("");
        }
      }

      try {
        renderDividendCalendarSection(
          basketItems.map(r => ({ asset: r.asset, annualDivSek: r.annualDivSek })),
          {
            peakBadgeId: "p6040DivCalPeakBadge",
            avgMonthlyId: "p6040DivCalAvgMonthly",
            gridId: "p6040DividendCalendarGrid",
            chartId: "p6040DividendCalendarChart",
            chartVar: "p6040DividendCalendarChart",
            stackedByAsset: false
          }
        );
      } catch (calErr) {
        console.warn("60/40 dividend calendar warning:", calErr);
      }
    }
