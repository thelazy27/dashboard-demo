    // =========================================================================
    // 6. VIEW 2: FUNDS
    // =========================================================================
    function getFilteredFunds() {
      return FUNDS_DATA.filter(f => {
        if (fundState.search && !f.name.toLowerCase().includes(fundState.search.toLowerCase())) return false;
        if (fundState.list !== "ALL" && f.list !== fundState.list) return false;
        if (fundState.category !== "ALL" && f.category !== fundState.category) return false;
        if (f.fee > fundState.maxFee) return false;
        const q = fundState.quick;
        if (q === "LOW_FEE") return f.fee <= 0.30;
        if (q === "HIGH_SHARPE") return f.sharpe !== null && f.sharpe >= 1.0;
        if (q === "RATING_4_5") return f.rating !== null && f.rating >= 4;
        if (q === "EM") return f.category === "Emerging Markets";
        if (q === "OWNED") return f.holding === true;
        return true;
      });
    }

    function getSortedFunds(list) {
      const key = fundState.sortKey;
      const dir = fundState.sortDir === "asc" ? 1 : -1;
      // "score" is worked out by fund-score.js, the rest are fields of the fund.
      const val = f => key === "score" ? (typeof fsScore === "function" ? fsScore(f) : null) : f[key];
      return [...list].sort((a, b) => {
        const va = val(a);
        const vb = val(b);
        if (va === null || va === undefined) return 1;
        if (vb === null || vb === undefined) return -1;
        if (typeof va === "string") return va.localeCompare(vb) * dir;
        return (Number(va) - Number(vb)) * dir;
      });
    }

    function renderFundCharts(filtered) {
      if (typeof Chart === "undefined") return;

      const barCanvas = document.getElementById("fundReturnBarChart");
      const barCtx = barCanvas ? barCanvas.getContext("2d") : null;
      if (barCtx) {
        if (fundReturnBarChart) fundReturnBarChart.destroy();
        const metric = fundState.barMetric;
        const top12 = [...filtered]
          .filter(f => f[metric] !== null && f[metric] !== undefined)
          .sort((a, b) => b[metric] - a[metric])
          .slice(0, 12);

        fundReturnBarChart = new Chart(barCtx, {
          type: "bar",
          data: {
            labels: top12.map(f => f.name.length > 28 ? f.name.slice(0, 26) + "…" : f.name),
            datasets: [{
              label: `${metric.toUpperCase()} Return (%)`,
              data: top12.map(f => f[metric]),
              backgroundColor: top12.map(f => FUND_CAT_COLORS[f.category] || "#06b6d4"),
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
                    const f = top12[c.dataIndex];
                    return ` ${formatPct(f[metric])} (Fee: ${formatNum(f.fee, 2)}% • ${f.category})`;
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

      const scatterCanvas = document.getElementById("fundFeeScatterChart");
      const scatterCtx = scatterCanvas ? scatterCanvas.getContext("2d") : null;
      if (scatterCtx) {
        if (fundFeeScatterChart) fundFeeScatterChart.destroy();
        const valid = filtered.filter(f => f.y5 !== null && f.y5 !== undefined);

        fundFeeScatterChart = new Chart(scatterCtx, {
          type: "bubble",
          data: {
            datasets: [{
              label: "Funds",
              data: valid.map(f => ({
                x: f.fee,
                y: f.y5,
                r: Math.max(6, Math.min(15, (f.sharpe || 0.7) * 7.5)),
                fund: f
              })),
              backgroundColor: valid.map(f => (FUND_CAT_COLORS[f.category] || "#06b6d4") + "cc"),
              borderColor: valid.map(f => f.holding ? "#fbbf24" : "#0f172a"),
              borderWidth: valid.map(f => f.holding ? 2.5 : 1)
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
                    const f = c.raw.fund;
                    return ` ${f.name}: Fee ${formatNum(f.fee, 2)}% • 5Y ${formatPct(f.y5)} • Sharpe ${f.sharpe !== null ? formatNum(f.sharpe, 2) : '—'}`;
                  }
                }
              }
            },
            scales: {
              x: { title: { display: true, text: "Total Ongoing Fee (%)", color: "#94a3b8", font: { size: 12 } }, grid: { color: "rgba(51,65,85,0.35)" }, ticks: { color: "#94a3b8", font: { size: 12 }, callback: v => `${v}%` } },
              y: { title: { display: true, text: "5-Year Return (%)", color: "#94a3b8", font: { size: 12 } }, grid: { color: "rgba(51,65,85,0.35)" }, ticks: { color: "#94a3b8", font: { size: 12 }, callback: v => `${v}%` } }
            }
          }
        });
      }
    }

    window.toggleFundCompare = function(id) {
      const idx = fundState.selectedIds.indexOf(id);
      if (idx !== -1) {
        fundState.selectedIds.splice(idx, 1);
      } else {
        if (fundState.selectedIds.length >= 4) {
          showToast("Maximum 4 funds can be compared side-by-side.");
          renderFundsTable(getSortedFunds(getFilteredFunds()));
          return;
        }
        fundState.selectedIds.push(id);
      }
      renderFundComparisonGrid();
      renderFundsTable(getSortedFunds(getFilteredFunds()));
    };

    function renderFundComparisonGrid() {
      const badge = document.getElementById("fundCompareCountBadge");
      const grid = document.getElementById("fundComparisonGrid");
      if (!grid) return;

      const selected = fundState.selectedIds
        .map(id => FUNDS_DATA.find(f => f.id === id))
        .filter(Boolean);

      if (badge) badge.textContent = `${selected.length} / 4 selected`;
      const simAmt = Math.max(0, Number(fundState.simAmount) || 100000);

      if (selected.length === 0) {
        grid.innerHTML = `<div class="col-span-full rounded-xl border border-dashed border-slate-700 p-6 text-center text-xs text-slate-400">Check up to 4 funds in the table below to compare ongoing fees, Sharpe ratio, and 10-year fee drag.</div>`;
        return;
      }

      grid.innerHTML = selected.map(f => {
        const fee10yr = simAmt * (1 - Math.pow(1 - (f.fee || 0) / 100, 10));
        return `
          <div class="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-950/75 p-4">
            <div>
              <div class="flex items-start justify-between gap-2">
                <div>
                  <span class="text-[11px] font-medium text-cyan-400">${f.category}</span>
                  <h4 class="text-sm font-bold text-white">${f.name}</h4>
                </div>
                <button type="button" onclick="toggleFundCompare(${f.id})" class="rounded-lg bg-slate-800 px-2 py-0.5 text-xs text-slate-400 hover:bg-rose-500/20 hover:text-rose-300">✕</button>
              </div>
              <div class="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div class="rounded-lg bg-slate-900/90 p-2">
                  <span class="text-[10px] text-slate-400">Total Fee</span>
                  <div class="font-mono font-bold text-cyan-400">${formatNum(f.fee, 2)}%</div>
                </div>
                <div class="rounded-lg bg-slate-900/90 p-2">
                  <span class="text-[10px] text-slate-400">Sharpe / Rating</span>
                  <div class="font-mono text-slate-200">${f.sharpe !== null ? formatNum(f.sharpe, 2) : '—'} • ${f.rating ? '★'.repeat(f.rating) : '—'}</div>
                </div>
                <div class="rounded-lg bg-slate-900/90 p-2">
                  <span class="text-[10px] text-slate-400">1Y Return</span>
                  <div class="font-mono font-semibold ${getPctColorClass(f.y1)}">${formatPct(f.y1)}</div>
                </div>
                <div class="rounded-lg bg-slate-900/90 p-2">
                  <span class="text-[10px] text-slate-400">5Y Return</span>
                  <div class="font-mono font-bold ${getPctColorClass(f.y5)}">${formatPct(f.y5)}</div>
                </div>
              </div>
            </div>
            <div class="mt-3 border-t border-slate-800 pt-2.5 text-xs">
              <div class="flex items-center justify-between">
                <span class="text-slate-400">10Y cumulative fee cost:</span>
                <span class="font-mono font-bold text-amber-300">${formatInt(fee10yr)} ${HOME_CUR}</span>
              </div>
            </div>
          </div>
        `;
      }).join("");
    }

    function renderFundsTable(sortedList) {
      const tbody = document.getElementById("fundsTableBody");
      const shownEl = document.getElementById("fundTableShownCount");
      if (shownEl) shownEl.textContent = String(sortedList.length);
      if (!tbody) return;

      tbody.innerHTML = sortedList.map(f => {
        const checked = fundState.selectedIds.includes(f.id) ? "checked" : "";
        return `
          <tr class="hover:bg-slate-800/40 transition-colors">
            <td class="sticky left-0 z-10 bg-slate-900/95 px-3 py-3 text-center">
              <input type="checkbox" ${checked} onchange="toggleFundCompare(${f.id})" class="h-4 w-4 rounded border-slate-600 bg-slate-800 text-cyan-500 focus:ring-0" />
            </td>
            <td class="sticky left-12 z-10 whitespace-nowrap bg-slate-900/95 px-3 py-3 font-semibold text-white">
              ${f.name}
              ${f.holding ? '<span class="ml-1.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">OWNED</span>' : ''}
            </td>
            <td class="whitespace-nowrap px-3 py-3 text-center">${typeof fsBadge === "function" ? fsBadge(fsScore(f)) : '—'}</td>
            <td class="whitespace-nowrap px-3 py-3 text-slate-400">${f.category}</td>
            <td class="whitespace-nowrap px-3 py-3 text-right font-mono text-slate-200">${f.nav !== null ? formatNum(f.nav, 2) : '—'}</td>
            <td class="whitespace-nowrap px-3 py-3 text-right font-mono font-bold ${f.fee <= 0.30 ? 'text-cyan-400' : 'text-slate-200'}">${formatNum(f.fee, 2)}%</td>
            <td class="whitespace-nowrap px-3 py-3 text-right font-mono text-slate-200">${f.sharpe !== null ? formatNum(f.sharpe, 2) : '—'}</td>
            <td class="whitespace-nowrap px-3 py-3 text-center text-amber-400">${f.rating ? '★'.repeat(f.rating) : '<span class="text-slate-600">—</span>'}</td>
            <td class="whitespace-nowrap px-3 py-3 text-center font-mono text-slate-300">${f.risk}/7</td>
            <td class="whitespace-nowrap px-3 py-3 text-right font-mono ${getPctColorClass(f.d1)}">${formatPct(f.d1)}</td>
            <td class="whitespace-nowrap px-3 py-3 text-right font-mono ${getPctColorClass(f.m1)}">${formatPct(f.m1)}</td>
            <td class="whitespace-nowrap px-3 py-3 text-right font-mono ${getPctColorClass(f.m3)}">${formatPct(f.m3)}</td>
            <td class="whitespace-nowrap px-3 py-3 text-right font-mono font-semibold ${getPctColorClass(f.ytd)}">${formatPct(f.ytd)}</td>
            <td class="whitespace-nowrap px-3 py-3 text-right font-mono font-semibold ${getPctColorClass(f.y1)}">${formatPct(f.y1)}</td>
            <td class="whitespace-nowrap px-3 py-3 text-right font-mono font-semibold ${getPctColorClass(f.y3)}">${formatPct(f.y3)}</td>
            <td class="whitespace-nowrap px-3 py-3 text-right font-mono font-bold ${getPctColorClass(f.y5)}">${formatPct(f.y5)}</td>
          </tr>
        `;
      }).join("");
    }

    function updateFundsView() {
      const filtered = getFilteredFunds();
      const sorted = getSortedFunds(filtered);
      const badge = document.getElementById("fundFilteredCountBadge");
      if (badge) badge.textContent = `(${filtered.length} shown now)`;
      renderFundCharts(filtered);
      renderFundComparisonGrid();
      renderFundsTable(sorted);
      if (typeof renderFeeCalc === "function") renderFeeCalc();
      if (typeof renderFundScore === "function") renderFundScore();
    }
