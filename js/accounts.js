    // =========================================================================
    // ACCOUNTS (My Portfolio, under the holdings form): which account each holding
    // is in (ISK, KF, regular depå, or your own, such as a partner's ISK), the
    // value and gain per account, and a rough yearly tax per account with the
    // Swedish rules from account-compare.js. A holding sits in one account; the
    // K4 tax report (tax-report.js) uses the depå ones.
    // Saved in this browser (accounts and which holding is where, not in the
    // holdings themselves) and in the full backup (backup.js).
    // =========================================================================
    const STORAGE_ACCOUNTS_KEY = "dashboard_accounts_v1";
    const AX_TYPES = { isk: "ISK", kf: "KF (kapitalförsäkring)", depa: "Regular account (depå)", other: "Other (pension, foreign account...)" };
    const AX_SWEDISH = () => HOME_CUR === "SEK" && SETTINGS.accountTax !== false;

    function axDefaults() {
      if (!AX_SWEDISH()) return [{ id: 1, name: "Main account", type: "other" }];
      return [{ id: 1, name: "ISK", type: "isk" }, { id: 2, name: "KF", type: "kf" }, { id: 3, name: "Depå", type: "depa" }];
    }
    // The account a holding without a choice is in: the setup wizard's answer, otherwise the first one.
    function axDefaultId() {
      const want = (SETUP_SAVED.settings || {}).account, hit = axState.accounts.find(a => a.type === want);
      return (hit || axState.accounts[0]).id;
    }

    function axClean(d) {
      const out = { accounts: [], assign: {} };
      (d && Array.isArray(d.accounts) ? d.accounts : []).forEach(a => {
        const id = Number(a && a.id), name = String((a && a.name) || "").trim().slice(0, 40);
        if (id > 0 && name && !out.accounts.some(x => x.id === id)) out.accounts.push({ id, name, type: AX_TYPES[a.type] ? a.type : "other" });
      });
      if (!out.accounts.length) out.accounts = axDefaults();
      Object.entries(d && d.assign && typeof d.assign === "object" ? d.assign : {}).forEach(([uid, id]) => {
        if (isFinite(Number(uid)) && out.accounts.some(a => a.id === Number(id))) out.assign[Number(uid)] = Number(id);
      });
      return out;
    }
    let axState = axClean(null);
    try { axState = axClean(JSON.parse(localStorage.getItem(STORAGE_ACCOUNTS_KEY) || "null")); }
    catch (e) { console.warn("Could not load the accounts:", e); }
    function axSave() {
      try { localStorage.setItem(STORAGE_ACCOUNTS_KEY, JSON.stringify(axState)); }
      catch (e) { console.warn("Could not save the accounts:", e); }
    }

    const axOf = uid => axState.accounts.find(a => a.id === axState.assign[uid]) || axState.accounts.find(a => a.id === axDefaultId());
    // For the K4 report: true or false when the holding's account says it, null when it is "other".
    function axIsDepa(uid) { const a = axOf(uid); return a.type === "depa" ? true : a.type === "isk" || a.type === "kf" ? false : null; }

    window.axAssign = (uid, id) => { axState.assign[uid] = Number(id); axSave(); renderCurrentPortfolioView(); };
    window.axRename = (id, name) => {
      const a = axState.accounts.find(x => x.id === id), n = String(name || "").trim().slice(0, 40);
      if (!a) return;
      if (n) a.name = n;
      axSave(); renderCurrentPortfolioView();
    };
    window.axSetType = (id, type) => { const a = axState.accounts.find(x => x.id === id); if (a && AX_TYPES[type]) { a.type = type; axSave(); renderCurrentPortfolioView(); } };
    window.axAdd = () => {
      const id = Math.max(0, ...axState.accounts.map(a => a.id)) + 1;
      axState.accounts.push({ id, name: "Account " + id, type: AX_SWEDISH() ? "isk" : "other" });
      axSave(); renderCurrentPortfolioView();
      document.getElementById("axName-" + id)?.select();
    };
    window.axDelete = id => {
      if (axState.accounts.length < 2) return;
      const a = axState.accounts.find(x => x.id === id), used = Object.values(axState.assign).filter(v => v === id).length;
      if (!a || !confirm("Delete the account " + a.name + "?" + (used ? " Its " + used + (used === 1 ? " holding moves" : " holdings move") + " to " + axState.accounts.find(x => x.id !== id).name + "." : "") + " Your holdings are not removed.")) return;
      axState.accounts = axState.accounts.filter(x => x.id !== id);
      const to = axState.accounts[0].id;
      Object.keys(axState.assign).forEach(uid => { if (axState.assign[uid] === id) axState.assign[uid] = to; });
      axSave(); renderCurrentPortfolioView();
    };

    // Rough yearly tax per account (Swedish rules, AC_RULES in account-compare.js):
    // ISK and KF: the standard tax on the value above the tax-free amount, shared by all ISK and KF accounts.
    // Depå: 30% of the dividends, plus 30% of the standard income on funds and ETFs; gains are taxed only when sold.
    function axTaxes(groups) {
      if (!AX_SWEDISH() || typeof AC_RULES === "undefined") return null;
      const R = AC_RULES, wrapped = groups.filter(g => g.acct.type === "isk" || g.acct.type === "kf"), base = wrapped.reduce((s, g) => s + g.value, 0);
      const taxable = Math.max(0, base - R.taxFree), out = new Map();
      wrapped.forEach(g => out.set(g.acct.id, { year: base > 0 ? taxable * R.standardRate / 100 * g.value / base : 0, sold: 0 }));
      groups.filter(g => g.acct.type === "depa").forEach(g => out.set(g.acct.id, {
        year: g.div * R.gainsTax / 100 + g.fundValue * R.fundStandardIncome / 100 * R.gainsTax / 100,
        sold: Math.max(0, g.gain) * R.gainsTax / 100 }));
      return out;
    }

    function renderAccounts(rows) {
      const box = document.getElementById("axBody");
      if (!box) return;
      const held = (rows || []).filter(r => r.qty > 0);
      const groups = axState.accounts.map(acct => {
        const in_ = held.filter(r => axOf(r.asset.uid).id === acct.id), known = in_.filter(r => r.gainSek !== null);
        return { acct, rows: in_, value: in_.reduce((s, r) => s + r.valueSek, 0), gain: known.reduce((s, r) => s + r.gainSek, 0), known: known.length,
          div: in_.reduce((s, r) => s + r.annualDivSek, 0), fundValue: in_.filter(r => r.asset.assetType !== "Stock").reduce((s, r) => s + r.valueSek, 0) };
      });
      const total = groups.reduce((s, g) => s + g.value, 0), taxes = axTaxes(groups);
      const inp = "rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white focus:border-cyan-500 focus:outline-none";
      const summary = groups.map(g => {
        const t = taxes && taxes.get(g.acct.id);
        return '<tr class="border-t border-slate-800"><td class="px-2 py-2"><input id="axName-' + g.acct.id + '" value="' + dhEsc(g.acct.name) + '" aria-label="Account name" onchange="axRename(' + g.acct.id + ', this.value)" class="w-40 ' + inp + '"></td>' +
          '<td class="px-2 py-2"><select onchange="axSetType(' + g.acct.id + ', this.value)" aria-label="Account type for ' + dhEsc(g.acct.name) + '" class="' + inp + '">' +
          Object.entries(AX_TYPES).filter(([k]) => AX_SWEDISH() || k === "other").map(([k, l]) => '<option value="' + k + '"' + (k === g.acct.type ? " selected" : "") + ">" + l + "</option>").join("") + "</select></td>" +
          labTd(g.rows.length) + labTd(formatInt(g.value)) + labTd(total > 0 ? formatNum(g.value / total * 100, 1) + "%" : "—") +
          labTd(g.known ? '<span class="' + getPctColorClass(g.gain) + '">' + ovSek(g.gain, true) + "</span>" : "—") +
          (taxes ? labTd(t ? formatInt(t.year) : "—") + labTd(t && g.acct.type === "depa" ? formatInt(t.sold) : "—") : "") +
          '<td class="px-2 py-2 text-right">' + (axState.accounts.length > 1 ? '<button type="button" onclick="axDelete(' + g.acct.id + ')" class="text-xs text-slate-400 hover:text-rose-300">Delete</button>' : "") + "</td></tr>";
      }).join("");
      const pick = held.map(r => '<tr class="border-t border-slate-800"><td class="px-2 py-1.5 text-slate-200">' + dhEsc(r.asset.name) + '</td><td class="px-2 py-1.5 text-right font-mono text-slate-300">' + formatInt(r.valueSek) + '</td><td class="px-2 py-1.5 text-right"><select onchange="axAssign(' + r.asset.uid + ', this.value)" aria-label="Account for ' + dhEsc(r.asset.name) + '" class="' + inp + '">' +
        axState.accounts.map(a => '<option value="' + a.id + '"' + (a.id === axOf(r.asset.uid).id ? " selected" : "") + ">" + dhEsc(a.name) + "</option>").join("") + "</select></td></tr>").join("");
      box.innerHTML = '<div class="table-scroll" style="max-height:none"><table class="w-full border-collapse text-left text-xs" style="min-width:' + (taxes ? 860 : 640) + 'px"><thead><tr class="text-slate-400">' + labTh("Account") + labTh("Type") + labTh("Holdings", 1) + labTh("Value (" + HOME_CUR + ")", 1) + labTh("Share", 1) + labTh("Gain since purchase", 1) +
        (taxes ? labTh("Tax a year, about", 1) + labTh("Tax if sold today", 1) : "") + labTh("") + "</tr></thead><tbody>" + summary + "</tbody></table></div>" +
        '<button type="button" onclick="axAdd()" class="mt-2 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800">+ Add an account</button>' +
        (held.length ? '<details class="mt-3"' + (Object.keys(axState.assign).length ? "" : " open") + '><summary class="cursor-pointer text-xs font-semibold text-cyan-300">Choose the account for each holding</summary>' +
          '<div class="table-scroll mt-2" style="max-height:320px"><table class="w-full border-collapse text-left text-xs" style="min-width:420px"><thead><tr class="text-slate-400">' + labTh("Holding") + labTh("Value (" + HOME_CUR + ")", 1) + labTh("Account", 1) + "</tr></thead><tbody>" + pick + "</tbody></table></div></details>"
          : '<p class="mt-2 text-xs text-slate-400">Add holdings above, then choose the account each one is in.</p>') +
        (taxes ? '<p class="mt-2 text-xs leading-relaxed text-slate-400">Tax a year, about: on an ISK or KF the standard tax of ' + formatNum(AC_RULES.standardRate, 3) + "% a year on the value above " + formatInt(AC_RULES.taxFree) + " " + HOME_CUR + " (shared by all your ISK and KF accounts, " + AC_RULES.year + " rules, worked out on today's value rather than the quarterly values Skatteverket uses). In a depå, " + AC_RULES.gainsTax + "% of this year's expected dividends plus the tax on the standard income on funds; gains there are taxed only when you sell (\"Tax if sold today\"). Change the rules in settings.js (accountTax). A rough estimate, not tax advice.</p>" : "") +
        '<p class="mt-1 text-xs text-slate-400">A holding sits in one account. If you own the same security in two accounts, choose the one with most of it.</p>';
    }
