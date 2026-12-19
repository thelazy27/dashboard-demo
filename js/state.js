    // Charts use the page's font and a readable label size.
    if (window.Chart) {
      Chart.defaults.font.family = "Inter, system-ui, sans-serif";
      Chart.defaults.font.size = 12;
      Chart.defaults.color = "#a6b3c7";
      // Same look for every chart's hover box: dark, padded, rounded, numbers in the page font.
      Object.assign(Chart.defaults.plugins.tooltip, { backgroundColor: "rgba(2, 6, 23, 0.94)", borderColor: "#334155", borderWidth: 1, padding: 10, cornerRadius: 8, titleColor: "#f8fafc", bodyColor: "#e2e8f0", boxPadding: 4 });
      Chart.defaults.plugins.legend.labels.usePointStyle = true;
      Chart.defaults.plugins.legend.labels.pointStyle = "rectRounded";
    }

    // Settings from settings.js (these defaults apply if that file is missing).
    // Answers given in the setup wizard (js/setup-wizard.js) are saved in this browser and win over settings.js.
    const STORAGE_SETUP_KEY = "dashboard_setup_v1";
    // Currencies totals can be shown in. Totals are worked out through SEK; USD and EUR rates can be typed on
    // My Portfolio, NOK and DKK follow the updater's latest rates (holdings.js, sekPerUnit).
    const HOME_CURRENCIES = ["SEK", "USD", "EUR", "NOK", "DKK"];
    function setupClean(d) {
      const out = { done: Boolean(d && d.done) }, s = d && d.settings && typeof d.settings === "object" ? d.settings : {};
      const set = {};
      if (HOME_CURRENCIES.includes(s.homeCurrency)) set.homeCurrency = s.homeCurrency;
      if (typeof s.currencyShort === "string" && s.currencyShort.trim()) set.currencyShort = s.currencyShort.trim().slice(0, 4);
      if (typeof s.broker === "string") set.broker = s.broker.trim().slice(0, 40);
      if (typeof s.iskTax === "boolean") set.iskTax = s.iskTax;
      if (typeof s.swedishTax === "boolean") set.swedishTax = s.swedishTax;
      if (typeof s.taxCountry === "string" && (s.taxCountry === "" || TAX_COUNTRIES[s.taxCountry])) set.taxCountry = s.taxCountry;
      if (["isk", "kf", "depa", "ask", "ost", "regular", "mix", ""].includes(s.account)) set.account = s.account;
      out.settings = set;
      return out;
    }
    const SETUP_SAVED = (() => { try { return setupClean(JSON.parse(localStorage.getItem(STORAGE_SETUP_KEY) || "null")); } catch (e) { return setupClean(null); } })();
    const SETTINGS = Object.assign({ homeCurrency: "SEK", currencyShort: "kr", broker: "Avanza", iskTax: true }, window.DASHBOARD_SETTINGS || {});
    (function applySetupAnswers(s) {
      ["homeCurrency", "currencyShort", "broker", "iskTax"].forEach(k => { if (k in s) SETTINGS[k] = s[k]; });
      // The country whose tax rules are used. Answers saved before there was a country choice only say Swedish or not.
      if ("taxCountry" in s) {
        if (s.taxCountry === "") SETTINGS.accountTax = false;
        else { if (!SETTINGS.accountTax) SETTINGS.accountTax = {}; SETTINGS.taxCountry = s.taxCountry; }
      } else if (s.swedishTax === false) SETTINGS.accountTax = false; // No Swedish tax: hide the ISK, KF or depå calculator.
      else if (s.swedishTax === true && !SETTINGS.accountTax) SETTINGS.accountTax = {}; // Swedish tax: settings.js numbers, or the built-in ones.
    })(SETUP_SAVED.settings);
    // The tax country: "SE", "NO", "DK" or "FI" (js/tax-rules.js), or "" for none (accountTax: false in settings.js,
    // or another country in the setup wizard). TAX_GENERIC: a country that uses the general model in tax-rules.js.
    const TAX_COUNTRY = SETTINGS.accountTax === false ? "" : (TAX_COUNTRIES[String(SETTINGS.taxCountry || "SE").toUpperCase()] ? String(SETTINGS.taxCountry || "SE").toUpperCase() : "SE");
    const TAX_GENERIC = TAX_COUNTRY !== "" && TAX_COUNTRY !== "SE";
    // Swedish tax rules, shared by the Savings Plan, FIRE and the "ISK, KF or depå?" calculator.
    // Built-in 2027 rules: ISK and KF 30% tax on a standard income of 3.88% (government borrowing rate
    // 30 Nov 2026, 2.88%, plus 1 point) = 1.164% of the capital base a year; the first 300 000 SEK is tax free
    // per person, for all ISK and KF together. Depå: 30% on gains and dividends; fund units (also ETFs) also have a
    // standard income of 0.4% of the value on 1 January. "accountTax" in settings.js wins.
    // Norway, Denmark and Finland: their rules from tax-rules.js; "taxRules": { "NO": { ... } } in settings.js wins
    // for single numbers ("accountTax" holds only the Swedish ones).
    const TAX_RULES = Object.assign({}, TAX_COUNTRIES[TAX_COUNTRY || "SE"].rules,
      TAX_GENERIC ? ((SETTINGS.taxRules && typeof SETTINGS.taxRules === "object" && SETTINGS.taxRules[TAX_COUNTRY]) || {})
        : SETTINGS.accountTax && typeof SETTINGS.accountTax === "object" ? SETTINGS.accountTax : {});
    // Saved tax fields carry this stamp. When settings.js gets new rules (each December), saved ones from
    // the old rules are replaced by the new ones instead of staying in the browser for ever. Same for another country.
    const TAX_RULES_STAMP = TAX_GENERIC ? TAX_COUNTRY + "|" + JSON.stringify(TAX_RULES)
      : [TAX_RULES.year, TAX_RULES.standardRate, TAX_RULES.taxFree, TAX_RULES.gainsTax, TAX_RULES.fundStandardIncome].join("|");
    // Amounts in the tax rules are in the tax country's currency; this turns them into the home currency (at the time of use).
    const taxToHome = v => TAX_COUNTRY && typeof getFxRateToHome === "function" ? v * getFxRateToHome(TAX_COUNTRIES[TAX_COUNTRY].currency) : v;
    // A new account of the tax country's model (tax-rules.js) with the current rules.
    const taxAccount = (key, hold) => TAX_ACCOUNT(TAX_COUNTRY, key, { rules: TAX_RULES, hold, toHome: taxToHome });
    // Totals are worked out through SEK, so only the currencies in HOME_CURRENCIES work.
    const HOME_CUR = HOME_CURRENCIES.includes(String(SETTINGS.homeCurrency).toUpperCase()) ? String(SETTINGS.homeCurrency).toUpperCase() : "SEK";
    const CUR_SHORT = String(SETTINGS.currencyShort || HOME_CUR);
    const USES_AVANZA = /^\s*avanza\s*$/i.test(String(SETTINGS.broker || ""));
    // Avanza-only parts carry the class "avz" and are hidden for other brokers; ".cur" shows the home currency.
    document.documentElement.classList.toggle("no-avanza", !USES_AVANZA);
    document.querySelectorAll(".cur").forEach(el => { el.textContent = HOME_CUR; });

    // Colour maps, shared state for every tab, chart handles, built-in default holdings.
    // One colour per kind of security, used by every chart, badge and bar: stocks cyan, funds purple, ETFs green.
    const TYPE_COLORS = { Stock: "#06b6d4", Fund: "#a855f7", ETF: "#10b981" };
    const TYPE_BADGE_CLASSES = { Stock: "bg-cyan-500/15 text-cyan-300", Fund: "bg-purple-500/15 text-purple-300", ETF: "bg-emerald-500/15 text-emerald-300" };
    // Color Maps
    const SECTOR_COLORS = {
      "Banks & Financials": "#14b8a6",
      "Investment Companies": "#06b6d4",
      "Industrials & Engineering": "#3b82f6",
      "Real Estate": "#10b981",
      "Telecom & Consumer": "#f59e0b",
      "Defense & Tech": "#8b5cf6",
      "Healthcare & Pharmacy": "#ec4899",
      "Automotive": "#64748b"
    };

    const FUND_CAT_COLORS = {
      "Global": "#06b6d4",
      "Sweden": "#3b82f6",
      "Small Cap": "#a855f7",
      "Emerging Markets": "#f59e0b",
      "Europe": "#10b981",
      "USA": "#ec4899",
      "Fixed Income": "#94a3b8",
      "Fixed Income / Balanced / Sector": "#6366f1"
    };

    const ETF_CAT_COLORS = {
      "Dividend": "#10b981",
      "Strategy": "#06b6d4",
      "Options Strategy": "#f59e0b",
      "Equity Index": "#3b82f6",
      "Sustainability": "#22c55e",
      "Actively Managed": "#a855f7",
      "Technology": "#ec4899",
      "Defense Industry": "#6366f1",
      "Health Care": "#f43f5e",
      "Fixed Income": "#94a3b8"
    };

    // =========================================================================
    // 3. STATE MANAGEMENT
    // =========================================================================
    let activeTab = "overview";

    let stockState = {
      search: "",
      quick: "ALL",
      sector: "ALL",
      minYield: 0,
      maxPe: 60,
      tableMode: "fundamentals",
      sortKey: "divYield",
      sortDir: "desc",
      simAmount: 25000,
      selectedIds: [117, 110, 124, 132]
    };

    let fundState = {
      search: "",
      list: "ALL",
      quick: "ALL",
      category: "ALL",
      maxFee: 2.50,
      sortKey: "y5",
      sortDir: "desc",
      barMetric: "y5",
      simAmount: 100000,
      selectedIds: [17, 13, 2, 7]
    };

    let etfState = {
      search: "",
      quick: "ALL",
      category: "ALL",
      market: "ALL",
      maxFee: 0.70,
      tableMode: "overview",
      sortKey: "divYield",
      sortDir: "desc",
      barMetric: "divYield",
      selectedIds: [211, 205, 207, 214]
    };

    // External data (data.js, written by the updater) replaces the embedded snapshot.
    if (window.DASHBOARD_DATA && Array.isArray(window.DASHBOARD_DATA.stocks) && Array.isArray(window.DASHBOARD_DATA.funds) && Array.isArray(window.DASHBOARD_DATA.etfs)) {
      STOCKS_DATA = window.DASHBOARD_DATA.stocks;
      FUNDS_DATA = window.DASHBOARD_DATA.funds;
      ETFS_DATA = window.DASHBOARD_DATA.etfs;
    }

    let portfolioState = {
      capital: 100000,
      filter: "ALL",
      search: "",
      basketIds: [17, 23, 117, 110, 124, 211],
      allocations: {
        17: 30,
        23: 20,
        117: 10,
        110: 10,
        124: 15,
        211: 15
      }
    };

    let compareState = {
      slots: [132, 133, 134, 135],
      weights: [25, 25, 25, 25],
      totalCapital: 100000,
      histStartCapital: 100000,
      histChartMode: "periods"
    };

    var SAVED_HOLDINGS_SNAPSHOT = null;

    // A new copy starts with an empty portfolio; holdings you add are saved in the browser.
    let holdingsState = {
      items: [],
      usdSek: 10.50,
      eurSek: 11.40,
      fxManual: { usdSek: false, eurSek: false },
      pickerFilter: "ALL",
      pickerSearch: ""
    };

    let stockYieldBarChart = null;
    let stockPeRoeChart = null;
    let fundReturnBarChart = null;
    let fundFeeScatterChart = null;
    let etfReturnBarChart = null;
    let etfFeeSpreadChart = null;
    let holdingsBarChart = null;
    let holdingsAssetMixChart = null;
    let cpDividendCalendarChart = null;
    let p6040DividendCalendarChart = null;
    let compareDividendCalendarChart = null;
    let quickCompareChartInstance = null;
    let historicalCompareChartInstance = null;
