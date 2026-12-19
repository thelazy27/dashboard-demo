// Your settings. Edit the values after the colons, save, then reload the dashboard.
// The Python updater and digest read this file too. Keep the quotes and commas as they are.
var DASHBOARD_SETTINGS = {
  // The currency your portfolio totals, dividends and fees are shown in: "SEK", "USD", "EUR", "NOK" or "DKK".
  // Prices of single securities stay in their own currency.
  "homeCurrency": "SEK",

  // Short form used on chart axes, for example "kr", "$" or "€".
  "currencyShort": "kr",

  // The Setup button in the header asks for the currency, broker and account type in the browser instead.
  // Answers given there are saved in your browser and win over the values below.
  // It opens by itself the first time the dashboard is opened in a browser with no holdings. false = never by itself.
  "setupWizard": true,

  // The dashboard's language: "en" (English) or "sv" (Swedish). The Svenska/English button in the header
  // switches it in your browser instead. Not every sentence is translated yet; the rest stays in English.
  "language": "en",

  // Your broker. "Avanza" shows the Avanza copy-paste import and Avanza's loan-to-value
  // (belåningsvärde) columns and cards. Use "" if you are not with Avanza; those parts are then hidden.
  "broker": "Avanza",

  // Monthly reminder on the Overview: from this day of the month (1-28) a note asks you to log the month's
  // saving and trades, until you do or click Done. 25 is a common Swedish payday. 0 = no reminder.
  // You can change the day, or turn it off, under the Monthly report on the Savings Plan tab.
  "monthlyReminder": 25,

  // Backup window, "Open in Excel": the spreadsheet (CSV) format. "sv" = semicolons and decimal commas,
  // which Excel in Swedish (and most of Europe) expects. "en" = commas and decimal points, for Excel in English.
  // Leave it out to pick by home currency (USD = "en", otherwise "sv").
  "csvStyle": "sv",

  // The country whose tax rules the Savings Plan, the account calculator and Accounts on My Portfolio use:
  // "SE" Sweden (ISK, KF, depå), "NO" Norway (aksjesparekonto, regular account), "DK" Denmark (aktiesparekonto,
  // regular account) or "FI" Finland (osakesäästötili, regular account). The rules are in js/tax-rules.js.
  // The K4 tax report is only for Sweden. The Setup button can pick the country in the browser instead.
  "taxCountry": "SE",

  // Norway, Denmark and Finland: change single numbers of their built-in rules here, for example
  // "taxRules": { "NO": { "shield": 3.9 }, "DK": { "askCap": 185000 } }. The names are in js/tax-rules.js.
  // Sweden's rules are in "accountTax" below.
  "taxRules": {},

  // Savings Plan tab: start with Swedish ISK tax switched on (true) or off (false).
  // Leave it off if you do not save on a Swedish investeringssparkonto.
  "iskTax": true,

  // Savings Plan tab, "ISK, KF or depå?": the Swedish tax rules the calculator starts from.
  // standardRate = ISK and KF tax in % of the capital base a year (2027: 30% of 3.88% = 1.164).
  // It changes every year: 30% of (the government borrowing rate on 30 November the year before + 1 point).
  // taxFree = tax-free capital base in SEK per person, for all ISK and KF together (300 000 from 2026).
  // gainsTax = depå tax on gains and dividends in %. fundStandardIncome = depå standard income on funds and ETFs, % of the value on 1 January.
  // Use false instead of the { ... } to hide the calculator, and the K4 tax report on My Portfolio, if you pay tax in none
  // of the countries above (taxCountry); every tax part is then switched off.
  "accountTax": { "year": 2027, "standardRate": 1.164, "taxFree": 300000, "gainsTax": 30, "fundStandardIncome": 0.4 },

  // Savings Plan tab, Emergency fund: how many months of costs your cash buffer should cover to start with.
  // 3 is a common rule of thumb; 6 or more if your income is uneven. You can change it on the tab.
  "bufferMonths": 3,

  // Overview, rebalancing alert: a note when a holding's share is more than this many percentage points
  // away from its target in My Portfolio > New money > Rebalancing. 5 is a common rule of thumb.
  // Shown only after you set a target. You can change it in the helper; false turns it off.
  "rebalanceAlertPoints": 5,

  // My Portfolio > New money > Monthly autopilot: orders smaller than this (in your home currency) are
  // left out and their money goes to the other holdings, so you do not place many tiny orders.
  // Use 0 to allow any size. You can change it in the autopilot.
  "autopilotMinOrder": 100,

  // Overview, "Your return vs an index": funds or ETFs suggested first to compare your return with.
  // Use the exact names from the Funds or ETFs tab. The first one found is the starting choice;
  // Funds without a Yahoo ticker have no price history and are skipped. The list on the Overview
  // can pick any fund or ETF with a price history instead.
  "benchmarks": ["Länsförsäkringar Global Index", "Vanguard FTSE All-World UCITS ETF", "XACT OMXS30 ESG (UCITS ETF)"],

  // Portfolio health check on My Portfolio: the most you want in one place, in percent of your portfolio.
  // holding = one company (or one sector fund), sector = one industry, country = one country.
  // Above a limit is marked "Above limit", above one and a half times the limit "High".
  // Broad funds (global, Europe, emerging markets) hold many companies and countries, so they are never flagged.
  // cheapFee = the yearly fee of a cheap index fund, used to show what you could save.
  "healthLimits": { "holding": 10, "sector": 30, "country": 60, "cheapFee": 0.2 },

  // News panel on the Overview: headlines that contain one of these words are flagged.
  // This is the starting list; "Edit keywords" in the panel saves your own list in the browser instead.
  // Upper or lower case does not matter. A word only matches as a whole word, so "AI" does not
  // match "maj", and an extra "s" at the end is fine ("Riksbanken" also finds "Riksbankens").
  // End a word with * to match everything that starts with it: "ränt*" finds "räntan" and "räntebesked".
  "newsKeywords": ["utdelning", "rapport", "AI", "prognosen", "ränta", "riksbanken", "fed",
                   "privatekonomi", "bostadsmarknaden", "analysen", "analys"],

  // Also fetch the latest Yahoo Finance headlines for each stock (mostly US companies).
  // false = no Yahoo headlines, which makes the update about a minute faster.
  "newsYahoo": true,

  // News sources to skip. The sources are Placera, Affärsvärlden, Cision (company press releases),
  // Riksbanken, Federal Reserve, ECB, Finansinspektionen and SCB. Example: ["Cision", "SCB"]
  "newsSourcesOff": [],

  // AI news summary on the Overview: a short summary and "things to check" for the companies
  // with the most headlines. Needs your own Anthropic API key (see SETUP.md); without one it
  // is skipped. It is made by an AI from headlines only and is not financial advice.
  "newsSummary": true,
  // The Claude model. claude-haiku-5-5 is the cheapest (about one US cent per run).
  "newsSummaryModel": "claude-haiku-5-5",
  // How many companies to summarise per run (1-25), and in which language.
  "newsSummaryCompanies": 10,
  "newsSummaryLanguage": "English",
  // Make a new summary at most this often, so the Refresh button does not add cost.
  "newsSummaryEveryHours": 12
};
