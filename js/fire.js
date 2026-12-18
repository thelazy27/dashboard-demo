    // =========================================================================
    // WHEN CAN I STOP WORKING? (Savings Plan tab, a part of the Goal tracker section)
    // Also called FIRE (financial independence, retire early). Your number is what you spend in a
    // year divided by a safe withdrawal rate (the "4% rule"): 25 times a year's spending at 4%.
    // On an ISK the yearly tax is also paid out of the savings, so the number can include room for it.
    // The year you get there comes from the savings plan (savings.js: monthly saving, returns, fees,
    // ISK tax, inflation), starting from your portfolio value or the plan's starting amount.
    // Monthly costs start from the Emergency fund (buffer.js) until you type your own, so this loads
    // after both. Everything is in today's money. Saved in this browser (dashboard_fire_v1).
    // =========================================================================
    const STORAGE_FIRE_KEY = "dashboard_fire_v1";
    const FI_DEFAULTS = { spend: 0, other: 0, rate: 4, age: 0, source: "portfolio", iskTax: true };
    const FI_RATES = [3, 3.5, 4, 4.5]; // the rows of the "Other withdrawal rates" table
    const fiState = Object.assign({}, FI_DEFAULTS);

    function fiClean(d) {
      const out = Object.assign({}, FI_DEFAULTS);
      if (!d || typeof d !== "object") return out;
      const num = (v, lo, hi) => { const n = Number(v); return v !== null && v !== "" && isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null; };
      out.spend = num(d.spend, 0, 1e8) ?? 0;
      out.other = num(d.other, 0, 1e8) ?? 0;
      out.rate = num(d.rate, 1, 10) ?? FI_DEFAULTS.rate;
      out.age = Math.round(num(d.age, 0, 100) ?? 0);
      out.source = d.source === "plan" ? "plan" : "portfolio";
      out.iskTax = d.iskTax === undefined ? true : Boolean(d.iskTax);
      return out;
    }
    (function fiLoad() {
      try { Object.assign(fiState, fiClean(JSON.parse(localStorage.getItem(STORAGE_FIRE_KEY) || "null"))); } catch (e) {}
    })();

    window.fiInput = el => {
      const k = el.dataset.fi;
      if (k === "iskTax") fiState.iskTax = el.checked;
      else if (k === "source") fiState.source = el.value;
      else {
        const v = el.value === "" ? 0 : Number(String(el.value).replace(/[\s,]/g, ""));
        if (!isFinite(v)) return;
        fiState[k] = v;
      }
      Object.assign(fiState, fiClean(fiState));
      try { localStorage.setItem(STORAGE_FIRE_KEY, JSON.stringify(fiState)); } catch (e) {}
      renderFire();
    };

    // Monthly costs: your own number, or the Emergency fund's until you type one.
    const fiSpend = () => fiState.spend > 0 ? fiState.spend : (typeof bfState !== "undefined" && bfState.expenses > 0 ? bfState.expenses : 0);

    // What you have now: the holdings' value, or the savings plan's starting amount.
    function fiSaved() {
      const value = typeof spPortfolioMix === "function" ? spPortfolioMix().value || 0 : 0;
      if (fiState.source === "portfolio" && value > 0) return { v: value, from: "portfolio" };
      return { v: Number(spState.start) || 0, from: "plan" };
    }

    // Is the ISK tax counted? Only when the plan is on an ISK and the box is ticked.
    // Norway, Denmark and Finland use other account rules (tax-rules.js), so this ISK part is off there.
    const fiTaxOn = () => Boolean(!TAX_GENERIC && spState.isk && fiState.iskTax);

    // The amount needed for a yearly spending at a withdrawal rate (both in today's money).
    // With ISK tax: what you take out each year must cover spending + tax, and the tax is
    // taxRate % of the part above the tax-free amount: need = rate·V − tax·(V − free).
    // Returns null when the tax is as big as the withdrawal rate, so no amount is enough.
    function fiNumber(yearly, rate) {
      if (!(yearly > 0)) return 0;
      const r = rate / 100;
      if (!fiTaxOn()) return yearly / r;
      const t = spState.taxRate / 100, free = sekToHome(spState.free); // the tax-free amount is set in SEK by law
      if (yearly <= r * free) return yearly / r;
      return r > t ? (yearly - t * free) / (r - t) : null;
    }
    // What a saved amount pays a year at the chosen rate, after ISK tax when it is counted.
    function fiPays(v, rate) {
      const r = rate / 100;
      if (!fiTaxOn()) return v * r;
      return Math.max(0, v * r - Math.max(0, v - sekToHome(spState.free)) * spState.taxRate / 100);
    }

    // Months until the savings reach the number in a case, with this start and monthly saving, or null (not within 60 years).
    function fiMonthsTo(target, start, monthly, key) {
      if (target === null) return null;
      if (start >= target) return 0;
      const p = Object.assign({}, spState, { start }), rows = spSimulate(p, spGross(p, key), 60, monthly, true);
      const i = rows.findIndex(r => r.real >= target);
      return i < 0 ? null : i; // rows[0] is today, then one row per month
    }
    function fiWhen(months) {
      if (months === null) return { year: null, text: "Not within 60 years" };
      const d = new Date(); d.setMonth(d.getMonth() + months);
      const y = Math.floor(months / 12), m = months % 12;
      const span = months === 0 ? "now" : "in " + (y ? y + (y === 1 ? " year" : " years") : "") + (y && m ? " and " : "") + (m ? m + (m === 1 ? " month" : " months") : "");
      return { year: d.getFullYear(), text: span, age: fiState.age > 0 ? fiState.age + Math.floor(months / 12) : null };
    }

    function renderFire() {
      const box = document.getElementById("fiBody");
      if (!box || typeof spState === "undefined") return;
      document.querySelectorAll("[data-fi]").forEach(el => {
        if (document.activeElement === el) return;
        const k = el.dataset.fi;
        if (k === "iskTax") el.checked = fiState.iskTax;
        else if (k === "spend") el.value = fiSpend() || "";
        else if (k === "source") el.value = fiState.source;
        else el.value = fiState[k] || (k === "rate" ? FI_DEFAULTS.rate : "");
      });
      const taxWrap = document.getElementById("fiTaxWrap");
      if (taxWrap) taxWrap.classList.toggle("hidden", !spState.isk || TAX_GENERIC);
      const money = v => formatInt(Math.round(v)) + " " + HOME_CUR;
      const spend = fiSpend(), other = Math.min(spend, fiState.other), yearly = (spend - other) * 12;
      const note = document.getElementById("fiSpendNote");
      if (note) note.textContent = fiState.spend > 0 || !(spend > 0) ? "" : "Taken from the Emergency fund below. Type your own amount to change it.";
      if (!(spend > 0)) {
        box.innerHTML = '<p class="text-xs text-slate-400">Type what you spend in a normal month (rent, food, bills, transport, holidays spread over the year). Then you see how much you need saved to live on it, and in which year your savings plan gets you there.</p>';
        return;
      }
      const rate = fiState.rate, num = fiNumber(yearly, rate), saved = fiSaved(), monthly = Number(spState.monthly) || 0;
      if (num === null) {
        box.innerHTML = '<p class="text-sm text-amber-300">With a ' + formatNum(rate, 1) + '% withdrawal rate the ISK tax (' + formatNum(spState.taxRate, 3) + '% a year) takes almost everything you take out, so no amount is enough. Raise the withdrawal rate or untick the ISK tax box.</p>';
        return;
      }
      const runs = SP_SCENARIOS.map(([key, label]) => ({ key, label, months: fiMonthsTo(num, saved.v, monthly, key) }));
      const mid = runs[1], midWhen = fiWhen(mid.months), share = num > 0 ? Math.min(1, saved.v / num) : 1;
      const done = saved.v >= num, tone = done ? "emerald" : mid.months !== null ? "cyan" : "amber";
      const ageText = w => w.age !== null ? ", at about age " + w.age : "";
      const status = done ? "You already have your number: your savings could pay for your spending."
        : mid.months === null ? "With " + money(monthly) + " a month the middle case does not get there within 60 years."
        : "In the middle case you could stop working around " + midWhen.year + ", " + midWhen.text + ageText(midWhen) + ".";

      const card = (title, big, lines, cls) => '<div class="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 shadow-lg"><div class="text-xs font-medium text-slate-400">' + title + '</div>' +
        '<div class="mt-2 font-mono text-2xl font-bold ' + (cls || "text-white") + '">' + big + '</div>' + lines.map(t => '<p class="mt-1.5 text-xs text-slate-400">' + t + '</p>').join("") + '</div>';
      const caseLine = r => { const w = fiWhen(r.months); return r.label + " case (" + formatNum(spGross(spState, r.key), 1) + "% a year): " + (w.year === null ? w.text.toLowerCase() : w.year + ageText(w)) + "."; };
      const cards =
        card("Your number", money(num), [money(yearly) + " a year ÷ " + formatNum(rate, 1) + "%" + (fiTaxOn() && num > yearly / (rate / 100) + 1 ? ", plus room for the ISK tax" : "") + ".",
          "That is " + formatNum(num / yearly, 1) + " times a year's spending" + (other > 0 ? ", after " + money(other) + " a month of other income" : "") + "."]) +
        card("Middle case", done ? "Now" : midWhen.year === null ? "Over 60 years" : String(midWhen.year), [done ? "You are there already." : midWhen.year === null ? "Save more, spend less or check the returns in the plan below." : midWhen.text.charAt(0).toUpperCase() + midWhen.text.slice(1) + ageText(midWhen) + ".",
          "With " + money(monthly) + " a month" + (spRaise(spState) > 0 ? " rising " + formatNum(spRaise(spState), 1) + "% a year" : "") + ", " + formatNum(spGross(spState, "mid"), 1) + "% a year before the " + formatNum(spState.fee, 2) + "% fee."], "text-" + tone + "-300") +
        card("Bad and good case", (runs[0].months === null ? "60+" : fiWhen(runs[0].months).year) + " – " + (runs[2].months === null ? "60+" : fiWhen(runs[2].months).year), [caseLine(runs[0]), caseLine(runs[2])]) +
        card("Your savings today", Math.round(share * 100) + "%", [money(saved.v) + " of " + money(num) + (saved.from === "plan" ? " (the plan's starting amount)" : " (your portfolio)") + ".",
          "At " + formatNum(rate, 1) + "% it could pay about " + money(fiPays(saved.v, rate) / 12) + " a month already."]);

      // What changes the date most: saving a bit more, or spending a bit less (which lowers the number too).
      const step = Math.max(100, Math.round(sekToHome(1000) / 100) * 100), tips = [];
      if (!done && mid.months !== null) {
        const more = fiMonthsTo(num, saved.v, monthly + step, "mid");
        if (more !== null && more < mid.months) tips.push("Saving " + money(step) + " more a month gets you there around " + fiWhen(more).year + ", " + fiWhen(mid.months - more).text.replace("in ", "") + " sooner.");
        if (yearly > step * 12) {
          const less = fiMonthsTo(fiNumber(yearly - step * 12, rate), saved.v, monthly + step, "mid");
          if (less !== null && less < mid.months) tips.push("Spending " + money(step) + " less a month and saving it instead lowers your number to " + money(fiNumber(yearly - step * 12, rate)) + " and moves the year to around " + fiWhen(less).year + ". Spending counts twice: you need less, and you save more.");
        }
      }
      tips.push("Public and work pensions usually start in your sixties. If you stop working earlier, your savings must cover the years before that on their own, so only count income under \"Other income\" that you get from the day you stop.");
      if (TAX_GENERIC && spState.isk) {
        const def = taxAccountDef(TAX_COUNTRY, spState.acct);
        tips.push("The yearly taxes of the savings plan (" + (def ? def.short : "your account") + ", " + TAX_COUNTRIES[TAX_COUNTRY].name + ") are counted on the way there. " +
          (def && def.kind === "yearly" ? "On this account the gain is taxed every year, also after you stop working, so a little more saved gives room for it. " :
            "When you start taking money out, the gain part of it is taxed, so you may need somewhat more than this number to spend the same after tax. ") +
          (TAX_RULES.wealthRate > 0 ? "Wealth tax also goes on every year." : ""));
      }
      if (fiTaxOn()) tips.push("On an ISK the tax (" + formatNum(spState.taxRate, 3) + "% a year of the value above " + formatInt(sekToHome(spState.free)) + " " + HOME_CUR + ", the tax-free amount per person) is paid out of your savings each year, also after you stop working. That is why your number is higher than " + formatNum(100 / rate, 0) + " times a year's spending.");

      const th = (t, r) => '<th scope="col" class="px-3 py-2' + (r ? " text-right" : "") + '">' + t + '</th>';
      const td = (t, c) => '<td class="whitespace-nowrap px-3 py-2 text-right font-mono ' + (c || "text-slate-200") + '">' + t + '</td>';
      const rates = [...new Set(FI_RATES.concat([rate]))].sort((a, b) => a - b);
      const table = '<div class="table-scroll mt-2 overflow-auto"><table class="w-full border-collapse text-left text-xs"><thead><tr class="bg-slate-900 text-slate-400">' +
        th("Take out each year") + th("You need", 1) + th("Bad case", 1) + th("Middle case", 1) + th("Good case", 1) + '</tr></thead><tbody>' +
        rates.map(x => {
          const n = fiNumber(yearly, x), yr = key => { const m = fiMonthsTo(n, saved.v, monthly, key); return m === null ? "—" : m === 0 ? "Now" : String(fiWhen(m).year); };
          return '<tr class="border-t border-slate-800' + (x === rate ? " bg-cyan-500/5" : "") + '"><td class="px-3 py-2 font-mono text-slate-200">' + formatNum(x, 1) + '%' + (x === rate ? " (yours)" : "") + '</td>' +
            (n === null ? td("—") + td("—") + td("—") + td("—") : td(formatInt(Math.round(n))) + td(yr("bad")) + td(yr("mid")) + td(yr("good"))) + '</tr>';
        }).join("") + '</tbody></table></div>';

      box.innerHTML =
        '<div class="flex flex-wrap items-center gap-2"><span class="rounded-lg px-2 py-0.5 text-xs font-semibold bg-' + tone + '-500/15 text-' + tone + '-300">' +
          (done ? "Number reached" : mid.months !== null ? "On the way" : "Not in sight") + '</span><span class="text-sm font-semibold text-white">' + status + '</span></div>' +
        '<div class="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-800" role="img" aria-label="' + Math.round(share * 100) + '% of your number saved"><div class="h-full rounded-full bg-' + tone + '-500" style="width:' + (share * 100).toFixed(1) + '%"></div></div>' +
        '<div class="kpi-row mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">' + cards + '</div>' +
        '<ul class="mt-3 list-disc space-y-1 pl-5 text-xs text-slate-300">' + tips.map(t => '<li>' + t + '</li>').join("") + '</ul>' +
        '<h4 class="mt-5 text-sm font-bold text-white">Other withdrawal rates</h4>' +
        '<p class="mt-1 text-xs text-slate-400">Taking out less each year is safer but needs more saved. The year each case gets there (<span class="cur">' + HOME_CUR + '</span>, today\'s money).</p>' + table +
        '<h4 class="mt-5 text-sm font-bold text-white">How the 4% rule works</h4>' +
        '<p class="mt-1 text-xs text-slate-300">Studies of US stock and bond returns since 1926 found that someone who took out 4% of their savings in the first year, and then the same amount plus inflation every year, still had money left after 30 years in almost every period. ' +
        'So 4% means you need about 25 times what you spend in a year. If you stop early and the money must last 40 years or more, or the first years after you stop have a crash, 3 to 3.5% is safer. ' +
        'The money should stay invested, mostly in stocks, for this to work.</p>' +
        '<p class="mt-2 text-xs text-slate-400">Uses the monthly saving, returns, fee, ISK tax and inflation from the savings plan below, in today\'s money. A rule of thumb and a smooth estimate, not a forecast or financial advice.</p>';
    }
