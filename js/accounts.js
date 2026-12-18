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
    // Every type key any country uses is kept when saved (so a country switch loses nothing); the list offers the tax country's.
    const AX_TYPES = { isk: "ISK", kf: "KF (kapitalförsäkring)", depa: "Regular account (depå)", ask: "Aksjesparekonto (ASK)", ost: "Osakesäästötili", regular: "Regular account", other: "Other (pension, foreign account...)" };
    const AX_SWEDISH = () => HOME_CUR === "SEK" && TAX_COUNTRY === "SE";
    // Norway, Denmark and Finland: their account types from tax-rules.js.
    const axTypeList = () => AX_SWEDISH() ? ["isk", "kf", "depa", "other"]
      : TAX_GENERIC ? TAX_COUNTRIES[TAX_COUNTRY].accounts.map(a => a.key).concat(["other"]) : ["other"];
    const axTypeLabel = k => { const d = TAX_GENERIC ? taxAccountDef(TAX_COUNTRY, k) : null; return d ? d.label : AX_TYPES[k]; };

    function axDefaults() {
      if (TAX_GENERIC) return TAX_COUNTRIES[TAX_COUNTRY].accounts.map((a, i) => ({ id: i + 1, name: a.short, type: a.key }));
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
      axState.accounts.push({ id, name: "Account " + id, type: axTypeList()[0] });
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
    // Norway, Denmark and Finland (rules in tax-rules.js): in a regular account the tax on this year's expected dividends
    // and the tax on the gain if sold today; in the tax-favoured account the tax on the gain when taken out, and for
    // Denmark's aktiesparekonto the yearly 17% on this year's dividends (its price change is not known in advance).
    function axTaxesGeneric(groups) {
      const R = TAX_RULES, out = new Map(), lim = taxToHome(Number(R.upperFrom) || 0);
      groups.forEach(g => {
        const d = taxAccountDef(TAX_COUNTRY, g.acct.type);
        if (!d) return;
        const rate = Number(R[d.rate]) || 0, up = d.progressive ? Number(R.upperTax) || 0 : 0;
        const gain = Math.max(0, g.gain), stocks = g.value - g.fundValue;
        let year = 0, sold = 0;
        if (d.kind === "yearly") year = g.div * rate / 100;
        else if (d.kind === "regular") {
          const divBase = d.divPart ? g.div * (stocks >= g.fundValue ? (Number(R.divTaxable) || 100) / 100 : 1) : g.div;
          year = taxProgressive(divBase, rate, up, lim);
          sold = taxProgressive(d.deemedCost ? Math.min(gain, g.value * 0.8) : gain, rate, up, lim);
        } else sold = taxProgressive(gain, rate, up, lim);
        out.set(g.acct.id, { year, sold, showSold: d.kind !== "yearly" });
      });
      return out;
    }

    function axTaxes(groups) {
      if (TAX_GENERIC) return axTaxesGeneric(groups);
      if (!AX_SWEDISH() || typeof AC_RULES === "undefined") return null;
      const R = AC_RULES, wrapped = groups.filter(g => g.acct.type === "isk" || g.acct.type === "kf"), base = wrapped.reduce((s, g) => s + g.value, 0);
      const taxable = Math.max(0, base - R.taxFree), out = new Map();
      wrapped.forEach(g => out.set(g.acct.id, { year: base > 0 ? taxable * R.standardRate / 100 * g.value / base : 0, sold: 0 }));
      groups.filter(g => g.acct.type === "depa").forEach(g => out.set(g.acct.id, {
        year: g.div * R.gainsTax / 100 + g.fundValue * R.fundStandardIncome / 100 * R.gainsTax / 100,
        sold: Math.max(0, g.gain) * R.gainsTax / 100 }));
      return out;
    }

    function axGenericNote() {
      const C = TAX_COUNTRIES[TAX_COUNTRY], special = taxSpecialAccount(TAX_COUNTRY), reg = taxRegularAccount(TAX_COUNTRY);
      return "Tax a year, about: in a " + reg.short.toLowerCase() + ", the tax on this year's expected dividends; \"Tax if sold today\" is the tax on the gain since purchase. " +
        (special.kind === "yearly" ? "On the " + special.short + " the gain is taxed every year (" + formatNum(TAX_RULES[special.rate], 0) + "%), shown here on this year's expected dividends only, since the year's price change is not known yet. "
          : "On the " + special.short + " nothing is taxed while the money stays in; \"Tax if sold today\" is the tax if you took everything out now. ") +
        (TAX_COUNTRY === "NO" ? "The shielding deduction, which lowers the tax a little, is left out here. " : "") +
        C.name + ", " + TAX_RULES.year + " rules from js/tax-rules.js (change them in settings.js, taxRules). A rough estimate, not tax advice.";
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
          [...new Set(axTypeList().concat([g.acct.type]))].map(k => '<option value="' + k + '"' + (k === g.acct.type ? " selected" : "") + ">" + dhEsc(axTypeLabel(k)) + "</option>").join("") + "</select></td>" +
          labTd(g.rows.length) + labTd(formatInt(g.value)) + labTd(total > 0 ? formatNum(g.value / total * 100, 1) + "%" : "—") +
          labTd(g.known ? '<span class="' + getPctColorClass(g.gain) + '">' + ovSek(g.gain, true) + "</span>" : "—") +
          (taxes ? labTd(t ? formatInt(t.year) : "—") + labTd(t && (g.acct.type === "depa" || t.showSold) ? formatInt(t.sold) : "—") : "") +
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
        (taxes && TAX_GENERIC ? '<p class="mt-2 text-xs leading-relaxed text-slate-400">' + axGenericNote() + '</p>' : "") +
        (taxes && !TAX_GENERIC ? '<p class="mt-2 text-xs leading-relaxed text-slate-400">Tax a year, about: on an ISK or KF the standard tax of ' + formatNum(AC_RULES.standardRate, 3) + "% a year on the value above " + formatInt(AC_RULES.taxFree) + " " + HOME_CUR + " (shared by all your ISK and KF accounts, " + AC_RULES.year + " rules, worked out on today's value rather than the quarterly values Skatteverket uses). In a depå, " + AC_RULES.gainsTax + "% of this year's expected dividends plus the tax on the standard income on funds; gains there are taxed only when you sell (\"Tax if sold today\"). Change the rules in settings.js (accountTax). A rough estimate, not tax advice.</p>" : "") +
        '<p class="mt-1 text-xs text-slate-400">A holding sits in one account. If you own the same security in two accounts, choose the one with most of it.</p>';
    }
