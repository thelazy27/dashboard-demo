    // =========================================================================
    // IMPORT FROM AVANZA OR NORDNET (My Portfolio > Accounts & tax > Trade history): reads the
    // transaction file you download from Avanza ("Exportera transaktioner") or Nordnet
    // (Transaktioner och notor > Exportera, a tab-separated UTF-16 file) and adds its buys,
    // sales and dividends to the trade history (trades.js). Which one it is comes from the column names.
    //
    // The file is read in this browser only: nothing is uploaded or sent anywhere.
    // Rows already in the trade history are skipped, so the same file (or a longer one
    // that overlaps) can be imported again. Avanza's names are matched to the
    // dashboard's securities; the choices you make are remembered for next time in
    // dashboard_trade_import_v1 (name or ISIN -> id, part of the full backup).
    // Columns are found by their names, so both the older and the newer Avanza file
    // work: Datum; Konto; Typ av transaktion; Värdepapper/beskrivning; Antal; Kurs;
    // Belopp; (Transaktionsvaluta;) Courtage; (Valutakurs;) Valuta or Instrumentvaluta; ISIN.
    // Belopp and Courtage are in SEK; Kurs is in the security's own currency.
    // Nordnet: see tiColumns. Rows Nordnet cancelled later (Makuleringsdatum) are left out.
    // =========================================================================
    const STORAGE_TRADE_IMPORT_KEY = "dashboard_trade_import_v1";
    const tiState = { names: {} };
    let tiPending = null; // the file being looked at: { rows, other, bad, accounts, fileName }

    function tiClean(d) {
      const out = { names: {} };
      Object.entries(d && d.names && typeof d.names === "object" ? d.names : {}).forEach(([k, v]) => {
        if (typeof k === "string" && k.length <= 200 && isFinite(Number(v)) && Number(v) > 0) out.names[k] = Number(v);
      });
      return out;
    }
    try { Object.assign(tiState, tiClean(JSON.parse(localStorage.getItem(STORAGE_TRADE_IMPORT_KEY) || "null"))); }
    catch (e) { console.warn("Could not load the import choices:", e); }
    function tiSave() {
      try { localStorage.setItem(STORAGE_TRADE_IMPORT_KEY, JSON.stringify({ names: tiState.names })); } catch (e) { console.warn("Could not save the import choices:", e); }
    }

    // Text of the file: UTF-16 (Nordnet), UTF-8, or the older Windows encoding if that fails.
    function tiDecode(buf) {
      let text;
      const b = new Uint8Array(buf.slice ? buf.slice(0, 4) : buf);
      // Nordnet's file is UTF-16 with a byte order mark; without one, many zero bytes give it away.
      const z = new Uint8Array(buf).subarray(0, 400), zeroOdd = z.filter((v, i) => i % 2 === 1 && v === 0).length;
      if (b[0] === 0xFF && b[1] === 0xFE || (z.length > 8 && zeroOdd > z.length / 4)) text = new TextDecoder("utf-16le").decode(buf);
      else if (b[0] === 0xFE && b[1] === 0xFF) text = new TextDecoder("utf-16be").decode(buf);
      else try { text = new TextDecoder("utf-8", { fatal: true }).decode(buf); }
      catch (e) { text = new TextDecoder("windows-1252").decode(buf); }
      return text.replace(/^\uFEFF/, "");
    }

    // Splits CSV text into rows of fields (quotes allowed), with the separator the header line uses most.
    function tiSplit(text) {
      const first = text.split(/\r?\n/, 1)[0] || "";
      const sep = [";", "\t", ","].map(s => [s, first.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
      const rows = [];
      let row = [], field = "", quoted = false;
      for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (quoted) {
          if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
          else if (c === '"') quoted = false;
          else field += c;
        } else if (c === '"' && field === "") quoted = true;
        else if (c === sep) { row.push(field); field = ""; }
        else if (c === "\n" || c === "\r") {
          if (c === "\r" && text[i + 1] === "\n") i++;
          row.push(field); rows.push(row); row = []; field = "";
        } else field += c;
      }
      if (field !== "" || row.length) { row.push(field); rows.push(row); }
      return rows.filter(r => r.some(f => f.trim() !== ""));
    }

    // "1 234,56", "-1234.5" or "1.234,56" -> number; "-" or empty -> null.
    function tiNum(s) {
      let t = String(s || "").replace(/[\s\u00a0\u202f]/g, "").replace(/\u2212/g, "-");
      if (!t || t === "-") return null;
      if (t.includes(",") && t.includes(".")) t = t.lastIndexOf(",") > t.lastIndexOf(".") ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
      else t = t.replace(",", ".");
      const n = Number(t);
      return isFinite(n) ? n : null;
    }

    // Lower case, no accents, punctuation or company-form words, so "Investor AB ser. B" matches "Investor B".
    const TI_DROP = new Set(["ab", "publ", "ser", "series", "inc", "plc", "ltd", "corp", "corporation", "co", "company", "sa", "nv", "asa", "oyj", "as", "ag", "se", "the", "class", "shares", "aktie", "aktier"]);
    const tiNorm = s => String(s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ")
      .split(" ").filter(w => w && !TI_DROP.has(w)).join(" ");

    // Finds the dashboard security for a name in the file: a remembered choice, the same name, or one name that starts the other.
    function tiGuess(name, isin, assets) {
      const byUid = new Map(assets.map(a => [a.uid, a]));
      const saved = (isin && tiState.names[isin]) || tiState.names[tiNorm(name)];
      if (saved && byUid.has(saved)) return { uid: saved, how: "saved" };
      const n = tiNorm(name);
      if (!n) return { uid: null, how: "none" };
      const same = assets.filter(a => tiNorm(a.name) === n);
      if (same.length === 1) return { uid: same[0].uid, how: "same" };
      const near = assets.filter(a => { const m = tiNorm(a.name); return m && (m.startsWith(n + " ") || n.startsWith(m + " ")); });
      if (near.length === 1) return { uid: near[0].uid, how: "guess" };
      return { uid: null, how: "none" };
    }

    // The kind of each row, from its transaction type. Avanza writes "Köp", Nordnet "KÖPT"; Nordnet's
    // English, Norwegian and Danish words are here too. null = not a trade (deposits, fees, interest).
    function tiKind(type) {
      if (/rättelse|makuler|cancel|annuller/.test(type)) return null;
      if (/^(köp|köpt|kjøp|kjøpt|køb|købt|buy|bought)\b/.test(type)) return "buy";
      if (/^(sälj|sålt|sålda|salg|solgt|sold|sell)\b/.test(type)) return "sell";
      if (/kupskatt|källskatt|kildeskat|withholding/.test(type)) return "tax";
      if (/^(utdelning|utbytte|udbytte|dividend)/.test(type)) return "div";
      return null;
    }

    // Finds the columns of an Avanza or a Nordnet file by their names. Returns null for any other file.
    function tiColumns(head) {
      const col = (...names) => {
        for (const n of names) { const i = head.findIndex(h => h === n || h.startsWith(n + " ") || h.startsWith(n + "(")); if (i >= 0) return i; }
        return -1;
      };
      // Nordnet: Id; Bokföringsdag; Affärsdag; Likviddag; Depå; Transaktionstyp; Värdepapper; ISIN; Antal; Kurs;
      // Ränta; Total Avgift; Valuta; Belopp; Valuta; ... Växlingskurs; ... Makuleringsdatum. The "Valuta" right after
      // Belopp is the currency of the amount. Kurs is in the security's own currency, which the file does not name.
      const nn = { date: col("affärsdag", "handelsdag", "trade date", "bokföringsdag", "bokføringsdag"), type: col("transaktionstyp", "transaksjonstype", "transaction type"),
        name: col("värdepapper", "verdipapir", "værdipapirer", "security"), amount: col("belopp", "beløp", "beløb", "amount") };
      if (nn.date >= 0 && nn.type >= 0 && nn.name >= 0 && nn.amount >= 0 && col("typ av transaktion") < 0 && head[nn.date] !== "datum") {
        const after = head[nn.amount + 1] || "";
        return Object.assign(nn, { broker: "Nordnet", account: col("depå", "depot", "portfolio", "konto"), qty: col("antal", "antall", "quantity"), price: col("kurs", "price"),
          fee: col("total avgift", "totala avgifter", "avgifter", "totale avgifter", "samlede afgifter", "total fees", "courtage"), cur: -1, feeCur: -1,
          amtCur: /^(valuta|currency)\b/.test(after) ? nn.amount + 1 : -1, isin: col("isin"), cancelled: col("makuleringsdatum", "makuleringsdato", "cancellation date") }, (() => {
          const f = col("total avgift", "totala avgifter", "avgifter", "totale avgifter", "samlede afgifter", "total fees", "courtage");
          return { feeCur: f >= 0 && /^(valuta|currency)\b/.test(head[f + 1] || "") ? f + 1 : -1 };
        })());
      }
      // Avanza: Datum; Konto; Typ av transaktion; Värdepapper/beskrivning; Antal; Kurs; Belopp; Courtage; Valuta; ISIN.
      const c = { broker: "Avanza", date: col("datum"), account: col("konto"), type: col("typ av transaktion", "transaktionstyp", "typ"), name: col("värdepapper/beskrivning", "värdepapper", "beskrivning"),
        qty: col("antal"), price: col("kurs"), amount: col("belopp"), fee: col("courtage"), cur: col("instrumentvaluta", "valuta"), amtCur: -1, feeCur: -1, isin: col("isin"), cancelled: -1 };
      return c.date < 0 || c.type < 0 || c.name < 0 || c.amount < 0 ? null : c;
    }

    // Reads the rows of an Avanza or Nordnet file. Returns null when it looks like neither.
    function tiParse(text) {
      const rows = tiSplit(text);
      if (rows.length < 1) return null;
      const c = tiColumns(rows[0].map(h => h.trim().toLowerCase()));
      if (!c) return null;
      const get = (r, k) => c[k] < 0 ? "" : String(r[c[k]] || "").trim();
      const out = { broker: c.broker, rows: [], other: {}, bad: 0, accounts: [] };
      const tax = [];
      rows.slice(1).forEach(r => {
        const type = get(r, "type").toLowerCase(), d = get(r, "date").slice(0, 10), name = get(r, "name"), account = get(r, "account");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !name) { out.bad++; return; }
        // A Nordnet row that was cancelled later has a cancellation date; it and the row that undoes it are both left out.
        if (get(r, "cancelled") || /makuler/.test(type)) { out.other["Cancelled (makulerad)"] = (out.other["Cancelled (makulerad)"] || 0) + 1; return; }
        const t = tiKind(type);
        if (!t) { const k = get(r, "type") || "Unknown"; out.other[k] = (out.other[k] || 0) + 1; return; }
        if (account && !out.accounts.includes(account)) out.accounts.push(account);
        const row = { t, d, name, account, isin: get(r, "isin").toUpperCase(), q: Math.abs(tiNum(get(r, "qty")) || 0), p: Math.abs(tiNum(get(r, "price")) || 0),
          amt: tiNum(get(r, "amount")), fee: Math.abs(tiNum(get(r, "fee")) || 0), cur: get(r, "cur").toUpperCase(), amtCur: get(r, "amtCur").toUpperCase() || "SEK" };
        if (row.cur === "GBX") row.cur = "GBp";
        // A fee in another currency than the amount (Nordnet names both) is turned into the amount's currency.
        const feeCur = get(r, "feeCur").toUpperCase();
        if (row.fee && feeCur && feeCur !== row.amtCur && tdCur(feeCur)) row.fee *= getFxRateToHome(feeCur) / getFxRateToHome(row.amtCur);
        if (t === "tax") { tax.push(row); return; }
        if (row.amt === null || (t !== "div" && !row.q)) { out.bad++; return; }
        out.rows.push(row);
      });
      // Foreign tax taken from a dividend is its own row: take it off the dividend of the same day and security.
      tax.forEach(x => {
        const div = out.rows.find(y => y.t === "div" && y.d === x.d && y.account === x.account && (x.isin ? y.isin === x.isin : y.name === x.name));
        if (div && x.amt < 0) { div.amt += x.amt; div.tax = (div.tax || 0) - x.amt; }
        else out.other["Utländsk källskatt"] = (out.other["Utländsk källskatt"] || 0) + 1;
      });
      out.rows = out.rows.filter(x => x.t !== "div" || x.amt > 0);
      return out;
    }

    // One file row as a trade for trades.js, or null. asset is the dashboard security it was matched to.
    function tiTrade(row, uid, asset) {
      const toHome = getFxRateToHome(row.amtCur || "SEK");
      if (row.t === "div") return tdCleanItem({ uid, t: "div", d: row.d, amt: Math.round(row.amt * toHome * 100) / 100, acct: row.account });
      // What the units cost (or brought in) without the fee. Belopp is the money that left or reached the account
      // (in SEK, or in the currency Nordnet names next to it); the fee is in the same currency.
      const fee = row.fee, money = Math.abs(row.amt), gross = row.t === "buy" ? money - fee : money + fee;
      if (!(gross > 0)) return null;
      const perUnitHome = gross / row.q * toHome;
      const x = { uid, t: row.t, d: row.d, q: row.q, fee: fee ? Math.round(fee * toHome * 100) / 100 : null, acct: row.account }; // the account keeps ISK and depå apart for the K4
      // The price's currency: from the file (Avanza), or else the security's own currency (Nordnet does not name it).
      // The second is used only if the rate it gives is near today's, so a price that was really in SEK is not misread.
      let cur = row.cur;
      if (!cur && asset && asset.raw) {
        const own = tdCur(String(asset.raw.currency || "").toUpperCase().replace("GBX", "GBp")), now = own ? getFxRateToHome(own) : 0;
        if (own && own !== HOME_CUR && row.p > 0 && now > 0) { const r = perUnitHome / row.p / now; if (r > 0.6 && r < 1.6) cur = own; }
      }
      if (row.p > 0 && tdCur(cur) && cur !== HOME_CUR) Object.assign(x, { p: row.p, cur, fx: perUnitHome / row.p }); // the rate of that day, from the amounts
      else Object.assign(x, { p: Math.round(perUnitHome * 1e6) / 1e6, cur: HOME_CUR });
      return tdCleanItem(x);
    }

    // The same trade already in the history: same security, type, day and units (or dividend amount), and the same
    // account when both name one. A trade without an account name (logged by hand, from before accounts were kept, or
    // from a file without an account column) matches one with any account, in both directions.
    const tiKey = x => [x.uid, x.t, x.d, x.t === "div" ? Math.round(x.amt) : tdRound(x.q)].join("|");
    // Takes the logged trade that x repeats out of have (key -> trades not matched yet): the same account first,
    // then one without an account, then, when x has none, any. Returns false when there is none.
    function tiTakeDup(have, x) {
      const list = have.get(tiKey(x));
      if (!list || !list.length) return false;
      let i = list.findIndex(y => (y.acct || "") === (x.acct || ""));
      if (i < 0) i = list.findIndex(y => !y.acct);
      if (i < 0 && !x.acct) i = 0;
      if (i < 0) return false;
      list.splice(i, 1);
      return true;
    }

    // The trades the file would add with the choices on screen now, and how many are already there.
    function tiPlan() {
      const p = tiPending;
      if (!p) return null;
      const ticked = new Set([...document.querySelectorAll("#tiPreview input[data-ti-account]")].filter(el => el.checked).map(el => el.dataset.tiAccount));
      const assets = getUnifiedAssets(), byName = new Map(assets.map(a => [a.name, a.uid])), byUid = new Map(assets.map(a => [a.uid, a]));
      const pick = new Map();
      document.querySelectorAll("#tiPreview input[data-ti-sec]").forEach(el => { pick.set(el.dataset.tiSec, byName.get(el.value.trim()) || null); });
      const have = new Map();
      tdState.items.forEach(x => { const k = tiKey(x); if (!have.has(k)) have.set(k, []); have.get(k).push(x); });
      const plan = { add: [], dup: 0, unmatched: 0 };
      p.rows.forEach(row => {
        if (p.accounts.length > 1 && !ticked.has(row.account)) return;
        const uid = pick.get(row.isin || row.name);
        if (!uid) { plan.unmatched++; return; }
        const x = tiTrade(row, uid, byUid.get(uid));
        if (!x) { plan.unmatched++; return; }
        if (tiTakeDup(have, x)) { plan.dup++; return; }
        plan.add.push(x);
      });
      plan.add.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : a.t === "buy" ? -1 : 1);
      return { plan, pick };
    }

    window.tiPick = async input => {
      const f = input.files[0]; input.value = "";
      if (!f) return;
      let parsed = null;
      try { parsed = tiParse(tiDecode(await f.arrayBuffer())); } catch (e) { console.warn("Could not read the file:", e); }
      if (!parsed) { tiPending = null; renderTradeImport(); showToast("That does not look like a transaction file from Avanza or Nordnet. Nothing was changed."); return; }
      tiPending = Object.assign(parsed, { fileName: f.name });
      renderTradeImport();
    };
    window.tiCancel = () => { tiPending = null; renderTradeImport(); };
    window.tiUpdateCounts = () => {
      const r = tiPlan(), el = document.getElementById("tiCounts");
      if (!r || !el) return;
      const n = { buy: 0, sell: 0, div: 0 };
      r.plan.add.forEach(x => { n[x.t]++; });
      const count = (k, one, many) => k + " " + (k === 1 ? one : many);
      el.textContent = "Ready to add: " + count(n.buy, "buy", "buys") + ", " + count(n.sell, "sale", "sales") + " and " + count(n.div, "dividend", "dividends") + "." +
        (r.plan.dup ? " " + count(r.plan.dup, "row is", "rows are") + " already in the trade history and skipped." : "") +
        (r.plan.unmatched ? " " + count(r.plan.unmatched, "row has", "rows have") + " no security chosen and " + (r.plan.unmatched === 1 ? "is" : "are") + " skipped." : "");
      document.getElementById("tiApplyBtn").disabled = !r.plan.add.length;
    };

    window.tiApply = () => {
      const r = tiPlan();
      if (!r || !r.plan.add.length) return;
      const update = document.getElementById("tiUpdate").checked;
      r.pick.forEach((uid, key) => { if (uid) tiState.names[/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(key) ? key : tiNorm(key)] = uid; });
      tiSave();
      const notes = [];
      r.plan.add.forEach(x => {
        tdKeepStart(x.uid);
        x.id = tdState.nextId++;
        tdState.items.push(x);
        if (update) tdApplyToHolding(x);
      });
      tdSave();
      if (update) savePersistedHoldings();
      const count = r.plan.add.length, p = tiPending;
      tiPending = null;
      renderCurrentPortfolioView();
      showToast("Added " + count + " rows from the " + p.broker + " file to the trade history." + (update ? " My Portfolio was updated too." : "") + " You can delete the file from your Downloads folder now.");
    };

    function renderTradeImport() {
      const box = document.getElementById("tiPreview");
      if (!box) return;
      const p = tiPending;
      box.classList.toggle("hidden", !p);
      if (!p) { box.innerHTML = ""; return; }
      const assets = getUnifiedAssets();
      const secs = new Map();
      p.rows.forEach(x => {
        const key = x.isin || x.name, s = secs.get(key) || { name: x.name, isin: x.isin, n: 0 };
        s.n++; secs.set(key, s);
      });
      const held = new Set(holdingsState.items.map(h => h.uid));
      const list = [...assets].sort((a, b) => (held.has(b.uid) - held.has(a.uid)) || a.name.localeCompare(b.name));
      const howText = { saved: "Chosen last time", same: "Same name", guess: "Best guess, check it", none: "Not found: pick one, or leave empty to skip" };
      const secRows = [...secs.entries()].sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([key, s]) => {
        const g = tiGuess(s.name, s.isin, assets), a = g.uid ? assets.find(x => x.uid === g.uid) : null;
        return '<tr class="border-t border-slate-800"><td class="px-2 py-2 text-white">' + dhEsc(s.name) + (s.isin ? '<div class="font-mono text-slate-500">' + dhEsc(s.isin) + "</div>" : "") + "</td>" +
          labTd(s.n) +
          '<td class="px-2 py-2"><input list="tiAssetList" data-ti-sec="' + dhEsc(key) + '" value="' + dhEsc(a ? a.name : "") + '" oninput="tiUpdateCounts()" aria-label="Security in the dashboard for ' + dhEsc(s.name) + '" class="w-64 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white focus:border-cyan-500 focus:outline-none">' +
          '<div class="mt-0.5 ' + (g.how === "none" ? "text-amber-300" : g.how === "guess" ? "text-amber-200" : "text-slate-500") + '">' + howText[g.how] + "</div></td></tr>";
      }).join("");
      const other = Object.entries(p.other);
      const span = p.rows.length ? p.rows.reduce((m, x) => x.d < m ? x.d : m, p.rows[0].d) + " to " + p.rows.reduce((m, x) => x.d > m ? x.d : m, p.rows[0].d) : "";
      box.innerHTML = '<p class="text-sm font-semibold text-white">Check the file before adding it</p>' +
        '<p class="mt-1 text-xs text-slate-300">' + dhEsc(p.fileName) + " (" + p.broker + "): " + p.rows.length + " buys, sales and dividends" + (span ? ", " + span : "") + "." +
        (other.length ? " Not imported (not trades): " + other.map(([k, n]) => dhEsc(k) + " " + n).join(", ") + "." : "") + (p.bad ? " " + p.bad + " rows could not be read." : "") + "</p>" +
        (p.accounts.length > 1 ? '<fieldset class="mt-3"><legend class="text-xs font-semibold text-white">Accounts to import</legend><div class="mt-1 flex flex-wrap gap-3">' +
          p.accounts.map(acc => '<label class="flex items-center gap-1.5 text-xs text-slate-300"><input type="checkbox" checked data-ti-account="' + dhEsc(acc) + '" onchange="tiUpdateCounts()"> <span>' + dhEsc(acc) + "</span></label>").join("") + "</div></fieldset>" : "") +
        '<h4 class="mt-3 text-xs font-semibold text-white">Which security is each one?</h4>' +
        '<p class="text-xs text-slate-400">Type to search. A security that is not in the dashboard: add it on My Portfolio first, then import the file again (rows added already are skipped).</p>' +
        '<datalist id="tiAssetList">' + list.map(a => '<option value="' + dhEsc(a.name) + '"></option>').join("") + "</datalist>" +
        '<div class="table-scroll mt-1" style="max-height:20rem"><table class="w-full border-collapse text-left text-xs" style="min-width:560px"><thead><tr class="text-slate-400">' + labTh("In the " + p.broker + " file") + labTh("Rows", 1) + labTh("In the dashboard") + "</tr></thead><tbody>" + secRows + "</tbody></table></div>" +
        '<fieldset class="mt-3 text-xs text-slate-300"><legend class="font-semibold text-white">Does this change My Portfolio?</legend>' +
          '<label class="mt-1 flex items-center gap-1.5"><input type="radio" name="tiKind" checked> <span>No, my holdings are already on My Portfolio: only add the trades to the history</span></label>' +
          '<label class="mt-1 flex items-center gap-1.5"><input id="tiUpdate" type="radio" name="tiKind"> <span>Yes, also update the units and prices on My Portfolio (for trades not entered there yet)</span></label></fieldset>' +
        '<p id="tiCounts" class="mt-3 text-xs text-cyan-200" aria-live="polite"></p>' +
        '<div class="mt-2 flex flex-wrap gap-2"><button id="tiApplyBtn" type="button" onclick="tiApply()" class="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-40">Add to trade history</button>' +
        '<button type="button" onclick="tiCancel()" class="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800">Cancel</button></div>' +
        '<p class="mt-2 text-xs text-slate-400">Dividends are what reached your account, with foreign tax already taken off. Prices in another currency use the exchange rate of the trade day, worked out from the amounts in the file. Check the result against ' + p.broker + ' before using it for tax.</p>';
      tiUpdateCounts();
    }
