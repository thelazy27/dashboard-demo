    // =========================================================================
    // MONTHLY REPORT (Savings Plan tab, under the Goal tracker): for one month, how much you put in,
    // how much the market added, your yearly dividends and how far you are toward your goal.
    // Read from the daily portfolio history (history.js), the dividends (dividend-growth.js), the goal
    // (goal-tracker.js) and the plan's monthly saving (savings.js), so it loads after them. Saves nothing.
    // =========================================================================
    const mrState = { month: null };

    // One row per month that has history, oldest first.
    function mrMonths() {
      const list = typeof histLoad === "function" ? (histLoad() || []) : [];
      if (!list.length) return [];
      const divs = new Map((typeof dgHistory === "function" ? dgHistory() : []).map(x => [x.month, x.div]));
      const keys = [...new Set(list.map(e => e.d.slice(0, 7)))];
      return keys.map(m => {
        const inMonth = list.filter(e => e.d.slice(0, 7) === m), before = list.filter(e => e.d.slice(0, 7) < m).pop();
        const start = before || inMonth[0], end = inMonth[inMonth.length - 1];
        const flows = inMonth.filter(e => e !== start); // the first value has nothing to compare with
        const added = flows.reduce((s, e) => s + e.flow, 0);
        return { month: m, startDate: start.d, start: start.v, end: end.v, endDate: end.d, added, market: end.v - start.v - added,
          firstMonth: !before, miss: inMonth.some(e => e.miss > 0), div: divs.has(m) ? divs.get(m) : null };
      });
    }

    window.mrPick = m => { mrState.month = m; renderMonthlyReport(); };

    // The report as plain sentences, for the page and for "Copy as text".
    function mrLines(r, prev) {
      const money = v => formatInt(Math.round(v)) + " " + HOME_CUR, signed = v => (v >= 0 ? "+" : "−") + money(Math.abs(v));
      const lines = [];
      const thisMonth = r.month === labToday().slice(0, 7);
      lines.push("Your portfolio was worth " + money(r.end) + " on " + r.endDate + (r.firstMonth ? " (the first value this browser saved was " + money(r.start) + " on " + r.startDate + ")." : ", against " + money(r.start) + " at the end of the month before."));
      const plan = Number(spState.monthly) || 0;
      if (r.added > 0.5) lines.push("You put in " + money(r.added) + (plan > 0 ? (r.added >= plan * 0.95 ? ", which is your planned " + money(plan) + " or more. Well done." : ". Your plan says " + money(plan) + " a month, so that is " + money(plan - r.added) + " less.") : "."));
      else if (r.added < -0.5) lines.push("You took out (sold for) about " + money(-r.added) + ".");
      else lines.push(plan > 0 ? "No new money went in" + (thisMonth ? " yet" : "") + ". Your plan says " + money(plan) + " a month." : "No new money went in.");
      const base = r.start + Math.max(0, r.added);
      lines.push("The market " + (r.market >= 0 ? "added " : "took away ") + money(Math.abs(r.market)) + (base > 0 ? " (" + (r.market >= 0 ? "+" : "−") + formatNum(Math.abs(r.market / base * 100), 1) + "%)" : "") +
        ". That is the change in value that did not come from your own money" + (r.market < 0 ? "; ups and downs like this are normal." : "."));
      if (r.div !== null && r.div > 0) lines.push("Your holdings pay about " + money(r.div) + " a year in dividends (" + money(r.div / 12) + " a month)" +
        (prev && prev.div !== null && prev.div > 0 && Math.abs(r.div - prev.div) >= 1 ? ", " + signed(r.div - prev.div) + " a year compared with the month before." : "."));
      if (typeof gtState !== "undefined" && gtState.amount > 0) {
        const name = gtState.name.trim() ? '"' + gtState.name.trim() + '"' : "your goal of " + money(gtState.amount);
        const pct = v => formatNum(Math.min(100, v / gtState.amount * 100), 1) + "%";
        lines.push("You are " + pct(r.end) + " of the way to " + name + (prev ? (r.end >= prev.end ? ", up from " : ", down from ") + pct(prev.end) + "." : ".") +
          (r.end < gtState.amount ? " See the Goal tracker above for whether you are on track." : " Goal reached."));
      }
      return lines;
    }

    function renderMonthlyReport() {
      const box = document.getElementById("mrBody"), sel = document.getElementById("mrMonth");
      if (!box) return;
      const rows = mrMonths();
      if (!rows.length) {
        if (sel) sel.innerHTML = "";
        box.innerHTML = '<p class="text-xs text-slate-400">No report yet. The dashboard saves your portfolio\'s value each day you open it with fresh prices. After a few days, and once you have holdings on My Portfolio, your first report shows up here.</p>';
        return;
      }
      const name = ym => typeof dgMonthName === "function" ? dgMonthName(ym) : ym, thisMonth = labToday().slice(0, 7);
      if (!rows.some(r => r.month === mrState.month)) mrState.month = rows[rows.length - 1].month;
      if (sel) sel.innerHTML = rows.slice().reverse().map(r => '<option value="' + r.month + '"' + (r.month === mrState.month ? " selected" : "") + '>' + name(r.month) + (r.month === thisMonth ? " (so far)" : "") + '</option>').join("");

      const i = rows.findIndex(r => r.month === mrState.month), r = rows[i], prev = i > 0 ? rows[i - 1] : null;
      const money = v => formatInt(Math.round(v)) + " " + HOME_CUR, signed = v => (v >= 0 ? "+" : "−") + formatInt(Math.round(Math.abs(v)));
      const card = (title, big, sub, cls) => '<div class="rounded-2xl border border-slate-800 bg-slate-900/75 p-4"><div class="text-xs font-medium text-slate-400">' + title + '</div>' +
        '<div class="mt-1 font-mono text-xl font-bold ' + (cls || "text-white") + '">' + big + '</div><div class="mt-1 text-xs text-slate-400">' + sub + '</div></div>';
      const goalPct = typeof gtState !== "undefined" && gtState.amount > 0 ? Math.min(100, r.end / gtState.amount * 100) : null;
      const lines = mrLines(r, prev);
      mrState.text = name(r.month) + (r.month === thisMonth ? " (so far)" : "") + " report\n\n" + lines.map(t => "- " + t).join("\n") + "\n\nFrom my dashboard. An estimate, not financial advice.";

      const recent = rows.slice(-12).reverse();
      const td = (t, c) => '<td class="whitespace-nowrap px-3 py-1.5 text-right font-mono ' + (c || "text-slate-200") + '">' + t + '</td>';
      box.innerHTML =
        '<div class="kpi-row grid gap-3 sm:grid-cols-2 lg:grid-cols-4">' +
          card("Value at month end", money(r.end), (r.firstMonth ? "First saved: " : "Month before: ") + money(r.start)) +
          card("You put in", money(r.added), Number(spState.monthly) > 0 ? "Plan: " + money(spState.monthly) + " a month" : "Money bought minus sold", r.added > 0.5 ? "text-emerald-300" : "text-white") +
          card("Market change", signed(r.market) + " " + HOME_CUR, "Change not from your own money", r.market >= 0 ? "text-emerald-300" : "text-rose-300") +
          card(goalPct !== null ? "Toward your goal" : "Yearly dividends", goalPct !== null ? formatNum(goalPct, 1) + "%" : (r.div !== null ? money(r.div) : "–"),
            goalPct !== null ? "of " + money(gtState.amount) : "What your holdings pay in a year") +
        '</div>' +
        '<ul class="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-200">' + lines.map(t => '<li>' + dhEsc(t) + '</li>').join("") + '</ul>' +
        (r.miss ? '<p class="mt-2 text-xs text-amber-300">Some holdings had no price on some days this month, so the values may be a bit low.</p>' : '') +
        '<div class="mt-4 text-xs font-semibold text-cyan-300">Month by month</div>' +
        '<div class="table-scroll mt-1 max-h-72 overflow-auto"><table class="w-full border-collapse text-left text-xs"><thead><tr class="bg-slate-900 text-slate-400">' +
          '<th class="px-3 py-2">Month</th><th class="px-3 py-2 text-right">You put in</th><th class="px-3 py-2 text-right">Market change</th><th class="px-3 py-2 text-right">Value at end</th><th class="px-3 py-2 text-right">Yearly dividends</th>' +
        '</tr></thead><tbody>' + recent.map(x => '<tr class="border-t border-slate-800"><td class="whitespace-nowrap px-3 py-1.5 text-slate-200">' + name(x.month) + (x.month === thisMonth ? " (so far)" : "") + '</td>' +
          td(formatInt(Math.round(x.added))) + td(signed(x.market), x.market >= 0 ? "text-emerald-300" : "text-rose-300") + td(formatInt(Math.round(x.end))) + td(x.div !== null ? formatInt(Math.round(x.div)) : "–") + '</tr>').join("") +
        '</tbody></table></div>' +
        '<p class="mt-2 text-xs text-slate-400">How it works: the dashboard saves your portfolio\'s value on each day you open it with fresh prices. "You put in" adds up what you bought minus what you sold between those days; ' +
        '"Market change" is the rest of the change in value (prices and currencies). Dividends paid out to you in cash leave your holdings, so in a dividend month they show up as a small drop in market change. Amounts in ' + HOME_CUR + '. An estimate, not financial advice.</p>';
    }

    window.mrCopy = () => {
      if (!mrState.text) return;
      const done = () => showToast("Report copied. Paste it into a note or an e-mail to yourself.");
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(mrState.text).then(done, () => showToast("Could not copy. Select the text and copy it by hand."));
      else showToast("Could not copy. Select the text and copy it by hand.");
    };
