    // =========================================================================
    // 7. VIEW 3: ETFS
    // =========================================================================
    // Market (region) an ETF invests in, read from its name with the same rules as the health check
    // on My Portfolio (phCountry in portfolio-health.js, which is loaded by the time this runs).
    function etfMarket(e) {
      if (typeof phCountry !== "function") return "Mixed or not known";
      const k = phCountry({ assetType: "ETF", category: e.category, name: e.name, raw: e }).key;
      return k === "Region not known" ? "Mixed or not known" : k;
    }

    // Fills the Market drop-down with the markets found in the ETF list, keeping the current choice.
    function fillEtfMarketSelect() {
      const sel = document.getElementById("etfMarketSelect");
      if (!sel) return;
      const order = ["Global", "USA", "Europe", "Nordic countries", "Sweden", "Germany", "Asia", "Japan", "China", "India", "Emerging markets"];
      const found = [...new Set(ETFS_DATA.map(etfMarket))]
        .sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99) || a.localeCompare(b));
      if (etfState.market !== "ALL" && !found.includes(etfState.market)) etfState.market = "ALL";
      const html = '<option value="ALL">All markets</option>' +
        found.map(m => `<option value="${m}">${typeof tr === "function" ? tr(m) : m} (${ETFS_DATA.filter(e => etfMarket(e) === m).length})</option>`).join("");
      if (sel.dataset.filled !== html) { sel.innerHTML = html; sel.dataset.filled = html; }
      sel.value = etfState.market;
    }

    function getFilteredEtfs() {
      return ETFS_DATA.filter(e => {
        if (etfState.market !== "ALL" && etfMarket(e) !== etfState.market) return false;
        if (etfState.search && !e.name.toLowerCase().includes(etfState.search.toLowerCase())) return false;
        if (etfState.category !== "ALL" && e.category !== etfState.category) return false;
        if (e.fee > etfState.maxFee) return false;
        const q = etfState.quick;
        if (q === "DIVIDEND") return e.divYield > 0;
        if (q === "HIGH_YIELD") return e.divYield >= 5.0;
        if (q === "LOW_FEE") return e.fee <= 0.35;
        if (q === "SEK_ONLY") return e.currency === "SEK";
        if (q === "LONG_ONLY") return e.direction === "Long";
        return true;
      });
    }

    function getSortedEtfs(list) {
      const key = etfState.sortKey;
      const dir = etfState.sortDir === "asc" ? 1 : -1;
      return [...list].sort((a, b) => {
        const va = a[key];
        const vb = b[key];
        if (va === null || va === undefined) return 1;
        if (vb === null || vb === undefined) return -1;
        if (typeof va === "string") return va.localeCompare(vb) * dir;
        return (Number(va) - Number(vb)) * dir;
      });
    }

    function renderEtfCharts(filtered) {
      if (typeof Chart === "undefined") return;

      const barCanvas = document.getElementById("etfReturnBarChart");
      const barCtx = barCanvas ? barCanvas.getContext("2d") : null;
      if (barCtx) {
        if (etfReturnBarChart) etfReturnBarChart.destroy();
        const metric = etfState.barMetric;
        const topList = [...filtered]
          .filter(e => e[metric] !== null && e[metric] !== undefined)
          .sort((a, b) => b[metric] - a[metric]);

        etfReturnBarChart = new Chart(barCtx, {
          type: "bar",
          data: {
            labels: topList.map(e => e.name.length > 28 ? e.name.slice(0, 26) + "…" : e.name),
            datasets: [{
              label: metric === "divYield" ? "Div. Yield (%)" : `${metric.toUpperCase()} Return (%)`,
              data: topList.map(e => e[metric]),
              backgroundColor: topList.map(e => ETF_CAT_COLORS[e.category] || "#06b6d4"),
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
                    const e = topList[c.dataIndex];
                    return ` ${formatPct(e[metric])} (Fee: ${formatNum(e.fee, 2)}% • ${e.currency})`;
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

      const scatterCanvas = document.getElementById("etfFeeSpreadChart");
      const scatterCtx = scatterCanvas ? scatterCanvas.getContext("2d") : null;
      if (scatterCtx) {
        if (etfFeeSpreadChart) etfFeeSpreadChart.destroy();

        etfFeeSpreadChart = new Chart(scatterCtx, {
          type: "bubble",
          data: {
            datasets: [{
              label: "ETFs",
              data: filtered.map(e => ({
                x: e.fee,
                y: e.spread,
                r: Math.max(6, Math.min(18, (e.divYield || 1) * 1.35)),
                etf: e
              })),
              backgroundColor: filtered.map(e => (ETF_CAT_COLORS[e.category] || "#06b6d4") + "cc"),
              borderColor: filtered.map(e => e.holding ? "#fbbf24" : "#0f172a"),
              borderWidth: filtered.map(e => e.holding ? 2.5 : 1)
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
                    const e = c.raw.etf;
                    return ` ${e.name}: Fee ${formatNum(e.fee, 2)}% • Spread ${formatNum(e.spread, 2)}% • Yield ${formatNum(e.divYield, 2)}%`;
                  }
                }
              }
            },
            scales: {
              x: { title: { display: true, text: "Product Fee (%)", color: "#94a3b8", font: { size: 12 } }, grid: { color: "rgba(51,65,85,0.35)" }, ticks: { color: "#94a3b8", font: { size: 12 }, callback: v => `${v}%` } },
              y: { title: { display: true, text: "Bid-Ask Spread (%)", color: "#94a3b8", font: { size: 12 } }, grid: { color: "rgba(51,65,85,0.35)" }, ticks: { color: "#94a3b8", font: { size: 12 }, callback: v => `${v}%` } }
            }
          }
        });
      }
    }

    window.toggleEtfCompare = function(id) {
      const idx = etfState.selectedIds.indexOf(id);
      if (idx !== -1) {
        etfState.selectedIds.splice(idx, 1);
      } else {
        if (etfState.selectedIds.length >= 4) {
          showToast("Maximum 4 ETFs can be compared side-by-side.");
          renderEtfsTable(getSortedEtfs(getFilteredEtfs()));
          return;
        }
        etfState.selectedIds.push(id);
      }
      renderEtfComparisonGrid();
      renderEtfsTable(getSortedEtfs(getFilteredEtfs()));
    };

    function renderEtfComparisonGrid() {
      const badge = document.getElementById("etfCompareCountBadge");
      const grid = document.getElementById("etfComparisonGrid");
      if (!grid) return;

      const selected = etfState.selectedIds
        .map(id => ETFS_DATA.find(e => e.id === id))
        .filter(Boolean);

      if (badge) badge.textContent = `${selected.length} / 4 selected`;

      if (selected.length === 0) {
        grid.innerHTML = `<div class="col-span-full rounded-xl border border-dashed border-slate-700 p-6 text-center text-xs text-slate-400">Check up to 4 ETFs in the table below to compare yield, product fees, spread, and 1Y/5Y performance.</div>`;
        return;
      }

      grid.innerHTML = selected.map(e => `
        <div class="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-950/75 p-4">
          <div>
            <div class="flex items-start justify-between gap-2">
              <div>
                <span class="text-[11px] font-medium text-amber-400">${dhEsc(e.category)} • ${e.currency}</span>
                <h4 class="text-sm font-bold text-white">${dhEsc(e.name)}</h4>
              </div>
              <button type="button" onclick="toggleEtfCompare(${e.id})" class="rounded-lg bg-slate-800 px-2 py-0.5 text-xs text-slate-400 hover:bg-rose-500/20 hover:text-rose-300">✕</button>
            </div>
            <div class="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div class="rounded-lg bg-slate-900/90 p-2">
                <span class="text-[10px] text-slate-400">Div. Yield</span>
                <div class="font-mono font-bold text-emerald-400">${formatNum(e.divYield, 2)}%</div>
              </div>
              <div class="rounded-lg bg-slate-900/90 p-2">
                <span class="text-[10px] text-slate-400">Fee • Spread</span>
                <div class="font-mono text-cyan-300">${formatNum(e.fee, 2)}% • ${formatNum(e.spread, 2)}%</div>
              </div>
              <div class="rounded-lg bg-slate-900/90 p-2">
                <span class="text-[10px] text-slate-400">1Y Return</span>
                <div class="font-mono font-semibold ${getPctColorClass(e.y1)}">${formatPct(e.y1)}</div>
              </div>
              <div class="rounded-lg bg-slate-900/90 p-2">
                <span class="text-[10px] text-slate-400">5Y Return</span>
                <div class="font-mono font-bold ${getPctColorClass(e.y5)}">${formatPct(e.y5)}</div>
              </div>
            </div>
          </div>
        </div>
      `).join("");
    }

    function bindEtfSortHeaders() {
      document.querySelectorAll(".etf-sort-th").forEach(th => {
        th.addEventListener("click", () => {
          const key = th.dataset.esort;
          if (!key) return;
          if (etfState.sortKey === key) {
            etfState.sortDir = etfState.sortDir === "asc" ? "desc" : "asc";
          } else {
            etfState.sortKey = key;
            etfState.sortDir = key === "name" || key === "category" ? "asc" : "desc";
          }
          renderEtfsTable(getSortedEtfs(getFilteredEtfs()));
        });
      });
    }

    function renderEtfsTable(sortedList) {
      const thead = document.getElementById("etfsTableHead");
      const tbody = document.getElementById("etfsTableBody");
      const shownEl = document.getElementById("etfTableShownCount");
      if (shownEl) shownEl.textContent = String(sortedList.length);
      if (!thead || !tbody) return;

      if (etfState.tableMode === "quote") {
        thead.innerHTML = `
          <tr class="border-b border-slate-800 bg-slate-950/70 text-[11px] font-semibold text-slate-400">
            <th class="sticky left-0 z-20 bg-slate-950 px-3 py-3.5 text-center">Compare</th>
            <th data-esort="name" class="etf-sort-th sticky left-12 z-20 cursor-pointer bg-slate-950 px-3 py-3.5 hover:text-cyan-300">ETF Name ↕</th>
            <th data-esort="price" class="etf-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">Last Price ↕</th>
            <th data-esort="d1" class="etf-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">1D % ↕</th>
            <th data-esort="d1Change" class="etf-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">1D +/- ↕</th>
            <th data-esort="bid" class="etf-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">Bid ↕</th>
            <th data-esort="ask" class="etf-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">Ask ↕</th>
            <th data-esort="high" class="etf-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">Day High ↕</th>
            <th data-esort="low" class="etf-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">Day Low ↕</th>
            <th class="px-3 py-3.5 text-center">Day Range</th>
            <th data-esort="volume" class="etf-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">Volume ↕</th>
            <th class="px-3 py-3.5 text-right">Updated</th>
          </tr>
        `;
        tbody.innerHTML = sortedList.map(e => {
          const checked = etfState.selectedIds.includes(e.id) ? "checked" : "";
          const dec = e.price !== null && e.price < 25 ? 3 : 2;
          let rangePct = 50;
          if (e.high !== null && e.low !== null && e.price !== null && e.high > e.low) {
            rangePct = Math.max(0, Math.min(100, ((e.price - e.low) / (e.high - e.low)) * 100));
          }
          return `
            <tr class="hover:bg-slate-800/40 transition-colors">
              <td class="sticky left-0 z-10 bg-slate-900/95 px-3 py-3 text-center">
                <input type="checkbox" ${checked} onchange="toggleEtfCompare(${e.id})" class="h-4 w-4 rounded border-slate-600 bg-slate-800 text-cyan-500 focus:ring-0" />
              </td>
              <td class="sticky left-12 z-10 whitespace-nowrap bg-slate-900/95 px-3 py-3 font-semibold text-white">
                ${dhEsc(e.name)}
                ${e.holding ? '<span class="ml-1.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">OWNED</span>' : ''}
              </td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono font-bold text-white">${e.price !== null ? `${formatNum(e.price, dec)} ${e.currency}` : '—'}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono font-semibold ${getPctColorClass(e.d1)}">${formatPct(e.d1)}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono ${getPctColorClass(e.d1Change)}">${e.d1Change !== null ? (e.d1Change > 0 ? '+' : '') + formatNum(e.d1Change, dec) : '—'}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono text-slate-300">${e.bid !== null ? formatNum(e.bid, dec) : '—'}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono text-slate-300">${e.ask !== null ? formatNum(e.ask, dec) : '—'}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono text-emerald-300">${e.high !== null ? formatNum(e.high, dec) : '—'}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono text-rose-300">${e.low !== null ? formatNum(e.low, dec) : '—'}</td>
              <td class="px-3 py-3">
                <div class="mx-auto h-1.5 w-20 overflow-hidden rounded-full bg-slate-800">
                  <div style="width: ${rangePct}%" class="h-full bg-cyan-400"></div>
                </div>
              </td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono text-slate-400">${formatInt(e.volume)}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono text-[11px] text-slate-500">${e.updatedAt || '—'}</td>
            </tr>
          `;
        }).join("");
      } else {
        thead.innerHTML = `
          <tr class="border-b border-slate-800 bg-slate-950/70 text-[11px] font-semibold text-slate-400">
            <th class="sticky left-0 z-20 bg-slate-950 px-3 py-3.5 text-center">Compare</th>
            <th data-esort="name" class="etf-sort-th sticky left-12 z-20 cursor-pointer bg-slate-950 px-3 py-3.5 hover:text-cyan-300">ETF Name ↕</th>
            <th data-esort="category" class="etf-sort-th cursor-pointer px-3 py-3.5 hover:text-cyan-300">Category ↕</th>
            <th class="px-3 py-3.5">Market</th>
            <th data-esort="divYield" class="etf-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">Div. Yield ↕</th>
            <th data-esort="price" class="etf-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">Last Price ↕</th>
            <th data-esort="direction" class="etf-sort-th cursor-pointer px-3 py-3.5 text-center hover:text-cyan-300">Direction / Leverage ↕</th>
            <th data-esort="fee" class="etf-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">Product Fee ↕</th>
            <th data-esort="spread" class="etf-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">Spread ↕</th>
            <th data-esort="d1" class="etf-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">1D ↕</th>
            <th data-esort="w1" class="etf-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">1W ↕</th>
            <th data-esort="m1" class="etf-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">1M ↕</th>
            <th data-esort="m3" class="etf-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">3M ↕</th>
            <th data-esort="m6" class="etf-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">6M ↕</th>
            <th data-esort="ytd" class="etf-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">YTD ↕</th>
            <th data-esort="y1" class="etf-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">1Y ↕</th>
            <th data-esort="y3" class="etf-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">3Y ↕</th>
            <th data-esort="y5" class="etf-sort-th cursor-pointer px-3 py-3.5 text-right hover:text-cyan-300">5Y ↕</th>
          </tr>
        `;
        tbody.innerHTML = sortedList.map(e => {
          const checked = etfState.selectedIds.includes(e.id) ? "checked" : "";
          const dec = e.price !== null && e.price < 25 ? 3 : 2;
          return `
            <tr class="hover:bg-slate-800/40 transition-colors">
              <td class="sticky left-0 z-10 bg-slate-900/95 px-3 py-3 text-center">
                <input type="checkbox" ${checked} onchange="toggleEtfCompare(${e.id})" class="h-4 w-4 rounded border-slate-600 bg-slate-800 text-cyan-500 focus:ring-0" />
              </td>
              <td class="sticky left-12 z-10 whitespace-nowrap bg-slate-900/95 px-3 py-3 font-semibold text-white">
                ${dhEsc(e.name)}
                ${e.holding ? '<span class="ml-1.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">OWNED</span>' : ''}
              </td>
              <td class="whitespace-nowrap px-3 py-3 text-slate-400">${dhEsc(e.category)}</td>
              <td class="whitespace-nowrap px-3 py-3 text-slate-400">${etfMarket(e)}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono font-bold ${e.divYield >= 3 ? 'text-emerald-400' : 'text-slate-300'}">${formatNum(e.divYield, 2)}%</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono text-slate-200">${e.price !== null ? `${formatNum(e.price, dec)} ${e.currency}` : '—'}</td>
              <td class="whitespace-nowrap px-3 py-3 text-center">
                <span class="rounded px-1.5 py-0.5 text-[11px] font-semibold ${e.direction === 'Short' ? 'bg-rose-500/20 text-rose-300' : 'bg-slate-800 text-slate-300'}">${e.direction} ${e.leverageFactor}</span>
              </td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono text-cyan-400">${formatNum(e.fee, 2)}%</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono text-slate-300">${formatNum(e.spread, 2)}%</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono ${getPctColorClass(e.d1)}">${formatPct(e.d1)}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono ${getPctColorClass(e.w1)}">${formatPct(e.w1)}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono ${getPctColorClass(e.m1)}">${formatPct(e.m1)}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono ${getPctColorClass(e.m3)}">${formatPct(e.m3)}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono ${getPctColorClass(e.m6)}">${formatPct(e.m6)}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono font-semibold ${getPctColorClass(e.ytd)}">${formatPct(e.ytd)}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono font-semibold ${getPctColorClass(e.y1)}">${formatPct(e.y1)}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono font-semibold ${getPctColorClass(e.y3)}">${formatPct(e.y3)}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-mono font-bold ${getPctColorClass(e.y5)}">${formatPct(e.y5)}</td>
            </tr>
          `;
        }).join("");
      }

      bindEtfSortHeaders();
    }

    function updateEtfsView() {
      fillEtfMarketSelect();
      const filtered = getFilteredEtfs();
      const sorted = getSortedEtfs(filtered);
      const badge = document.getElementById("etfFilteredCountBadge");
      if (badge) badge.textContent = `(${filtered.length} shown now)`;
      renderEtfCharts(filtered);
      renderEtfComparisonGrid();
      renderEtfsTable(sorted);
    }
