    // =========================================================================
    // ACCOUNT TYPE CALCULATOR (Savings Plan tab): the same saving on an ISK,
    // a KF (kapitalförsäkring) and a regular depå, and what is left after tax.
    // The tax rules are in settings.js ("accountTax"). Saved in this browser
    // and included in the full backup (backup.js).
    // =========================================================================
    const STORAGE_ACCOUNT_COMPARE_KEY = "dashboard_account_compare_v1";
    // The tax rules: TAX_RULES in state.js (built-in 2027 rules, "accountTax" in settings.js wins).
    const AC_RULES = TAX_RULES;
    const AC_DEFAULTS = { start: 50000, monthly: 3000, years: 20, ret: 7, div: 0, fee: 0.3, hold: "funds", other: 0,
      rate: AC_RULES.standardRate, free: AC_RULES.taxFree, gains: AC_RULES.gainsTax, fundInc: AC_RULES.fundStandardIncome, taxRules: TAX_RULES_STAMP };
    const AC_LIMITS = { start: [0, 1e10], monthly: [0, 1e8], years: [1, 60], ret: [-20, 30], div: [0, 20], fee: [0, 5], other: [0, 1e10],
      rate: [0, 10], free: [0, 1e8], gains: [0, 60], fundInc: [0, 5] };
    const acState = Object.assign({}, AC_DEFAULTS);

    function acClean(d) {
      const out = Object.assign({}, AC_DEFAULTS);
      if (!d || typeof d !== "object") return out;
      const sameRules = d.taxRules === TAX_RULES_STAMP; // tax fields saved under other rules give way to the new ones
      Object.keys(AC_LIMITS).forEach(k => {
        if (!sameRules && ["rate", "free", "gains", "fundInc"].includes(k)) return;
        const n = Number(d[k]);
        if (d[k] !== null && d[k] !== "" && isFinite(n)) out[k] = Math.min(AC_LIMITS[k][1], Math.max(AC_LIMITS[k][0], n));
      });
      out.years = Math.round(out.years);
      out.hold = d.hold === "stocks" ? "stocks" : "funds";
      return out;
    }
    function acLoad() {
      try { Object.assign(acState, acClean(JSON.parse(localStorage.getItem(STORAGE_ACCOUNT_COMPARE_KEY) || "null"))); }
      catch (e) { console.warn("Could not load the account calculator:", e); }
    }
    function acSave() {
      try { localStorage.setItem(STORAGE_ACCOUNT_COMPARE_KEY, JSON.stringify(acState)); } catch (e) { console.warn("Could not save the account calculator:", e); }
    }

    // Month by month for all three accounts. Deposits at the start of each month, growth, dividends and fee monthly,
    // yearly taxes at the end of each year (in real life ISK tax is paid with next year's tax return and KF tax in January;
    // here it is taken from the savings so the three can be compared). Amounts in the home currency, future money.
    function acSimulate(p, ret) {
      const months = p.years * 12, gt = p.gains / 100, rate = p.rate / 100;
      const div = Math.min(p.div, Math.max(0, ret + 5)) / 100 / 12; // dividends are part of the total return
      const price = Math.pow(1 + (ret / 100 - div * 12), 1 / 12), fee = p.fee / 100 / 12;
      const freeLeft = Math.max(0, sekToHome(p.free) - p.other); // the tax-free amount is set in SEK by law
      const isk = { v: p.start, tax: 0, q: 0, dep: 0 }, kf = { v: p.start, tax: 0, jan: 0, dep: 0 };
      const dp = { v: p.start, cost: p.start, tax: 0 };
      let paid = p.start;
      const rows = [];
      const grow = a => { a.v *= price; a.v += a.v * div; a.v -= a.v * fee; };
      for (let m = 0; m < months; m++) {
        const mi = m % 12;
        if (mi === 0) {
          kf.jan = kf.v; kf.dep = 0; isk.q = 0; isk.dep = 0;
          if (p.hold === "funds" && dp.v > 0) { // standard income on fund units held on 1 January
            const t = dp.v * p.fundInc / 100 * gt;
            dp.cost *= 1 - t / dp.v; dp.v -= t; dp.tax += t;
          }
        }
        if (mi % 3 === 0) isk.q += isk.v;
        isk.v += p.monthly; isk.dep += p.monthly;
        kf.v += p.monthly; kf.dep += mi < 6 ? p.monthly : p.monthly / 2; // KF: deposits in the second half year count half
        dp.v += p.monthly; dp.cost += p.monthly; paid += p.monthly;
        grow(isk); grow(kf);
        dp.v *= price;
        const d = dp.v * div, dt = d * gt; // dividends taxed when paid, the rest reinvested
        dp.v += d - dt; dp.cost += d - dt; dp.tax += dt;
        dp.v -= dp.v * fee;
        if (mi === 11) {
          const it = Math.max(0, (isk.q + isk.dep) / 4 - freeLeft) * rate;
          isk.v -= it; isk.tax += it;
          const kt = Math.max(0, kf.jan + kf.dep - freeLeft) * rate;
          kf.v -= kt; kf.tax += kt;
          const saleTax = Math.max(0, dp.v - dp.cost) * gt;
          rows.push({ y: (m + 1) / 12, paid, isk: isk.v, iskTax: isk.tax, kf: kf.v, kfTax: kf.tax, dpKeep: dp.v, dpSold: dp.v - saleTax, dpTax: dp.tax, dpSaleTax: saleTax });
        }
      }
      return rows;
    }

    // The yearly return at which ISK and a depå sold at the end give the same amount, or null if there is none between -5% and 25%.
    function acBreakEven(p) {
      const diff = r => { const e = acSimulate(p, r).pop(); return e.isk - e.dpSold; };
      let lo = -5, hi = 25, dlo = diff(lo), dhi = diff(hi);
      if (dlo * dhi > 0) return null;
      for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2, dm = diff(mid); if (dm * dlo > 0) { lo = mid; dlo = dm; } else hi = mid; }
      return (lo + hi) / 2;
    }

    window.acInput = el => {
      const k = el.dataset.ac;
      if (k === "hold") acState.hold = el.value;
      else { const v = el.value === "" ? NaN : Number(el.value); if (!isFinite(v)) return; acState[k] = v; }
      Object.assign(acState, acClean(acState));
      acSave(); acRenderResults();
    };
    window.acReset = () => { Object.assign(acState, AC_DEFAULTS); acSave(); renderAccountCompare(); };
    // Copies amount, saving, years, return and fee from the savings plan above (its return is before fees, like here).
    window.acFromPlan = () => {
      if (typeof spState === "undefined") return;
      Object.assign(acState, acClean(Object.assign({}, acState, { start: spState.start, monthly: spState.monthly, years: spState.years, ret: spState.ret, fee: spState.fee })));
      acSave(); renderAccountCompare();
    };

    const acHelp = (title, text) => '<span class="help-q-badge" tabindex="0" data-helptitle="' + dhEsc(title) + '" data-helptext="' + dhEsc(text) + '">?</span>';
    const acField = (key, label, step, help) => '<label class="text-xs text-slate-400">' + label + (help ? " " + help : "") +
      '<input data-ac="' + key + '" type="number" step="' + step + '" oninput="acInput(this)" class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-right font-mono text-sm text-white focus:border-cyan-500 focus:outline-none"></label>';

    function renderAccountCompare() {
      const root = document.getElementById("acRoot");
      if (!root) return;
      if (!TAX_COUNTRY) { root.classList.add("hidden"); return; }
      if (TAX_GENERIC) { renderAccountCompareGeneric(root); return; }
      const cur = '<span class="cur">' + HOME_CUR + '</span>';
      root.innerHTML =
        '<div class="flex flex-wrap items-start justify-between gap-3"><div>' +
          '<h2 class="text-lg font-bold text-white">ISK, KF or depå?</h2>' +
          '<p class="mt-1 text-xs text-slate-400">The same saving in three Swedish account types, and what is left for you after tax. An estimate with fixed returns and the ' + AC_RULES.year + ' tax rules, not financial advice.</p></div>' +
          '<div class="flex gap-2"><button type="button" onclick="acFromPlan()" class="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800">Use the savings plan numbers</button>' +
          '<button type="button" onclick="acReset()" class="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800">Reset</button></div></div>' +
        '<h4 class="mt-4 text-sm font-bold text-white">Your saving</h4>' +
        '<div class="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">' +
          acField("start", "Starting amount (" + cur + ")", 1000) + acField("monthly", "Saved each month (" + cur + ")", 100) + acField("years", "Years", 1) +
          acField("other", "Already on other ISK or KF (" + cur + ")", 10000, acHelp("Other ISK or KF", "The tax-free amount is shared by all your ISK and KF accounts together. If you already have money on another ISK or KF, it uses up part of the tax-free amount, so enter it here.")) +
        '</div>' +
        '<div class="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">' +
          acField("ret", "Return, % a year before fees", 0.1, acHelp("Return", "Total return a year, price change plus dividends, before fees and tax. Long-run world stocks have returned roughly 7% a year before inflation.")) +
          acField("fee", "Yearly fee (%)", 0.05) +
          '<label class="text-xs text-slate-400">What you hold ' + acHelp("Funds or stocks", "Only matters for the depå. Fund units, ETFs included, have a small yearly tax there (0.4% of the value on 1 January, taxed at 30%). Single stocks do not.") +
            '<select data-ac="hold" onchange="acInput(this)" class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none">' +
            '<option value="funds">Funds or ETFs</option><option value="stocks">Single stocks</option></select></label>' +
          acField("div", "Of the return, dividends (% a year)", 0.1, acHelp("Dividends", "Only matters for the depå, where dividends are taxed at 30% the year they are paid. Most index funds pay no dividends (put 0); Swedish dividend stocks often pay 2 to 4%.")) +
        '</div>' +
        '<h4 class="mt-5 text-sm font-bold text-white">Tax rules (' + AC_RULES.year + ', change in settings.js or here)</h4>' +
        '<div class="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">' +
          acField("rate", "ISK and KF tax (% of the capital base a year)", 0.001) + acField("free", "Tax-free amount (SEK)", 10000) +
          acField("gains", "Depå: tax on gains and dividends (%)", 1) + acField("fundInc", "Depå: standard income on funds (%)", 0.1) +
        '</div>' +
        '<p class="mt-2 text-xs text-slate-400">ISK and KF ' + AC_RULES.year + ': 30% tax on a standard income of the government borrowing rate plus 1 point, ' + formatNum(AC_RULES.standardRate, 3) + '% of the capital base a year, whether the year went up or down. ' +
          'The first ' + formatInt(AC_RULES.taxFree) + ' SEK is tax free per person. Depå: 30% of what you earn, but only when you sell or get a dividend. The ISK and KF rate changes every year with interest rates; this keeps the ' + AC_RULES.year + ' rate for every year.</p>' +
        '<div id="acCards" class="kpi-row mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"></div>' +
        '<p id="acVerdict" class="mt-4 rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-sm text-slate-200"></p>' +
        '<h4 class="mt-5 text-sm font-bold text-white">Year by year (' + cur + ', future money, after tax)</h4>' +
        '<div id="acTable" class="table-scroll mt-2 max-h-96 overflow-auto"></div>' +
        '<h4 class="mt-5 text-sm font-bold text-white">How each account is taxed</h4>' +
        '<ul class="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-400">' +
          '<li><b class="text-slate-200">ISK (investeringssparkonto):</b> a small tax every year on what the account is worth (the average of the four quarters plus what you put in), not on what you earn. Selling, buying and dividends are tax free, and you declare nothing. A loss cannot be deducted.</li>' +
          '<li><b class="text-slate-200">KF (kapitalförsäkring):</b> the same yearly tax as ISK, but on the value on 1 January plus what you put in during the year (the second half year counts half). The bank pays the tax for you. You can name who gets the money if you die. Foreign dividend tax can often not be won back.</li>' +
          '<li><b class="text-slate-200">Depå (aktie- och fonddepå):</b> 30% of the gain, but only when you sell, and 30% of dividends. Until you sell, the gain grows untaxed. Losses can be deducted. Funds and ETFs also have a small yearly tax (0.12% of the value). You declare each sale yourself.</li>' +
          '<li><b class="text-slate-200">Rule of thumb:</b> on money above the tax-free amount, ISK and KF win when your return is above the ISK rate divided by the 30% tax (about ' + formatNum(AC_RULES.standardRate / AC_RULES.gainsTax * 100, 1) + '% a year now). A depå can win with low returns, with a loss, or if you hold for decades without selling. Below the tax-free amount, ISK and KF cost no tax at all.</li>' +
          '<li>Left out: taxes on foreign dividends, interest on cash, losses you could deduct in a depå, and changes in the tax rules. Fees are taken monthly. Real returns go up and down; this is a smooth estimate, not a forecast and not advice.</li>' +
        '</ul>';
      root.querySelectorAll("[data-ac]").forEach(el => { el.value = acState[el.dataset.ac]; });
      acRenderResults();
    }

    function acRenderResults() {
      if (TAX_GENERIC) { acRenderResultsGeneric(); return; }
      const p = acState, el = id => document.getElementById(id), sek = v => formatInt(Math.round(v)) + " " + HOME_CUR;
      if (!el("acCards")) return;
      const incBox = document.querySelector('[data-ac="fundInc"]');
      if (incBox) incBox.closest("label").classList.toggle("opacity-50", p.hold !== "funds");
      const rows = acSimulate(p, p.ret), end = rows[rows.length - 1];
      const growth = v => v - end.paid;
      const options = [
        { key: "isk", label: "ISK", value: end.isk, tax: end.iskTax, note: "Yearly tax " + sek(end.iskTax) + " in total." },
        { key: "kf", label: "KF", value: end.kf, tax: end.kfTax, note: "Yearly tax " + sek(end.kfTax) + " in total, paid by the bank." },
        { key: "dpSold", label: "Depå, sold at the end", value: end.dpSold, tax: end.dpTax + end.dpSaleTax,
          note: "Tax " + sek(end.dpSaleTax) + " when you sell" + (end.dpTax > 0.5 ? ", plus " + sek(end.dpTax) + " along the way" : "") + "." },
        { key: "dpKeep", label: "Depå, not sold yet", value: end.dpKeep, tax: end.dpTax,
          note: "Before the " + sek(end.dpSaleTax) + " tax that comes when you sell. Shown for comparison only." }
      ];
      const best = Math.max(end.isk, end.kf, end.dpSold);
      el("acCards").innerHTML = options.map(o => {
        const isBest = o.key !== "dpKeep" && Math.abs(o.value - best) < 0.5;
        return '<div class="rounded-2xl border ' + (isBest ? "border-emerald-500/50" : "border-slate-800") + ' bg-slate-900/75 p-4 shadow-lg">' +
          '<div class="flex flex-wrap items-center justify-between gap-x-2 gap-y-1"><span class="text-xs font-medium text-slate-400">' + o.label + '</span>' +
          (isBest ? '<span class="whitespace-nowrap rounded-lg bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-300">Most left</span>' :
            o.key !== "dpKeep" ? '<span class="whitespace-nowrap rounded-lg bg-slate-800 px-2 py-0.5 text-xs font-semibold text-slate-300">' + sek(o.value - best) + '</span>' : "") + '</div>' +
          '<div class="mt-2 font-mono text-2xl font-bold text-white">' + sek(o.value) + '</div>' +
          '<p class="mt-1.5 text-xs text-slate-400">After ' + p.years + ' years, future money. Gain after tax ' + sek(growth(o.value)) + '.</p>' +
          '<p class="text-xs text-slate-400">' + o.note + '</p></div>';
      }).join("");

      const be = acBreakEven(p), names = { isk: "an ISK", kf: "a KF", dpSold: "a depå" };
      const winner = options.slice(0, 3).find(o => Math.abs(o.value - best) < 0.5);
      const worst = Math.min(end.isk, end.kf, end.dpSold);
      let verdict = best - worst < 1 ? "With these numbers all three leave about the same. " :
        "With these numbers, " + names[winner.key] + " leaves the most: " + sek(best - worst) + " more than the account that leaves the least, after " + p.years + " years (you put in " + sek(end.paid) + "). ";
      if (Math.abs(end.isk - end.kf) >= 1) verdict += "ISK and KF differ only in how the capital base is counted, here by " + sek(Math.abs(end.isk - end.kf)) + ". ";
      if (be !== null && be > 0) verdict += "For these amounts, ISK beats a depå you sell at the end when the return is above about " + formatNum(be, 1) + "% a year before fees" +
        (be < p.rate / p.gains * 100 - 0.2 ? " (lower than the rule of thumb below, because the tax-free amount covers part of the saving)" : "") + ". ";
      else if (be !== null || end.isk > end.dpSold) verdict += "For these amounts, ISK leaves more than a depå at any positive return. ";
      verdict += "This is an estimate, not financial advice.";
      el("acVerdict").textContent = verdict;

      const th = (t, r) => '<th scope="col" class="px-3 py-2' + (r ? " text-right" : "") + '">' + t + '</th>';
      const td = v => '<td class="whitespace-nowrap px-3 py-2 text-right font-mono text-slate-200">' + formatInt(Math.round(v)) + '</td>';
      el("acTable").innerHTML = '<table class="w-full border-collapse text-left text-xs"><thead><tr class="bg-slate-900 text-slate-400">' +
        th("Year") + th("Put in", 1) + th("ISK", 1) + th("KF", 1) + th("Depå, if sold", 1) + th("Depå, not sold", 1) + th("ISK tax so far", 1) + th("KF tax so far", 1) + '</tr></thead><tbody>' +
        rows.map(r => '<tr class="border-t border-slate-800"><td class="px-3 py-2 font-mono text-slate-200">' + r.y + '</td>' + td(r.paid) + td(r.isk) + td(r.kf) + td(r.dpSold) + td(r.dpKeep) + td(r.iskTax) + td(r.kfTax) + '</tr>').join("") +
        '</tbody></table>';
    }

    // ---- Norway, Denmark and Finland: the same saving in each of the country's account types (TAX_ACCOUNT in tax-rules.js). ----
    // Same timing as above: deposits at the start of each month, growth, dividends and fee monthly, yearly taxes at
    // the end of each year. Each row: what is left if everything is sold or taken out then, and the tax so far.
    function acSimulateGeneric(p, ret) {
      const div = Math.min(p.div, Math.max(0, ret + 5)) / 100 / 12;
      const g = Math.pow(1 + (ret / 100 - div * 12), 1 / 12) - 1, fee = p.fee / 100 / 12;
      const accts = TAX_COUNTRIES[TAX_COUNTRY].accounts.map(d => ({ def: d, a: taxAccount(d.key, p.hold), tax: 0 }));
      accts.forEach(x => x.a.deposit(p.start));
      let paid = p.start;
      const rows = [];
      for (let m = 0; m < p.years * 12; m++) {
        accts.forEach(x => { x.a.deposit(p.monthly); x.a.month(g, div, fee); });
        paid += p.monthly;
        if (m % 12 === 11) {
          const y = (m + 1) / 12, row = { y, paid, accts: {} };
          accts.forEach(x => {
            x.tax += x.a.yearEnd();
            const keep = x.a.value(), exit = x.a.exitTax(y);
            row.accts[x.def.key] = { keep, sold: keep - exit, tax: x.tax, exit, overflow: x.a.overflowPaid, carry: x.a.carry };
          });
          rows.push(row);
        }
      }
      return rows;
    }

    function renderAccountCompareGeneric(root) {
      const C = TAX_COUNTRIES[TAX_COUNTRY], R = TAX_RULES, cur = '<span class="cur">' + HOME_CUR + '</span>';
      const num = (v, d) => formatNum(Number(v) || 0, d === undefined ? 2 : d);
      const ruleLine = {
        NO: "Gains and dividends " + num(R.gainsTax) + "% (" + R.year + "), shielding rate " + num(R.shield, 1) + "% a year. Wealth tax " + num(R.wealthRate, 1) + "% above " + formatInt(R.wealthFree) + " NOK, not counted here because it is the same on every account.",
        DK: "Aktiesparekonto " + num(R.askTax, 0) + "% a year, at most " + formatInt(R.askCap) + " DKK put in. Share income " + num(R.gainsTax, 0) + "% up to " + formatInt(R.upperFrom) + " DKK a year and " + num(R.upperTax, 0) + "% above (" + R.year + ").",
        FI: "Capital income " + num(R.gainsTax, 0) + "% up to " + formatInt(R.upperFrom) + " EUR a year and " + num(R.upperTax, 0) + "% above. Osakesäästötili at most " + formatInt(R.ostCap) + " EUR put in. " + num(R.divTaxable, 0) + "% of dividends from listed companies is taxed (" + R.year + ")."
      }[TAX_COUNTRY] || "";
      root.innerHTML =
        '<div class="flex flex-wrap items-start justify-between gap-3"><div>' +
          '<h2 class="text-lg font-bold text-white">' + dhEsc(C.compareTitle) + '</h2>' +
          '<p class="mt-1 text-xs text-slate-400">The same saving in each account type in ' + C.name + ', and what is left for you after tax. An estimate with fixed returns and the ' + R.year + ' tax rules, not financial advice.</p></div>' +
          '<div class="flex gap-2"><button type="button" onclick="acFromPlan()" class="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800">Use the savings plan numbers</button>' +
          '<button type="button" onclick="acReset()" class="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800">Reset</button></div></div>' +
        '<h4 class="mt-4 text-sm font-bold text-white">Your saving</h4>' +
        '<div class="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">' +
          acField("start", "Starting amount (" + cur + ")", 1000) + acField("monthly", "Saved each month (" + cur + ")", 100) + acField("years", "Years", 1) +
        '</div>' +
        '<div class="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">' +
          acField("ret", "Return, % a year before fees", 0.1, acHelp("Return", "Total return a year, price change plus dividends, before fees and tax. Long-run world stocks have returned roughly 7% a year before inflation.")) +
          acField("fee", "Yearly fee (%)", 0.05) +
          '<label class="text-xs text-slate-400">What you hold ' + acHelp("Funds or stocks", "Some accounts take only some kinds of securities, and some countries tax funds differently from shares. The notes on each card say how.") +
            '<select data-ac="hold" onchange="acInput(this)" class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none">' +
            '<option value="funds">Funds or ETFs</option><option value="stocks">Single stocks</option></select></label>' +
          acField("div", "Of the return, dividends (% a year)", 0.1, acHelp("Dividends", "In a regular account dividends are taxed the year they are paid; inside a tax-favoured account they are not. Most index funds pay no dividends (put 0).")) +
        '</div>' +
        '<h4 class="mt-5 text-sm font-bold text-white">Tax rules (' + R.year + ', change in settings.js, taxRules)</h4>' +
        '<p class="mt-1 text-xs text-slate-400">' + ruleLine + '</p>' +
        '<div id="acCards" class="kpi-row mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"></div>' +
        '<p id="acVerdict" class="mt-4 rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-sm text-slate-200"></p>' +
        '<h4 class="mt-5 text-sm font-bold text-white">Year by year (' + cur + ', future money, after tax)</h4>' +
        '<div id="acTable" class="table-scroll mt-2 max-h-96 overflow-auto"></div>' +
        '<h4 class="mt-5 text-sm font-bold text-white">How each account is taxed</h4>' +
        '<ul class="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-400">' +
          C.accounts.map(a => '<li><b class="text-slate-200">' + dhEsc(a.label) + ':</b> ' + dhEsc(a.about) + '</li>').join("") +
          (C.about ? '<li>' + dhEsc(C.about) + '</li>' : '') +
          '<li>Left out: taxes on foreign dividends, interest on cash, losses you could set against other gains, and changes in the tax rules. Fees are taken monthly. Real returns go up and down; this is a smooth estimate, not a forecast and not advice.</li>' +
        '</ul>';
      root.querySelectorAll("[data-ac]").forEach(el => { el.value = acState[el.dataset.ac]; });
      acRenderResults();
    }

    function acRenderResultsGeneric() {
      const p = acState, el = id => document.getElementById(id), sek = v => formatInt(Math.round(v)) + " " + HOME_CUR;
      const C = TAX_COUNTRIES[TAX_COUNTRY], rows = acSimulateGeneric(p, p.ret), end = rows[rows.length - 1];
      const allowed = d => !(d.stocksOnly && p.hold === "funds");
      const options = C.accounts.map(d => {
        const e = end.accts[d.key], notes = [];
        if (!allowed(d)) notes.push("Only single shares can be held here, so with funds this is not an option. Shown for comparison.");
        if (d.stocksAndFundsOnly && p.hold === "funds") notes.push(TAX_COUNTRY === "NO" ? "Equity funds yes, ETFs no." : "Only shares and equity funds on the tax agency's list.");
        if (d.kind === "yearly") notes.push("Tax paid along the way " + sek(e.tax) + "; nothing more when you sell.");
        else notes.push("Tax " + sek(e.exit) + " when you sell or take it out" + (e.tax > 0.5 ? ", plus " + sek(e.tax) + " along the way" : "") + ".");
        if (e.overflow > 0.5) notes.push(sek(e.overflow) + " is above the limit and goes to a regular account instead (included).");
        if (d.fundsYearly && p.hold === "funds") notes.push("Most ETFs and accumulating funds are taxed every year on their gain here.");
        return { key: d.key, label: d.short + (d.kind === "yearly" ? "" : ", sold at the end"), value: e.sold, ok: allowed(d), notes };
      });
      const reg = taxRegularAccount(TAX_COUNTRY), regEnd = reg ? end.accts[reg.key] : null;
      if (regEnd && regEnd.exit > 0.5) options.push({ key: "keep", label: reg.short + ", not sold yet", value: regEnd.keep, ok: false,
        notes: ["Before the " + sek(regEnd.exit) + " tax that comes when you sell. Shown for comparison only."] });
      const real = options.filter(o => o.ok && o.key !== "keep"), best = Math.max(...real.map(o => o.value)), worst = Math.min(...real.map(o => o.value));
      el("acCards").innerHTML = options.map(o => {
        const isBest = o.ok && Math.abs(o.value - best) < 0.5;
        return '<div class="rounded-2xl border ' + (isBest ? "border-emerald-500/50" : "border-slate-800") + ' bg-slate-900/75 p-4 shadow-lg">' +
          '<div class="flex flex-wrap items-center justify-between gap-x-2 gap-y-1"><span class="text-xs font-medium text-slate-400">' + dhEsc(o.label) + '</span>' +
          (isBest ? '<span class="whitespace-nowrap rounded-lg bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-300">Most left</span>' :
            o.ok ? '<span class="whitespace-nowrap rounded-lg bg-slate-800 px-2 py-0.5 text-xs font-semibold text-slate-300">' + sek(o.value - best) + '</span>' : "") + '</div>' +
          '<div class="mt-2 font-mono text-2xl font-bold ' + (o.ok || o.key === "keep" ? "text-white" : "text-slate-500") + '">' + sek(o.value) + '</div>' +
          '<p class="mt-1.5 text-xs text-slate-400">After ' + p.years + ' years, future money. Gain after tax ' + sek(o.value - end.paid) + '.</p>' +
          o.notes.map(n => '<p class="text-xs text-slate-400">' + n + '</p>').join("") + '</div>';
      }).join("");
      const winner = real.find(o => Math.abs(o.value - best) < 0.5);
      el("acVerdict").textContent = (!winner ? "" : real.length < 2 ? "With funds, only the " + winner.label.replace(/, sold at the end$/, "").toLowerCase() + " is an option here. " :
        best - worst < 1 ? "With these numbers the accounts leave about the same. " :
        "With these numbers, the " + winner.label.replace(/, sold at the end$/, "") + " leaves the most: " + sek(best - worst) + " more than the account that leaves the least, after " + p.years + " years (you put in " + sek(end.paid) + "). ") +
        "This is an estimate, not financial advice.";
      const th = (t, r) => '<th scope="col" class="px-3 py-2' + (r ? " text-right" : "") + '">' + t + '</th>';
      const td = v => '<td class="whitespace-nowrap px-3 py-2 text-right font-mono text-slate-200">' + formatInt(Math.round(v)) + '</td>';
      el("acTable").innerHTML = '<table class="w-full border-collapse text-left text-xs"><thead><tr class="bg-slate-900 text-slate-400">' +
        th("Year") + th("Put in", 1) + C.accounts.map(d => th(dhEsc(d.short) + (d.kind === "yearly" ? "" : ", if sold"), 1)).join("") + (reg ? th(dhEsc(reg.short) + ", not sold", 1) : "") +
        C.accounts.map(d => th(dhEsc(d.short) + ": tax in all if sold", 1)).join("") + '</tr></thead><tbody>' +
        rows.map(r => '<tr class="border-t border-slate-800"><td class="px-3 py-2 font-mono text-slate-200">' + r.y + '</td>' + td(r.paid) +
          C.accounts.map(d => td(r.accts[d.key].sold)).join("") + (reg ? td(r.accts[reg.key].keep) : "") +
          C.accounts.map(d => td(r.accts[d.key].tax + r.accts[d.key].exit)).join("") + '</tr>').join("") +
        '</tbody></table>';
    }

    acLoad();
