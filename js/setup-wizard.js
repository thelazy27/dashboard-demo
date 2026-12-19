    // =========================================================================
    // FIRST-RUN SETUP WIZARD: a new user picks country, currency, broker and
    // account type, adds their holdings and monthly saving, all in the browser.
    // Answers are saved under STORAGE_SETUP_KEY (read by state.js at startup,
    // where they win over settings.js). Holdings go to the normal holdings key.
    // It opens by itself only on a fresh browser with no holdings saved, unless
    // settings.js has "setupWizard": false. The Setup button in the header reopens it.
    // =========================================================================
    const SU_STEPS = ["Welcome", "Country and currency", "Broker and account", "Your holdings", "Monthly saving", "Done"];
    // Countries with built-in tax rules (js/tax-rules.js) have tax: true; for the rest the tax parts are switched off.
    const SU_COUNTRIES = {
      SE: { label: "Sweden", cur: "SEK", short: "kr", tax: true },
      NO: { label: "Norway", cur: "NOK", short: "kr", tax: true },
      DK: { label: "Denmark", cur: "DKK", short: "kr", tax: true },
      FI: { label: "Finland", cur: "EUR", short: "€", tax: true },
      EU: { label: "Another euro country", cur: "EUR", short: "€" },
      US: { label: "United States", cur: "USD", short: "$" },
      OTHER: { label: "Somewhere else", cur: "USD", short: "$" }
    };
    const SU_CURRENCIES = [["SEK", "Swedish kronor (SEK)", "kr"], ["NOK", "Norwegian kroner (NOK)", "kr"], ["DKK", "Danish kroner (DKK)", "kr"], ["EUR", "Euro (EUR)", "€"], ["USD", "US dollars (USD)", "$"]];
    // The account types of a country (tax-rules.js), plus "a mix of these".
    const suAccounts = country => (TAX_COUNTRIES[country] ? TAX_COUNTRIES[country].accounts.map(a => [a.key, a.label, a.about]) : []).concat([["mix", "A mix of these",
      country === "SE" ? "The Savings Plan then starts with ISK tax on. You can switch it there, and compare the three on the Savings Plan tab."
        : suL("The Savings Plan then starts with the " + ((taxSpecialAccount(country) || {}).short || "tax-favoured account") + ". You can switch it there, and compare the accounts on the Savings Plan tab.",
          "Sparplanen börjar då med " + ((taxSpecialAccount(country) || {}).short || "det skattegynnade kontot") + ". Du kan byta där och jämföra kontona under fliken Sparplan.")]]);
    const su = { step: 0, answers: null, search: "", changed: false };
    // Fixed texts are translated by js/i18n.js through js/lang-sv.js. Sentences built from names or
    // numbers are written in both languages here (suL), because they cannot be matched exactly.
    const suL = (en, sv) => (typeof I18N_LANG !== "undefined" && I18N_LANG === "sv" ? sv : en);
    const suTr = s => (typeof tr === "function" ? tr(s) : s);

    const suEsc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const suHasSavedHoldings = () => { try { return Boolean(localStorage.getItem(STORAGE_HOLDINGS_KEY)); } catch (e) { return false; } };
    const suAssetName = uid => (getUnifiedAssets().find(a => a.uid === uid) || {}).name || "Security #" + uid;

    // The answers start from what is in use now: earlier wizard answers, otherwise settings.js.
    function suStartAnswers() {
      const s = SETUP_SAVED.settings;
      const cur = HOME_CUR;
      const country = TAX_COUNTRY && TAX_COUNTRY !== "SE" ? TAX_COUNTRY
        : !TAX_COUNTRY ? (cur === "EUR" ? "EU" : cur === "USD" ? "US" : "OTHER") : (cur === "SEK" ? "SE" : cur === "EUR" ? "EU" : "US");
      const keys = suAccounts(country).map(x => x[0]);
      return { country, homeCurrency: cur, currencyShort: CUR_SHORT, avanza: USES_AVANZA, broker: USES_AVANZA ? "" : String(SETTINGS.broker || ""),
        account: keys.includes(s.account) ? s.account : country === "SE" ? (SETTINGS.iskTax === false && s.swedishTax !== false ? "depa" : "isk") : (keys[0] || ""),
        monthly: Math.round(typeof bnState !== "undefined" ? bnState.monthly : 3000) };
    }

    window.suOpen = function (step = 0) {
      su.answers = suStartAnswers();
      su.step = step; su.search = ""; su.changed = false;
      const modal = document.getElementById("setupWizardModal");
      if (!modal) return;
      modal.classList.remove("hidden"); modal.classList.add("flex");
      suRender();
      modal.querySelector("#suNav button:last-child")?.focus();
    };

    function suClose() {
      const modal = document.getElementById("setupWizardModal");
      if (modal) { modal.classList.add("hidden"); modal.classList.remove("flex"); }
    }

    // Skipping also counts as done, so the wizard does not open by itself again.
    window.suSkip = function () {
      suSaveAnswers(false);
      suClose();
      if (su.changed) window.location.reload();
    };

    function suSaveAnswers(withSettings) {
      const prev = SETUP_SAVED.settings;
      const a = su.answers, sweden = a.country === "SE", taxed = Boolean(SU_COUNTRIES[a.country].tax);
      const settings = withSettings ? {
        homeCurrency: a.homeCurrency, currencyShort: a.currencyShort, broker: a.avanza ? "Avanza" : a.broker,
        taxCountry: taxed ? a.country : "", swedishTax: sweden, account: taxed ? a.account : "", iskTax: sweden && a.account !== "depa"
      } : prev;
      try { localStorage.setItem(STORAGE_SETUP_KEY, JSON.stringify({ done: true, settings })); } catch (e) { console.warn("Could not save the setup answers:", e); }
    }

    window.suGo = function (delta) {
      su.step = Math.max(0, Math.min(SU_STEPS.length - 1, su.step + delta));
      suRender();
      document.getElementById("suBody")?.scrollTo(0, 0);
    };

    window.suFinish = function () {
      const a = su.answers, before = JSON.stringify(SETUP_SAVED.settings);
      suSaveAnswers(true);
      // The monthly saving is the same number on My Portfolio (buy list) and in the Savings Plan.
      if (typeof bnSetMonthly === "function") bnSetMonthly(a.monthly);
      if (typeof spState !== "undefined") {
        spState.monthly = a.monthly;
        const def = taxAccountDef(a.country, a.account);
        if (a.country === "SE") spState.isk = a.account !== "depa";
        else if (SU_COUNTRIES[a.country].tax) { spState.isk = true; spState.acct = def ? a.account : ((taxSpecialAccount(a.country) || {}).key || ""); }
        else spState.isk = false;
        spSave();
      }
      let after = null;
      try { after = JSON.stringify(setupClean(JSON.parse(localStorage.getItem(STORAGE_SETUP_KEY))).settings); } catch (e) {}
      suClose();
      // Currency and broker are read once at startup, so a change needs a reload.
      if (after !== before || su.changed) {
        try { sessionStorage.setItem("dashboard_setup_just_done", "1"); } catch (e) {}
        window.location.reload();
      }
      else { switchTab("holdings"); showToast("Setup saved."); }
    };

    window.suSet = function (key, value) {
      const a = su.answers;
      if (key === "country") {
        a.country = value;
        a.homeCurrency = SU_COUNTRIES[value].cur;
        a.currencyShort = SU_COUNTRIES[value].short;
        if (value !== "SE") a.avanza = false;
        const keys = suAccounts(value).map(x => x[0]);
        if (!keys.includes(a.account)) a.account = keys[0] || "";
      } else if (key === "homeCurrency") {
        a.homeCurrency = value;
        a.currencyShort = (SU_CURRENCIES.find(c => c[0] === value) || [0, 0, value])[2];
      } else if (key === "avanza") a.avanza = value === "yes";
      else if (key === "broker") { a.broker = String(value).slice(0, 40); return; }
      else if (key === "account") a.account = value;
      else if (key === "monthly") { const n = Number(String(value).replace(/[\s,]/g, "")); a.monthly = isFinite(n) && n >= 0 ? Math.min(n, 10000000) : 0; suRenderMonthlyHint(); return; }
      suRender();
    };

    // ---- Holdings step: search the securities list, add with a quantity. ----
    window.suSearch = function (v) {
      su.search = String(v).trim();
      const box = document.getElementById("suMatches");
      if (box) box.innerHTML = suMatchesHtml();
    };

    window.suAdd = function (uid) {
      if (!holdingsState.items.find(x => x.uid === uid)) holdingsState.items.push({ uid, qty: 0 });
      savePersistedHoldings();
      su.changed = true;
      su.search = "";
      suRender();
      document.getElementById("suQty-" + uid)?.focus();
    };

    window.suQty = function (uid, v) {
      const h = holdingsState.items.find(x => x.uid === uid);
      if (!h) return;
      h.qty = Math.max(0, parseFloat(String(v).replace(/\s/g, "").replace(",", ".")) || 0);
      savePersistedHoldings();
      su.changed = true;
    };

    window.suRemove = function (uid) {
      holdingsState.items = holdingsState.items.filter(x => x.uid !== uid);
      savePersistedHoldings();
      su.changed = true;
      suRender();
    };

    window.suAvanzaImport = function () {
      suSaveAnswers(true);
      suClose();
      document.getElementById("openDataSyncModalBtn")?.click();
    };

    function suMatchesHtml() {
      const q = su.search.toLowerCase();
      if (q.length < 2) return '<p class="text-xs text-slate-400">Type at least two letters of the name.</p>';
      const owned = new Set(holdingsState.items.map(h => h.uid));
      const hits = getUnifiedAssets().filter(a => !owned.has(a.uid) &&
        a.name.toLowerCase().includes(q)).slice(0, 8);
      if (!hits.length) return '<p class="text-xs text-slate-400">Nothing found. You can add a security that is missing later, in Data Sync in the header.</p>';
      return hits.map(a => '<button type="button" onclick="suAdd(' + a.uid + ')" class="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-left text-sm text-slate-200 hover:border-cyan-500/60 hover:bg-slate-800">' +
        '<span>' + suEsc(a.name) + '</span>' +
        '<span class="shrink-0 rounded px-1.5 py-0.5 text-xs ' + (TYPE_BADGE_CLASSES[a.assetType] || "") + '">' + suEsc(a.assetType) + '</span></button>').join("");
    }

    function suHoldingsListHtml() {
      if (!holdingsState.items.length) return '<p class="text-sm text-slate-400">No holdings yet.</p>';
      return '<div class="table-scroll"><table class="w-full text-sm"><thead><tr class="text-left text-xs text-slate-400"><th class="py-1.5 pr-2">Security</th><th class="py-1.5 pr-2">How many you own</th><th class="py-1.5"></th></tr></thead><tbody>' +
        holdingsState.items.map(h => '<tr class="border-t border-slate-800"><td class="py-1.5 pr-2 text-slate-200">' + suEsc(suAssetName(h.uid)) + '</td>' +
          '<td class="py-1.5 pr-2"><input id="suQty-' + h.uid + '" type="text" inputmode="decimal" value="' + (h.qty || "") + '" placeholder="0" oninput="suQty(' + h.uid + ', this.value)" aria-label="' + suEsc(suL("Number of " + suAssetName(h.uid) + " you own", "Antal " + suAssetName(h.uid) + " du äger")) + '" class="w-28 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-sm text-white"></td>' +
          '<td class="py-1.5 text-right"><button type="button" onclick="suRemove(' + h.uid + ')" class="rounded px-2 py-1 text-xs text-slate-400 hover:text-rose-300">Remove</button></td></tr>').join("") +
        '</tbody></table></div>';
    }

    function suRenderMonthlyHint() {
      const el = document.getElementById("suMonthlyHint");
      if (!el) return;
      const m = su.answers.monthly, yearly = m * 12;
      const cur = su.answers.homeCurrency;
      el.textContent = m > 0 ? suL("That is " + formatNum(yearly, 0) + " " + cur + " a year, or " + formatNum(yearly * 10, 0) + " " + cur + " in ten years before any growth.",
        "Det blir " + formatNum(yearly, 0) + " " + cur + " om året, eller " + formatNum(yearly * 10, 0) + " " + cur + " på tio år, före avkastning.") : "Fine to leave at 0 if you do not save every month.";
    }

    // ---- Rendering ----
    const suChoice = (key, value, label, active, note) =>
      '<button type="button" onclick="suSet(\'' + key + '\', \'' + value + '\')" aria-pressed="' + active + '" class="w-full rounded-xl border px-4 py-3 text-left transition ' +
      (active ? "border-cyan-500/70 bg-cyan-500/10" : "border-slate-700 bg-slate-950/50 hover:border-slate-500") + '">' +
      '<span class="block text-sm font-semibold ' + (active ? "text-cyan-200" : "text-white") + '">' + label + '</span>' +
      (note ? '<span class="mt-0.5 block text-xs text-slate-400">' + note + '</span>' : "") + '</button>';

    function suStepHtml() {
      const a = su.answers;
      switch (su.step) {
        case 0: return '<h3 class="text-lg font-bold text-white">Welcome! Let\'s set up your dashboard.</h3>' +
          '<p class="mt-2 text-sm text-slate-300">Five short questions: where you live, your broker and account type, what you own, and how much you save each month. It takes about two minutes, and you can change everything later with the <strong class="text-white">Setup</strong> button at the top.</p>' +
          '<ul class="mt-4 space-y-2 text-sm text-slate-300">' +
          '<li>🔒 <strong class="text-white">Private:</strong> your answers and holdings are saved only in this browser on this computer. Nothing is uploaded or written to the project files.</li>' +
          '<li>💾 <strong class="text-white">Keep a copy:</strong> because it lives in the browser, make a backup file now and then ("Save full backup" under Backup at the top).</li>' +
          '<li>ℹ️ <strong class="text-white">A tool, not advice:</strong> the dashboard shows numbers and ideas. Decisions about your money are yours.</li></ul>' +
          (DEMO_MODE ? '' : '<div class="mt-5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4"><p class="text-sm font-semibold text-white">Just want to look around first?</p>' +
            '<p class="mt-1 text-sm text-slate-300">Try every tab with a made-up portfolio before you enter your own. The demo is saved apart from your own data, so nothing of yours is changed. Leave it any time with the button in the yellow bar at the top.</p>' +
            '<button type="button" onclick="demoStart()" class="mt-3 rounded-lg border border-amber-500/60 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/10">Try with demo data</button></div>');
        case 1: return '<h3 class="text-lg font-bold text-white">Where do you live and pay tax?</h3>' +
          '<p class="mt-1 text-sm text-slate-400">This decides which tax rules the Savings Plan uses. Rules for Sweden (ISK, KF, depå), Norway (aksjesparekonto), Denmark (aktiesparekonto) and Finland (osakesäästötili) are built in; for other countries the tax parts are switched off.</p>' +
          '<div class="mt-4 grid gap-2 sm:grid-cols-2">' + Object.entries(SU_COUNTRIES).map(([k, c]) => suChoice("country", k, c.label, a.country === k)).join("") + '</div>' +
          '<h3 class="mt-6 text-base font-bold text-white">Which currency should totals be shown in?</h3>' +
          '<p class="mt-1 text-sm text-slate-400">Your portfolio value, dividends and fees are added up in this currency. Single prices stay in their own currency (a US share stays in dollars).</p>' +
          '<div class="mt-3 grid gap-2 sm:grid-cols-3">' + SU_CURRENCIES.map(([c, l]) => suChoice("homeCurrency", c, l, a.homeCurrency === c)).join("") + '</div>';
        case 2: {
          let html = '<h3 class="text-lg font-bold text-white">Which broker do you use?</h3>' +
            '<p class="mt-1 text-sm text-slate-400">With Avanza you get a copy-paste import of your holdings and Avanza\'s loan-to-value (belåningsvärde) columns. With another broker those parts are hidden.</p>' +
            '<div class="mt-4 grid gap-2 sm:grid-cols-2">' + suChoice("avanza", "yes", "Avanza", a.avanza) + suChoice("avanza", "no", "Another broker", !a.avanza, "For example Nordnet, SEB or a bank") + '</div>';
          if (!a.avanza) html += '<label class="mt-3 block text-sm text-slate-300">Broker name (optional, only shown to you)<input type="text" value="' + suEsc(a.broker) + '" oninput="suSet(\'broker\', this.value)" placeholder="Nordnet" class="mt-1 block w-full max-w-xs rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"></label>';
          if (SU_COUNTRIES[a.country].tax) html += '<h3 class="mt-6 text-base font-bold text-white">Which kind of account do you mostly save in?</h3>' +
            '<p class="mt-1 text-sm text-slate-400">' + suL("In " + SU_COUNTRIES[a.country].label + " the account type changes how your savings are taxed. The Savings Plan starts from your answer. " + TAX_COUNTRIES[a.country].rules.year + " rules; a rough guide, not tax advice.",
              "I " + suTr(SU_COUNTRIES[a.country].label) + " påverkar kontotypen hur ditt sparande beskattas. Sparplanen utgår från ditt svar. Regler för " + TAX_COUNTRIES[a.country].rules.year + "; en grov vägledning, inte skatterådgivning.") + '</p>' +
            '<div class="mt-3 grid gap-2">' + suAccounts(a.country).map(([k, l, n]) => suChoice("account", k, l, a.account === k, n)).join("") + '</div>';
          else html += '<p class="mt-6 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-sm text-slate-400">There are no built-in tax rules for this country yet, so the tax parts and the account calculator are switched off. Savings projections are shown before tax.</p>';
          return html;
        }
        case 3: return '<h3 class="text-lg font-bold text-white">What do you own today?</h3>' +
          '<p class="mt-1 text-sm text-slate-400">Search for each stock, fund or ETF and type how many shares or fund units you have. You find the number in your broker\'s app. Skip this step if you are just starting out.</p>' +
          (a.avanza ? '<div class="mt-3 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-sm text-cyan-100">Many holdings at Avanza? You can paste them all at once instead. <button type="button" onclick="suAvanzaImport()" class="ml-1 font-semibold underline">Open the Avanza import</button></div>' : '') +
          '<label class="mt-4 block text-sm font-medium text-slate-200" for="suSearchInput">Search</label>' +
          '<input id="suSearchInput" type="search" value="' + suEsc(su.search) + '" oninput="suSearch(this.value)" placeholder="For example Investor, Global Index or S&amp;P 500" autocomplete="off" class="mt-1 block w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white">' +
          '<div id="suMatches" class="mt-2 space-y-1.5">' + suMatchesHtml() + '</div>' +
          '<h4 class="mt-5 text-sm font-semibold text-white">' + suL("Your holdings", "Dina innehav") + ' (' + holdingsState.items.length + ')</h4><div class="mt-2">' + suHoldingsListHtml() + '</div>' +
          '<p class="mt-3 text-xs text-slate-400">Saved as you type. On the My Portfolio tab you can later add what you paid, to see your gain or loss.</p>';
        case 4: return '<h3 class="text-lg font-bold text-white">How much do you save each month?</h3>' +
          '<p class="mt-1 text-sm text-slate-400">Used by the "buy next" list on My Portfolio (how to spread this month\'s money) and as the starting point in the Savings Plan. A rough number is fine.</p>' +
          '<label class="mt-4 block text-sm font-medium text-slate-200" for="suMonthlyInput">' + suL("Monthly saving in ", "Månadssparande i ") + suEsc(a.homeCurrency) + '</label>' +
          '<input id="suMonthlyInput" type="text" inputmode="numeric" value="' + a.monthly + '" oninput="suSet(\'monthly\', this.value)" class="mt-1 block w-40 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-white">' +
          '<p id="suMonthlyHint" class="mt-2 text-sm text-slate-400"></p>';
        default: {
          const acc = !SU_COUNTRIES[a.country].tax ? "No built-in tax rules" : (suAccounts(a.country).find(x => x[0] === a.account) || ["", "—"])[1];
          const rows = [["Country", SU_COUNTRIES[a.country].label], ["Currency for totals", a.homeCurrency], ["Broker", a.avanza ? "Avanza" : (a.broker || "Another broker")], ["Account", acc],
            ["Holdings", holdingsState.items.length + " (" + holdingsState.items.filter(h => h.qty > 0).length + suL(" with a quantity)", " med antal)")], ["Monthly saving", formatNum(a.monthly, 0) + " " + a.homeCurrency]];
          return '<h3 class="text-lg font-bold text-white">All set. Here is what you chose:</h3>' +
            '<table class="mt-4 w-full max-w-md text-sm"><tbody>' + rows.map(([k, v]) => '<tr class="border-t border-slate-800"><td class="py-1.5 pr-4 text-slate-400">' + k + '</td><td class="py-1.5 font-semibold text-white">' + suEsc(v) + '</td></tr>').join("") + '</tbody></table>' +
            '<p class="mt-4 text-sm text-slate-300">Press <strong class="text-white">Finish</strong> to open My Portfolio. If you changed the currency or broker, the page reloads once to apply it.</p>' +
            '<p class="mt-2 text-xs text-slate-400">Good next steps: the Savings Plan tab (goal and monthly saving over time), and "Buy next" on My Portfolio. The Python price updater reads its own settings from settings.js; see SETUP.md if you use it.</p>';
        }
      }
    }

    function suRender() {
      const body = document.getElementById("suBody"), steps = document.getElementById("suSteps"), nav = document.getElementById("suNav");
      if (!body || !steps || !nav) return;
      steps.innerHTML = SU_STEPS.map((name, i) => '<li class="flex items-center gap-1.5 text-xs ' + (i === su.step ? "font-semibold text-cyan-300" : i < su.step ? "text-slate-300" : "text-slate-500") + '"' + (i === su.step ? ' aria-current="step"' : '') + '>' +
        '<span class="flex h-5 w-5 items-center justify-center rounded-full border ' + (i === su.step ? "border-cyan-400" : "border-slate-600") + '">' + (i < su.step ? "✓" : i + 1) + '</span><span class="hidden sm:inline">' + name + '</span></li>').join("");
      body.innerHTML = suStepHtml();
      const last = su.step === SU_STEPS.length - 1;
      nav.innerHTML = '<button type="button" onclick="suSkip()" class="rounded-lg px-3 py-2 text-xs font-medium text-slate-400 hover:text-white">' + (su.step === 0 ? "Skip for now" : "Close without saving settings") + '</button>' +
        '<div class="flex gap-2">' + (su.step > 0 ? '<button type="button" onclick="suGo(-1)" class="rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800">Back</button>' : '') +
        '<button type="button" onclick="' + (last ? "suFinish()" : "suGo(1)") + '" class="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400">' + (last ? "Finish" : su.step === 0 ? "Start" : su.step === 3 && !holdingsState.items.length ? "Skip this step" : "Next") + '</button></div>';
      if (su.step === 4) suRenderMonthlyHint();
    }

    // Called at startup by app.js.
    function initSetupWizard() {
      document.getElementById("openSetupWizardBtn")?.addEventListener("click", () => suOpen(0));
      document.getElementById("closeSetupWizardBtn")?.addEventListener("click", () => suSkip());
      document.getElementById("setupWizardModal")?.addEventListener("keydown", e => { if (e.key === "Escape") suSkip(); });
      const firstRun = SETTINGS.setupWizard !== false && !SETUP_SAVED.done && !suHasSavedHoldings();
      if (firstRun) suOpen(0);
      // Right after Finish and its reload: show My Portfolio (a tab-only flag, not saved data).
      let justDone = false;
      try { justDone = sessionStorage.getItem("dashboard_setup_just_done") === "1"; sessionStorage.removeItem("dashboard_setup_just_done"); } catch (e) {}
      if (justDone) { switchTab("holdings"); showToast("Setup saved. You can change it any time with Setup at the top."); }
    }
