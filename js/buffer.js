    // =========================================================================
    // EMERGENCY FUND (Savings Plan tab): is there enough cash outside your investments to cover
    // a few months of costs if something happens? You type your monthly costs and your cash buffer;
    // the target number of months starts from "bufferMonths" in settings.js. Uses savings.js
    // (portfolio value, monthly saving), so it loads after it. Saved in this browser (dashboard_buffer_v1).
    // =========================================================================
    const STORAGE_BUFFER_KEY = "dashboard_buffer_v1";
    const BF_DEFAULT_MONTHS = Math.min(24, Math.max(1, Number((window.DASHBOARD_SETTINGS || {}).bufferMonths) || 3));
    const BF_DEFAULTS = { expenses: 0, cash: 0, months: BF_DEFAULT_MONTHS, toBuffer: 0, updated: null };
    const bfState = Object.assign({}, BF_DEFAULTS);

    function bfClean(d) {
      const out = Object.assign({}, BF_DEFAULTS);
      if (!d || typeof d !== "object") return out;
      const num = (v, lo, hi) => { const n = Number(v); return v !== null && v !== "" && isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null; };
      out.expenses = num(d.expenses, 0, 1e8) ?? 0;
      out.cash = num(d.cash, 0, 1e11) ?? 0;
      out.months = num(d.months, 1, 24) ?? BF_DEFAULT_MONTHS;
      out.toBuffer = num(d.toBuffer, 0, 1e8) ?? 0;
      out.updated = typeof d.updated === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.updated) ? d.updated : null;
      return out;
    }
    (function bfLoad() {
      try { Object.assign(bfState, bfClean(JSON.parse(localStorage.getItem(STORAGE_BUFFER_KEY) || "null"))); } catch (e) {}
    })();

    window.bfInput = el => {
      const k = el.dataset.bf, v = el.value === "" ? 0 : Number(String(el.value).replace(/[\s,]/g, ""));
      if (!isFinite(v)) return;
      bfState[k] = v;
      if (k === "cash") bfState.updated = labToday(); // when the cash amount was last checked
      Object.assign(bfState, bfClean(bfState));
      try { localStorage.setItem(STORAGE_BUFFER_KEY, JSON.stringify(bfState)); } catch (e) {}
      renderBuffer(true);
      if (typeof renderFire === "function") renderFire(); // its monthly costs start from these
    };

    // Months until the buffer reaches the target with a monthly amount, or null.
    const bfMonthsToFill = (missing, perMonth) => missing <= 0 ? 0 : (perMonth > 0 ? Math.ceil(missing / perMonth) : null);

    function renderBuffer(keepInputs) {
      const box = document.getElementById("bfBody");
      if (!box) return;
      if (!keepInputs) document.querySelectorAll("[data-bf]").forEach(el => { if (document.activeElement !== el) el.value = bfState[el.dataset.bf] || (el.dataset.bf === "months" ? BF_DEFAULT_MONTHS : ""); });
      const money = v => formatInt(Math.round(v)) + " " + HOME_CUR, s = bfState;
      if (!(s.expenses > 0)) {
        box.innerHTML = '<p class="text-xs text-slate-400">Type what you spend in a normal month (rent, food, bills, transport) and how much cash you have outside your investments. Then you see how many months your buffer would last.</p>';
        return;
      }
      const covered = s.cash / s.expenses, target = s.expenses * s.months, missing = Math.max(0, target - s.cash);
      const invested = typeof spPortfolioMix === "function" ? spPortfolioMix().value || 0 : 0;
      const plan = typeof spState !== "undefined" ? Number(spState.monthly) || 0 : 0;
      let tone, status;
      if (covered >= s.months) { tone = "emerald"; status = "Your buffer is full: it covers " + formatNum(covered, 1) + " months of costs."; }
      else if (covered >= 1) { tone = "amber"; status = "Your buffer covers " + formatNum(covered, 1) + " months. The target is " + formatNum(s.months, 0) + "."; }
      else { tone = "rose"; status = "Your buffer covers less than one month of costs."; }

      const card = (title, big, sub, cls) => '<div class="rounded-2xl border border-slate-800 bg-slate-900/75 p-4"><div class="text-xs font-medium text-slate-400">' + title + '</div>' +
        '<div class="mt-1 font-mono text-xl font-bold ' + (cls || "text-white") + '">' + big + '</div><div class="mt-1 text-xs text-slate-400">' + sub + '</div></div>';
      const fill = bfMonthsToFill(missing, s.toBuffer);
      const tips = [];
      if (missing > 0) {
        if (s.toBuffer > 0) tips.push("With " + money(s.toBuffer) + " a month into the buffer, it is full in about " + fill + (fill === 1 ? " month." : " months."));
        else if (plan > 0) {
          const half = Math.round(plan / 2 / 10) * 10, n = bfMonthsToFill(missing, half);
          tips.push("Many people fill the buffer before investing more. If half of your planned monthly saving (" + money(half) + ") went to the buffer, it would be full in about " + n + (n === 1 ? " month." : " months.") + " Type an amount under \"Into the buffer each month\" to see your own plan.");
        }
        if (covered < 1) tips.push("Without a buffer, a broken car or a lost job can mean selling investments at a bad time, or borrowing at a high rate.");
      } else {
        if (s.toBuffer > 0) tips.push("The buffer is full, so the " + money(s.toBuffer) + " a month you put into it could go to your savings plan instead.");
        if (covered > s.months * 2) tips.push("You have more than twice your target in cash. Cash is safe but grows slowly; money you will not need for years could be invested, unless you are saving it for something planned, like a home.");
      }
      tips.push("Keep the buffer where you can reach it within a day or two and where it cannot fall in value, such as a savings account covered by a deposit guarantee, not in shares or funds.");
      if (s.updated) {
        const days = Math.round((Date.parse(labToday()) - Date.parse(s.updated)) / 864e5);
        if (days > 90) tips.push("You last changed the cash amount " + days + " days ago. Check that it is still right.");
      }

      box.innerHTML =
        '<div class="mb-3 flex flex-wrap items-center gap-2"><span class="rounded-lg px-2 py-0.5 text-xs font-semibold bg-' + tone + '-500/15 text-' + tone + '-300">' +
          (tone === "emerald" ? "Buffer full" : tone === "amber" ? "Below target" : "Too small") + '</span><span class="text-sm font-semibold text-white">' + status + '</span></div>' +
        '<div class="mb-3 h-3 w-full overflow-hidden rounded-full bg-slate-800" role="img" aria-label="' + Math.round(Math.min(1, covered / s.months) * 100) + '% of the target buffer"><div class="h-full rounded-full bg-' + tone + '-500" style="width:' + (Math.min(1, covered / s.months) * 100).toFixed(1) + '%"></div></div>' +
        '<div class="kpi-row grid gap-3 sm:grid-cols-2 lg:grid-cols-4">' +
          card("Months covered", formatNum(covered, 1), money(s.cash) + " ÷ " + money(s.expenses) + " a month", "text-" + tone + "-300") +
          card("Target", money(target), formatNum(s.months, 0) + " months of costs") +
          card(missing > 0 ? "Missing" : "Above target", money(missing > 0 ? missing : s.cash - target), missing > 0 ? (fill !== null ? "Full in about " + fill + (fill === 1 ? " month" : " months") : "Add a monthly amount below") : "More than the target") +
          card("Cash and investments", money(s.cash + invested), invested > 0 ? "Cash is " + formatNum(s.cash / (s.cash + invested) * 100, 0) + "% of it" : "No holdings on My Portfolio") +
        '</div>' +
        '<ul class="mt-3 list-disc space-y-1 pl-5 text-xs text-slate-300">' + tips.map(t => '<li>' + t + '</li>').join("") + '</ul>' +
        '<p class="mt-2 text-xs text-slate-400">How it works: months covered = your cash buffer divided by what you spend in a month. Three months is a common rule of thumb; ' +
        'six or more makes sense if your income is uneven, you live alone on one income, or you own a home. A rule of thumb, not financial advice.</p>';
    }
