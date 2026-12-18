    // =========================================================================
    // REBALANCING HELPER (My Portfolio): you set a target share for each holding, type how much
    // new money you add, and it shows what to buy to get closer to that mix without selling.
    // Uses holdings.js helpers (unit price and currency), so it loads after it.
    // =========================================================================
    const STORAGE_REBALANCE_KEY = "dashboard_rebalance_v1";
    const rbState = { amount: 5000, targets: {}, last: null };

    // Targets are percent per holding id. A missing target means "keep its share as it is now".
    function rbClean(d) {
      const out = { amount: 5000, targets: {} };
      if (!d || typeof d !== "object") return out;
      const a = Number(d.amount);
      if (isFinite(a) && a >= 0) out.amount = Math.min(a, 100000000);
      if (d.targets && typeof d.targets === "object") {
        Object.entries(d.targets).forEach(([uid, v]) => {
          const n = Number(v);
          if (isFinite(Number(uid)) && v !== null && v !== "" && isFinite(n) && n >= 0) out.targets[uid] = Math.min(n, 100);
        });
      }
      return out;
    }
    (function rbLoad() {
      try { Object.assign(rbState, rbClean(JSON.parse(localStorage.getItem(STORAGE_REBALANCE_KEY) || "null"))); } catch (e) {}
    })();
    function rbSave() {
      try { localStorage.setItem(STORAGE_REBALANCE_KEY, JSON.stringify({ amount: rbState.amount, targets: rbState.targets })); } catch (e) {}
      if (rbState.last) renderRebalance(rbState.last, true);
    }

    window.rbSetAmount = v => { rbState.amount = rbClean({ amount: String(v).replace(/[\s,]/g, "") }).amount; rbSave(); };
    window.rbSetTarget = (uid, v) => {
      const t = String(v).replace(",", ".").trim(), n = Number(t);
      if (t === "" || !isFinite(n) || n < 0) delete rbState.targets[uid];
      else rbState.targets[uid] = Math.min(n, 100);
      rbSave();
    };
    // Quick fills: the current mix (a starting point to edit), the same share for each, or all blank.
    window.rbFill = how => {
      const rows = rbState.last ? rbGroup(rbState.last).rows : [];
      rbState.targets = {};
      if (how === "now") rows.forEach(r => { rbState.targets[r.uid] = Math.round(r.nowPct * 10) / 10; });
      if (how === "equal" && rows.length) rows.forEach(r => { rbState.targets[r.uid] = Math.round(1000 / rows.length) / 10; });
      rbSave();
    };

    // One row per security (the same security can be on more than one account).
    function rbGroup(items) {
      const m = new Map();
      items.forEach(r => {
        const e = m.get(r.asset.uid) || { uid: r.asset.uid, asset: r.asset, value: 0 };
        e.value += r.amountSek; m.set(r.asset.uid, e);
      });
      const rows = [...m.values()].sort((a, b) => b.value - a.value);
      const total = rows.reduce((s, r) => s + r.value, 0);
      rows.forEach(r => { r.nowPct = total > 0 ? r.value / total * 100 : 0; });
      return { rows, total };
    }

    // Splits new money without selling. Money goes first to the holdings that are furthest below
    // their target, until they are all the same share of the way there. Money left after every
    // holding reaches its target is split by the target mix.
    function rbSplit(rows, total, money) {
      const after = total + money;
      const want = rows.map(r => r.target / 100 * after);
      const need = l => rows.reduce((s, r, i) => s + Math.max(0, l * want[i] - r.value), 0);
      const gaps = need(1);
      if (gaps <= money) {
        const extra = money - gaps;
        return rows.map((r, i) => Math.max(0, want[i] - r.value) + extra * r.target / 100);
      }
      let lo = 0, hi = 1;
      for (let k = 0; k < 60; k++) { const mid = (lo + hi) / 2; if (need(mid) > money) hi = mid; else lo = mid; }
      const buys = rows.map((r, i) => Math.max(0, lo * want[i] - r.value));
      const spent = buys.reduce((s, b) => s + b, 0), scale = spent > 0 ? money / spent : 0;
      return buys.map(b => b * scale);
    }

    function rbCompute(items, money) {
      const g = rbGroup(items);
      const set = g.rows.filter(r => rbState.targets[r.uid] !== undefined);
      const rawSum = g.rows.reduce((s, r) => s + (rbState.targets[r.uid] !== undefined ? rbState.targets[r.uid] : r.nowPct), 0);
      g.rows.forEach(r => {
        r.rawTarget = rbState.targets[r.uid] !== undefined ? rbState.targets[r.uid] : null;
        r.target = rawSum > 0 ? (r.rawTarget !== null ? r.rawTarget : r.nowPct) / rawSum * 100 : 0;
      });
      const buys = rbSplit(g.rows, g.total, money);
      let wholeLeft = 0;
      g.rows.forEach((r, i) => {
        r.buy = buys[i];
        const price = getHoldingUnitPrice(r.asset);
        r.unit = price !== null && price > 0 ? price * getFxRateToHome(getHoldingCurrency(r.asset)) : null;
        r.qty = r.asset.assetType === "Fund" || !r.unit ? null : Math.floor(r.buy / r.unit + 1e-9);
        if (r.qty !== null) wholeLeft += r.buy - r.qty * r.unit;
      });
      const after = g.total + money;
      g.rows.forEach(r => { r.afterPct = after > 0 ? (r.value + r.buy) / after * 100 : 0; r.over = after > 0 ? (r.value - r.target / 100 * after) : 0; });
      return { rows: g.rows, total: g.total, after, rawSum, setCount: set.length, wholeLeft };
    }

    function renderRebalance(items, keepInput) {
      const box = document.getElementById("rbBody");
      if (!box) return;
      rbState.last = items;
      const inp = document.getElementById("rbAmount");
      if (inp && !keepInput && document.activeElement !== inp) inp.value = Math.round(rbState.amount);
      const esc = typeof dhEsc === "function" ? dhEsc : String, pct = (v, d) => formatNum(v, d === undefined ? 1 : d) + "%";
      if (!items || !items.length) { box.innerHTML = '<p class="text-xs text-slate-400">Add holdings above to use the rebalancing helper.</p>'; return; }

      const res = rbCompute(items, rbState.amount), money = rbState.amount;
      const rows = res.rows.map(r => {
        const off = r.nowPct - r.target, offCls = Math.abs(off) < 1 ? "text-slate-400" : (off < 0 ? "text-amber-300" : "text-cyan-300");
        let shares = '<span class="text-slate-500">' + (r.asset.assetType === "Fund" ? "Any amount" : "–") + '</span>';
        if (r.qty !== null && r.buy >= 1) shares = r.qty > 0
          ? '<span class="font-mono text-slate-200">' + r.qty + ' × ' + formatNum(r.unit, r.unit < 100 ? 2 : 0) + '</span>'
          : '<span class="text-slate-500">Less than 1 share</span>';
        return '<tr class="border-t border-slate-800">' +
          '<td class="px-2 py-1.5"><div class="font-semibold text-white">' + esc(r.asset.name) + '</div><div class="text-xs text-slate-500">' + r.asset.assetType + '</div></td>' +
          '<td class="px-2 py-1.5 text-right font-mono text-slate-300">' + formatInt(r.value) + '</td>' +
          '<td class="px-2 py-1.5 text-right font-mono text-slate-300">' + pct(r.nowPct) + '</td>' +
          '<td class="px-2 py-1.5 text-right"><input type="number" min="0" max="100" step="0.5" inputmode="decimal" aria-label="Target share for ' + esc(r.asset.name) + ' in percent" ' +
            'value="' + (r.rawTarget !== null ? r.rawTarget : "") + '" placeholder="' + formatNum(r.nowPct, 1) + '" onchange="rbSetTarget(' + r.uid + ', this.value)" ' +
            'class="w-20 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-right font-mono text-xs text-white placeholder:text-slate-600" /></td>' +
          '<td class="px-2 py-1.5 text-right font-mono ' + offCls + '">' + (off >= 0 ? "+" : "") + formatNum(off, 1) + '</td>' +
          '<td class="whitespace-nowrap px-2 py-1.5 text-right font-mono font-bold ' + (r.buy >= 1 ? "text-emerald-300" : "text-slate-500") + '">' + (r.buy >= 1 ? formatInt(r.buy) + ' ' + HOME_CUR : "–") + '</td>' +
          '<td class="whitespace-nowrap px-2 py-1.5 text-right text-xs">' + shares + '</td>' +
          '<td class="px-2 py-1.5 text-right font-mono text-white">' + pct(r.afterPct) + '</td></tr>';
      }).join("");

      const notes = [];
      if (res.setCount === 0) notes.push('No targets yet, so every holding keeps the share it has now and the money is split the same way. Type a target in the "Target" column, or press "Start from my current mix" and change the numbers.');
      else if (Math.abs(res.rawSum - 100) > 0.05) notes.push('Your targets (blank ones count as their share now) add up to <span class="font-mono text-white">' + pct(res.rawSum) + '</span>, not 100%. They are scaled so they add up to 100%.');
      const over = res.rows.filter(r => r.over > Math.max(1, res.after * 0.01));
      if (over.length && money >= 0) notes.push('Still above target after this money: ' + over.slice(0, 4).map(r => esc(r.asset.name) + ' (' + formatInt(r.over) + ' ' + HOME_CUR + ' too much)').join(", ") +
        '. New money alone cannot fix that this time. You can wait for more monthly savings to even it out, or sell some. Selling can cost a fee and, outside tax-free accounts such as an ISK, tax on the gain.');
      if (res.wholeLeft >= 1) notes.push('Only whole shares of stocks and ETFs are counted, so about <span class="font-mono text-white">' + formatInt(res.wholeLeft) + ' ' + HOME_CUR + '</span> is left over. Keep it for next month or put it in a fund.');

      box.innerHTML =
        '<div class="mb-2 flex flex-wrap gap-2">' +
          '<button type="button" onclick="rbFill(\'now\')" class="rounded-lg border border-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-300 hover:bg-slate-800">Start from my current mix</button>' +
          '<button type="button" onclick="rbFill(\'equal\')" class="rounded-lg border border-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-300 hover:bg-slate-800">Same share for each</button>' +
          '<button type="button" onclick="rbFill(\'clear\')" class="rounded-lg border border-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-300 hover:bg-slate-800">Clear targets</button>' +
        '</div>' +
        '<div class="table-scroll"><table class="w-full min-w-[820px] border-collapse text-left text-xs"><thead><tr class="text-xs text-slate-500">' +
          '<th class="px-2 py-1.5">Holding</th><th class="px-2 py-1.5 text-right">' + tr("Value") + ' (' + HOME_CUR + ')</th><th class="px-2 py-1.5 text-right">Share now</th>' +
          '<th class="px-2 py-1.5 text-right">Target %</th><th class="px-2 py-1.5 text-right" title="Share now minus target, in percentage points. Minus means below target.">Off target (points)</th><th class="px-2 py-1.5 text-right">Buy</th>' +
          '<th class="px-2 py-1.5 text-right">' + tr("Shares") + ' (' + HOME_CUR + ' ' + tr("each") + ')</th><th class="px-2 py-1.5 text-right">Share after</th>' +
        '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
        (notes.length ? '<ul class="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-300">' + notes.map(n => '<li>' + n + '</li>').join("") + '</ul>' : '') +
        '<p class="mt-2 text-xs text-slate-400">How it works: the money goes first to the holdings that are furthest below their target share, so nothing has to be sold. ' +
        'If there is money left once every holding has reached its target, the rest is split by your target mix. The target mix is your own choice; this is a calculator, not investment advice.</p>';
    }
