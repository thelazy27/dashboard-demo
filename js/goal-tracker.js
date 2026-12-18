    // =========================================================================
    // GOAL TRACKER (top of the Savings Plan tab): a goal such as "1 million by
    // 2035", what you have saved so far, and whether the plan's monthly saving
    // gets you there in the bad, middle and good case. "Start tracking" saves a
    // starting point, so later visits show if you are ahead of or behind plan.
    // Uses the returns, fees, tax and inflation of the Savings Plan (savings.js).
    // Saved in this browser and included in the full backup (backup.js).
    // =========================================================================
    const STORAGE_GOAL_KEY = "dashboard_goal_tracker_v1";
    const GT_DEFAULTS = { name: "", amount: 1000000, year: new Date().getFullYear() + 10, real: false, source: "portfolio", current: 0, start: null };
    const gtState = Object.assign({}, GT_DEFAULTS);

    // start = { d: "YYYY-MM-DD", v: saved that day, monthly: monthly saving that day }
    function gtClean(d) {
      const out = Object.assign({}, GT_DEFAULTS);
      if (!d || typeof d !== "object") return out;
      const num = (v, lo, hi) => { const n = Number(v); return v !== null && v !== "" && isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null; };
      out.name = typeof d.name === "string" ? d.name.slice(0, 60) : "";
      out.amount = num(d.amount, 0, 1e11) ?? out.amount;
      out.year = Math.round(num(d.year, 1900, 2200) ?? out.year);
      out.real = Boolean(d.real);
      out.source = d.source === "manual" ? "manual" : "portfolio";
      out.current = num(d.current, 0, 1e11) ?? 0;
      const s = d.start;
      if (s && /^\d{4}-\d{2}-\d{2}$/.test(s.d) && !isNaN(Date.parse(s.d)) && num(s.v, 0, 1e11) !== null)
        out.start = { d: s.d, v: num(s.v, 0, 1e11), monthly: num(s.monthly, 0, 1e8) ?? 0 };
      return out;
    }
    function gtLoad() {
      try { Object.assign(gtState, gtClean(JSON.parse(localStorage.getItem(STORAGE_GOAL_KEY) || "null"))); }
      catch (e) { console.warn("Could not load the savings goal:", e); }
    }
    function gtSave() {
      try { localStorage.setItem(STORAGE_GOAL_KEY, JSON.stringify(gtState)); } catch (e) { console.warn("Could not save the savings goal:", e); }
    }

    // What counts as "saved so far": the holdings' value, or an amount typed in.
    function gtSaved() {
      if (gtState.source === "manual") return gtState.current;
      const mix = spPortfolioMix();
      return mix.value > 0 ? mix.value : 0;
    }

    // Whole months from today to 31 December of the goal year.
    function gtMonthsLeft() {
      const t = new Date();
      return Math.max(0, (gtState.year - t.getFullYear()) * 12 + 11 - t.getMonth());
    }
    // Whole months between two dates (YYYY-MM-DD), counting a month once its day is reached.
    function gtMonthsBetween(a, b) {
      const [y1, m1, d1] = a.split("-").map(Number), [y2, m2, d2] = b.split("-").map(Number);
      return Math.max(0, (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0));
    }
    function gtAddMonths(date, n) {
      const [y, m, d] = date.split("-").map(Number), t = new Date(y, m - 1 + n, 1);
      const day = Math.min(d, new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate());
      return t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(day).padStart(2, "0");
    }

    // The goal is in future money (the amount on your account) unless "today's money" is ticked.
    const gtValue = row => gtState.real ? row.real : row.v;
    // Saved value at the deadline for a case, starting from "saved" with this monthly saving.
    function gtRun(key, saved, monthly, months) {
      const p = Object.assign({}, spState, { start: saved });
      const rows = spSimulate(p, spGross(p, key), months / 12, monthly);
      return rows[rows.length - 1];
    }
    // Monthly saving needed (at the start, rising like the plan's) to reach the goal at the deadline.
    function gtNeeded(key, saved, months) {
      const ok = m => gtValue(gtRun(key, saved, m, months)) >= gtState.amount;
      if (ok(0)) return 0;
      if (months < 1) return null;
      let lo = 0, hi = 1000;
      while (!ok(hi) && hi < 1e8) hi *= 2;
      if (!ok(hi)) return null;
      for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (ok(mid)) hi = mid; else lo = mid; }
      return Math.ceil(hi / 10) * 10;
    }
    // Calendar year the middle case reaches the goal with the plan's monthly saving, or null within 60 years.
    function gtReachYear(saved) {
      const p = Object.assign({}, spState, { start: saved });
      const hit = spSimulate(p, spGross(p, "mid"), 60, spState.monthly).find(r => gtValue(r) >= gtState.amount);
      return hit ? new Date().getFullYear() + Math.ceil(hit.y) : null;
    }

    window.gtInput = el => {
      const k = el.dataset.gt;
      if (k === "real") gtState.real = el.checked;
      else if (k === "name" || k === "source") gtState[k] = el.value;
      else { const v = el.value === "" ? NaN : Number(el.value); if (!isFinite(v)) return; gtState[k] = v; }
      Object.assign(gtState, gtClean(gtState));
      gtSave();
      if (k === "source") gtRenderInputs();
      gtRender();
    };

    window.gtStartTracking = () => {
      const saved = gtSaved();
      if (gtState.source === "portfolio" && !(saved > 0)) { showToast("No holdings with a value yet. Add them on My Portfolio, or pick \"An amount I type\"."); return; }
      if (gtState.start && !confirm("Start again from today? The old starting point is replaced.")) return;
      gtState.start = { d: labToday(), v: Math.round(saved), monthly: spState.monthly };
      gtSave(); gtRender();
      showToast("Tracking started. Come back later to see if you are ahead of or behind plan.");
    };
    window.gtStopTracking = () => {
      if (!confirm("Stop tracking? The starting point is removed; the goal stays.")) return;
      gtState.start = null; gtSave(); gtRender();
    };
    // Puts the goal into the plan below (amount and years), so its table and chart show the same goal.
    window.gtCopyToPlan = () => {
      spState.goal = gtState.real ? gtState.amount : Math.round(gtState.amount / Math.pow(1 + spState.infl / 100, gtMonthsLeft() / 12));
      spState.years = Math.max(1, Math.round(gtMonthsLeft() / 12));
      spState.start = Math.round(gtSaved());
      Object.assign(spState, spClean(spState));
      spSave(); renderSavingsPlan();
      showToast("The plan below now uses your goal, deadline and savings so far.");
    };

    function gtRenderInputs() {
      document.querySelectorAll("[data-gt]").forEach(el => {
        const k = el.dataset.gt;
        if (k === "real") el.checked = gtState.real; else if (document.activeElement !== el) el.value = gtState[k];
      });
      const cur = document.getElementById("gtCurrentWrap");
      if (cur) cur.classList.toggle("hidden", gtState.source !== "manual");
    }

    function gtRender() {
      const el = id => document.getElementById(id);
      if (!el("gtCards")) return;
      gtRenderInputs();
      const money = v => formatInt(Math.round(v)) + " " + HOME_CUR, g = gtState, saved = gtSaved(), months = gtMonthsLeft();
      const goalName = g.name.trim() ? '"' + dhEsc(g.name.trim()) + '"' : "your goal";
      const share = g.amount > 0 ? Math.min(1, saved / g.amount) : 1;
      const runs = SP_SCENARIOS.map(([key, label]) => {
        const end = gtRun(key, saved, spState.monthly, months);
        return { key, label, end: gtValue(end), hit: gtValue(end) >= g.amount, needed: gtNeeded(key, saved, months) };
      });
      const [bad, mid, good] = runs, reach = gtReachYear(saved), when = "by the end of " + g.year;
      const yearsLeft = months / 12, timeText = g.year < new Date().getFullYear() ? "That year has passed; pick a later one." : months < 1 ? "The deadline is this month." : (months < 24 ? months + " months" : formatNum(yearsLeft, 1) + " years") + " left";

      let status, tone;
      if (saved >= g.amount) { status = "Goal reached. You already have " + money(saved) + "."; tone = "emerald"; }
      else if (bad.hit) { status = "On track, even if returns are bad."; tone = "emerald"; }
      else if (mid.hit) { status = "On track if returns are normal (middle case), but not if they are bad."; tone = "emerald"; }
      else if (good.hit) { status = "Only on track if returns are good. Save more or give it more time to be safer."; tone = "amber"; }
      else { status = "Not on track yet with " + money(spState.monthly) + " a month."; tone = "amber"; }
      const tips = [];
      if (!mid.hit && saved < g.amount) {
        if (mid.needed !== null) tips.push("Save " + money(mid.needed) + " a month to reach it " + when + " in the middle case" + (spRaise(spState) > 0 ? " (rising " + formatNum(spRaise(spState), 1) + "% a year, like the plan)" : "") + ".");
        if (reach !== null) tips.push("With " + money(spState.monthly) + " a month you get there around " + reach + " in the middle case.");
      }
      el("gtStatus").innerHTML = '<div class="flex flex-wrap items-center gap-2"><span class="rounded-lg px-2 py-0.5 text-xs font-semibold bg-' + tone + '-500/15 text-' + tone + '-300">' +
        (tone === "emerald" ? "On track" : "Not on track") + '</span><span class="text-sm font-semibold text-white">' + status + '</span></div>' +
        (tips.length ? '<p class="mt-1 text-xs text-slate-300">' + tips.join(" ") + '</p>' : "") +
        '<div class="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-800" role="img" aria-label="' + Math.round(share * 100) + '% of the goal saved"><div class="h-full rounded-full bg-cyan-500" style="width:' + (share * 100).toFixed(1) + '%"></div></div>' +
        '<p class="mt-1 text-xs text-slate-400">' + money(saved) + ' of ' + money(g.amount) + ' saved (' + Math.round(share * 100) + '%). ' + timeText + (months < 1 ? "" : " until " + g.year + " is over.") + " Not financial advice: an estimate from the assumptions in the plan below." + '</p>';

      const card = (title, big, lines, badge) => '<div class="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 shadow-lg"><div class="flex flex-wrap items-center justify-between gap-x-2 gap-y-1"><span class="text-xs font-medium text-slate-400">' + title + '</span>' +
        (badge ? '<span class="whitespace-nowrap rounded-lg px-2 py-0.5 text-xs font-semibold ' + (badge[1] ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300") + '">' + badge[0] + '</span>' : "") +
        '</div><div class="mt-2 flex items-baseline gap-2"><span class="font-mono text-2xl font-bold text-white">' + big + '</span></div>' + lines.map(t => '<p class="mt-1.5 text-xs text-slate-400">' + t + '</p>').join("") + '</div>';
      const unit = g.real ? "in today's money" : "on your account";
      el("gtCards").innerHTML = runs.map(r => card(r.label + " case, " + formatNum(spGross(spState, r.key), 1) + "% a year", money(r.end),
        ["Expected " + when + ", " + unit + ", with " + money(spState.monthly) + " a month.",
         r.needed === null ? "Not reachable in time in this case." : r.needed === 0 ? "No more saving needed in this case." : "Needed for the goal: " + money(r.needed) + " a month."],
        r.hit ? ["Reaches goal", true] : ["Short by " + money(g.amount - r.end), false])).join("") +
        card("When you reach it", reach === null ? "Over 60 years" : String(reach), ["Middle case, with " + money(spState.monthly) + " a month" + (spRaise(spState) > 0 ? " rising " + formatNum(spRaise(spState), 1) + "% a year" : "") + ".",
          "Change the monthly saving and returns in the plan below."]);

      gtRenderTrack(saved, money);
      if (typeof renderMonthlyReport === "function") renderMonthlyReport(); // uses the goal and the plan's monthly saving
      if (typeof renderYearReport === "function") renderYearReport(); // uses the plan's monthly saving
      if (typeof renderBuffer === "function") renderBuffer(); // uses the plan's monthly saving
    }

    // Since "Start tracking": where the middle case said you would be, against what you have now,
    // and one check-in a month, read from the daily portfolio history (history.js) when it has that day.
    function gtRenderTrack(saved, money) {
      const box = document.getElementById("gtTrack"), btn = document.getElementById("gtStartBtn"), stop = document.getElementById("gtStopBtn");
      if (btn) btn.textContent = gtState.start ? "Start again from today" : "Start tracking";
      if (stop) stop.classList.toggle("hidden", !gtState.start);
      if (!box) return;
      const s = gtState.start;
      if (!s) {
        box.innerHTML = '<p class="text-xs text-slate-400">Press <b>Start tracking</b> to save today\'s amount as your starting point. Next time you open this tab you see whether you are ahead of or behind the plan.</p>';
        return;
      }
      const today = labToday(), months = gtMonthsBetween(s.d, today);
      const p = Object.assign({}, spState, { start: s.v }), rows = spSimulate(p, spGross(p, "mid"), months / 12, s.monthly, true);
      const planNow = rows[rows.length - 1].v, diff = saved - planNow, ahead = diff >= 0;
      const hist = gtState.source === "portfolio" ? (histLoad() || []) : [];
      const actualOn = date => { const e = hist.filter(x => x.d <= date).pop(); return e && e.d >= gtAddMonths(date, -1) ? e.v : null; };
      let html = '<p class="text-sm text-slate-200">Tracking since ' + s.d + ', when you had ' + money(s.v) + ' and saved ' + money(s.monthly) + ' a month. ' +
        (months < 1 ? "Less than a month ago, so there is nothing to compare yet." :
          'The middle case expected about <span class="font-mono">' + money(planNow) + '</span> by now. You have <span class="font-mono">' + money(saved) + '</span>, ' +
          '<span class="font-semibold ' + (ahead ? "text-emerald-300" : "text-amber-300") + '">' + money(Math.abs(diff)) + (ahead ? " ahead of plan" : " behind plan") + '</span>.') + '</p>' +
        '<p class="mt-1 text-xs text-slate-400">The plan grows smoothly; real markets go up and down, so being behind after a weak month is normal. ' +
        'Look at the trend over a year or more, and check that you really put in the monthly saving. "Actual" is in future money (what was on your account).</p>';
      if (months >= 1) {
        const list = [];
        for (let k = 1; k <= months; k++) list.push({ d: gtAddMonths(s.d, k), plan: rows[k].v, dep: rows[k].depPaid, actual: gtAddMonths(s.d, k) === today ? Math.round(saved) : actualOn(gtAddMonths(s.d, k)) });
        const th = (t, r) => '<th scope="col" class="px-3 py-2' + (r ? " text-right" : "") + '">' + t + '</th>';
        const td = (t, c) => '<td class="whitespace-nowrap px-3 py-2 text-right font-mono ' + (c || "text-slate-200") + '">' + t + '</td>';
        html += '<div class="table-scroll mt-3 max-h-72 overflow-auto"><table class="w-full border-collapse text-left text-xs"><thead><tr class="bg-slate-900 text-slate-400">' +
          th("Check-in") + th("Start + monthly savings", 1) + th("Plan (middle case)", 1) + th("Actual", 1) + th("Difference", 1) + '</tr></thead><tbody>' +
          list.reverse().map(r => '<tr class="border-t border-slate-800"><td class="px-3 py-2 font-mono text-slate-200">' + r.d + '</td>' + td(formatInt(Math.round(r.dep))) + td(formatInt(Math.round(r.plan))) +
            td(r.actual === null ? "—" : formatInt(r.actual)) + (r.actual === null ? td("—") : td((r.actual >= r.plan ? "+" : "") + formatInt(Math.round(r.actual - r.plan)), r.actual >= r.plan ? "text-emerald-300" : "text-amber-300")) + '</tr>').join("") +
          '</tbody></table></div>' +
          '<p class="mt-1 text-xs text-slate-400">' + (gtState.source === "portfolio" ? "Actual comes from the daily portfolio value this browser saves when you open the dashboard; a dash means no value was saved near that day." : "Actual is only known for today, because you typed the amount yourself.") + '</p>';
      }
      box.innerHTML = html;
    }

    gtLoad();
