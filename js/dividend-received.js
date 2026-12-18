    // =========================================================================
    // DIVIDENDS RECEIVED (My Portfolio > Dividends > Received): the dividends logged
    // in the trade history (trades.js), added up per month, one bar colour per year,
    // and a table of the same numbers. The calendar next to it is a forecast; this
    // is what actually came in. Saves nothing. Runs from renderCurrentPortfolioView().
    // =========================================================================
    const DR_COLORS = ["#34d399", "#22d3ee", "#a78bfa", "#fbbf24"]; // newest year first

    // { "2026": [12 monthly sums], ... } and the payers per month, from logged dividends.
    function drByMonth() {
      const years = {}, names = new Map(getUnifiedAssets().map(a => [a.uid, a.name]));
      (typeof tdState === "object" ? tdState.items : []).forEach(x => {
        if (x.t !== "div" || !(x.amt > 0)) return;
        const y = x.d.slice(0, 4), m = Number(x.d.slice(5, 7)) - 1;
        if (!years[y]) years[y] = { sums: Array(12).fill(0), payers: Array.from({ length: 12 }, () => new Map()) };
        years[y].sums[m] += x.amt;
        const n = names.get(x.uid) || "Unknown security";
        years[y].payers[m].set(n, (years[y].payers[m].get(n) || 0) + x.amt);
      });
      return years;
    }

    function renderDividendsReceived() {
      const kpis = document.getElementById("drKpis"), table = document.getElementById("drTable"), canvas = document.getElementById("drChart");
      if (!kpis || !table) return;
      const esc = typeof dhEsc === "function" ? dhEsc : String, money = v => formatInt(v) + " " + HOME_CUR;
      const data = drByMonth(), years = Object.keys(data).sort().reverse().slice(0, 4); // newest first
      const now = new Date(), thisYear = String(now.getFullYear()), lastYear = String(now.getFullYear() - 1), month = now.getMonth();
      const sum = (y, upTo) => data[y] ? data[y].sums.slice(0, upTo + 1).reduce((s, v) => s + v, 0) : 0;

      if (!years.length) {
        kpis.innerHTML = "";
        table.innerHTML = '<p class="rounded-xl border border-dashed border-slate-700 p-4 text-center text-xs text-slate-400">No dividends logged yet. Add them under Accounts &amp; tax, Trade history, with the type Dividend, and they show up here month by month.</p>';
      } else {
        const ytd = sum(thisYear, month), ytdLast = sum(lastYear, month), full = y => sum(y, 11);
        const change = ytdLast > 0 ? (ytd / ytdLast - 1) * 100 : null;
        const card = (label, value, note) => '<div class="rounded-xl border border-slate-800 bg-slate-950/70 p-3"><div class="text-xs text-slate-400">' + label + '</div><div class="mt-1 font-mono text-lg font-bold text-emerald-300">' + value + '</div><div class="mt-0.5 text-xs text-slate-400">' + note + '</div></div>';
        kpis.innerHTML = card("Received this year", money(ytd), "Jan to " + CALENDAR_MONTH_NAMES[month] + " " + thisYear) +
          card("Same months last year", money(ytdLast), change === null ? "Nothing logged for " + lastYear : (change >= 0 ? "+" : "") + formatNum(change, 0) + "% this year") +
          card("Best year logged", money(Math.max(...years.map(full))), "Average per month that year: " + money(Math.max(...years.map(full)) / 12));

        const cell = (y, m) => {
          const v = data[y] ? data[y].sums[m] : 0;
          const who = v > 0 ? [...data[y].payers[m].entries()].sort((a, b) => b[1] - a[1]).map(([n, a]) => n + ": " + money(a)).join("\n") : "";
          return '<td class="whitespace-nowrap px-2 py-1.5 text-right font-mono ' + (v > 0 ? 'text-slate-200' : 'text-slate-600') + '"' + (who ? ' title="' + esc(who) + '"' : '') + '>' + (v > 0 ? formatInt(v) : '—') + '</td>';
        };
        table.innerHTML = '<div class="table-scroll overflow-auto rounded-xl border border-slate-800"><table class="w-full text-xs"><thead class="sticky top-0 bg-slate-950 text-slate-400"><tr><th class="px-2 py-1.5 text-left">Year</th>' +
          CALENDAR_MONTH_NAMES.map(n => '<th class="px-2 py-1.5 text-right">' + n + '</th>').join("") + '<th class="px-2 py-1.5 text-right">Total</th></tr></thead><tbody class="divide-y divide-slate-800/70">' +
          years.map((y, i) => '<tr><td class="px-2 py-1.5 font-semibold" style="color:' + DR_COLORS[i] + '">' + y + '</td>' + CALENDAR_MONTH_NAMES.map((_, m) => cell(y, m)).join("") +
            '<td class="whitespace-nowrap px-2 py-1.5 text-right font-mono font-bold text-emerald-300">' + formatInt(full(y)) + '</td></tr>').join("") +
          '</tbody></table></div><p class="mt-2 text-xs text-slate-400"><span>Amounts in</span> ' + HOME_CUR + '. <span>Point at a month to see who paid.</span></p>';
      }

      if (typeof Chart === "undefined" || !canvas) return;
      const old = Chart.getChart ? Chart.getChart(canvas) : null;
      if (old) old.destroy();
      setChartEmpty(canvas, years.length ? "" : "No dividends logged yet.");
      if (!years.length) return;
      new Chart(canvas.getContext("2d"), {
        type: "bar",
        data: { labels: CALENDAR_MONTH_NAMES.slice(), datasets: [...years].reverse().map(y => ({
          label: y, data: data[y].sums.map(v => Math.round(v)), backgroundColor: DR_COLORS[years.indexOf(y)] + "cc", borderRadius: 4 })) },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: {
            legend: { position: "bottom", labels: { color: "#cbd5e1", font: { size: 12 }, boxWidth: 10 } },
            tooltip: { callbacks: { label: c => " " + c.dataset.label + ": " + Number(c.raw || 0).toLocaleString("en-US") + " " + HOME_CUR } }
          },
          scales: {
            x: { grid: { display: false }, ticks: { color: "#94a3b8", font: { size: 12 } } },
            y: { beginAtZero: true, grid: { color: "rgba(51, 65, 85, 0.35)" }, ticks: { color: "#94a3b8", font: { size: 12 }, callback: v => Number(v).toLocaleString("en-US") + " " + CUR_SHORT } }
          }
        }
      });
    }
