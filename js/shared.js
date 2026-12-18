    // =========================================================================
    // 4. FORMATTING & UNIFIED ASSET HELPERS
    // =========================================================================
    function showToast(msg) {
      const toast = document.getElementById("toastNotification");
      const msgEl = document.getElementById("toastMessage");
      if (!toast || !msgEl) return;
      msgEl.textContent = msg;
      toast.classList.remove("translate-y-4", "opacity-0");
      clearTimeout(window._toastTimer);
      window._toastTimer = setTimeout(() => {
        toast.classList.add("translate-y-4", "opacity-0");
      }, 3200);
    }

    // Shows a short note over a chart that has nothing to draw, instead of empty axes.
    // The chart's box must be position: relative (the chart boxes in dashboard.html are).
    function setChartEmpty(canvas, text) {
      const box = canvas && canvas.parentElement;
      if (!box) return;
      let note = box.querySelector(":scope > .chart-empty");
      if (!text) { if (note) note.remove(); canvas.style.visibility = ""; return; }
      if (!note) { note = document.createElement("div"); note.className = "chart-empty"; box.appendChild(note); }
      note.textContent = text;
      canvas.style.visibility = "hidden";
    }

    function formatNum(val, decimals = 2) {
      if (val === null || val === undefined || isNaN(val)) return "—";
      return Number(val).toLocaleString("en-US", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
      });
    }

    function formatPct(val, decimals = 2) {
      if (val === null || val === undefined || isNaN(val)) return "—";
      const n = Number(val);
      const sign = n > 0 ? "+" : "";
      return `${sign}${formatNum(n, decimals)}%`;
    }

    function formatInt(val) {
      if (val === null || val === undefined || isNaN(val)) return "—";
      return Math.round(Number(val)).toLocaleString("en-US");
    }

    function getPctColorClass(val) {
      if (val === null || val === undefined || isNaN(val)) return "text-slate-500";
      if (Number(val) > 0) return "text-emerald-400";
      if (Number(val) < 0) return "text-rose-400";
      return "text-slate-300";
    }

    function getFreqBadgeHtml(freq) {
      if (freq === 12) return `<span class="rounded-md bg-emerald-500/20 px-2 py-0.5 font-semibold text-emerald-300">12x/yr</span>`;
      if (freq === 4) return `<span class="rounded-md bg-purple-500/20 px-2 py-0.5 font-semibold text-purple-300">4x/yr</span>`;
      if (freq === 2) return `<span class="rounded-md bg-cyan-500/20 px-2 py-0.5 font-semibold text-cyan-300">2x/yr</span>`;
      if (freq === 1) return `<span class="rounded-md bg-blue-500/20 px-2 py-0.5 font-semibold text-blue-300">1x/yr</span>`;
      return `<span class="text-slate-500">—</span>`;
    }

    const CALENDAR_MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

    // Typical payout month indices (0 = Jan .. 11 = Dec) for Nordic stocks, US stocks, and dividend ETFs
    const KNOWN_PAYOUT_MONTHS = {
      101: [3],               // ABB (Apr)
      103: [3],               // Alfa Laval (Apr)
      104: [4],               // Apotea (May)
      105: [3, 10],           // Assa Abloy B (Apr, Nov)
      106: [2, 8],            // AstraZeneca (Mar, Sep)
      107: [4, 9],            // Atlas Copco A (May, Oct)
      108: [4, 9],            // Atlas Copco B (May, Oct)
      109: [2, 8],            // Axfood (Mar, Sep)
      110: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], // Cibus Real Estate (Monthly)
      111: [8, 0],            // Clas Ohlson B (Sep, Jan)
      112: [3, 6, 9, 0],      // Diös Fastigheter (Quarterly)
      113: [4, 9],            // Epiroc A (May, Oct)
      114: [4, 9],            // Epiroc B (May, Oct)
      115: [3],               // Industrivärden C (Apr)
      116: [4, 10],           // Investor A (May, Nov)
      117: [4, 10],           // Investor B (May, Nov)
      119: [3, 9],            // SAAB B (Apr, Oct)
      120: [4],               // Sandvik (May)
      121: [3],               // Skanska B (Apr)
      122: [3, 9],            // SKF B (Apr, Oct)
      123: [11],              // SkiStar B (Dec)
      124: [4, 9],            // Tele2 B (May, Oct)
      125: [4, 9],            // Thule Group (May, Oct)
      126: [4],               // TRATON SE (May)
      127: [3],               // Volvo A (Apr)
      128: [3],               // Volvo B (Apr)
      130: [3, 8],            // Wärtsilä B (Apr, Sep)
      131: [3],               // Avanza Bank Holding (Apr)
      132: [2],               // Handelsbanken A (Mar)
      133: [2, 9],            // Nordea (Mar, Oct)
      134: [3],               // SEB A (Apr)
      135: [2],               // Swedbank A (Mar)
      201: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], // Global X Nasdaq 100 Covered Call (Monthly)
      202: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], // Global X SuperDividend (Monthly)
      203: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], // JPM Global Equity Premium Income (Monthly)
      204: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], // JPM Nasdaq Equity Premium Income (Monthly)
      205: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], // Montrose Global Monthly Dividend (Monthly)
      207: [2, 5, 8, 11],     // Vanguard FTSE All-World High Div Yield (Quarterly)
      211: [2, 5, 8, 10],     // XACT Nordic High Dividend Low Volatility (Quarterly)
      214: [5]                // XACT Sverige (Jun)
    };

    // Payment month from the actual ex-dividend dates of the last 12 months. Nordic shares pay about
    // 4 banking days after the ex-date; the ones listed here take longer (calendar days).
    const PAYOUT_LAG_DAYS = { 106: 32, 207: 13 }; // AstraZeneca, Vanguard High Dividend
    function exToPayDate(uid, exDay, isUs) {
      const day = new Date(exDay.getFullYear(), exDay.getMonth(), exDay.getDate());
      const lag = PAYOUT_LAG_DAYS[uid] || (isUs ? 21 : 0);
      if (lag) day.setDate(day.getDate() + lag);
      else for (let n = 4; n > 0;) { day.setDate(day.getDate() + 1); if (day.getDay() % 6) n--; }
      return day;
    }
    function isoToDate(iso) { const [y, m, d] = String(iso).split("-").map(Number); return new Date(y, m - 1, d); }
    function payoutMonthsFromExDates(uid, exDates, isUs) {
      const months = new Set();
      exDates.forEach(iso => {
        const day = exToPayDate(uid, isoToDate(iso), isUs);
        if (!isNaN(day)) months.add(day.getMonth());
      });
      return exDates.length >= 11 ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] : [...months].sort((a, b) => a - b);
    }

    function getAssetPayoutMonths(asset) {
      if (!asset || asset.assetType === "Fund") return [];
      const raw = asset.raw || {};
      const yieldPct = Number(raw.divYield) || 0;
      const divAmt = Number(raw.divAmount) || 0;
      if (yieldPct <= 0 && divAmt <= 0) return [];

      if (Array.isArray(raw.exDates) && raw.exDates.length) {
        const real = payoutMonthsFromExDates(asset.uid, raw.exDates, isUsStock(raw));
        if (real.length) return real;
      }
      // No payments known in the last 12 months: fall back to the typical months
      if (KNOWN_PAYOUT_MONTHS[asset.uid]) {
        return KNOWN_PAYOUT_MONTHS[asset.uid];
      }

      const nameLow = String(asset.name || "").toLowerCase();
      if (nameLow.includes("monthly") || nameLow.includes("covered call") || nameLow.includes("premium income") || nameLow.includes("superdividend") || nameLow.includes("realty income")) {
        return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
      }

      const freq = asset.assetType === "Stock"
        ? (Number(raw.divFreq) || (isUsStock(raw) ? 4 : 1))
        : 4;

      if (freq >= 12) return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
      if (freq === 4) {
        const stagger = Math.abs(Number(asset.uid) || 0) % 3;
        return [stagger, stagger + 3, stagger + 6, stagger + 9];
      }
      if (freq === 2) return [4, 9];
      return [3];
    }

    // =========================================================================
    // DIVIDENDS AHEAD: each payment expected from this month and 11 months on, for the holdings
    // ({ asset, qty, annualDivSek, color }). With the past year's ex-dates from the updater
    // (exDates, and exAmts, the amount paid on each), every payment comes back one year later on
    // the same date and in the same share of the year's dividend; an ex-date already passed whose
    // payment is still to come is counted as it is. Without them only the month is known, from
    // getAssetPayoutMonths(), and the yearly dividend is split evenly. The amounts always add up to
    // the holding's yearly dividend today (annualDivSek), so the calendar matches the holdings table.
    // Returns [{ asset, qty, color, amountSek, monthKey "2027-04", exDate, payDate, basis, status }],
    // sorted by month and date: basis "date" or "month"; status "paid", "due" (ex-date passed,
    // payment to come) or "estimate".
    // =========================================================================
    const isoDay = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    function divPaymentsAhead(positions, today) {
      const now = today ? new Date(today) : new Date();
      now.setHours(0, 0, 0, 0);
      const start = new Date(now.getFullYear(), now.getMonth(), 1), end = new Date(now.getFullYear(), now.getMonth() + 12, 1);
      const out = [];
      positions.forEach(pos => {
        const annual = Number(pos.annualDivSek) || 0, asset = pos.asset;
        if (annual <= 0 || !asset) return;
        const raw = asset.raw || {}, base = { asset, qty: Number(pos.qty) || 0, color: pos.color || "#34d399" };
        const ex = Array.isArray(raw.exDates) ? raw.exDates.map(isoToDate).filter(d => !isNaN(d)) : [];
        if (ex.length) {
          const amts = Array.isArray(raw.exAmts) && raw.exAmts.length === raw.exDates.length && raw.exAmts.every(a => Number(a) > 0) ? raw.exAmts.map(Number) : null;
          const found = [];
          ex.forEach((e, i) => {
            const nextEx = new Date(e.getFullYear() + 1, e.getMonth(), e.getDate());
            // This year's payment if it is still in this month or later, otherwise next year's.
            [e, nextEx].some(exDay => {
              const pay = exToPayDate(asset.uid, exDay, isUsStock(raw));
              if (pay < start || pay >= end) return false;
              found.push({ exDate: exDay, payDate: pay, w: amts ? amts[i] : 1,
                status: pay < now ? "paid" : exDay < now ? "due" : "estimate" });
              return true;
            });
          });
          const wSum = found.reduce((s, f) => s + f.w, 0);
          if (wSum > 0) {
            found.forEach(f => out.push(Object.assign({}, base, f, { basis: "date", amountSek: annual * f.w / wSum, monthKey: isoDay(f.payDate).slice(0, 7) })));
            return;
          }
        }
        const months = getAssetPayoutMonths(asset);
        months.forEach(m => {
          const y = m < now.getMonth() ? now.getFullYear() + 1 : now.getFullYear();
          out.push(Object.assign({}, base, { basis: "month", status: "estimate", exDate: null, payDate: null,
            amountSek: annual / months.length, monthKey: y + "-" + String(m + 1).padStart(2, "0") }));
        });
      });
      // Within a month: known dates first, by date; then month-only estimates, biggest first.
      return out.sort((a, b) => a.monthKey.localeCompare(b.monthKey) ||
        (a.payDate && b.payDate ? a.payDate - b.payDate : a.payDate ? -1 : b.payDate ? 1 : b.amountSek - a.amountSek));
    }

    // The payment list under the calendar: one row per expected payment.
    function renderDividendPaymentList(payments, elId) {
      const el = document.getElementById(elId);
      if (!el) return;
      if (!payments.length) {
        el.innerHTML = '<p class="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400">' + ("None of your holdings is expected to pay a dividend in the next 12 months.") + '</p>';
        return;
      }
      const monthLabel = key => '<span>' + (CALENDAR_MONTH_NAMES[Number(key.slice(5, 7)) - 1]) + '</span> ' + key.slice(0, 4);
      const ahead = payments.filter(p => p.status !== "paid");
      const next = ahead[0], aheadSum = ahead.reduce((s, p) => s + p.amountSek, 0);
      const badge = p => p.status === "due"
        ? '<span class="whitespace-nowrap rounded-md bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-300" title="' + dhEsc(("The ex-date has passed and you owned the shares, so the payment is on its way. The amount is still an estimate.")) + '">' + ("On its way") + '</span>'
        : p.status === "paid"
          ? '<span class="whitespace-nowrap rounded-md bg-slate-700/40 px-2 py-0.5 font-semibold text-slate-400">' + ("Paid") + '</span>'
          : p.basis === "date"
            ? '<span class="whitespace-nowrap rounded-md bg-cyan-500/15 px-2 py-0.5 font-semibold text-cyan-300" title="' + dhEsc(("Same date as last year's payment. Companies often move it by a few days or weeks.")) + '">' + ("Estimate: last year's date") + '</span>'
            : '<span class="whitespace-nowrap rounded-md bg-amber-500/15 px-2 py-0.5 font-semibold text-amber-300" title="' + dhEsc(("No dates from the past year, so only the usual month is known. Run a price update to get the dates.")) + '">' + ("Rough: month only") + '</span>';
      const nextWhen = next ? (next.payDate ? isoDay(next.payDate) : monthLabel(next.monthKey)) : "";
      el.innerHTML =
        '<div class="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-300">' +
          (next ? '<span><span>' + ("Next payment:") + '</span> <strong class="text-white">' + dhEsc(next.asset.name) + '</strong>, <span class="font-mono">' + nextWhen + '</span>, <strong class="font-mono text-emerald-300">≈ ' + formatInt(next.amountSek) + ' ' + HOME_CUR + '</strong></span>' : "") +
          '<span><span>' + ("Still to come in the next 12 months:") + '</span> <strong class="font-mono text-emerald-300">≈ ' + formatInt(aheadSum) + ' ' + HOME_CUR + '</strong></span>' +
        '</div>' +
        '<div class="table-scroll max-h-96 rounded-xl border border-slate-800"><table class="w-full text-xs"><thead><tr class="bg-slate-900 text-slate-400">' +
          '<th class="px-3 py-2 text-left">' + ("Pay date") + '</th><th class="px-3 py-2 text-left">' + ("Holding") + '</th><th class="px-3 py-2 text-left">' + ("Ex-date") + '</th>' +
          '<th class="px-3 py-2 text-right">' + ("Units") + '</th><th class="px-3 py-2 text-right">' + ("Amount") + '</th><th class="px-3 py-2 text-left">' + ("How sure") + '</th></tr></thead><tbody>' +
        payments.map(p => '<tr class="border-t border-slate-800' + (p.status === "paid" ? " opacity-60" : "") + '">' +
          '<td class="whitespace-nowrap px-3 py-2 font-mono text-slate-200">' + (p.payDate ? isoDay(p.payDate) : monthLabel(p.monthKey)) + '</td>' +
          '<td class="px-3 py-2 text-slate-200"><span class="mr-1 inline-block h-1.5 w-1.5 rounded-full" style="background:' + p.color + '"></span>' + dhEsc(p.asset.name) + '</td>' +
          '<td class="whitespace-nowrap px-3 py-2 font-mono text-slate-400">' + (p.exDate ? isoDay(p.exDate) : "—") + '</td>' +
          '<td class="whitespace-nowrap px-3 py-2 text-right font-mono text-slate-300">' + (p.qty ? formatNum(p.qty, p.qty % 1 ? 2 : 0) : "—") + '</td>' +
          '<td class="whitespace-nowrap px-3 py-2 text-right font-mono text-emerald-300">≈ ' + formatInt(p.amountSek) + ' ' + HOME_CUR + '</td>' +
          '<td class="px-3 py-2">' + badge(p) + '</td></tr>').join("") +
        '</tbody></table></div>';
    }

    function renderDividendCalendarSection(positions, ids) {
      const months = CALENDAR_MONTH_NAMES.map((label, idx) => ({
        idx,
        label,
        totalSek: 0,
        payers: []
      }));

      // Each expected payment goes into its month; a holding paying twice in one month shows once.
      const payments = divPaymentsAhead(positions);
      payments.forEach(p => {
        const m = months[Number(p.monthKey.slice(5, 7)) - 1];
        m.totalSek += p.amountSek;
        const same = m.payers.find(x => x.asset === p.asset);
        if (same) same.amountSek += p.amountSek;
        else m.payers.push({ asset: p.asset, name: p.asset.name, amountSek: p.amountSek, color: p.color });
      });
      if (ids.listId) renderDividendPaymentList(payments, ids.listId);

      // Show the next 12 months, starting with this month. Months of next year get the year after the name.
      const nowDate = new Date(), thisMonth = nowDate.getMonth(), nextYear = "'" + String(nowDate.getFullYear() + 1).slice(2);
      months.forEach(m => { if (m.idx < thisMonth) m.label += " " + nextYear; });
      const view = [...months.slice(thisMonth), ...months.slice(0, thisMonth)];

      const totalYearSek = months.reduce((s, m) => s + m.totalSek, 0);
      const avgMonthlySek = totalYearSek / 12;
      const peakMonth = [...months].sort((a, b) => b.totalSek - a.totalSek)[0];

      const peakBadge = document.getElementById(ids.peakBadgeId);
      const avgEl = document.getElementById(ids.avgMonthlyId);
      if (peakBadge) {
        peakBadge.textContent = peakMonth && peakMonth.totalSek > 0
          ? `Peak: ${peakMonth.label} (${formatInt(peakMonth.totalSek)} ${HOME_CUR})`
          : "Peak: 0 " + HOME_CUR + "";
      }
      if (avgEl) {
        avgEl.textContent = `${formatInt(avgMonthlySek)} ${HOME_CUR}/mo`;
      }

      const gridEl = document.getElementById(ids.gridId);
      if (gridEl) {
        gridEl.innerHTML = view.map(m => {
          const sortedPayers = [...m.payers].sort((a, b) => b.amountSek - a.amountSek);
          const isPeak = peakMonth && peakMonth.totalSek > 0 && m.idx === peakMonth.idx;
          const borderCls = isPeak
            ? "border-emerald-500/55 bg-emerald-950/25"
            : (m.totalSek > 0 ? "border-slate-800 bg-slate-950/75" : "border-slate-800/60 bg-slate-950/35");

          const payersHtml = sortedPayers.length === 0
            ? `<div class="mt-2 text-xs text-slate-500">No payout expected</div>`
            : `<div class="mt-2 space-y-1">${sortedPayers.slice(0, 3).map(p => `
                <div class="flex items-center justify-between gap-1 text-xs">
                  <span class="truncate text-slate-300" title="${dhEsc(p.name)}">
                    <span class="mr-1 inline-block h-1.5 w-1.5 rounded-full" style="background:${p.color}"></span>${dhEsc(p.name)}
                  </span>
                  <span class="shrink-0 font-mono text-emerald-300">≈ ${formatInt(p.amountSek)} ${CUR_SHORT}</span>
                </div>
              `).join("")}${sortedPayers.length > 3 ? `<div class="text-xs text-slate-400">+${sortedPayers.length - 3} more</div>` : ""}</div>`;

          return `
            <div class="flex flex-col justify-between rounded-xl border ${borderCls} p-2.5">
              <div>
                <div class="flex items-center justify-between gap-1">
                  <span class="text-xs font-bold ${m.totalSek > 0 ? 'text-slate-200' : 'text-slate-500'}">${m.label}${m.idx === thisMonth ? ' <span class="font-normal text-slate-400">(now)</span>' : ''}</span>
                  <span class="font-mono text-xs font-bold ${m.totalSek > 0 ? 'text-emerald-400' : 'text-slate-600'}">${formatInt(m.totalSek)} ${CUR_SHORT}</span>
                </div>
                ${payersHtml}
              </div>
            </div>
          `;
        }).join("");
      }

      if (typeof Chart !== "undefined") {
        try {
          const canvas = document.getElementById(ids.chartId);
          const ctx = canvas ? canvas.getContext("2d") : null;
          if (ctx) {
            setChartEmpty(canvas, months.some(m => m.totalSek > 0) ? "" : "No dividends expected in the next 12 months.");
            const existingChart = Chart.getChart ? Chart.getChart(canvas) : window[ids.chartVar];
            if (existingChart) existingChart.destroy();
            const datasets = ids.stackedByAsset && positions.length > 0
              ? positions
                  .filter(p => (Number(p.annualDivSek) || 0) > 0)
                  .map(p => {
                    const inMonth = m => (m.payers.find(x => x.asset === p.asset) || {}).amountSek || 0;
                    return {
                      label: p.asset.name.length > 18 ? p.asset.name.slice(0, 16) + "…" : p.asset.name,
                      data: view.map(m => Math.round(inMonth(m))),
                      backgroundColor: (p.color || "#34d399") + "cc",
                      borderRadius: 4
                    };
                  })
              : [{
                  label: "Projected Payout (" + HOME_CUR + ")",
                  data: view.map(m => Math.round(m.totalSek)),
                  backgroundColor: view.map(m => (peakMonth && peakMonth.totalSek > 0 && m.idx === peakMonth.idx) ? "rgba(16, 185, 129, 0.92)" : "rgba(6, 182, 212, 0.78)"),
                  borderRadius: 6
                }];

            window[ids.chartVar] = new Chart(ctx, {
              type: "bar",
              data: {
                labels: view.map(m => m.label),
                datasets
              },
              options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                  legend: {
                    display: Boolean(ids.stackedByAsset && datasets.length > 0),
                    position: "bottom",
                    labels: { color: "#cbd5e1", font: { size: 12 }, boxWidth: 10 }
                  },
                  tooltip: {
                    callbacks: {
                      label: c => ` ${c.dataset.label}: ${Number(c.raw || 0).toLocaleString("en-US")} ${HOME_CUR}`
                    }
                  }
                },
                scales: {
                  x: {
                    stacked: Boolean(ids.stackedByAsset),
                    grid: { display: false },
                    ticks: { color: "#94a3b8", font: { size: 12 } }
                  },
                  y: {
                    stacked: Boolean(ids.stackedByAsset),
                    grid: { color: "rgba(51, 65, 85, 0.35)" },
                    ticks: { color: "#94a3b8", font: { size: 12 }, callback: v => `${Number(v).toLocaleString("en-US")} ${CUR_SHORT}` }
                  }
                }
              }
            });
          }
        } catch (chartErr) {
          console.warn("Dividend calendar chart warning:", chartErr);
        }
      }
    }

    function isUsStock(s) {
      if (!s) return false;
      const c = String(s.country || "").toUpperCase();
      const cur = String(s.currency || "").toUpperCase();
      return c === "US" || c === "USA" || cur === "USD";
    }

    // "US", "SE" (Sweden, or no country given) or "EU" (any other European listing).
    function stockMarket(s) {
      if (isUsStock(s)) return "US";
      const c = String((s && s.country) || "SE").toUpperCase();
      return c === "SE" || c === "SWEDEN" ? "SE" : "EU";
    }

    function normalizeStockCountries() {
      STOCKS_DATA.forEach(s => {
        if (isUsStock(s)) {
          s.country = "US";
          if (!s.currency || s.currency === "SEK") s.currency = "USD";
        }
      });
    }

    window.toggleStockCountryFlag = function(uid) {
      const s = STOCKS_DATA.find(x => x.id === Number(uid));
      if (!s) return;
      if (isUsStock(s)) {
        s.country = "SE";
        if (s.currency === "USD") s.currency = "SEK";
      } else {
        s.country = "US";
        if (s.currency === "SEK") s.currency = "USD";
      }
      savePersistedMarketData(`Updated ${s.name} market tag`);
      refreshActiveViewsAfterDataChange();
      showToast(`${s.name} set to ${s.country === "US" ? "US Stock (USD)" : "Nordic Stock (SEK)"}`);
    };

    // Names and categories come from Yahoo, a Google Sheet, a paste or the user. They are shown inside the page's
    // HTML in many places, so < and > are taken out here: a name can then never add page code.
    const secText = v => String(v).replace(/[<>]/g, "");

    function getUnifiedAssets() {
      const stocks = (Array.isArray(STOCKS_DATA) ? STOCKS_DATA : []).filter(Boolean).map((s, i) => ({
        uid: Number(s.id ?? (1000 + i)),
        name: secText(s.name || "Unnamed Stock"),
        assetType: "Stock",
        role: (Number(s.divYield) || 0) >= 3.0 ? "Dividend" : "Growth",
        category: secText(s.sector || "Industrials & Engineering"),
        yieldOr5y: Number(s.divYield) || 0,
        peOrFee: s.pe ?? null,
        roeSharpeSpread: s.roe ?? null,
        leverage: Number(s.leverage ?? 70),
        rateDiscount: Boolean(s.rateDiscount),
        holding: Boolean(s.holding),
        raw: s
      }));

      const funds = (Array.isArray(FUNDS_DATA) ? FUNDS_DATA : []).filter(Boolean).map((f, i) => ({
        uid: Number(f.id ?? (2000 + i)),
        name: secText(f.name || "Unnamed Fund"),
        assetType: "Fund",
        role: "Growth",
        category: secText(f.category || "Global"),
        yieldOr5y: f.y5 ?? null,
        peOrFee: Number(f.fee) || 0,
        roeSharpeSpread: f.sharpe ?? null,
        leverage: (Number(f.fee) || 0) <= 0.35 ? 85 : 80,
        rateDiscount: true,
        holding: Boolean(f.holding),
        raw: f
      }));

      const etfs = (Array.isArray(ETFS_DATA) ? ETFS_DATA : []).filter(Boolean).map((e, i) => ({
        uid: Number(e.id ?? (3000 + i)),
        name: secText(e.name || "Unnamed ETF"),
        assetType: "ETF",
        role: (Number(e.divYield) || 0) >= 2.5 ? "Dividend" : "Growth",
        category: secText(e.category || "Equity Index"),
        yieldOr5y: (Number(e.divYield) || 0) > 0 ? Number(e.divYield) : (e.y5 ?? null),
        peOrFee: Number(e.fee) || 0,
        roeSharpeSpread: e.spread ?? null,
        leverage: e.direction === "Short" ? 0 : 80,
        rateDiscount: e.direction !== "Short",
        holding: Boolean(e.holding),
        raw: e
      }));

      return [...stocks, ...funds, ...etfs];
    }

    // Fills the summary cards at the top of the Stocks, Funds and ETFs tabs from the current data.
    function renderSummaryCards() {
      const val = v => (v === null || v === undefined || v === "" || isNaN(v) ? null : Number(v));
      const has = (rows, k) => rows.filter(r => val(r[k]) !== null);
      const avg = (rows, k) => { const r = has(rows, k); return r.length ? r.reduce((s, x) => s + Number(x[k]), 0) / r.length : null; };
      const top = (rows, k, dir = 1) => has(rows, k).sort((a, b) => dir * (b[k] - a[k]));
      const short = r => { const n = String(r.name).replace(/ \(.*$| UCITS.*$/g, ""); return dhEsc(n.length > 24 ? n.slice(0, 23).trim() + "…" : n); };
      const pct = (v, d = 2) => (v === null || v === undefined ? "—" : formatNum(v, d) + "%");
      const signed = v => (v === null || v === undefined ? "—" : (v > 0 ? "+" : "") + formatNum(v, 1) + "%");
      const x = v => (v === null || v === undefined ? "—" : formatNum(v, 2) + "x");
      const at = (r, k) => (r ? r[k] : null);
      const list = (rows, k, f) => rows.map((r, i) => (i ? `${short(r)} ${f(r[k])}` : `<span class="font-medium text-slate-200">${short(r)} ${f(r[k])}</span>`)).join(" • ") || "—";
      const held = new Set(holdingsState.items.filter(h => h.qty > 0).map(h => h.uid));
      const owned = rows => rows.filter(r => held.has(Number(r.id))).length + " Owned";
      const card = (view, i, badge, main, sub, foot) => {
        const el = document.querySelectorAll(`#view-${view} > section:first-of-type > div`)[i];
        if (!el) return;
        const b = el.querySelector(":scope > div:first-child > span.rounded-lg"), m = el.querySelector(":scope > div:nth-child(2)"), p = el.querySelector(":scope > p");
        if (b && badge !== null) b.textContent = badge;
        if (m && main !== null) { m.children[0].textContent = main; m.children[1].textContent = sub; }
        if (p && foot !== null) p.innerHTML = foot;
      };

      const S = STOCKS_DATA, banks = S.filter(s => s.sector === "Banks & Financials"), pePos = S.filter(s => val(s.pe) > 0);
      const yld = top(S, "divYield"), roe = top(S, "roe"), low = top(pePos, "pe", -1), ltv = S.filter(s => Number(s.leverage) >= 80);
      const bankPe = banks.filter(s => val(s.pe) > 0), bankLtv = banks.filter(s => Number(s.leverage) >= 80 && s.rateDiscount).length;
      card("stocks", 0, owned(S), null, null, `Incl. ${banks.length} in Banks & Financials`);
      card("stocks", 1, "Max " + pct(at(yld[0], "divYield")), pct(avg(S, "divYield")), "all stocks, excl. extra dividends", "Top: " + list(yld.slice(0, 3), "divYield", pct));
      card("stocks", 2, "Lowest " + x(at(low[0], "pe")), x(avg(pePos, "pe")), "profitable", `Bank avg. P/E: <span class="font-medium text-cyan-300">${x(avg(bankPe, "pe"))}</span>${bankPe.length ? " (lowest " + list(top(bankPe, "pe", -1).slice(0, 1), "pe", x) + ")" : ""}`);
      card("stocks", 3, "Max " + pct(at(roe[0], "roe")), pct(avg(S, "roe")), "return on equity", "Top: " + list(roe.slice(0, 2), "roe", pct));
      card("stocks", 4, null, String(ltv.length), "stocks", `${bankLtv} of ${banks.length} banks qualify for 80% LTV & rate discount`);

      const F = FUNDS_DATA, small = F.filter(f => f.category === "Small Cap").length, cheap = F.filter(f => val(f.fee) !== null && f.fee <= 0.3);
      const fee = top(F, "fee", -1), f5 = top(F, "y5"), sh = top(F, "sharpe");
      card("funds", 0, owned(F), null, null, `${F.length - small} broad/global/index + ${small} Small Cap funds`);
      card("funds", 1, "Min " + pct(at(fee[0], "fee")), pct(avg(F, "fee")), `index avg. ${pct(avg(F.filter(f => /index|zero/i.test(f.name)), "fee"))}`, "Lowest: " + list(fee.slice(0, 2), "fee", pct));
      card("funds", 2, "Max " + signed(at(f5[0], "y5")), signed(avg(F, "y5")), "cumulative 5Y", "Top: " + list(f5.slice(0, 2), "y5", signed));
      card("funds", 3, "Max " + formatNum(at(sh[0], "sharpe")), formatNum(avg(F, "sharpe")), "risk-adjusted", "Top: " + list(sh.slice(0, 2), "sharpe", v => formatNum(v)));
      card("funds", 4, cheap.length + " Funds", String(cheap.length), "fee 0.30% or less", null);

      const E = ETFS_DATA, pay = E.filter(e => val(e.divYield) > 0), eFee = top(E, "fee", -1), spr = top(E, "spread", -1), e5 = top(E, "y5");
      card("etfs", 0, owned(E), null, null, null);
      card("etfs", 1, "Max " + pct(at(top(pay, "divYield")[0], "divYield")), String(pay.length), "paying ETFs", `Avg. yield (paying): <span class="font-medium text-emerald-300">${pct(avg(pay, "divYield"))}</span>`);
      card("etfs", 2, "Min " + pct(at(eFee[0], "fee")), pct(avg(E, "fee")), `all ${E.length} ETFs`, "Lowest: " + list(eFee.slice(0, 1), "fee", pct));
      card("etfs", 3, "Min " + pct(at(spr[0], "spread")), pct(avg(E, "spread")), "bid-ask spread", "Tightest: " + list(spr.slice(0, 1), "spread", pct));
      card("etfs", 4, e5[0] ? String(e5[0].category || "") : "—", signed(at(e5[0], "y5")), "5Y", list(e5.slice(0, 2), "y5", signed));
    }

    function updateDynamicSecurityCounts() {
      renderSummaryCards();
      const sLen = STOCKS_DATA.length;
      const fLen = FUNDS_DATA.length;
      const eLen = ETFS_DATA.length;
      const totLen = sLen + fLen + eLen;

      const setTxt = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
      setTxt("headerStockCountText", `${sLen} Stocks`);
      setTxt("headerFundCountText", `${fLen} Funds`);
      setTxt("headerEtfCountText", `${eLen} ETFs`);

      const setTab = (id, label, n) => { const el = document.getElementById(id); if (el) el.innerHTML = `${label} <span class="tab-count">${n}</span>`; };
      setTab("navTabHoldingsBtn", "My Portfolio", holdingsState.items.length);
      setTab("navTabStocksBtn", "Stocks", sLen);
      setTab("navTabFundsBtn", "Funds", fLen);
      setTab("navTabEtfsBtn", "ETFs", eLen);

      setTxt("kpiTotalStocksCount", String(sLen));
      setTxt("stockTableTotalCount", String(sLen));
      setTxt("kpiTotalFundsCount", String(fLen));
      setTxt("fundTableTotalCount", String(fLen));
      setTxt("kpiTotalEtfsCount", String(eLen));
      setTxt("etfTableTotalCount", String(eLen));
      setTxt("p6040TableTotalCount", String(totLen));
    }
