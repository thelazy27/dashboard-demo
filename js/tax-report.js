    // =========================================================================
    // K4 TAX REPORT (My Portfolio, under the trade history): the sales you logged
    // in one year, per security, the way the Swedish K4 form asks for them
    // (försäljningspris, omkostnadsbelopp, vinst, förlust), for securities held in
    // a regular account (depå). ISK and KF need no K4. Uses the gains from
    // trades.js (average cost method). Shown when the Swedish tax rules are on
    // (taxCountry "SE" and "accountTax" in settings.js, or the setup answers) and the home currency is SEK.
    // Which securities are in a depå, and their K4 section, are saved in this
    // browser and in the full backup (backup.js).
    // =========================================================================
    const STORAGE_TAX_REPORT_KEY = "dashboard_tax_report_v1";
    const txState = { year: null, depa: {}, section: {} };
    const TX_ON = () => HOME_CUR === "SEK" && TAX_COUNTRY === "SE";
    const TX_ALL_DEPA = (SETUP_SAVED.settings || {}).account === "depa"; // the setup wizard said everything is in a depå

    function txClean(d) {
      const out = { year: null, depa: {}, section: {} };
      if (!d || typeof d !== "object") return out;
      if (/^\d{4}$/.test(String(d.year || ""))) out.year = String(d.year);
      Object.entries(d.depa && typeof d.depa === "object" ? d.depa : {}).forEach(([uid, v]) => { if (isFinite(Number(uid))) out.depa[Number(uid)] = Boolean(v); });
      Object.entries(d.section && typeof d.section === "object" ? d.section : {}).forEach(([uid, v]) => { if (isFinite(Number(uid)) && (v === "A" || v === "C")) out.section[Number(uid)] = v; });
      return out;
    }
    try { Object.assign(txState, txClean(JSON.parse(localStorage.getItem(STORAGE_TAX_REPORT_KEY) || "null"))); }
    catch (e) { console.warn("Could not load the tax report choices:", e); }
    function txSave() {
      try { localStorage.setItem(STORAGE_TAX_REPORT_KEY, JSON.stringify(txState)); }
      catch (e) { console.warn("Could not save the tax report choices:", e); }
    }

    // An imported trade's account name that says ISK or KF (kapitalförsäkring, also pension savings): not taxed on the K4.
    const txWrappedAcct = name => /\bisk\b|investeringssparkonto|\bkf\b|kapitalf[öo]rs[äa]kring|f[öo]rs[äa]kring|pension|\bips\b|\btjp\b/i.test(String(name || ""));
    // Bought or sold both on an ISK or KF and in another account (from the imported account names).
    const txMixed = uid => { const t = tdState.items.filter(x => x.uid === uid && x.t !== "div"); return t.some(x => txWrappedAcct(x.acct)) && t.some(x => !txWrappedAcct(x.acct)); };
    // Ticked or not on the report wins; otherwise the holding's account (accounts.js), otherwise the setup answer.
    // A security held both on an ISK or KF and in another account: its K4 sales are the other account's, so ticked.
    const txInDepa = uid => uid in txState.depa ? txState.depa[uid] : txMixed(uid) ? true : axIsDepa(uid) ?? TX_ALL_DEPA;
    // Section A: shares, equity and mixed funds and ETFs. Section C: interest funds (räntefonder) and bonds.
    function txSection(uid, a) {
      if (txState.section[uid]) return txState.section[uid];
      const text = a ? a.name + " " + (a.raw.category || "") : "";
      return /fixed income|ränte|räntefond|obligation|\bbond|kort ränta|penningmarknad|money market/i.test(text) && !/balanced|bland/i.test(text) ? "C" : "A";
    }

    window.txSetYear = y => { txState.year = String(y); txSave(); renderTaxReport(); };
    window.txSetDepa = (uid, on) => { txState.depa[uid] = Boolean(on); txSave(); renderTaxReport(); };
    window.txSetSection = (uid, s) => { txState.section[uid] = s === "C" ? "C" : "A"; txSave(); renderTaxReport(); };

    // Every logged sale: { uid, d, q, price (after fee), cost (null = not known), foreignNoRate }.
    // When imported trades of a security come from an ISK or KF as well as from other accounts, those ISK and KF
    // trades are left out: their sales are not on the K4 and their buys must not change the depå's average price.
    // Units the trades do not explain (the starting position) cannot be placed in one account then, so they are left
    // out too, and a sale they would have covered gets the 20% rule.
    function txSales() {
      const out = [];
      [...new Set(tdState.items.filter(x => x.t === "sell").map(x => x.uid))].forEach(uid => {
        const l = tdLedger(uid), mixed = txMixed(uid);
        const ledger = mixed ? { rows: l.rows.filter(r => r.t !== "start" && !txWrappedAcct(r.acct)) } : l, g = tdGains(ledger).gains;
        ledger.rows.filter(r => r.t === "sell").forEach(r => {
          const x = tdState.items.find(y => y.id === r.id), gain = g.get(r.id);
          out.push({ uid, d: r.d, q: r.q, price: r.home, cost: gain === null || gain === undefined ? null : r.home - gain, foreignNoRate: x.cur !== HOME_CUR && !x.fx, split: mixed });
        });
      });
      return out;
    }

    // One K4 row per security and section for the year. Without a known cost, section A uses the 20% rule
    // (schablonmetoden: the cost is 20% of the sale price), which Skatteverket allows for listed shares and funds.
    function txRows(year) {
      const assets = new Map(getUnifiedAssets().map(a => [a.uid, a])), rows = new Map();
      txSales().filter(s => s.d.slice(0, 4) === year && txInDepa(s.uid)).forEach(s => {
        const a = assets.get(s.uid), sec = txSection(s.uid, a), key = s.uid + sec;
        const row = rows.get(key) || { uid: s.uid, name: a ? a.name : "Removed security", sec, q: 0, price: 0, cost: 0, schablon: false, unknown: false, noRate: false, cheaper20: false, split: false };
        let cost = s.cost;
        if (cost === null) { if (sec === "A") { cost = 0.2 * s.price; row.schablon = true; } else row.unknown = true; }
        row.q += s.q; row.price += s.price; row.cost += cost || 0; row.noRate = row.noRate || s.foreignNoRate; row.split = row.split || s.split;
        rows.set(key, row);
      });
      return [...rows.values()].map(r => {
        r.price = Math.round(r.price); r.cost = Math.round(r.cost);
        r.gain = Math.max(0, r.price - r.cost); r.loss = Math.max(0, r.cost - r.price);
        r.cheaper20 = r.sec === "A" && !r.schablon && !r.unknown && r.cost < 0.2 * r.price; // the 20% rule would give a smaller gain
        return r;
      }).sort((x, y) => x.sec < y.sec ? -1 : x.sec > y.sec ? 1 : x.name.localeCompare(y.name));
    }

    function txText(year, rows) {
      const line = r => [r.sec, formatNum(r.q, r.q % 1 ? 2 : 0), r.name, r.price, r.cost, r.gain || "", r.loss || ""].join("\t");
      return "K4 " + year + " (from the dashboard's trade history, check against your broker)\nSection\tAntal\tBeteckning\tFörsäljningspris\tOmkostnadsbelopp\tVinst\tFörlust\n" + rows.map(line).join("\n");
    }
    window.txCopy = () => {
      const rows = txRows(txState.year), text = txText(txState.year, rows);
      (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => showToast("Copied. Paste it into a note or a spreadsheet."), () => showToast("Could not copy. Use Download instead."));
    };
    window.txDownload = () => {
      const rows = txRows(txState.year), q = v => '"' + String(v).replace(/"/g, '""') + '"';
      const csv = "\ufeff" + [["Section", "Antal", "Beteckning", "Försäljningspris", "Omkostnadsbelopp", "Vinst", "Förlust"].join(";")]
        .concat(rows.map(r => [r.sec, String(r.q).replace(".", ","), q(r.name), r.price, r.cost, r.gain || "", r.loss || ""].join(";"))).join("\r\n");
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })), a = document.createElement("a");
      a.href = url; a.download = "k4_" + txState.year + ".csv"; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    function renderTaxReport() {
      const panel = document.getElementById("txPanel");
      if (!panel) return;
      panel.classList.toggle("hidden", !TX_ON());
      if (!TX_ON()) return;
      const body = document.getElementById("txBody"), sales = txSales();
      if (!sales.length) { body.innerHTML = '<p class="rounded-xl border border-dashed border-slate-700 px-4 py-6 text-center text-xs text-slate-400">No sales logged yet. Log your sales in the trade history above; they show up here, ready for the K4 form.</p>'; return; }
      const years = [...new Set(sales.map(s => s.d.slice(0, 4)))].sort().reverse();
      if (!years.includes(txState.year)) txState.year = years.includes(String(new Date().getFullYear() - 1)) ? String(new Date().getFullYear() - 1) : years[0];
      const assets = new Map(getUnifiedAssets().map(a => [a.uid, a]));
      const sold = [...new Set(sales.filter(s => s.d.slice(0, 4) === txState.year).map(s => s.uid))];
      const pick = '<label class="flex items-center gap-2 text-xs text-slate-300"><span>Sales in</span><select onchange="txSetYear(this.value)" class="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white focus:border-cyan-500 focus:outline-none">' +
        years.map(y => '<option' + (y === txState.year ? " selected" : "") + ">" + y + "</option>").join("") + "</select></label>";
      const where = sold.map(uid => {
        const a = assets.get(uid), name = dhEsc(a ? a.name : "Removed security"), sec = txSection(uid, a);
        return '<tr class="border-t border-slate-800"><td class="px-2 py-2 text-white">' + name + '</td><td class="px-2 py-2"><label class="flex items-center gap-1.5 text-slate-300"><input type="checkbox"' + (txInDepa(uid) ? " checked" : "") + ' onchange="txSetDepa(' + uid + ', this.checked)" aria-label="' + name + ' is in a regular account (depå)"> <span>Regular account (depå)</span></label></td>' +
          '<td class="px-2 py-2"><select onchange="txSetSection(' + uid + ', this.value)" aria-label="K4 section for ' + name + '" class="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"><option value="A"' + (sec === "A" ? " selected" : "") + '>A: shares, equity and mixed funds</option><option value="C"' + (sec === "C" ? " selected" : "") + ">C: interest funds and bonds</option></select></td></tr>";
      }).join("");
      const rows = txRows(txState.year);
      const sum = (sec, k) => rows.filter(r => r.sec === sec).reduce((s, r) => s + r[k], 0);
      const k4 = rows.map(r => '<tr class="border-t border-slate-800"><td class="px-2 py-2 font-mono text-slate-300">' + r.sec + "</td>" + labTd(formatNum(r.q, r.q % 1 ? 2 : 0)) + '<td class="px-2 py-2 text-white">' + dhEsc(r.name) + (r.schablon ? ' <span class="text-amber-300">(20% rule)</span>' : "") + (r.unknown ? ' <span class="text-amber-300">(cost not known)</span>' : "") + (r.noRate ? ' <span class="text-amber-300">(today\'s exchange rate)</span>' : "") + "</td>" +
        labTd(formatInt(r.price)) + labTd(formatInt(r.cost)) + labTd(r.gain ? '<span class="text-emerald-300">' + formatInt(r.gain) + "</span>" : "") + labTd(r.loss ? '<span class="text-rose-300">' + formatInt(r.loss) + "</span>" : "") + "</tr>").join("");
      const notes = [];
      if (rows.some(r => r.schablon)) notes.push("(20% rule): the price you paid is not known, so the cost is 20% of the sale price (schablonmetoden). Skatteverket allows it for listed shares and funds, but the real price you paid often gives a smaller gain. Enter it if you can.");
      if (rows.some(r => r.cheaper20)) notes.push("For " + rows.filter(r => r.cheaper20).map(r => dhEsc(r.name)).join(", ") + ", the 20% rule gives a smaller gain than the price you paid. You may use whichever is better for you.");
      if (rows.some(r => r.unknown)) notes.push("(cost not known): the price you paid is missing and the 20% rule only applies to section A, so the cost is left at 0. Enter the price you paid in the holdings table or the trade history.");
      if (rows.some(r => r.split)) notes.push("For " + rows.filter(r => r.split).map(r => dhEsc(r.name)).join(", ") + ", you also traded it on an ISK or KF. Those trades are left out here: only the sales and buys in your other accounts count for the K4 and the average price.");
      if (rows.some(r => r.noRate)) notes.push("(today's exchange rate): a sale or purchase in another currency has no exchange rate, so today's rate is used. Enter the rate from your contract note (avräkningsnota) in the trade history.");
      body.innerHTML = '<div class="flex flex-wrap items-center justify-between gap-2">' + pick + '<div class="flex gap-2"><button type="button" onclick="txCopy()" class="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800">Copy as text</button><button type="button" onclick="txDownload()" class="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800">Download (CSV)</button></div></div>' +
        '<h4 class="mt-3 text-xs font-semibold text-white">Where were they held?</h4><p class="text-xs text-slate-400">Only sales in a regular account (depå) go on the K4. Sales on an ISK or in a KF are not taxed this way, so leave those unticked.</p>' +
        '<div class="table-scroll mt-1"><table class="w-full border-collapse text-left text-xs" style="min-width:560px"><tbody>' + where + "</tbody></table></div>" +
        (rows.length ? '<h4 class="mt-4 text-xs font-semibold text-white">K4 for ' + txState.year + '</h4>' +
          '<div class="table-scroll mt-1"><table class="w-full border-collapse text-left text-xs" style="min-width:680px"><thead><tr class="text-slate-400">' + labTh("Section") + labTh("Units (antal)", 1) + labTh("Security (beteckning)") + labTh("Sale price (försäljningspris)", 1) + labTh("Cost (omkostnadsbelopp)", 1) + labTh("Gain (vinst)", 1) + labTh("Loss (förlust)", 1) + "</tr></thead><tbody>" + k4 + "</tbody></table></div>" +
          '<div class="mt-3 grid gap-3 sm:grid-cols-2">' + ["A", "C"].filter(s => rows.some(r => r.sec === s)).map(s => '<div class="rounded-xl border border-slate-800 p-3 text-xs"><div class="font-semibold text-white">Section ' + s + '</div><div class="mt-1 text-slate-300">Total gains <span class="font-mono text-emerald-300">' + ovSek(sum(s, "gain")) + '</span></div><div class="text-slate-300">Total losses <span class="font-mono text-rose-300">' + ovSek(sum(s, "loss")) + '</span></div><div class="text-slate-300">Net <span class="font-mono ' + getPctColorClass(sum(s, "gain") - sum(s, "loss")) + '">' + ovSek(sum(s, "gain") - sum(s, "loss"), true) + "</span></div></div>").join("") + "</div>" +
          (notes.length ? '<div class="mt-3 space-y-1 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-100">' + notes.map(n => "<p>" + n + "</p>").join("") + "</div>" : "")
          : '<p class="mt-3 text-xs text-slate-400">None of the sales in ' + txState.year + " is ticked as held in a regular account, so there is nothing for the K4.</p>") +
        '<p class="mt-3 text-xs text-slate-400">Amounts in whole kronor. Sale price is after the fee; cost is the average price paid (average cost method), fees included. In section A, losses are first set off against gains, and 70% of a loss that is left can be deducted from other capital income. Swedish brokers usually report your sales to Skatteverket, so they are often filled in already: compare with them. A tool, not tax advice.</p>';
    }
