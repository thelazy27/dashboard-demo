    // =========================================================================
    // SAVINGS PLAN: monthly saving towards a goal, with fees, inflation and
    // Swedish ISK tax, in a bad, middle and good scenario. Settings are saved
    // in this browser and included in the full backup (backup.js).
    // =========================================================================
    const STORAGE_SAVINGS_KEY = "dashboard_savings_plan_v1";
    // ISK tax rate and tax-free amount come from TAX_RULES (state.js, "accountTax" in settings.js).
    // taxRules is the stamp of the rules they were saved under: saved values from older rules are replaced.
    // Norway, Denmark and Finland (TAX_GENERIC): "isk" means "include tax" and acct is the account type from tax-rules.js.
    const SP_ACCTS = TAX_GENERIC ? TAX_COUNTRIES[TAX_COUNTRY].accounts.map(a => a.key) : [];
    const SP_DEFAULTS = { start: 0, monthly: 3000, years: 20, goal: 1000000, source: "custom", ret: 7, spread: 3, fee: 0.3,
      infl: 2, raise: 0, raiseInfl: false, isk: TAX_GENERIC || SETTINGS.iskTax !== false, taxRate: TAX_RULES.standardRate || 0, free: TAX_RULES.taxFree || 0, taxRules: TAX_RULES_STAMP,
      acct: TAX_GENERIC ? (SP_ACCTS.includes((SETUP_SAVED.settings || {}).account) ? SETUP_SAVED.settings.account : SP_ACCTS[0]) : "" };
    const SP_SCENARIOS = [["bad", "Bad", "#eb6263"], ["mid", "Middle", "#338ced"], ["good", "Good", "#00a888"]];
    const SP_FIELDS = ["start", "monthly", "years", "goal", "ret", "spread", "fee", "infl", "raise", "taxRate", "free"];
    const spState = Object.assign({}, SP_DEFAULTS);

    function spClean(d) {
      const out = Object.assign({}, SP_DEFAULTS);
      if (!d || typeof d !== "object") return out;
      const num = (v, lo, hi) => { const n = Number(v); return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null; };
      const lim = { start: [0, 1e10], monthly: [0, 1e8], years: [1, 60], goal: [0, 1e11], ret: [-20, 30], spread: [0, 15], fee: [0, 5], infl: [-5, 20], raise: [0, 20], taxRate: [0, 10], free: [0, 1e8] };
      const sameRules = d.taxRules === TAX_RULES_STAMP; // tax fields saved under other rules give way to the new ones
      SP_FIELDS.forEach(k => { if (!sameRules && (k === "taxRate" || k === "free")) return; const v = num(d[k], lim[k][0], lim[k][1]); if (v !== null) out[k] = v; });
      out.years = Math.round(out.years);
      out.raiseInfl = Boolean(d.raiseInfl);
      out.isk = d.isk === undefined ? SP_DEFAULTS.isk : Boolean(d.isk);
      out.source = typeof d.source === "string" ? d.source : "custom";
      if (TAX_GENERIC && SP_ACCTS.includes(d.acct)) out.acct = d.acct;
      return out;
    }

    function spLoad() {
      try { Object.assign(spState, spClean(JSON.parse(localStorage.getItem(STORAGE_SAVINGS_KEY) || "null"))); }
      catch (e) { console.warn("Could not load the savings plan:", e); }
    }
    function spSave() {
      try { localStorage.setItem(STORAGE_SAVINGS_KEY, JSON.stringify(spState)); } catch (e) { console.warn("Could not save the savings plan:", e); }
    }

    // Yearly return over 5 years, dividends included where known. Fund returns are after the fund's fee.
    function spAssetReturn(a) {
      const r = a.raw || {}, has = v => v !== null && v !== undefined && v !== "" && isFinite(Number(v));
      let total, withDiv = true;
      if (has(r.y5T)) total = Number(r.y5T);
      else if (has(r.y5)) { total = Number(r.y5); withDiv = a.assetType === "Fund"; }
      else return null;
      if (total <= -100) return null;
      let yearly = (Math.pow(1 + total / 100, 1 / 5) - 1) * 100;
      if (!withDiv) yearly += Number(r.divYield) || 0; // price return only: add the current yield
      return yearly;
    }
    const spAssetFee = a => (a.assetType === "Fund" || a.assetType === "ETF") ? (Number(a.raw.fee) || 0) : 0;

    // Value-weighted return and fee of the current holdings (values in the home currency).
    function spPortfolioMix() {
      const rows = getHoldingRows(getUnifiedAssets()).filter(r => r.valueSek > 0);
      let value = 0, retW = 0, feeW = 0, known = 0;
      rows.forEach(r => {
        value += r.valueSek;
        const y = spAssetReturn(r.asset);
        if (y === null) return;
        known += r.valueSek; retW += y * r.valueSek; feeW += spAssetFee(r.asset) * r.valueSek;
      });
      return { value, ret: known ? retW / known : null, fee: known ? feeW / known : null, cover: value ? known / value : 0, count: rows.length };
    }

    // Yearly increase of the monthly saving: the chosen % or, when "match inflation" is ticked, the inflation rate.
    const spRaise = p => p.raiseInfl ? Math.max(0, p.infl) : p.raise;

    // Month by month. The monthly saving starts at "monthly" and rises by spRaise(p) % at the start of each new year.
    // Deposits at the start of each month, fee taken monthly, ISK tax at the end of each year
    // on a quarter of (value at the start of each quarter + deposits during the year), above the tax-free amount.
    // years may be a fraction (whole months); a part year at the end gets a last row without ISK tax.
    // everyMonth: a row after every month instead of every year (the goal tracker's check-ins).
    // Norway, Denmark and Finland (tax ticked): the account model from tax-rules.js instead of ISK tax. Taxes paid along
    // the way (Denmark's aktiesparekonto every year, Norway's wealth tax) come off the value; the tax that would come
    // if everything were sold or taken out is in "exit" (today's money), not taken off.
    function spSimulate(p, grossRet, years, monthly, everyMonth) {
      if (TAX_GENERIC && p.isk) return spSimulateGeneric(p, grossRet, years, monthly, everyMonth);
      const g = Math.pow(1 + grossRet / 100, 1 / 12) - 1, feeM = p.fee / 100 / 12, infl = 1 + p.infl / 100, free = sekToHome(p.free), up = 1 + spRaise(p) / 100; // the tax-free amount is set in SEK by law
      // dep, fees and tax are summed in today's money, like "real", so the columns can be compared.
      let v = p.start, dep = p.start, depPaid = p.start, fees = 0, tax = 0, qSum = 0, yDep = 0;
      let mon = monthly;
      const rows = [{ y: 0, v, real: v, dep, depPaid, fees, tax, mon }];
      const months = Math.round(years * 12);
      for (let m = 0; m < months; m++) {
        if (m % 3 === 0) qSum += v;
        mon = monthly * Math.pow(up, Math.floor(m / 12));
        v += mon; dep += mon / Math.pow(infl, m / 12); depPaid += mon; yDep += mon;
        v *= 1 + g;
        const f = v * feeM; v -= f; fees += f / Math.pow(infl, (m + 1) / 12);
        if (m % 12 === 11) {
          if (p.isk) {
            const t = Math.max(0, (qSum + yDep) / 4 - free) * p.taxRate / 100;
            v -= t; tax += t / Math.pow(infl, (m + 1) / 12);
          }
          qSum = 0; yDep = 0;
        }
        if (everyMonth || m % 12 === 11 || m === months - 1) {
          const y = (m + 1) / 12;
          rows.push({ y, v, real: v / Math.pow(infl, y), dep, depPaid, fees, tax, mon });
        }
      }
      return rows;
    }
    function spSimulateGeneric(p, grossRet, years, monthly, everyMonth) {
      const g = Math.pow(1 + grossRet / 100, 1 / 12) - 1, feeM = p.fee / 100 / 12, infl = 1 + p.infl / 100, up = 1 + spRaise(p) / 100;
      const acct = taxAccount(p.acct, "funds");
      acct.deposit(p.start);
      let v = acct.value(), dep = p.start, depPaid = p.start, fees = 0, tax = 0, mon = monthly, wealth = 0;
      const rows = [{ y: 0, v, real: v, dep, depPaid, fees, tax, mon, exit: acct.exitTax(0) }];
      const months = Math.round(years * 12);
      for (let m = 0; m < months; m++) {
        mon = monthly * Math.pow(up, Math.floor(m / 12));
        acct.deposit(mon); dep += mon / Math.pow(infl, m / 12); depPaid += mon;
        const f = acct.month(g, 0, feeM); fees += f / Math.pow(infl, (m + 1) / 12);
        if (m % 12 === 11) {
          let t = acct.yearEnd();
          const w = taxWealth(acct.value(), TAX_RULES, taxToHome);
          if (w > 0) { acct.pay(w); wealth += w / Math.pow(infl, (m + 1) / 12); } // paid from the savings
          tax += (t + w) / Math.pow(infl, (m + 1) / 12);
        }
        v = acct.value();
        if (everyMonth || m % 12 === 11 || m === months - 1) {
          const y = (m + 1) / 12;
          rows.push({ y, v, real: v / Math.pow(infl, y), dep, depPaid, fees, tax, mon, wealth, exit: acct.exitTax(y) / Math.pow(infl, y), overflow: acct.overflowPaid });
        }
      }
      return rows;
    }
    const spGross = (p, key) => p.ret + (key === "good" ? p.spread : key === "bad" ? -p.spread : 0);
    function spGoalYear(p, key) {
      const rows = spSimulate(p, spGross(p, key), 60, p.monthly), hit = rows.find(r => r.real >= p.goal);
      return hit ? hit.y : null;
    }
    // Monthly saving needed at the start for the goal (in today's money) after p.years, with the same yearly increase.
    function spNeeded(p, key) {
      const end = m => spSimulate(p, spGross(p, key), p.years, m)[p.years].real;
      if (end(0) >= p.goal) return 0;
      let lo = 0, hi = 1000;
      while (end(hi) < p.goal && hi < 1e8) hi *= 2;
      for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (end(mid) >= p.goal) hi = mid; else lo = mid; }
      return Math.ceil(hi / 10) * 10;
    }

    function spFillOptions() {
      const sel = document.getElementById("spSource");
      if (!sel) return;
      const assets = getUnifiedAssets().filter(a => spAssetReturn(a) !== null).sort((a, b) => a.name.localeCompare(b.name));
      const group = (type, label) => '<optgroup label="' + label + '">' + assets.filter(a => a.assetType === type)
        .map(a => '<option value="' + a.uid + '">' + dhEsc(a.name) + ' (' + formatNum(spAssetReturn(a), 1) + '% a year)</option>').join("") + '</optgroup>';
      sel.innerHTML = '<option value="custom">My own estimate</option><option value="portfolio">My portfolio (past 5 years)</option>' +
        group("Fund", "Funds") + group("ETF", "ETFs") + group("Stock", "Stocks");
      sel.value = [...sel.options].some(o => o.value === spState.source) ? spState.source : "custom";
    }

    // Picking a source fills in the return and fee. Past returns are after the fund fee, so the fee is added back
    // to get the return before fees, and then taken off again in the plan.
    window.spPickSource = value => {
      spState.source = value;
      if (value === "portfolio") {
        const mix = spPortfolioMix();
        if (mix.ret === null) { showToast("No holdings with a 5-year return yet. Add holdings on My Portfolio first."); }
        else { spState.fee = Math.round(mix.fee * 100) / 100; spState.ret = Math.round((mix.ret + mix.fee) * 10) / 10; }
      } else if (value !== "custom") {
        const a = getUnifiedAssets().find(x => String(x.uid) === value), y = a ? spAssetReturn(a) : null;
        if (y !== null) { spState.fee = spAssetFee(a); spState.ret = Math.round((y + spState.fee) * 10) / 10; }
      }
      spSave(); renderSavingsPlan();
    };

    window.spInput = el => {
      const k = el.dataset.sp;
      if (k === "isk" || k === "raiseInfl") spState[k] = el.checked;
      else if (k === "acct") spState.acct = el.value;
      else {
        const v = el.value === "" ? NaN : Number(el.value);
        if (!isFinite(v)) return;
        spState[k] = v;
        if (k === "ret" || k === "fee") spState.source = "custom";
      }
      Object.assign(spState, spClean(spState));
      spSave();
      if (k === "raiseInfl" || k === "acct") { renderSavingsPlan(); return; }
      spRenderResults();
      if (k === "ret" || k === "fee") { const s = document.getElementById("spSource"); if (s) s.value = "custom"; spRenderSourceNote(); }
    };

    window.spUsePortfolioValue = () => {
      const mix = spPortfolioMix();
      if (!(mix.value > 0)) { showToast("No holdings with a value yet."); return; }
      spState.start = Math.round(mix.value);
      spSave(); renderSavingsPlan();
    };

    window.spReset = () => { Object.assign(spState, SP_DEFAULTS); spSave(); renderSavingsPlan(); };

    function spRenderSourceNote() {
      const el = document.getElementById("spSourceNote");
      if (!el) return;
      let t = "Return before fees. Long-run world stocks have returned roughly 7% a year before inflation; mixed funds and bonds less.";
      if (spState.source === "portfolio") {
        const mix = spPortfolioMix();
        t = mix.ret === null ? "No holdings with a 5-year return yet." :
          "Your " + mix.count + " holdings returned " + formatNum(mix.ret, 1) + "% a year over 5 years after their fees (weighted by value" +
          (mix.cover < 0.999 ? ", " + Math.round(mix.cover * 100) + "% of the value has a 5-year return" : "") + "). Average fee " + formatNum(mix.fee, 2) + "%.";
      } else if (spState.source !== "custom") {
        const a = getUnifiedAssets().find(x => String(x.uid) === spState.source);
        if (a) t = a.name + " returned " + formatNum(spAssetReturn(a), 1) + "% a year over 5 years" + (spAssetFee(a) ? ", after its " + formatNum(spAssetFee(a), 2) + "% fee" : "") + ".";
      }
      if (spState.ret > 10) t += " Above 10% a year is rare over long periods; the past 5 years may not repeat.";
      el.textContent = t;
    }

    function renderSavingsPlan() {
      const root = document.getElementById("view-savings");
      if (!root) return;
      spFillOptions();
      spTaxUi();
      root.querySelectorAll("[data-sp]").forEach(el => {
        const k = el.dataset.sp;
        if (k === "isk" || k === "raiseInfl") el.checked = spState[k]; else el.value = spState[k];
      });
      spRenderSourceNote();
      spRenderResults();
    }

    // The tax row: Sweden's ISK fields, or for Norway, Denmark and Finland a choice of account and what it means.
    function spTaxUi() {
      const sel = document.getElementById("spAcct"), label = document.getElementById("spTaxLabel");
      if (!sel) return;
      document.querySelectorAll(".sp-se-tax").forEach(el => el.classList.toggle("hidden", TAX_GENERIC));
      document.getElementById("spAcctWrap")?.classList.toggle("hidden", !TAX_GENERIC);
      if (!TAX_GENERIC) return;
      const C = TAX_COUNTRIES[TAX_COUNTRY], def = taxAccountDef(TAX_COUNTRY, spState.acct);
      if (label) label.textContent = "Include tax (" + C.name + ", " + TAX_RULES.year + " rules)";
      sel.innerHTML = C.accounts.map(a => '<option value="' + a.key + '">' + dhEsc(a.label) + '</option>').join("");
      const note = document.getElementById("spAcctNote");
      if (note) note.textContent = (def ? def.about + " " : "") + (C.about ? C.about + " " : "") +
        "The plan takes the yearly taxes off as they come and shows the tax due if you sold everything at the end separately. It counts the whole return as growth (no dividends paid out). Change the rules in settings.js (taxRules). A rough estimate, not tax advice.";
    }

    function spRenderResults() {
      const p = spState, el = id => document.getElementById(id), sek = v => formatInt(Math.round(v)) + " " + HOME_CUR;
      el("spTaxFields").classList.toggle("opacity-50", !p.isk);
      document.getElementById("spAcct")?.classList.toggle("opacity-50", !p.isk);
      const raise = spRaise(p), raiseBox = document.querySelector('[data-sp="raise"]');
      if (raiseBox) { raiseBox.disabled = p.raiseInfl; raiseBox.classList.toggle("opacity-50", p.raiseInfl); if (p.raiseInfl) raiseBox.value = raise; }
      el("spRaiseNote").textContent = raise > 0 ? "The monthly saving rises " + formatNum(raise, 1) + "% a year: " + sek(p.monthly) + " a month the first year, " +
        sek(p.monthly * Math.pow(1 + raise / 100, p.years - 1)) + " in year " + p.years + "." + (raise > p.infl ? " That is faster than inflation, so it grows in today's money too, like a rising salary." : raise < p.infl ? " That is slower than inflation, so in today's money the saving shrinks a little each year." : " That keeps it the same in today's money.")
        : "The monthly saving stays the same every year, so with inflation it is worth a little less each year.";
      const runs = SP_SCENARIOS.map(([key, label, color]) => {
        const rows = spSimulate(p, spGross(p, key), p.years, p.monthly), end = rows[rows.length - 1];
        return { key, label, color, rows, end, net: spGross(p, key) - p.fee, goalYear: spGoalYear(p, key), needed: spNeeded(p, key) };
      });
      const deposited = runs[0].end.dep, paid = runs[0].end.depPaid;
      const cards = runs.map(r => {
        const hit = r.end.real >= p.goal;
        return '<div class="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 shadow-lg">' +
          '<div class="flex flex-wrap items-center justify-between gap-x-2 gap-y-1"><span class="text-xs font-medium text-slate-400">' + r.label + ' case, ' + formatNum(spGross(p, r.key), 1) + '% a year</span>' +
          '<span class="whitespace-nowrap rounded-lg px-2 py-0.5 text-xs font-semibold ' + (hit ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300") + '">' + (hit ? "Goal reached" : "Short of goal") + '</span></div>' +
          '<div class="mt-2 flex items-baseline gap-2"><span class="font-mono text-2xl font-bold text-white">' + sek(r.end.real) + '</span></div>' +
          '<p class="mt-1.5 text-xs text-slate-400">In today\'s money after ' + p.years + ' years. ' + sek(r.end.v) + ' in future money.</p>' +
          '<p class="text-xs text-slate-400">' + (r.goalYear === null ? "Goal not reached within 60 years." : "Goal reached after " + r.goalYear + (r.goalYear === 1 ? " year." : " years.")) +
          (r.needed > 0 ? " To reach it in " + p.years + " years, " + (raise > 0 ? "start at " : "save ") + sek(r.needed) + " a month." : "") + '</p>' +
          (r.end.exit > 0.5 ? '<p class="text-xs text-slate-400">If you sold everything then: about ' + sek(r.end.exit) + ' tax, ' + sek(r.end.real - r.end.exit) + ' left (today\'s money).</p>' : "") + '</div>';
      }).join("");
      el("spCards").innerHTML = cards +
        '<div class="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 shadow-lg"><div class="flex flex-wrap items-center justify-between gap-x-2 gap-y-1"><span class="text-xs font-medium text-slate-400">You put in</span></div>' +
        '<div class="mt-2 flex items-baseline gap-2"><span class="font-mono text-2xl font-bold text-white">' + sek(deposited) + '</span></div>' +
        '<p class="mt-1.5 text-xs text-slate-400">In today\'s money. You transfer ' + sek(paid) + ' in total.</p>' +
        '<p class="text-xs text-slate-400">Middle case: fees ' + sek(runs[1].end.fees) + ', ' + (TAX_GENERIC ? "tax paid along the way " : "ISK tax ") + sek(runs[1].end.tax) + ' over ' + p.years + ' years, in today\'s money.</p></div>';

      const th = (t, r) => '<th scope="col" class="px-3 py-2' + (r ? " text-right" : "") + '">' + t + '</th>';
      const td = t => '<td class="whitespace-nowrap px-3 py-2 text-right font-mono text-slate-200">' + t + '</td>';
      el("spTable").innerHTML = '<table class="w-full border-collapse text-left text-xs"><thead><tr class="bg-slate-900 text-slate-400">' +
        th("Year") + (raise > 0 ? th("Monthly saving (as paid)", 1) : "") + th("Put in", 1) + runs.map(r => th(r.label + " case", 1)).join("") + th("Middle: fees paid", 1) + th("Middle: tax paid", 1) + '</tr></thead><tbody>' +
        runs[1].rows.slice(1).map((row, i) => '<tr class="border-t border-slate-800' + (row.real >= p.goal ? " bg-emerald-500/5" : "") + '"><td class="px-3 py-2 font-mono text-slate-200">' + row.y + '</td>' + (raise > 0 ? td(formatInt(Math.round(row.mon))) : "") + td(formatInt(Math.round(row.dep))) +
          runs.map(r => td(formatInt(Math.round(r.rows[i + 1].real)))).join("") + td(formatInt(Math.round(row.fees))) + td(formatInt(Math.round(row.tax))) + '</tr>').join("") + '</tbody></table>';
      el("spAssumptions").textContent = "Returns after the " + formatNum(p.fee, 2) + "% fee: bad " + formatNum(runs[0].net, 1) + "%, middle " + formatNum(runs[1].net, 1) + "%, good " + formatNum(runs[2].net, 1) +
        "% a year, before tax and inflation. All amounts, also what you put in, are in today's money with " + formatNum(p.infl, 1) + "% inflation a year" +
        (raise > 0 ? "; only the monthly saving is the amount you transfer that year. " : ". ") +
        (TAX_GENERIC ? (p.isk ? spGenericTaxText(p, runs[1]) : "No tax included.") : p.isk ? "ISK tax " + formatNum(p.taxRate, 3) + "% a year of the capital base above " + formatInt(p.free) + " SEK" + (HOME_CUR !== "SEK" ? " (" + formatInt(sekToHome(p.free)) + " " + HOME_CUR + ")" : "") + " (tax free per person), the " + TAX_RULES.year + " rule kept for every year." : "No tax included.") +
        " Real returns go up and down from year to year; this is a smooth estimate, not a forecast.";
      spDraw(runs, p);
      if (typeof gtRender === "function") gtRender(); // the goal tracker uses the same monthly saving and returns
      if (typeof renderFire === "function") renderFire(); // so does "When can I stop working?"
      if (typeof apRefresh === "function") apRefresh(); // and the monthly saving autopilot on My Portfolio
    }

    function spGenericTaxText(p, mid) {
      const def = taxAccountDef(TAX_COUNTRY, p.acct), money = v => formatInt(Math.round(v)) + " " + HOME_CUR;
      let t = "Tax: " + (def ? def.short : "") + " (" + TAX_COUNTRIES[TAX_COUNTRY].name + "), the " + TAX_RULES.year + " rules kept for every year.";
      if (mid.end.wealth > 0.5) t += " Includes " + money(mid.end.wealth) + " wealth tax in the middle case (on these savings only, as if you had no other wealth or debt).";
      if (mid.end.overflow > 0.5) t += " " + money(mid.end.overflow) + " is more than the account's limit and goes to a regular account instead.";
      return t;
    }

    function spDraw(runs, p) {
      if (typeof Chart === "undefined") return;
      const canvas = document.getElementById("spChart"), old = Chart.getChart(canvas), grey = "#94a3b8";
      if (old) old.destroy();
      const line = (label, data, color, dash) => ({ label, data, borderColor: color, backgroundColor: color, borderWidth: 2, borderDash: dash || [], pointRadius: 0, pointHoverRadius: 4, tension: 0 });
      const years = runs[0].rows.map(r => r.y);
      new Chart(canvas.getContext("2d"), {
        type: "line",
        data: { labels: years, datasets: runs.map(r => line(r.label + " case", r.rows.map(x => Math.round(x.real)), r.color))
          .concat([line("Put in", runs[0].rows.map(x => Math.round(x.dep)), grey, [4, 4])], p.goal > 0 ? [line("Goal", years.map(() => p.goal), "#d28e05", [8, 4])] : []) },
        options: {
          responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: "index", intersect: false },
          plugins: { legend: { labels: { color: grey, boxWidth: 14, font: { size: 12 } } },
            tooltip: { callbacks: { title: items => "Year " + items[0].label, label: c => c.dataset.label + ": " + formatInt(c.parsed.y) + " " + HOME_CUR } } },
          scales: {
            x: { grid: { display: false }, ticks: { color: grey, font: { size: 12 }, maxTicksLimit: 11 }, title: { display: true, text: "Years from now", color: grey } },
            y: { grid: { color: "#1e293b" }, border: { display: false }, ticks: { color: grey, font: { size: 12 }, maxTicksLimit: 6, callback: v => formatInt(v) + " " + CUR_SHORT } }
          }
        }
      });
    }

    spLoad();
