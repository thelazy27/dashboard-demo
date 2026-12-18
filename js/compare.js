    // =========================================================================
    // 9. VIEW 5: COMPARISON, HISTORY & DCF CALCULATOR
    // =========================================================================
    function populateCompareDropdowns() {
      const usStocks = STOCKS_DATA.filter(s => isUsStock(s));
      const seStocks = STOCKS_DATA.filter(s => stockMarket(s) === "SE");
      const otherStocks = STOCKS_DATA.filter(s => stockMarket(s) === "EU");

      const usOpts = usStocks.map(s => `<option value="${s.id}">${dhEsc(s.name)} (Stock)</option>`).join("");
      const seOpts = seStocks.map(s => `<option value="${s.id}">${dhEsc(s.name)} (Stock)</option>`).join("");
      const nordicOpts = otherStocks.map(s => `<option value="${s.id}">${dhEsc(s.name)} (Stock)</option>`).join("");
      const fundOpts = FUNDS_DATA.map(f => `<option value="${f.id}">${dhEsc(f.name)} (Fund)</option>`).join("");
      const etfOpts = ETFS_DATA.map(e => `<option value="${e.id}">${dhEsc(e.name)} (ETF)</option>`).join("");

      const groupsHtml = `
        ${usStocks.length > 0 ? `<optgroup label="US Stocks (${usStocks.length})">${usOpts}</optgroup>` : ''}
        <optgroup label="Swedish Stocks (${seStocks.length})">${seOpts}</optgroup>
        ${otherStocks.length > 0 ? `<optgroup label="Other European Stocks (${otherStocks.length})">${nordicOpts}</optgroup>` : ''}
        <optgroup label="Funds (${FUNDS_DATA.length})">${fundOpts}</optgroup>
        <optgroup label="ETFs (${ETFS_DATA.length})">${etfOpts}</optgroup>
      `;

      [0, 1, 2, 3].forEach(idx => {
        const sel = document.getElementById(`compareSlot${idx}`);
        if (!sel) return;
        const noneOpt = idx >= 2 ? `<option value="">— None —</option>` : "";
        sel.innerHTML = noneOpt + groupsHtml;
        const curId = compareState.slots[idx];
        sel.value = curId !== null && curId !== undefined ? String(curId) : "";
      });
    }

    window.setCompareSlotWeight = function(slotIdx, rawVal) {
      const clean = Math.max(0, Math.min(100, parseFloat(String(rawVal).replace(",", ".")) || 0));
      compareState.weights[slotIdx] = Math.round(clean * 100) / 100;
      renderQuickCompareView();
    };

    function applyEqualCompareWeights() {
      const activeIndices = compareState.slots
        .map((id, idx) => (id !== null && id !== undefined ? idx : -1))
        .filter(idx => idx !== -1);
      compareState.weights = [0, 0, 0, 0];
      if (activeIndices.length > 0) {
        const each = Math.round((100 / activeIndices.length) * 100) / 100;
        activeIndices.forEach(idx => { compareState.weights[idx] = each; });
      }
      renderQuickCompareView();
    }

    function renderQuickCompareView() {
      const allAssets = getUnifiedAssets();
      const slotColors = ["#22d3ee", "#34d399", "#c084fc", "#fbbf24"];

      const activeEntries = compareState.slots
        .map((id, slotIdx) => {
          if (id === null || id === undefined) return null;
          const asset = allAssets.find(a => a.uid === id);
          if (!asset) return null;
          return {
            slotIdx,
            asset,
            weight: Math.max(0, Number(compareState.weights[slotIdx]) || 0),
            color: slotColors[slotIdx]
          };
        })
        .filter(Boolean);

      const cap = Math.max(1000, Number(compareState.totalCapital) || 100000);
      const totalWeight = activeEntries.reduce((s, e) => s + e.weight, 0);

      const sumBadge = document.getElementById("compareSummaryBadge");
      if (sumBadge) sumBadge.textContent = `${activeEntries.length} securities selected`;

      const totWBadge = document.getElementById("compareTotalWeightBadge");
      if (totWBadge) {
        const isExact = Math.abs(totalWeight - 100) < 0.25;
        totWBadge.textContent = `Total: ${formatNum(totalWeight, 1)}%`;
        totWBadge.className = isExact
          ? "rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 font-mono text-xs font-semibold text-emerald-300"
          : "rounded-xl border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 font-mono text-xs font-semibold text-amber-300";
      }

      const thead = document.getElementById("quickCompareThead");
      const tbody = document.getElementById("quickCompareTbody");

      if (thead && tbody) {
        thead.innerHTML = `
          <tr class="border-b border-slate-800 bg-slate-950/70 text-[11px] font-semibold text-slate-400">
            <th class="px-4 py-3">Metric</th>
            ${activeEntries.map(e => `
              <th class="px-4 py-3 text-right" style="color: ${e.color}">
                <div>${e.asset.assetType === 'Stock' && isUsStock(e.asset.raw) ? '<span class="tag-us">US</span> ' : ''}${dhEsc(e.asset.name)}</div>
                <div class="text-[10px] font-normal text-slate-400">${e.asset.assetType} • ${dhEsc(e.asset.category)}</div>
              </th>
            `).join("")}
          </tr>
        `;

        const bestMax = vals => {
          const valid = vals.filter(v => v !== null && v !== undefined && !isNaN(v));
          return valid.length > 0 ? Math.max(...valid) : null;
        };
        const bestMinPos = vals => {
          const valid = vals.filter(v => v !== null && v !== undefined && !isNaN(v) && v > 0);
          return valid.length > 0 ? Math.min(...valid) : null;
        };

        const divYields = activeEntries.map(e => e.asset.assetType === "Fund" ? null : (e.asset.raw.divYield ?? null));
        const peVals = activeEntries.map(e => e.asset.assetType === "Stock" ? (e.asset.raw.pe ?? null) : null);
        const roeVals = activeEntries.map(e => e.asset.assetType === "Stock" ? (e.asset.raw.roe ?? null) : null);
        const feeVals = activeEntries.map(e => (e.asset.assetType === "Fund" || e.asset.assetType === "ETF") ? (e.asset.raw.fee ?? null) : null);
        const y1Vals = activeEntries.map(e => e.asset.raw.y1 ?? null);
        const y5Vals = activeEntries.map(e => e.asset.raw.y5 ?? null);
        const ltvVals = activeEntries.map(e => e.asset.leverage ?? null);

        const maxDiv = bestMax(divYields);
        const minPe = bestMinPos(peVals);
        const maxRoe = bestMax(roeVals);
        const minFee = bestMinPos(feeVals);
        const maxY1 = bestMax(y1Vals);
        const maxY5 = bestMax(y5Vals);
        const maxLtv = bestMax(ltvVals);

        const starIf = (val, target) => (val !== null && target !== null && Math.abs(val - target) < 0.001)
          ? ' <span class="text-emerald-400">★</span>'
          : '';

        tbody.innerHTML = `
          <tr class="bg-slate-950/40">
            <td class="px-4 py-2.5 font-medium text-slate-300">Target Weight (%)</td>
            ${activeEntries.map(e => `
              <td class="px-4 py-2.5 text-right">
                <input type="number" min="0" max="100" step="1" value="${e.weight}" onchange="setCompareSlotWeight(${e.slotIdx}, this.value)" class="w-16 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-right font-mono text-xs font-bold text-cyan-300 focus:border-cyan-500 focus:outline-none" /> %
              </td>
            `).join("")}
          </tr>
          <tr>
            <td class="px-4 py-2.5 font-medium text-slate-300">Allocated Capital (${HOME_CUR})</td>
            ${activeEntries.map(e => `<td class="px-4 py-2.5 text-right font-mono font-semibold text-white">${formatInt(cap * (e.weight / 100))} ${HOME_CUR}</td>`).join("")}
          </tr>
          <tr>
            <td class="px-4 py-2.5 font-medium text-slate-300">Last Price / NAV</td>
            ${activeEntries.map(e => {
              const p = getHoldingUnitPrice(e.asset);
              const cur = getHoldingCurrency(e.asset);
              return `<td class="px-4 py-2.5 text-right font-mono text-slate-200">${p !== null ? `${formatNum(p, 2)} ${cur}` : '—'}</td>`;
            }).join("")}
          </tr>
          <tr>
            <td class="px-4 py-2.5 font-medium text-slate-300">Intraday Range (Low – High)</td>
            ${activeEntries.map(e => {
              const r = e.asset.raw;
              return `<td class="px-4 py-2.5 text-right font-mono text-slate-400">${r.low !== undefined && r.low !== null && r.high !== null ? `${formatNum(r.low, 2)} – ${formatNum(r.high, 2)}` : '—'}</td>`;
            }).join("")}
          </tr>
          <tr>
            <td class="px-4 py-2.5 font-medium text-slate-300">Dividend Yield (%)</td>
            ${activeEntries.map((e, idx) => {
              const v = divYields[idx];
              return `<td class="px-4 py-2.5 text-right font-mono font-bold ${v !== null && v >= 3 ? 'text-emerald-400' : 'text-slate-200'}">${v !== null ? formatNum(v, 2) + '%' + starIf(v, maxDiv) : '—'}</td>`;
            }).join("")}
          </tr>
          <tr>
            <td class="px-4 py-2.5 font-medium text-slate-300">Payout Frequency</td>
            ${activeEntries.map(e => `<td class="px-4 py-2.5 text-right">${e.asset.assetType === "Stock" ? getFreqBadgeHtml(e.asset.raw.divFreq) : '<span class="text-slate-500">—</span>'}</td>`).join("")}
          </tr>
          <tr>
            <td class="px-4 py-2.5 font-medium text-slate-300">P/E Ratio (Stocks)</td>
            ${activeEntries.map((e, idx) => {
              const v = peVals[idx];
              return `<td class="px-4 py-2.5 text-right font-mono text-slate-200">${v !== null ? formatNum(v, 2) + 'x' + starIf(v, minPe) : '—'}</td>`;
            }).join("")}
          </tr>
          <tr>
            <td class="px-4 py-2.5 font-medium text-slate-300">ROE % (Stocks)</td>
            ${activeEntries.map((e, idx) => {
              const v = roeVals[idx];
              return `<td class="px-4 py-2.5 text-right font-mono ${getPctColorClass(v)}">${v !== null ? formatNum(v, 1) + '%' + starIf(v, maxRoe) : '—'}</td>`;
            }).join("")}
          </tr>
          <tr>
            <td class="px-4 py-2.5 font-medium text-slate-300">Ongoing Fee % (Funds / ETFs)</td>
            ${activeEntries.map((e, idx) => {
              const v = feeVals[idx];
              return `<td class="px-4 py-2.5 text-right font-mono text-cyan-300">${v !== null ? formatNum(v, 2) + '%' + starIf(v, minFee) : '—'}</td>`;
            }).join("")}
          </tr>
          <tr>
            <td class="px-4 py-2.5 font-medium text-slate-300">1-Year Return (1Y)</td>
            ${activeEntries.map((e, idx) => {
              const v = y1Vals[idx];
              return `<td class="px-4 py-2.5 text-right font-mono font-semibold ${getPctColorClass(v)}">${formatPct(v)}${starIf(v, maxY1)}</td>`;
            }).join("")}
          </tr>
          <tr>
            <td class="px-4 py-2.5 font-medium text-slate-300">5-Year Return (5Y)</td>
            ${activeEntries.map((e, idx) => {
              const v = y5Vals[idx];
              return `<td class="px-4 py-2.5 text-right font-mono font-bold ${getPctColorClass(v)}">${formatPct(v)}${starIf(v, maxY5)}</td>`;
            }).join("")}
          </tr>
          <tr data-avanza>
            <td class="px-4 py-2.5 font-medium text-slate-300">Avanza Loan-to-Value (LTV)</td>
            ${activeEntries.map((e, idx) => {
              const v = ltvVals[idx];
              return `<td class="px-4 py-2.5 text-right font-mono font-semibold text-purple-300">${v}%${starIf(v, maxLtv)}</td>`;
            }).join("")}
          </tr>
          <tr data-avanza>
            <td class="px-4 py-2.5 font-medium text-slate-300">Margin Rate Discount</td>
            ${activeEntries.map(e => `<td class="px-4 py-2.5 text-right">${e.asset.rateDiscount ? '<span class="rounded bg-emerald-500/20 px-1.5 py-0.5 font-semibold text-emerald-300">Yes</span>' : '<span class="text-slate-500">No</span>'}</td>`).join("")}
          </tr>
        `;
      }

      // Visual Strength Chart
      if (typeof Chart !== "undefined") {
        const qCanvas = document.getElementById("quickCompareChart");
        const qCtx = qCanvas ? qCanvas.getContext("2d") : null;
        if (qCtx) {
          if (quickCompareChartInstance) quickCompareChartInstance.destroy();
          quickCompareChartInstance = new Chart(qCtx, {
            type: "bar",
            data: {
              // Three numbers on the same scale (percent a year), so no bar dwarfs the others.
              labels: ["Dividend yield", "Last 12 months", "Last 5 years, per year"],
              datasets: activeEntries.map(e => {
                const r = e.asset.raw, y5 = Number(r.y5);
                const cagr = r.y5 === null || r.y5 === undefined || !isFinite(y5) || y5 <= -100 ? null : (Math.pow(1 + y5 / 100, 1 / 5) - 1) * 100;
                return {
                  label: e.asset.name.length > 20 ? e.asset.name.slice(0, 18) + "…" : e.asset.name,
                  data: [e.asset.assetType === "Fund" ? null : (r.divYield || 0), r.y1 ?? null, cagr],
                  backgroundColor: e.color + "cc",
                  borderRadius: 5
                };
              })
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              plugins: {
                legend: { position: "bottom", labels: { color: "#cbd5e1", font: { size: 12 } } },
                tooltip: { callbacks: { label: c => " " + c.dataset.label + ": " + (c.raw === null ? "no data" : formatNum(c.raw, 2) + "%") } }
              },
              scales: {
                x: { grid: { display: false }, ticks: { color: "#94a3b8", font: { size: 12 } } },
                y: { grid: { color: "rgba(51,65,85,0.35)" }, ticks: { color: "#94a3b8", font: { size: 12 }, callback: v => `${v}%` } }
              }
            }
          });
        }
      }

      // Advisor Quick Takeaways — Category Champions, Risk Alerts & Basket Verdict
      const takeEl = document.getElementById("quickCompareTakeaways");
      if (takeEl && activeEntries.length > 0) {
        const cards = [];

        // 1. Cash Flow & Dividend Champion
        const yielders = activeEntries.filter(e => e.asset.assetType !== "Fund" && (e.asset.raw.divYield || 0) > 0);
        if (yielders.length > 0) {
          const bestYield = [...yielders].sort((a, b) => (b.asset.raw.divYield || 0) - (a.asset.raw.divYield || 0))[0];
          const freqTxt = bestYield.asset.assetType === "Stock" && bestYield.asset.raw.divFreq > 0 ? ` • ${bestYield.asset.raw.divFreq}x/yr` : "";
          cards.push(`
            <div class="rounded-xl border border-emerald-500/25 bg-slate-950/75 p-2.5">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] font-bold text-emerald-400">💰 Cash Yield</span>
                <span class="font-mono text-xs font-bold text-emerald-300">${formatNum(bestYield.asset.raw.divYield, 2)}%${freqTxt}</span>
              </div>
              <div class="mt-0.5 font-semibold text-white">${dhEsc(bestYield.asset.name)}</div>
            </div>
          `);
        }

        // 2. Valuation / Low Fee Champion (adapts cleanly to Stocks vs Funds/ETFs)
        const stocksOnly = activeEntries.filter(e => e.asset.assetType === "Stock" && e.asset.raw.pe !== null && e.asset.raw.pe > 0);
        const fundsEtfsOnly = activeEntries.filter(e => (e.asset.assetType === "Fund" || e.asset.assetType === "ETF") && e.asset.raw.fee !== null && e.asset.raw.fee !== undefined);
        if (stocksOnly.length > 0 && fundsEtfsOnly.length === 0) {
          const cheapestPe = [...stocksOnly].sort((a, b) => a.asset.raw.pe - b.asset.raw.pe)[0];
          const pbExtra = cheapestPe.asset.raw.pb !== null ? ` • P/B ${formatNum(cheapestPe.asset.raw.pb, 2)}x` : "";
          cards.push(`
            <div class="rounded-xl border border-cyan-500/25 bg-slate-950/75 p-2.5">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] font-bold text-cyan-400">🏷️ Best Valuation</span>
                <span class="font-mono text-xs font-bold text-cyan-300">P/E ${formatNum(cheapestPe.asset.raw.pe, 2)}x${pbExtra}</span>
              </div>
              <div class="mt-0.5 font-semibold text-white">${dhEsc(cheapestPe.asset.name)}</div>
            </div>
          `);
        } else if (fundsEtfsOnly.length > 0) {
          const lowestFee = [...fundsEtfsOnly].sort((a, b) => a.asset.raw.fee - b.asset.raw.fee)[0];
          cards.push(`
            <div class="rounded-xl border border-cyan-500/25 bg-slate-950/75 p-2.5">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] font-bold text-cyan-400">🏷️ Lowest Fee</span>
                <span class="font-mono text-xs font-bold text-cyan-300">${formatNum(lowestFee.asset.raw.fee, 2)}% / yr</span>
              </div>
              <div class="mt-0.5 font-semibold text-white">${dhEsc(lowestFee.asset.name)}</div>
            </div>
          `);
        }

        // 3. Quality / Risk-Adjusted Champion (ROE for Stocks, Sharpe for Funds, Tightest Spread for ETFs)
        const roeEntries = activeEntries.filter(e => e.asset.assetType === "Stock" && e.asset.raw.roe !== null);
        const sharpeEntries = activeEntries.filter(e => e.asset.assetType === "Fund" && e.asset.raw.sharpe !== null);
        const spreadEntries = activeEntries.filter(e => e.asset.assetType === "ETF" && e.asset.raw.spread !== null);
        if (roeEntries.length > 0 && sharpeEntries.length === 0) {
          const topRoe = [...roeEntries].sort((a, b) => b.asset.raw.roe - a.asset.raw.roe)[0];
          cards.push(`
            <div class="rounded-xl border border-indigo-500/25 bg-slate-950/75 p-2.5">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] font-bold text-indigo-300">⭐ Profitability (ROE)</span>
                <span class="font-mono text-xs font-bold text-indigo-200">${formatNum(topRoe.asset.raw.roe, 1)}%</span>
              </div>
              <div class="mt-0.5 font-semibold text-white">${dhEsc(topRoe.asset.name)}</div>
            </div>
          `);
        } else if (sharpeEntries.length > 0) {
          const topSharpe = [...sharpeEntries].sort((a, b) => b.asset.raw.sharpe - a.asset.raw.sharpe)[0];
          cards.push(`
            <div class="rounded-xl border border-indigo-500/25 bg-slate-950/75 p-2.5">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] font-bold text-indigo-300">⭐ Risk-Adjusted (Sharpe)</span>
                <span class="font-mono text-xs font-bold text-indigo-200">${formatNum(topSharpe.asset.raw.sharpe, 2)}</span>
              </div>
              <div class="mt-0.5 font-semibold text-white">${dhEsc(topSharpe.asset.name)}</div>
            </div>
          `);
        } else if (spreadEntries.length > 0) {
          const bestSpread = [...spreadEntries].sort((a, b) => a.asset.raw.spread - b.asset.raw.spread)[0];
          cards.push(`
            <div class="rounded-xl border border-indigo-500/25 bg-slate-950/75 p-2.5">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] font-bold text-indigo-300">⭐ Tightest Spread</span>
                <span class="font-mono text-xs font-bold text-indigo-200">${formatNum(bestSpread.asset.raw.spread, 2)}%</span>
              </div>
              <div class="mt-0.5 font-semibold text-white">${dhEsc(bestSpread.asset.name)}</div>
            </div>
          `);
        }

        // 4. Historical Growth & Recent Momentum Champion (5Y + 1Y)
        const with5y = activeEntries.filter(e => e.asset.raw.y5 !== null && e.asset.raw.y5 !== undefined);
        const with1y = activeEntries.filter(e => e.asset.raw.y1 !== null && e.asset.raw.y1 !== undefined);
        if (with5y.length > 0) {
          const best5y = [...with5y].sort((a, b) => b.asset.raw.y5 - a.asset.raw.y5)[0];
          const best1y = with1y.length > 0 ? [...with1y].sort((a, b) => b.asset.raw.y1 - a.asset.raw.y1)[0] : null;
          const sub1y = best1y && best1y.asset.uid !== best5y.asset.uid
            ? `<div class="mt-0.5 text-[11px] text-slate-400">1Y Momentum leader: <span class="text-slate-200 font-medium">${best1y.asset.name}</span> (${formatPct(best1y.asset.raw.y1)})</div>`
            : "";
          cards.push(`
            <div class="rounded-xl border border-blue-500/25 bg-slate-950/75 p-2.5">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] font-bold text-blue-300">🚀 5Y Growth Leader</span>
                <span class="font-mono text-xs font-bold ${getPctColorClass(best5y.asset.raw.y5)}">${formatPct(best5y.asset.raw.y5)}</span>
              </div>
              <div class="mt-0.5 font-semibold text-white">${best5y.asset.name}</div>
              ${sub1y}
            </div>
          `);
        } else if (with1y.length > 0) {
          const best1y = [...with1y].sort((a, b) => b.asset.raw.y1 - a.asset.raw.y1)[0];
          cards.push(`
            <div class="rounded-xl border border-blue-500/25 bg-slate-950/75 p-2.5">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] font-bold text-blue-300">🚀 1Y Momentum</span>
                <span class="font-mono text-xs font-bold ${getPctColorClass(best1y.asset.raw.y1)}">${formatPct(best1y.asset.raw.y1)}</span>
              </div>
              <div class="mt-0.5 font-semibold text-white">${best1y.asset.name}</div>
            </div>
          `);
        }

        // 5. Lowest Risk & Avanza Collateral LTV Champion
        const volEntries = activeEntries.filter(e => e.asset.assetType === "Stock" && e.asset.raw.volatility !== null);
        const topLtvEntry = [...activeEntries].sort((a, b) => (b.asset.leverage || 0) - (a.asset.leverage || 0))[0];
        if (volEntries.length > 0) {
          const calmest = [...volEntries].sort((a, b) => a.asset.raw.volatility - b.asset.raw.volatility)[0];
          cards.push(`
            <div class="rounded-xl border border-teal-500/25 bg-slate-950/75 p-2.5">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] font-bold text-teal-300">🛡️ Lowest Volatility</span>
                <span class="font-mono text-xs font-bold text-teal-200">${formatNum(calmest.asset.raw.volatility, 1)}% vol<span data-avanza> • ${calmest.asset.leverage}% LTV</span></span>
              </div>
              <div class="mt-0.5 font-semibold text-white">${dhEsc(calmest.asset.name)}</div>
            </div>
          `);
        } else if (topLtvEntry) {
          cards.push(`
            <div data-avanza class="rounded-xl border border-teal-500/25 bg-slate-950/75 p-2.5">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] font-bold text-teal-300">🛡️ Top Avanza LTV</span>
                <span class="font-mono text-xs font-bold text-teal-200">${topLtvEntry.asset.leverage}% LTV</span>
              </div>
              <div class="mt-0.5 font-semibold text-white">${dhEsc(topLtvEntry.asset.name)}</div>
            </div>
          `);
        }

        // 6. Overall Balanced All-Rounder (Multi-Factor Rank Score)
        if (activeEntries.length >= 2) {
          const scored = activeEntries.map(e => {
            let pts = 0;
            const r = e.asset.raw;
            if (e.asset.assetType !== "Fund" && (r.divYield || 0) > 0) pts += Math.min(30, (r.divYield || 0) * 4);
            if (r.y5 !== null && r.y5 !== undefined) pts += Math.max(-15, Math.min(30, r.y5 * 0.25));
            else if (r.y1 !== null && r.y1 !== undefined) pts += Math.max(-10, Math.min(25, r.y1 * 0.6));
            if (e.asset.assetType === "Stock") {
              if (r.roe !== null) pts += Math.max(-10, Math.min(25, r.roe * 0.75));
              if (r.pe !== null && r.pe > 0) pts += Math.max(0, 20 - r.pe * 0.5);
            } else {
              const fee = r.fee !== null && r.fee !== undefined ? r.fee : 0.5;
              pts += Math.max(0, 22 - fee * 12);
              if (r.sharpe !== null && r.sharpe !== undefined) pts += Math.min(20, r.sharpe * 12);
            }
            pts += ((e.asset.leverage || 0) / 100) * 15;
            return { entry: e, pts };
          }).sort((a, b) => b.pts - a.pts);

          const overallWinner = scored[0].entry;
          cards.push(`
            <div class="rounded-xl border border-amber-500/35 bg-gradient-to-r from-amber-950/30 to-slate-950/80 p-2.5">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] font-bold text-amber-300">🏆 Best All-Rounder</span>
                <span class="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-200">Top Balanced Score</span>
              </div>
              <div class="mt-0.5 font-bold text-white">${dhEsc(overallWinner.asset.name)}</div>
              <div class="mt-0.5 text-[11px] text-slate-400">Best combined mix of return, yield/fee efficiency and quality<span data-avanza> and loan-to-value</span></div>
            </div>
          `);
        }

        // 7. Smart Risk / Concentration Alert
        const alerts = [];
        const uniqueCategories = new Set(activeEntries.map(e => e.asset.category));
        if (activeEntries.length >= 3 && uniqueCategories.size === 1) {
          alerts.push(`100% concentrated in <strong class="text-white">${[...uniqueCategories][0]}</strong> — consider adding an uncorrelated asset.`);
        }
        const highYieldWeakReturn = activeEntries.find(e => e.asset.assetType !== "Fund" && (e.asset.raw.divYield || 0) >= 6.5 && e.asset.raw.y5 !== null && e.asset.raw.y5 < -15);
        if (highYieldWeakReturn) {
          alerts.push(`<strong class="text-white">${dhEsc(highYieldWeakReturn.asset.name)}</strong> has high yield (${formatNum(highYieldWeakReturn.asset.raw.divYield, 2)}%) but negative 5Y price return (${formatPct(highYieldWeakReturn.asset.raw.y5)}) — check payout sustainability.`);
        }
        const highFeeFund = activeEntries.find(e => (e.asset.assetType === "Fund" || e.asset.assetType === "ETF") && (e.asset.raw.fee || 0) >= 1.40);
        if (highFeeFund) {
          alerts.push(`<strong class="text-white">${dhEsc(highFeeFund.asset.name)}</strong> charges <strong class="text-amber-300">${formatNum(highFeeFund.asset.raw.fee, 2)}%/yr</strong> — verify net alpha justifies the fee.`);
        }
        if (alerts.length > 0) {
          cards.push(`
            <div class="rounded-xl border border-rose-500/30 bg-rose-950/20 p-2.5 text-[11px] text-rose-200">
              <div class="font-bold text-rose-300">⚠️ Risk & Watchout Note</div>
              <p class="mt-0.5 leading-relaxed">${alerts[0]}</p>
            </div>
          `);
        }

        // 8. Weighted Basket Totals
        const blendedDiv = activeEntries.reduce((s, e) => s + (cap * (e.weight / 100)) * ((e.asset.raw.divYield || 0) / 100), 0);
        const blendedFee = activeEntries.reduce((s, e) => {
          const feePct = (e.asset.assetType === "Fund" || e.asset.assetType === "ETF") ? (e.asset.raw.fee || 0) : 0;
          return s + (cap * (e.weight / 100)) * (feePct / 100);
        }, 0);
        const blendedCredit = activeEntries.reduce((s, e) => s + (cap * (e.weight / 100)) * ((e.asset.leverage || 0) / 100), 0);
        const blendedYieldPct = cap > 0 ? (blendedDiv / cap) * 100 : 0;

        cards.push(`
          <div class="rounded-xl border border-purple-500/30 bg-slate-950/80 p-3">
            <div class="text-[11px] font-bold text-purple-300">📊 Weighted Basket (${formatInt(cap)} ${HOME_CUR})</div>
            <div class="mt-1.5 grid grid-cols-3 gap-2 text-center font-mono">
              <div class="rounded-lg bg-slate-900/90 p-1.5">
                <div class="font-sans text-[10px] text-slate-400">Div./yr</div>
                <div class="text-xs font-bold text-emerald-400">${formatInt(blendedDiv)} ${CUR_SHORT}</div>
                <div class="text-[10px] text-slate-500">${formatNum(blendedYieldPct, 2)}%</div>
              </div>
              <div class="rounded-lg bg-slate-900/90 p-1.5">
                <div class="font-sans text-[10px] text-slate-400">Fees/yr</div>
                <div class="text-xs font-bold text-amber-300">${formatInt(blendedFee)} ${CUR_SHORT}</div>
                <div class="text-[10px] text-slate-500">${formatNum(cap > 0 ? (blendedFee / cap) * 100 : 0, 2)}%</div>
              </div>
              <div data-avanza class="rounded-lg bg-slate-900/90 p-1.5">
                <div class="font-sans text-[10px] text-slate-400">LTV Credit</div>
                <div class="text-xs font-bold text-purple-300">${formatInt(blendedCredit)} ${CUR_SHORT}</div>
                <div class="text-[10px] text-slate-500">${Math.round(cap > 0 ? (blendedCredit / cap) * 100 : 0)}%</div>
              </div>
            </div>
          </div>
        `);

        takeEl.innerHTML = cards.join("");
      }

      // Side-by-Side 12-Month Dividend Calendar in Comparison View
      renderDividendCalendarSection(
        activeEntries.map(e => ({
          asset: e.asset,
          color: e.color,
          annualDivSek: e.asset.assetType === "Fund"
            ? 0
            : (cap * (e.weight / 100)) * ((Number(e.asset.raw.divYield) || 0) / 100)
        })),
        {
          peakBadgeId: "compareDivCalPeakBadge",
          avgMonthlyId: "compareDivCalAvgMonthly",
          gridId: "compareDividendCalendarGrid",
          chartId: "compareDividendCalendarChart",
          chartVar: "compareDividendCalendarChart",
          stackedByAsset: true
        }
      );

      // Historical Matrix & Chart
      const histPeriods = [
        { key: "d1", label: "1 Day (1D)" },
        { key: "w1", label: "1 Week (1W)" },
        { key: "m1", label: "1 Month (1M)" },
        { key: "m3", label: "3 Months (3M)" },
        { key: "m6", label: "6 Months (6M)" },
        { key: "ytd", label: "Year to Date (YTD)" },
        { key: "y1", label: "1 Year (1Y)" },
        { key: "y3", label: "3 Years (3Y)" },
        { key: "y5", label: "5 Years (5Y)" }
      ];

      const hThead = document.getElementById("histCompareThead");
      const hTbody = document.getElementById("histCompareTbody");
      const startCap = Math.max(1000, Number(compareState.histStartCapital) || 100000);

      if (hThead && hTbody) {
        hThead.innerHTML = `
          <tr class="border-b border-slate-800 bg-slate-900/90 text-[10px] font-semibold text-slate-400">
            <th class="px-3 py-2.5">Period</th>
            ${activeEntries.map(e => `<th class="px-3 py-2.5 text-right" style="color: ${e.color}">${e.asset.name.length > 18 ? e.asset.name.slice(0, 16) + '…' : e.asset.name}</th>`).join("")}
          </tr>
        `;

        const periodRowsHtml = histPeriods.map(p => {
          const vals = activeEntries.map(e => e.asset.raw[p.key] ?? null);
          const valid = vals.filter(v => v !== null && !isNaN(v));
          const best = valid.length > 0 ? Math.max(...valid) : null;
          return `
            <tr class="hover:bg-slate-800/30">
              <td class="px-3 py-2 font-medium text-slate-300">${p.label}</td>
              ${activeEntries.map((e, idx) => {
                const v = vals[idx];
                const isBest = v !== null && best !== null && Math.abs(v - best) < 0.001;
                return `<td class="px-3 py-2 text-right font-mono ${getPctColorClass(v)} ${isBest ? 'font-bold' : ''}">${formatPct(v)}${isBest ? ' <span class="text-emerald-400">★</span>' : ''}</td>`;
              }).join("")}
            </tr>
          `;
        }).join("");

        const cagrRowHtml = `
          <tr class="bg-slate-900/60 font-semibold">
            <td class="px-3 py-2 text-cyan-300">5Y CAGR (Annualized)</td>
            ${activeEntries.map(e => {
              const y5 = e.asset.raw.y5;
              if (y5 === null || y5 === undefined || y5 <= -100) return `<td class="px-3 py-2 text-right font-mono text-slate-500">—</td>`;
              const cagr = (Math.pow(1 + y5 / 100, 1 / 5) - 1) * 100;
              return `<td class="px-3 py-2 text-right font-mono ${getPctColorClass(cagr)}">${formatPct(cagr)}/yr</td>`;
            }).join("")}
          </tr>
          <tr class="bg-slate-950/80 font-bold">
            <td class="px-3 py-2.5 text-white">End Value (${formatInt(startCap)} ${HOME_CUR} 5Y ago)</td>
            ${activeEntries.map(e => {
              const y5 = e.asset.raw.y5;
              if (y5 === null || y5 === undefined) return `<td class="px-3 py-2.5 text-right font-mono text-slate-500">—</td>`;
              const endVal = startCap * (1 + y5 / 100);
              return `<td class="px-3 py-2.5 text-right font-mono text-emerald-300">${formatInt(endVal)} ${HOME_CUR}</td>`;
            }).join("")}
          </tr>
        `;

        hTbody.innerHTML = periodRowsHtml + cagrRowHtml;
      }

      if (typeof Chart !== "undefined") {
        const hCanvas = document.getElementById("historicalCompareChart");
        const hCtx = hCanvas ? hCanvas.getContext("2d") : null;
        if (hCtx) {
          if (historicalCompareChartInstance) historicalCompareChartInstance.destroy();
          const isCapitalMode = compareState.histChartMode === "capital";

          const titleEl = document.getElementById("histChartTitle");
          const subEl = document.getElementById("histChartSubtitle");
          if (titleEl) titleEl.textContent = isCapitalMode
            ? `Growth of ${formatInt(startCap)} ${HOME_CUR} Over 5 Years`
            : "Return Profile by Timeframe (1M → 5Y)";
          if (subEl) subEl.textContent = isCapitalMode
            ? "Estimated trajectory from 5 years ago to today based on cumulative period returns"
            : "Shows cumulative percentage return through today for selected securities";

          if (isCapitalMode) {
            const labels = ["5Y Ago", "3Y Ago", "1Y Ago", "6M Ago", "Today"];
            historicalCompareChartInstance = new Chart(hCtx, {
              type: "line",
              data: {
                labels,
                datasets: activeEntries.map(e => {
                  const r = e.asset.raw;
                  const endVal = r.y5 !== null && r.y5 !== undefined ? startCap * (1 + r.y5 / 100) : startCap;
                  const val3y = r.y3 !== null && r.y3 !== undefined ? endVal / (1 + r.y3 / 100) : null;
                  const val1y = r.y1 !== null && r.y1 !== undefined ? endVal / (1 + r.y1 / 100) : null;
                  const val6m = r.m6 !== null && r.m6 !== undefined ? endVal / (1 + r.m6 / 100) : null;
                  return {
                    label: e.asset.name.length > 22 ? e.asset.name.slice(0, 20) + "…" : e.asset.name,
                    data: [startCap, val3y, val1y, val6m, endVal],
                    borderColor: e.color,
                    backgroundColor: e.color + "33",
                    tension: 0.25,
                    spanGaps: true
                  };
                })
              },
              options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                  legend: { position: "bottom", labels: { color: "#cbd5e1", font: { size: 12 } } },
                  tooltip: { callbacks: { label: c => " " + c.dataset.label + ": " + (c.raw === null ? "no data" : formatInt(c.raw) + " " + HOME_CUR) } }
                },
                scales: {
                  x: { grid: { color: "rgba(51,65,85,0.25)" }, ticks: { color: "#94a3b8", font: { size: 12 } } },
                  y: { grid: { color: "rgba(51,65,85,0.35)" }, ticks: { color: "#94a3b8", font: { size: 12 }, callback: v => `${formatInt(v)} ${CUR_SHORT}` } }
                }
              }
            });
          } else {
            const chartKeys = ["m1", "m3", "m6", "ytd", "y1", "y3", "y5"];
            const chartLabels = ["1M", "3M", "6M", "YTD", "1Y", "3Y", "5Y"];
            historicalCompareChartInstance = new Chart(hCtx, {
              type: "bar",
              data: {
                labels: chartLabels,
                datasets: activeEntries.map(e => ({
                  label: e.asset.name.length > 22 ? e.asset.name.slice(0, 20) + "…" : e.asset.name,
                  data: chartKeys.map(k => e.asset.raw[k] ?? null),
                  backgroundColor: e.color + "cc",
                  borderRadius: 4
                }))
              },
              options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                  legend: { position: "bottom", labels: { color: "#cbd5e1", font: { size: 12 } } },
                  tooltip: { callbacks: { label: c => " " + c.dataset.label + ": " + (c.raw === null ? "no data" : formatPct(c.raw)) } }
                },
                scales: {
                  x: { grid: { display: false }, ticks: { color: "#94a3b8", font: { size: 12 } } },
                  y: { grid: { color: "rgba(51,65,85,0.35)" }, ticks: { color: "#94a3b8", font: { size: 12 }, callback: v => `${v}%` } }
                }
              }
            });
          }
        }
      }
    }

    function calculateSimpleDCF() {
      const fcf0 = parseFloat(document.getElementById("dcfFcf")?.value) || 0;
      const g = (parseFloat(document.getElementById("dcfGrowth")?.value) || 0) / 100;
      const r = Math.max(0.01, (parseFloat(document.getElementById("dcfDiscount")?.value) || 10) / 100);
      const gTerm = (parseFloat(document.getElementById("dcfTerminal")?.value) || 0) / 100;
      const netDebt = parseFloat(document.getElementById("dcfNetDebt")?.value) || 0;
      const shares = Math.max(0.001, parseFloat(document.getElementById("dcfShares")?.value) || 1);
      const mos = (parseFloat(document.getElementById("dcfMos")?.value) || 0) / 100;

      const mosLabel = document.getElementById("dcfMosLabel");
      if (mosLabel) mosLabel.textContent = `${Math.round(mos * 100)}%`;

      let pv5 = 0;
      let fcfT = fcf0;
      for (let t = 1; t <= 5; t++) {
        fcfT = fcfT * (1 + g);
        pv5 += fcfT / Math.pow(1 + r, t);
      }

      const setTxt = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
      const warn = document.getElementById("dcfWarning");
      const impossible = r - gTerm < 0.00999; // the formula has no meaningful answer when growth reaches the discount rate
      if (warn) {
        warn.classList.toggle("hidden", !impossible);
        warn.textContent = impossible ? "No fair value: terminal growth must be at least 1 percentage point below the discount rate. 2 to 3% is typical." : "";
      }
      if (impossible) {
        setTxt("dcfPv5", `${formatInt(pv5)} M${HOME_CUR}`);
        ["dcfPvTv", "dcfEv", "dcfEqVal", "dcfFairPrice", "dcfBuyPrice"].forEach(id => setTxt(id, "—"));
        return;
      }

      const denom = r - gTerm;
      const tv = (fcfT * (1 + gTerm)) / denom;
      const pvTv = tv / Math.pow(1 + r, 5);
      const ev = pv5 + pvTv;
      const eqVal = ev - netDebt;
      const fairPrice = eqVal / shares;
      const buyPrice = fairPrice * (1 - mos);

      setTxt("dcfPv5", `${formatInt(pv5)} M${HOME_CUR}`);
      setTxt("dcfPvTv", `${formatInt(pvTv)} M${HOME_CUR}`);
      setTxt("dcfEv", `${formatInt(ev)} M${HOME_CUR}`);
      setTxt("dcfEqVal", `${formatInt(eqVal)} M${HOME_CUR}`);
      setTxt("dcfFairPrice", `${formatNum(fairPrice, 2)} ${HOME_CUR}`);
      setTxt("dcfBuyPrice", `${formatNum(buyPrice, 2)} ${HOME_CUR}`);
    }
