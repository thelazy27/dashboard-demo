    // =========================================================================
    // MONTHLY SAVING AUTOPILOT (My Portfolio > New money): takes this month's saving (the monthly
    // saving on the Savings Plan, or an amount of your own) and turns it into an order list: how much
    // money and about how many units of each holding to buy, so the mix moves toward the target share
    // you set in the rebalancing helper, without selling anything.
    // It reuses the rebalancing helper's split (rbCompute and rbSplit in rebalance.js) and then makes
    // the list practical: no orders smaller than "Smallest order", whole shares for stocks and ETFs
    // with the money left over moved to a fund or to more whole shares, how many months of saving
    // it takes to reach the target mix, a copy button for the list, and "I bought these" to log the
    // buys in the trade history (trades.js), which also ends the monthly reminder for the month.
    // Saved in this browser (dashboard_autopilot_v1) and in the full backup. Loads after savings.js,
    // trades.js and month-reminder.js; holdings.js calls renderAutopilot when My Portfolio is drawn.
    // =========================================================================
    const STORAGE_AUTOPILOT_KEY = "dashboard_autopilot_v1";
    const AP_DEFAULT_MIN = (() => {
      const n = Number((window.DASHBOARD_SETTINGS || {}).autopilotMinOrder);
      return isFinite(n) && n >= 0 ? Math.min(n, 1000000) : 100;
    })();
    // src: "plan" = the Savings Plan's monthly saving, "own" = amount. minOrder: null = autopilotMinOrder in settings.js.
    const apState = { src: "plan", amount: 3000, minOrder: null, last: null, logOpen: false, plan: null };

    function apClean(d) {
      const out = { src: "plan", amount: 3000, minOrder: null };
      if (!d || typeof d !== "object") return out;
      if (d.src === "own") out.src = "own";
      const a = Number(d.amount);
      if (d.amount !== null && d.amount !== "" && isFinite(a) && a >= 0) out.amount = Math.min(a, 100000000);
      const m = Number(d.minOrder);
      if (d.minOrder !== null && d.minOrder !== undefined && d.minOrder !== "" && isFinite(m) && m >= 0) out.minOrder = Math.min(m, 1000000);
      return out;
    }
    (function apLoad() {
      try { Object.assign(apState, apClean(JSON.parse(localStorage.getItem(STORAGE_AUTOPILOT_KEY) || "null"))); } catch (e) {}
    })();
    function apSave() {
      try { localStorage.setItem(STORAGE_AUTOPILOT_KEY, JSON.stringify({ src: apState.src, amount: apState.amount, minOrder: apState.minOrder })); } catch (e) {}
      apRefresh();
    }
    // Draws the panel again with the last holdings, for example after a target or the Savings Plan changes.
    window.apRefresh = () => { if (apState.last) renderAutopilot(apState.last); };

    const apPlanMonthly = () => typeof spState === "object" && isFinite(Number(spState.monthly)) ? Number(spState.monthly) : null;
    const apMoney = () => apState.src === "plan" && apPlanMonthly() !== null ? apPlanMonthly() : apState.amount;
    const apMin = () => apState.minOrder === null ? AP_DEFAULT_MIN : apState.minOrder;

    window.apSetSource = v => { apState.src = v === "own" ? "own" : "plan"; apSave(); };
    window.apSetAmount = v => { apState.amount = apClean({ amount: String(v).replace(/[\s,]/g, "") }).amount; apState.src = "own"; apSave(); };
    window.apSetMin = v => {
      const t = String(v).replace(/[\s,]/g, "");
      apState.minOrder = t === "" ? null : apClean({ minOrder: t }).minOrder;
      apSave();
    };
    window.apGo = panel => {
      if (typeof subtabOpen === "function") subtabOpen(panel);
      const el = document.getElementById(panel);
      if (el) setTimeout(() => el.scrollIntoView({ block: "start", behavior: "smooth" }), 50);
    };

    // The rebalancing split over some of the holdings, scaled so all of the money is used.
    function apSplit(rows, total, money) {
      if (!rows.length || money <= 0) return rows.map(() => 0);
      const buys = rbSplit(rows, total, money), sum = buys.reduce((s, b) => s + b, 0);
      if (sum > 0) return buys.map(b => b * money / sum);
      // Every target is 0: split by the value they have now.
      const v = rows.reduce((s, r) => s + r.value, 0);
      return rows.map(r => v > 0 ? money * r.value / v : money / rows.length);
    }

    // This month's order list. Returns the rows with buy (money), qty (whole shares, null for a fund
    // or an unknown price), units (about how many fund units) and afterPct, plus the cash left over.
    function apPlan(items, money, minOrder) {
      const res = rbCompute(items, 0), rows = res.rows, total = res.total;
      rows.forEach(r => { r.buy = 0; r.qty = null; r.units = null; });
      if (!rows.length || !(money > 0)) return { rows, total, money, left: 0, dropped: 0, res };

      // 1. Split, then leave out the smallest order below the limit and split again among the rest,
      //    until every order is big enough (or only one is left).
      let active = rows.slice(), buys = [], dropped = 0;
      for (;;) {
        buys = apSplit(active, total, money);
        const small = active.map((r, i) => ({ r, b: buys[i] })).filter(x => x.b > 0.5 && x.b < minOrder);
        if (!small.length || buys.filter(b => b > 0.5).length <= 1) break;
        small.sort((a, b) => a.b - b.b);
        active = active.filter(r => r !== small[0].r);
        dropped++;
      }
      active.forEach((r, i) => { r.buy = buys[i]; });

      // 2. Whole shares for stocks and ETFs. What is left goes to a fund in the list, otherwise to one
      //    more share at a time of the holding that is furthest below its target and still fits.
      let left = 0;
      rows.forEach(r => {
        if (r.buy <= 0) return;
        if (r.asset.assetType === "Fund" || !r.unit) return;
        r.qty = Math.floor(r.buy / r.unit + 1e-9);
        left += r.buy - r.qty * r.unit;
        r.buy = r.qty * r.unit;
      });
      const after = total + money;
      const gap = r => r.target / 100 * after - (r.value + r.buy);
      if (left > 0.5) {
        const funds = rows.filter(r => r.asset.assetType === "Fund" && r.buy > 0).sort((a, b) => gap(b) - gap(a));
        if (funds.length) { funds[0].buy += left; left = 0; }
        else {
          for (let k = 0; k < 1000; k++) {
            const fit = rows.filter(r => r.unit && r.asset.assetType !== "Fund" && r.target > 0 && r.unit <= left + 1e-9 && (r.qty || r.unit >= minOrder))
              .sort((a, b) => gap(b) - gap(a))[0];
            if (!fit) break;
            fit.qty = (fit.qty || 0) + 1; fit.buy += fit.unit; left -= fit.unit;
          }
        }
      }
      rows.forEach(r => {
        if (r.asset.assetType === "Fund" && r.buy > 0 && r.unit) r.units = r.buy / r.unit;
        r.afterPct = after > 0 ? (r.value + r.buy) / after * 100 : 0;
      });
      return { rows, total, money, left: Math.max(0, left), dropped, res };
    }

    // Months of the same saving until every holding is within 1 percentage point of its target,
    // if prices stood still. 0 = already there, null = more than 50 years.
    function apMonthsToTarget(rows, total, money) {
      const sim = rows.map(r => ({ value: r.value, target: r.target }));
      let tot = total;
      const worst = () => Math.max(0, ...sim.map(r => Math.abs((tot > 0 ? r.value / tot * 100 : 0) - r.target)));
      if (worst() <= 1) return 0;
      if (!(money > 0)) return null;
      for (let m = 1; m <= 600; m++) {
        const b = apSplit(sim, tot, money);
        sim.forEach((r, i) => { r.value += b[i]; });
        tot += money;
        if (worst() <= 1) return m;
      }
      return null;
    }

    const apEsc = s => typeof dhEsc === "function" ? dhEsc(s) : String(s);
    const apUnitsText = n => formatNum(n, n < 10 ? 2 : n < 100 ? 1 : 0);

    // The order list as plain text, to paste into notes or a message to yourself.
    window.apCopy = () => {
      const p = apState.plan;
      if (!p) return;
      const lines = [tr("Monthly saving autopilot") + ", " + labToday() + ": " + formatInt(p.money) + " " + HOME_CUR];
      p.rows.filter(r => r.buy >= 1).sort((a, b) => b.buy - a.buy).forEach(r => {
        lines.push("- " + r.asset.name + ": " + formatInt(r.buy) + " " + HOME_CUR +
          (r.qty ? " (" + r.qty + " × " + formatNum(r.unit, r.unit < 100 ? 2 : 0) + " " + HOME_CUR + ")" : r.units ? " (≈ " + apUnitsText(r.units) + " " + tr("units") + ")" : ""));
      });
      if (p.left >= 1) lines.push(tr("Left over") + ": " + formatInt(p.left) + " " + HOME_CUR);
      const text = lines.join("\n");
      const done = () => showToast("Order list copied. Paste it wherever you like.");
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => window.prompt(tr("Copy the order list:"), text));
      else window.prompt(tr("Copy the order list:"), text);
    };

    window.apToggleLog = () => { apState.logOpen = !apState.logOpen; apRefresh(); };

    // "I bought these": each row's units and price, as typed (filled in from the plan), go into the
    // trade history as buys and update the holdings, the same as adding them there one by one.
    window.apLogBuys = () => {
      const p = apState.plan;
      if (!p || typeof tdCleanItem !== "function") return;
      const day = (document.getElementById("apLogDate") || {}).value || labToday();
      if (!tdDay(day) || day > labToday()) { showToast("Enter a date that is not in the future."); return; }
      let n = 0;
      p.rows.filter(r => r.buy >= 1).forEach(r => {
        const q = document.getElementById("apLogQty-" + r.uid), pr = document.getElementById("apLogPrice-" + r.uid);
        const x = tdCleanItem({ id: tdState.nextId, uid: r.uid, t: "buy", d: day, q: q ? q.value : "", p: pr ? pr.value : "", cur: getHoldingCurrency(r.asset) });
        if (!x) return;
        tdKeepStart(r.uid);
        tdState.nextId++;
        tdState.items.push(x);
        tdApplyToHolding(x);
        n++;
      });
      if (!n) { showToast("Enter the units and the price per unit of what you bought, both above 0."); return; }
      tdSave();
      savePersistedHoldings();
      apState.logOpen = false;
      renderCurrentPortfolioView();
      if (typeof rmRender === "function") rmRender();
      showToast(n + " " + (n === 1 ? "buy" : "buys") + " added to the trade history and your holdings.");
    };

    function apLogHtml(p) {
      const field = "rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-right font-mono text-xs text-white";
      const rows = p.rows.filter(r => r.buy >= 1).sort((a, b) => b.buy - a.buy).map(r => {
        const cur = getHoldingCurrency(r.asset), price = getHoldingUnitPrice(r.asset);
        const q = r.qty ? r.qty : r.units ? Math.round(r.units * 10000) / 10000 : "";
        return '<tr class="border-t border-slate-800"><td class="px-2 py-1.5 font-semibold text-white">' + apEsc(r.asset.name) + '</td>' +
          '<td class="px-2 py-1.5 text-right"><input id="apLogQty-' + r.uid + '" type="number" min="0" step="any" value="' + q + '" aria-label="Units of ' + apEsc(r.asset.name) + ' you bought" class="w-24 ' + field + '" /></td>' +
          '<td class="px-2 py-1.5 text-right"><input id="apLogPrice-' + r.uid + '" type="number" min="0" step="any" value="' + (price !== null ? Math.round(price * 10000) / 10000 : "") + '" aria-label="Price per unit of ' + apEsc(r.asset.name) + ' in ' + cur + '" class="w-28 ' + field + '" /> <span class="text-slate-400">' + cur + '</span></td></tr>';
      }).join("");
      return '<div class="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3">' +
        '<h4 class="text-sm font-bold text-white">Log what you bought</h4>' +
        '<p class="mt-0.5 text-xs text-slate-400">Filled in from the plan at the latest prices. Change the units and prices to what your broker shows, clear a row you did not buy, then save. Each row goes into the trade history and updates the holding.</p>' +
        '<div class="table-scroll mt-2"><table class="w-full min-w-[520px] border-collapse text-left text-xs"><thead><tr class="text-xs text-slate-500"><th class="px-2 py-1.5">Holding</th><th class="px-2 py-1.5 text-right">Units bought</th><th class="px-2 py-1.5 text-right">Price per unit</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '<div class="mt-2 flex flex-wrap items-end gap-3"><label class="text-xs text-slate-300">Date<input id="apLogDate" type="date" max="' + labToday() + '" value="' + labToday() + '" class="mt-1 block rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white" /></label>' +
        '<button type="button" onclick="apLogBuys()" class="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400">Save to the trade history</button>' +
        '<button type="button" onclick="apToggleLog()" class="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800">Cancel</button></div></div>';
    }

    function renderAutopilot(items) {
      const box = document.getElementById("apBody");
      if (!box) return;
      apState.last = items;
      const planM = apPlanMonthly(), money = apMoney(), min = apMin();
      const src = document.getElementById("apSource"), amt = document.getElementById("apAmount"), minEl = document.getElementById("apMin");
      if (src) {
        src.value = apState.src;
        const opt = src.querySelector('option[value="plan"]');
        if (opt) opt.textContent = tr("Savings Plan") + (planM !== null ? " (" + formatInt(planM) + " " + HOME_CUR + ")" : "");
      }
      if (amt && document.activeElement !== amt) amt.value = Math.round(money);
      if (minEl && document.activeElement !== minEl) minEl.value = Math.round(min);
      apState.plan = null;
      if (!items || !items.length) { box.innerHTML = '<p class="text-xs text-slate-400">Add holdings above to use the autopilot.</p>'; return; }
      if (!(money > 0)) { box.innerHTML = '<p class="text-xs text-slate-400">Type how much you save each month, or set a monthly saving on the Savings Plan tab.</p>'; return; }

      const p = apPlan(items, money, min);
      apState.plan = p;
      const cur = " " + HOME_CUR, num = v => '<span class="font-mono text-white">' + v + '</span>';
      const orders = p.rows.filter(r => r.buy >= 1).sort((a, b) => b.buy - a.buy);
      const list = orders.map(r => {
        let units = '<span class="text-slate-500">–</span>';
        if (r.qty) units = '<span class="font-mono text-slate-200">' + r.qty + ' × ' + formatNum(r.unit, r.unit < 100 ? 2 : 0) + '</span>';
        else if (r.units) units = '<span class="font-mono text-slate-200">≈ ' + apUnitsText(r.units) + '</span>';
        else if (r.asset.assetType === "Fund") units = '<span class="text-slate-500">Any amount</span>';
        return '<tr class="border-t border-slate-800">' +
          '<td class="px-2 py-1.5"><div class="font-semibold text-white">' + apEsc(r.asset.name) + '</div><div class="text-xs text-slate-500">' + r.asset.assetType + '</div></td>' +
          '<td class="whitespace-nowrap px-2 py-1.5 text-right font-mono font-bold text-emerald-300">' + formatInt(r.buy) + cur + '</td>' +
          '<td class="whitespace-nowrap px-2 py-1.5 text-right text-xs">' + units + '</td>' +
          '<td class="px-2 py-1.5 text-right font-mono text-slate-300">' + formatNum(r.nowPct, 1) + '%</td>' +
          '<td class="px-2 py-1.5 text-right font-mono text-white">' + formatNum(r.afterPct, 1) + '%</td>' +
          '<td class="px-2 py-1.5 text-right font-mono text-slate-400">' + formatNum(r.target, 1) + '%</td></tr>';
      }).join("");

      const notes = [];
      if (!p.res.setCount) notes.push('<span class="text-amber-200">' + tr("No target mix yet, so the money follows the mix you have now.") + '</span> ' + tr("Set a target share for each holding under Rebalancing to steer it."));
      if (p.dropped) notes.push(tr("Orders under") + " " + num(formatInt(min) + cur) + " " + tr("were left out and their money moved to the others, so you do not pay for many tiny orders."));
      if (p.left >= 1) notes.push(tr("Left over:") + " " + num(formatInt(p.left) + cur) + ". " + tr("Stocks and ETFs are bought in whole shares, so keep this for next month."));
      if (orders.some(r => r.units)) notes.push(tr("Fund units are approximate: a fund order is placed in money and gets the next price the fund sets."));
      const months = apMonthsToTarget(p.rows, p.total, money);
      if (p.res.setCount) {
        if (months === 0) notes.push(tr("Your mix is already within 1 point of your target, so the money is split by the target mix to keep it there."));
        else if (months === null) notes.push(tr("With this saving alone it takes more than 50 years to reach your target mix. Selling some, or a new target, gets you there sooner."));
        else notes.push(tr("If prices stood still, about") + " " + num(formatInt(months)) + " " + tr(months === 1 ? "month" : "months") + " " + tr("of this saving brings every holding within 1 point of its target, without selling."));
      }

      box.innerHTML =
        '<div class="table-scroll"><table class="w-full min-w-[640px] border-collapse text-left text-xs"><thead><tr class="text-xs text-slate-500">' +
          '<th class="px-2 py-1.5">Buy this month</th><th class="px-2 py-1.5 text-right">Amount</th><th class="px-2 py-1.5 text-right">' + tr("Units") + ' (' + HOME_CUR + ' ' + tr("each") + ')</th>' +
          '<th class="px-2 py-1.5 text-right">Share now</th><th class="px-2 py-1.5 text-right">Share after</th><th class="px-2 py-1.5 text-right">Target</th>' +
        '</tr></thead><tbody>' + list + '</tbody></table></div>' +
        (notes.length ? '<ul class="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-300">' + notes.map(n => '<li>' + n + '</li>').join("") + '</ul>' : '') +
        '<div class="mt-3 flex flex-wrap gap-2">' +
          '<button type="button" onclick="apCopy()" class="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800">Copy order list</button>' +
          '<button type="button" onclick="apToggleLog()" aria-expanded="' + apState.logOpen + '" class="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400">I bought these: log them</button>' +
          '<button type="button" onclick="apGo(\'rbPanel\')" class="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800">Set my target mix</button>' +
        '</div>' +
        (apState.logOpen ? apLogHtml(p) : '') +
        '<p class="mt-3 text-xs text-slate-400">How it works: each month the saving goes first to the holdings that are furthest below their target share, so your mix moves toward the target without selling anything (selling can cost fees and, outside an ISK or KF, tax). ' +
        'Once every holding is on target, the money is split by the target mix. The target mix is your own choice; this is a calculator, not financial advice.</p>';
    }

    // One line for the monthly reminder on the Overview: where this month's saving goes.
    function apReminderLine() {
      let p = null;
      try {
        const items = getHoldingRows(getUnifiedAssets()).filter(r => r.qty > 0 && r.valueSek > 0).map(r => ({ asset: r.asset, amountSek: r.valueSek }));
        if (items.length && apMoney() > 0) p = apPlan(items, apMoney(), apMin());
      } catch (err) { console.error("Autopilot reminder error", err); }
      if (!p) return "";
      const orders = p.rows.filter(r => r.buy >= 1).sort((a, b) => b.buy - a.buy);
      if (!orders.length) return "";
      return '<p class="mt-2 text-xs text-slate-300"><span class="font-semibold text-white">' + tr("Autopilot plan:") + '</span> ' +
        orders.slice(0, 4).map(r => apEsc(r.asset.name) + ' <span class="font-mono text-white">' + formatInt(r.buy) + ' ' + HOME_CUR + '</span>').join(", ") +
        (orders.length > 4 ? " " + tr("and more") : "") + '.</p>';
    }
