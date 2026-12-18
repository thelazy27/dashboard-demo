    // =========================================================================
    // 5. VIEW 1: STOCKS
    // =========================================================================
    function getFilteredStocks() {
      return STOCKS_DATA.filter(s => {
        if (stockState.search && !s.name.toLowerCase().includes(stockState.search.toLowerCase())) return false;
        if (stockState.sector !== "ALL" && s.sector !== stockState.sector) return false;
        if (s.divYield < stockState.minYield) return false;
        if (stockState.maxPe < 60) {
          if (s.pe === null || s.pe <= 0 || s.pe > stockState.maxPe) return false;
        }
        const q = stockState.quick;
        if (q === "US") return isUsStock(s);
        if (q === "SE") return stockMarket(s) === "SE";
        if (q === "EU") return stockMarket(s) === "EU";
        if (q === "BANKS") return s.sector === "Banks & Financials";
        if (q === "DIVIDEND") return s.divYield >= 3.0;
        if (q === "LOW_PE") return s.pe !== null && s.pe > 0 && s.pe <= 15;
        if (q === "HIGH_ROE") return s.roe !== null && s.roe >= 20;
        if (q === "DISCOUNT") return s.rateDiscount === true;
        if (q === "MULTI_DIV") return s.divFreq >= 2;
        if (q === "OWNED") return s.holding === true;
        return true;
      });
    }

    function getSortedStocks(list) {
      const key = stockState.sortKey;
      const dir = stockState.sortDir === "asc" ? 1 : -1;
      return [...list].sort((a, b) => {
        const va = a[key];
        const vb = b[key];
        if (va === null || va === undefined) return 1;
        if (vb === null || vb === undefined) return -1;
        if (typeof va === "string") return va.localeCompare(vb) * dir;
        return (Number(va) - Number(vb)) * dir;
      });
    }

    function renderStockCharts(filtered) {
      if (typeof Chart === "undefined") return;

      const yieldCanvas = document.getElementById("stockYieldBarChart");
      const yieldCtx = yieldCanvas ? yieldCanvas.getContext("2d") : null;
      if (yieldCtx) {
        if (stockYieldBarChart) stockYieldBarChart.destroy();
        const top12 = [...filtered]
          .filter(s => s.divYield > 0)
          .sort((a, b) => b.divYield - a.divYield)
          .slice(0, 12);

        const freqColor = f => f === 12 ? "#34d399" : (f === 4 ? "#c084fc" : (f === 2 ? "#22d3ee" : "#3b82f6"));

        stockYieldBarChart = new Chart(yieldCtx, {
          type: "bar",
          data: {
            labels: top12.map(s => s.name),
            datasets: [{
              label: "Dividend Yield (%)",
              data: top12.map(s => s.divYield),
              backgroundColor: top12.map(s => freqColor(s.divFreq)),
              borderRadius: 6
            }]
          },
          options: {
            indexAxis: "y",
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: {
                callbacks: {
                  label: c => {
                    const s = top12[c.dataIndex];
                    return ` ${formatNum(s.divYield, 2)}% (${s.divFreq}x/yr • ${formatNum(s.divAmount, 2)} ${s.currency})`;
                  }
                }
              }
            },
            scales: {
              x: { grid: { color: "rgba(51,65,85,0.35)" }, ticks: { color: "#94a3b8", font: { size: 12 }, callback: v => `${v}%` } },
              y: { grid: { display: false }, ticks: { color: "#e2e8f0", font: { size: 12 } } }
            }
          }
        });
      }

      const scatterCanvas = document.getElementById("stockPeRoeChart");
      const scatterCtx = scatterCanvas ? scatterCanvas.getContext("2d") : null;
      if (scatterCtx) {
        if (stockPeRoeChart) stockPeRoeChart.destroy();
        const valid = filtered.filter(s => s.pe !== null && s.pe > 0 && s.pe <= 55 && s.roe !== null);

        stockPeRoeChart = new Chart(scatterCtx, {
          type: "bubble",
          data: {
            datasets: [{
              label: "Stocks",
              data: valid.map(s => ({
                x: s.pe,
                y: s.roe,
                r: Math.max(5, Math.min(18, (s.divYield || 0.5) * 2.3)),
                stock: s
              })),
              backgroundColor: valid.map(s => (SECTOR_COLORS[s.sector] || "#06b6d4") + "cc"),
              borderColor: valid.map(s => s.holding ? "#fbbf24" : "#0f172a"),
              borderWidth: valid.map(s => s.holding ? 2.5 : 1)
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: {
                callbacks: {
                  label: c => {
                    const s = c.raw.stock;
                    return ` ${s.name}: P/E ${formatNum(s.pe, 1)}x • ROE ${formatNum(s.roe, 1)}% • Yield ${formatNum(s.divYield, 2)}%`;
                  }
                }
              }
            },
            scales: {
              x: { title: { display: true, text: "P/E Ratio (x)", color: "#94a3b8", font: { size: 12 } }, grid: { color: "rgba(51,65,85,0.35)" }, ticks: { color: "#94a3b8", font: { size: 12 } } },
              y: { title: { display: true, text: "ROE (%)", color: "#94a3b8", font: { size: 12 } }, grid: { color: "rgba(51,65,85,0.35)" }, ticks: { color: "#94a3b8", font: { size: 12 }, callback: v => `${v}%` } }
            }
          }
        });
      }
    }

    window.toggleStockCompare = function(id) {
      const idx = stockState.selectedIds.indexOf(id);
      if (idx !== -1) {
        stockState.selectedIds.splice(idx, 1);
      } else {
        if (stockState.selectedIds.length >= 4) {
          showToast("Maximum 4 stocks can be compared side-by-side.");
          renderStocksTable(getSortedStocks(getFilteredStocks()));
          return;
        }
        stockState.selectedIds.push(id);
      }
      renderStockComparisonGrid();
      renderStocksTable(getSortedStocks(getFilteredStocks()));
    };

    function renderStockComparisonGrid() {
      const badge = document.getElementById("stockCompareCountBadge");
      const grid = document.getElementById("stockComparisonGrid");
      if (!grid) return;

      const selected = stockState.selectedIds
        .map(id => STOCKS_DATA.find(s => s.id === id))
        .filter(Boolean);

      if (badge) badge.textContent = `${selected.length} / 4 selected`;
      const simAmt = Math.max(0, Number(stockState.simAmount) || 25000);

      if (selected.length === 0) {
        grid.innerHTML = `<div class="col-span-full rounded-xl border border-dashed border-slate-700 p-6 text-center text-xs text-slate-400">Check up to 4 stocks in the table below to compare metrics and simulated annual dividends.</div>`;
        return;
      }

      grid.innerHTML = selected.map(s => {
        const annualCash = simAmt * ((s.divYield || 0) / 100);
        const perPayout = s.divFreq > 0 ? annualCash / s.divFreq : 0;
        return `
          <div class="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-950/75 p-4">
            <div>
              <div class="flex items-start justify-between gap-2">
                <div>
                  <span class="text-[11px] font-medium text-cyan-400">${dhEsc(s.sector)}</span>
                  <h4 class="text-sm font-bold text-white">${s.country === 'US' ? '<span class="tag-us">US</span> ' : ''}${dhEsc(s.name)}</h4>
                </div>
                <button type="button" onclick="toggleStockCompare(${s.id})" class="rounded-lg bg-slate-800 px-2 py-0.5 text-xs text-slate-400 hover:bg-rose-500/20 hover:text-rose-300">✕</button>
              </div>
              <div class="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div class="rounded-lg bg-slate-900/90 p-2">
                  <span class="text-[10px] text-slate-400">Div. Yield</span>
                  <div class="font-mono font-bold text-emerald-400">${formatNum(s.divYield, 2)}%</div>
                </div>
                <div class="rounded-lg bg-slate-900/90 p-2">
                  <span class="text-[10px] text-slate-400">Payout Freq.</span>
                  <div class="mt-0.5">${getFreqBadgeHtml(s.divFreq)}</div>
                </div>
                <div class="rounded-lg bg-slate-900/90 p-2">
                  <span class="text-[10px] text-slate-400">P/E • ROE</span>
                  <div class="font-mono text-slate-200">${s.pe !== null ? formatNum(s.pe, 1) + 'x' : '—'} • ${s.roe !== null ? formatNum(s.roe, 1) + '%' : '—'}</div>
                </div>
                <div data-avanza class="rounded-lg bg-slate-900/90 p-2">
                  <span class="text-[10px] text-slate-400">LTV / Rate Disc.</span>
                  <div class="font-mono text-purple-300">${s.leverage}% ${s.rateDiscount ? '✓' : '—'}</div>
                </div>
              </div>
            </div>
            <div class="mt-3 border-t border-slate-800 pt-2.5 text-xs">
              <div class="flex items-center justify-between">
                <span class="text-slate-400">Est. annual payout:</span>
                <span class="font-mono font-bold text-emerald-400">${formatInt(annualCash)} ${HOME_CUR}/yr</span>
              </div>
              <div class="mt-0.5 flex items-center justify-between text-[11px] text-slate-500">
                <span>Per payout (${s.divFreq}x):</span>
                <span class="font-mono text-slate-300">${s.divFreq > 0 ? formatInt(perPayout) + ' ' + HOME_CUR + '' : '—'}</span>
              </div>
            </div>
          </div>
        `;
      }).join("");
    }

    function bindStockSortHeaders() {
      document.querySelectorAll(".stock-sort-th").forEach(th => {
        th.addEventListener("click", () => {
          const key = th.dataset.ssort;
          if (!key) return;
          if (stockState.sortKey === key) {
            stockState.sortDir = stockState.sortDir === "asc" ? "desc" : "asc";
          } else {
            stockState.sortKey = key;
            stockState.sortDir = key === "name" || key === "sector" ? "asc" : "desc";
          }
          renderStocksTable(getSortedStocks(getFilteredStocks()));
        });
      });
    }

    function renderStocksTable(sortedList) {
      const thead = document.getElementById("stocksTableHead");
      const tbody = document.getElementById("stocksTableBody");
      const shownEl = document.getElementById("stockTableShownCount");
      if (shownEl) shownEl.textContent = String(sortedList.length);
      if (!thead || !tbody) return;

      const mode = stockState.tableMode;

      if (mode === "quote") {
        thead.innerHTML = `
          <tr class="border-b border-slate-800 bg-slate-950/70 text-[11px] font-semibold text-slate-400">
            <th class="sticky left-0 z-20 bg-slate-950 px-3 py-3.5 text-center">Compare</th>
            <th data-ssort="name" class="stock-sort-th sticky left-12 z-20 cursor-pointer bg-slate-950 px-3 py-3.5 hover:text-cyan-300">Stock ↕</th>
            <th data-ssort="price" class="stock-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">Last Price ↕</th>
            <th data-ssort="d1" class="stock-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">1D % ↕</th>
            <th data-ssort="d1Change" class="stock-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">1D +/- ↕</th>
            <th data-ssort="bid" class="stock-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">Bid ↕</th>
            <th data-ssort="ask" class="stock-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">Ask ↕</th>
            <th data-ssort="high" class="stock-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">Day High ↕</th>
            <th data-ssort="low" class="stock-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">Day Low ↕</th>
            <th class="px-3 py-3.5 text-center">Day Range</th>
            <th data-ssort="volume" class="stock-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">Volume ↕</th>
            <th class="px-3 py-3.5 text-right">Updated</th>
          </tr>
        `;
        tbody.innerHTML = sortedList.map(s => {
          const checked = stockState.selectedIds.includes(s.id) ? "checked" : "";
          const dec = s.price !== null && s.price < 25 ? 3 : 2;
          let rangePct = 50;
          if (s.high !== null && s.low !== null && s.price !== null && s.high > s.low) {
            rangePct = Math.max(0, Math.min(100, ((s.price - s.low) / (s.high - s.low)) * 100));
          }
          return `
            <tr class="hover:bg-slate-800/40 transition-colors">
              <td class="sticky left-0 z-10 bg-slate-900/95 px-3 py-3 text-center">
                <input type="checkbox" ${checked} onchange="toggleStockCompare(${s.id})" class="h-4 w-4 rounded border-slate-600 bg-slate-800 text-cyan-500 focus:ring-0" />
              </td>
              <td class="sticky left-12 z-10 whitespace-nowrap bg-slate-900/95 px-3 py-3 font-semibold text-white">
                ${s.country === 'US' ? '<span class="tag-us">US</span> ' : ''}${dhEsc(s.name)}
                ${s.holding ? '<span class="ml-1.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">OWNED</span>' : ''}
              </td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono font-bold text-white">${s.price !== null ? `${formatNum(s.price, dec)} ${s.currency}` : '—'}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono font-semibold ${getPctColorClass(s.d1)}">${formatPct(s.d1)}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono ${getPctColorClass(s.d1Change)}">${s.d1Change !== null ? (s.d1Change > 0 ? '+' : '') + formatNum(s.d1Change, dec) : '—'}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono text-slate-300">${s.bid !== null ? formatNum(s.bid, dec) : '—'}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono text-slate-300">${s.ask !== null ? formatNum(s.ask, dec) : '—'}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono text-emerald-300">${s.high !== null ? formatNum(s.high, dec) : '—'}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono text-rose-300">${s.low !== null ? formatNum(s.low, dec) : '—'}</td>
              <td class="px-3 py-3">
                <div class="mx-auto h-1.5 w-20 overflow-hidden rounded-full bg-slate-800">
                  <div style="width: ${rangePct}%" class="h-full bg-cyan-400"></div>
                </div>
              </td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono text-slate-400">${formatInt(s.volume)}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono text-[11px] text-slate-500">${s.updatedAt || '—'}</td>
            </tr>
          `;
        }).join("");
      } else if (mode === "history") {
        thead.innerHTML = `
          <tr class="border-b border-slate-800 bg-slate-950/70 text-[11px] font-semibold text-slate-400">
            <th class="sticky left-0 z-20 bg-slate-950 px-3 py-3.5 text-center">Compare</th>
            <th data-ssort="name" class="stock-sort-th sticky left-12 z-20 cursor-pointer bg-slate-950 px-3 py-3.5 hover:text-cyan-300">Stock ↕</th>
            <th data-ssort="sector" class="stock-sort-th cursor-pointer px-3 py-3.5 hover:text-cyan-300">Sector ↕</th>
            <th data-ssort="d1" class="stock-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">1D ↕</th>
            <th data-ssort="w1" class="stock-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">1W ↕</th>
            <th data-ssort="m1" class="stock-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">1M ↕</th>
            <th data-ssort="m3" class="stock-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">3M ↕</th>
            <th data-ssort="m6" class="stock-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">6M ↕</th>
            <th data-ssort="ytd" class="stock-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">YTD ↕</th>
            <th data-ssort="y1" class="stock-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">1Y ↕</th>
            <th data-ssort="y3" class="stock-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">3Y ↕</th>
            <th data-ssort="y5" class="stock-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">5Y ↕</th>
          </tr>
        `;
        tbody.innerHTML = sortedList.map(s => {
          const checked = stockState.selectedIds.includes(s.id) ? "checked" : "";
          return `
            <tr class="hover:bg-slate-800/40 transition-colors">
              <td class="sticky left-0 z-10 bg-slate-900/95 px-3 py-3 text-center">
                <input type="checkbox" ${checked} onchange="toggleStockCompare(${s.id})" class="h-4 w-4 rounded border-slate-600 bg-slate-800 text-cyan-500 focus:ring-0" />
              </td>
              <td class="sticky left-12 z-10 whitespace-nowrap bg-slate-900/95 px-3 py-3 font-semibold text-white">
                ${s.country === 'US' ? '<span class="tag-us">US</span> ' : ''}${dhEsc(s.name)}
                ${s.holding ? '<span class="ml-1.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">OWNED</span>' : ''}
              </td>
              <td class="whitespace-nowrap px-3 py-3 text-slate-400">${dhEsc(s.sector)}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono ${getPctColorClass(s.d1)}">${formatPct(s.d1)}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono ${getPctColorClass(s.w1)}">${formatPct(s.w1)}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono ${getPctColorClass(s.m1)}">${formatPct(s.m1)}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono ${getPctColorClass(s.m3)}">${formatPct(s.m3)}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono ${getPctColorClass(s.m6)}">${formatPct(s.m6)}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono font-semibold ${getPctColorClass(s.ytd)}">${formatPct(s.ytd)}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono font-semibold ${getPctColorClass(s.y1)}">${formatPct(s.y1)}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono font-semibold ${getPctColorClass(s.y3)}">${formatPct(s.y3)}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono font-bold ${getPctColorClass(s.y5)}">${formatPct(s.y5)}</td>
            </tr>
          `;
        }).join("");
      } else {
        thead.innerHTML = `
          <tr class="border-b border-slate-800 bg-slate-950/70 text-[11px] font-semibold text-slate-400">
            <th class="sticky left-0 z-20 bg-slate-950 px-3 py-3.5 text-center">Compare</th>
            <th data-ssort="name" class="stock-sort-th sticky left-12 z-20 cursor-pointer bg-slate-950 px-3 py-3.5 hover:text-cyan-300">Stock ↕</th>
            <th data-ssort="sector" class="stock-sort-th cursor-pointer px-3 py-3.5 hover:text-cyan-300">Sector ↕</th>
            <th data-ssort="divYield" class="stock-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">Div. Yield ↕</th>
            <th data-ssort="divAmount" class="stock-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">Div./yr ↕</th>
            <th data-ssort="divFreq" class="stock-sort-th cursor-pointer px-3 py-3.5 text-center hover:text-cyan-300">Freq. ↕</th>
            <th data-ssort="pe" class="stock-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">P/E ↕</th>
            <th data-ssort="pb" class="stock-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">P/B ↕</th>
            <th data-ssort="ps" class="stock-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">P/S ↕</th>
            <th data-ssort="roe" class="stock-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">ROE ↕</th>
            <th data-ssort="evEbit" class="stock-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">EV/EBIT ↕</th>
            <th data-ssort="netDebtEbitda" class="stock-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">Net Debt/EBITDA ↕</th>
            <th data-ssort="volatility" class="stock-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">Volatility ↕</th>
            <th data-ssort="beta" class="stock-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">Beta ↕</th>
            <th data-avanza data-ssort="leverage" class="stock-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">LTV ↕</th>
            <th data-avanza data-ssort="rateDiscount" class="stock-sort-th cursor-pointer px-3 py-3.5 text-center hover:text-cyan-300">Rate Disc. ↕</th>
          </tr>
        `;
        tbody.innerHTML = sortedList.map(s => {
          const checked = stockState.selectedIds.includes(s.id) ? "checked" : "";
          return `
            <tr class="hover:bg-slate-800/40 transition-colors">
              <td class="sticky left-0 z-10 bg-slate-900/95 px-3 py-3 text-center">
                <input type="checkbox" ${checked} onchange="toggleStockCompare(${s.id})" class="h-4 w-4 rounded border-slate-600 bg-slate-800 text-cyan-500 focus:ring-0" />
              </td>
              <td class="sticky left-12 z-10 whitespace-nowrap bg-slate-900/95 px-3 py-3 font-semibold text-white">
                ${s.country === 'US' ? '<span class="tag-us">US</span> ' : ''}${dhEsc(s.name)}
                ${s.holding ? '<span class="ml-1.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">OWNED</span>' : ''}
              </td>
              <td class="whitespace-nowrap px-3 py-3 text-slate-400">${dhEsc(s.sector)}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono font-bold ${s.divYield >= 3 ? 'text-emerald-400' : 'text-slate-200'}">${formatNum(s.divYield, 2)}%</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono text-slate-300">${s.divAmount > 0 ? `${formatNum(s.divAmount, 2)} ${s.currency}` : '—'}</td>
              <td class="whitespace-nowrap px-3 py-3 text-center">${getFreqBadgeHtml(s.divFreq)}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono text-slate-200">${s.pe !== null ? formatNum(s.pe, 2) : '—'}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono text-slate-300">${s.pb !== null ? formatNum(s.pb, 2) : '—'}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono text-slate-300">${s.ps !== null ? formatNum(s.ps, 2) : '—'}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono font-semibold ${getPctColorClass(s.roe)}">${s.roe !== null ? formatNum(s.roe, 1) + '%' : '—'}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono text-slate-300">${s.evEbit !== null ? formatNum(s.evEbit, 1) : '—'}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono text-slate-300">${s.netDebtEbitda !== null ? formatNum(s.netDebtEbitda, 2) : '—'}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono text-slate-300">${s.volatility !== null ? formatNum(s.volatility, 1) + '%' : '—'}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono text-slate-300">${s.beta !== null ? formatNum(s.beta, 2) : '—'}</td>
              <td data-avanza class="whitespace-nowrap px-3 py-3 text-right font-mono font-semibold text-purple-300">${s.leverage}%</td>
              <td data-avanza class="whitespace-nowrap px-3 py-3 text-center">${s.rateDiscount ? '<span class="rounded bg-emerald-500/20 px-1.5 py-0.5 font-semibold text-emerald-300">Yes</span>' : '<span class="text-slate-500">No</span>'}</td>
            </tr>
          `;
        }).join("");
      }

      if (sortedList.length === 0) {
        const isUsEmpty = stockState.quick === "US" && STOCKS_DATA.filter(s => isUsStock(s)).length === 0;
        tbody.innerHTML = isUsEmpty
          ? `<tr><td colspan="16" class="px-4 py-8 text-center text-xs text-slate-300">
              <div class="mx-auto max-w-lg space-y-2.5">
                <p class="font-semibold text-white">No US stocks have been added to this HTML file yet (${STOCKS_DATA.length} Nordic stocks loaded).</p>
                <p class="text-slate-400">Import your Avanza US watchlist via Data Sync (or run <code class="text-cyan-300">py permanent_dashboard_auto_updater.py</code> if your US tickers are in Python).</p>
                <div class="pt-1">
                  <button type="button" onclick="openUsWatchlistImportModal()" class="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400">+ Import US Watchlist from Avanza</button>
                </div>
              </div>
            </td></tr>`
          : `<tr><td colspan="16" class="px-4 py-6 text-center text-xs text-slate-400">No stocks match your current filters.</td></tr>`;
      }

      bindStockSortHeaders();
    }

    function updateStocksView() {
      const filtered = getFilteredStocks();
      const sorted = getSortedStocks(filtered);
      const badge = document.getElementById("stockFilteredCountBadge");
      if (badge) badge.textContent = `(${filtered.length} shown now)`;
      renderStockCharts(filtered);
      renderStockComparisonGrid();
      renderStocksTable(sorted);
    }
