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
    function payoutMonthsFromExDates(uid, exDates, isUs) {
      const months = new Set();
      exDates.forEach(iso => {
        const [y, m, d] = String(iso).split("-").map(Number), day = new Date(y, m - 1, d);
        const lag = PAYOUT_LAG_DAYS[uid] || (isUs ? 21 : 0);
        if (lag) day.setDate(day.getDate() + lag);
        else for (let n = 4; n > 0;) { day.setDate(day.getDate() + 1); if (day.getDay() % 6) n--; }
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

    function renderDividendCalendarSection(positions, ids) {
      const months = CALENDAR_MONTH_NAMES.map((label, idx) => ({
        idx,
        label,
        totalSek: 0,
        payers: []
      }));

      positions.forEach(pos => {
        const annualSek = Number(pos.annualDivSek) || 0;
        if (annualSek <= 0) return;
        const payMonths = getAssetPayoutMonths(pos.asset);
        if (payMonths.length === 0) return;
        const perPayoutSek = annualSek / payMonths.length;
        payMonths.forEach(mIdx => {
          months[mIdx].totalSek += perPayoutSek;
          months[mIdx].payers.push({
            name: pos.asset.name,
            amountSek: perPayoutSek,
            color: pos.color || "#34d399"
          });
        });
      });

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
                  <span class="shrink-0 font-mono text-emerald-300">${formatInt(p.amountSek)} ${CUR_SHORT}</span>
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
                    const payMonths = new Set(getAssetPayoutMonths(p.asset));
                    const perPayout = payMonths.size > 0 ? (p.annualDivSek / payMonths.size) : 0;
                    return {
                      label: p.asset.name.length > 18 ? p.asset.name.slice(0, 16) + "…" : p.asset.name,
                      data: view.map(m => payMonths.has(m.idx) ? Math.round(perPayout) : 0),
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
