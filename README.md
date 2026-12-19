# Stock, fund & ETF dashboard

A personal investment dashboard that runs from a folder on your computer. You open
`dashboard.html` by double-clicking it. There is no server, no account and no build step, and
your holdings never leave your browser.

It helps you look at stocks, mutual funds and ETFs side by side, keep track of what you own,
and try out savings plans before you put money in.

> This is a tool for your own research, not financial advice. Prices come from Yahoo Finance
> and can be late or wrong. Check important numbers with your bank or broker.

## What it does

It also works on a phone: the header buttons fold away behind **Menu**, a **Tab** list picks the tab, **On this page** at the top of each tab jumps to any section, the floating **↑ Sections** button brings that list back from further down, and wide tables scroll sideways.

New to the dashboard? Press **Tour** in the header for a one-minute walk through the main parts.

There are six tabs. Longer tabs are split into a few sections, and a section with several parts
shows one part at a time: pick it with the small buttons at the top of the section (for example
Health check, Currency, Fund overlap, Cheaper funds and Advisor in My Portfolio's Check-up). **Backup** and
**Data Health** are buttons in the header.

| Tab | What you can do there |
| --- | --- |
| Overview | Search everything and see your portfolio at a glance. **Your portfolio over time**: its value each day, and your real return with your own deposits taken out (per year too) compared with an index fund or ETF you pick. **Your money steps**: your emergency fund, savings goal and the year you could stop working side by side, in a common order (buffer first), with the next step marked and a link to each full section. Alerts, today's movers, coming dividends, watchlist targets, and **News** (headlines about your holdings and keywords, an optional AI summary, and US politicians' trades) |
| My Portfolio | Enter what you own and what you paid, and see value, gain, dividends and fees, with two charts and a quick picker. Then four sections: **Accounts & tax** (put each holding in an account such as ISK, KF or depå and see value, gain and a rough yearly tax per account; log every buy, sale and dividend with the gain on each sale by the average cost method, or import them from Avanza's or Nordnet's transaction file; get the sales of a year ready for the Swedish K4 tax form for a regular account), **Check-up** (too much in one company, sector or country and fund fees per year; how much of your money really moves with the dollar, euro and other currencies; which companies you own several times through different funds and stocks, and do your funds overlap; **Cheaper funds**: what each of your funds and ETFs costs you a year in money, a cheaper one of the same region and kind, what you would keep each year and over 10 years, and whether switching costs tax on that account; advisor feedback with stress tests), **New money** (a **monthly autopilot** that turns your monthly saving into an order list in money and about how many units of each holding, so your mix moves toward your target without selling, with a one-click log of what you bought; what to buy with this month's savings, and a rebalancing helper that splits new money toward a target share per holding, with an alert on the Overview when your mix drifts too far from it) and **Dividends** (a 12-month calendar with each expected payment: pay date, ex-date and amount, marked by how sure the estimate is; your passive income: how your yearly dividends have grown and where they could be if you keep saving, and **Received**: the dividends you logged, month by month with one colour per year) |
| Find investments | **Stocks**, **Funds** and **ETFs**: sortable tables with yield, valuation, fees, returns and risk (ETFs can also be filtered by market), with a side-by-side box and two charts each. Funds also have a **Fund score** (0 to 100 from fee, Sharpe, risk and length of history, with a sortable Score column, the best fund of each kind, and a "Pick one" flag on funds that overlap a higher-scored fund of the same kind) and a **Fee calculator**: what each fund's fee costs you in money over 10 and 20 years for your amount and monthly saving, and the cheaper fund of the same kind. **Winner Finder** ranks every security by what you care about and explains strengths and weaknesses in plain words |
| Compare | Put up to four securities side by side, with past growth and a simple fair-value (DCF) calculator |
| Savings Plan | **Goal tracker**: set a goal such as "1 million by 2035" and see if you are on track, ahead or behind. **When can I stop working?** (FIRE, a sub-tab of the goal tracker): the amount you need to live on your savings with the 4% rule, room for the ISK tax included, and the year your plan gets you there in a bad, middle and good case. **Monthly and yearly report**: for one month, what you put in, what the market did, your dividends and goal progress; for one year (the **Year** sub-tab, made for December and January), what you saved, the return, the fees you paid and a rough ISK/KF tax worked out the way Skatteverket does it; both with a "Copy as text" button. **Emergency fund**: how many months of costs your cash buffer covers, and how long until it is full. **Savings plan**: a monthly saving (optionally rising each year with inflation or your salary) with bad, middle and good returns, fees, inflation and ISK tax, shown year by year and as a chart. **ISK, KF or depå?**: which Swedish account type leaves the most after tax for your amounts (for Norway, Denmark and Finland the same calculator compares their tax-favoured account with a regular one, see `taxCountry`) |
| Plan & simulate | **Watchlists & Simulator**: save watchlists with target prices (price alerts), run a paper portfolio and test it against market drops. **60/40 Builder**: build a growth and dividend mix and see its yield, fees and payouts |

**Data Health** (header button) shows which securities have old or missing data. **Backup** (header button) saves everything in one file and, under **Open in Excel**, downloads your holdings, trades and history as spreadsheet (CSV) files.

A **monthly reminder** on the Overview asks you, from a day you choose, to put the month's saving to work and log what you bought. It goes away when you log a trade or press **Done for this month**. Change the day or turn it off under the Monthly and yearly report on the Savings Plan tab, where **Add to my calendar** also downloads a repeating reminder for your phone or computer.

## Get your own copy

New to GitHub? The [picture guide](docs/GUIDE.md) walks through every step with screenshots.
To record a setup video for others, use the [video script](docs/VIDEO_SCRIPT.md) ([svenska](docs/VIDEO_SCRIPT.sv.md)).

1. Press the green **Use this template** button at the top of this page, then
   **Create a new repository**. Choose **Private**: your copy will hold your settings.
   (No GitHub account? Press **Code**, then **Download ZIP**, instead.)
2. On your new repository, press **Code**, then **Download ZIP**, and unpack it on your computer.

## Quick start

1. Download or clone this folder (see above).
2. Double-click `dashboard.html`. It works straight away with the prices saved in the folder.
3. The first time, a short **setup wizard** asks where you live, which currency to show totals in,
   your broker and account type (ISK, KF or depå in Sweden; aksjesparekonto, aktiesparekonto or
   osakesäästötili in Norway, Denmark and Finland), what you own and how much you save each month.
   Everything is saved in your browser, so you do not have to edit any file. You can open it again
   with **Setup** at the top. (Prefer files? Skip it and edit `settings.js` instead, see below.)
   [docs/GUIDE.md](docs/GUIDE.md) shows each step in pictures.
4. To get fresh prices, install Python and run the updater. [SETUP.md](SETUP.md) walks through it.

## Demo mode

Want to look around before entering your own holdings? Press **Try with demo data**: it is on the
first page of the setup wizard, on the "New here?" card on the Overview, and under **Backup** at the
top. The same page then opens with a made-up portfolio, watchlist, history and dividends
(`dashboard.html?demo` does the same). A yellow bar at the top says it is a demo. In it,
**Reset demo** starts the demo over, and **Leave the demo, use my own data** takes you back.
On a GitHub Pages site (`*.github.io`) demo mode turns on by itself, so visitors can try it before
setting it up.

Demo mode saves under its own keys in the browser (`demo_` instead of `dashboard_`), so it never
reads, changes or removes your real holdings, and you can switch back and forth as often as you
like. `dashboard.html?demo=0` turns it off. To publish your own demo on GitHub Pages, see
step 9 in [SETUP.md](SETUP.md).

## Install it as an app on your phone

The dashboard is a PWA ("progressive web app"): a normal web page that a phone can add to its
home screen. It then gets its own icon, opens full screen without the browser's address bar and
opens even without internet, with the prices from the last time it was online.

A phone can only install a page from a real web address (https), not from a file, so this works
on your GitHub Pages demo (step 9 in [SETUP.md](SETUP.md)), not on `dashboard.html` opened from
disk. Opened from disk, the dashboard works exactly as before.

**Android (Chrome):** open the demo address, press the **⋮** menu (top right), then **Add to
Home screen** (or **Install app**), then **Install**. The icon appears among your apps.

**iPhone or iPad (Safari):** open the demo address in Safari, press the **Share** button (the
square with an arrow, at the bottom), scroll down and press **Add to Home Screen**, then **Add**
(top right). On iPhone it has to be Safari; in iOS 16.4 and later other browsers' share menus
work too.

**Computer (Chrome or Edge):** press the install icon at the right end of the address bar.

The files that make it work:

| File | What it does |
| --- | --- |
| `manifest.webmanifest` | The app's name, icon and colours, which the phone reads when you add it to the home screen |
| `sw.js` | The service worker: a small script the browser runs next to the page. It saves a copy of every file the dashboard loads and uses that copy when you are offline. Online, it always fetches the newest files first |
| `js/pwa.js` | Adds the manifest and starts the service worker, only on an https or localhost address |
| `icons/` | The app icon in the sizes phones ask for. Replace the PNG files to use your own icon |

The service worker never saves `refresh_helper_config.js`, `portfolio.json` or
`anthropic_key.txt`. Holdings stay in the browser's localStorage, as always: the installed app has
its own, so the demo app on your phone starts with the made-up portfolio.

To try installing on your computer without GitHub Pages, run `py preview_server.py` in the
dashboard folder and open `http://localhost:8767` in Chrome or Edge. That server only answers
your own computer and never serves your private files.

## Settings

Everything that is specific to one country or broker is in `settings.js`. The setup wizard
(**Setup** at the top of the dashboard) covers the most important ones (`homeCurrency`, `currencyShort`,
`broker`, `taxCountry`, `iskTax`, and whether `accountTax` is shown) and saves your answers in the browser, where they
win over the file. The Python updater and digest only read the file.

```js
var DASHBOARD_SETTINGS = {
  "homeCurrency": "SEK",   // "SEK", "USD", "EUR", "NOK" or "DKK": the currency totals are shown in
  "currencyShort": "kr",   // short form on chart axes, for example "$" or "€"
  "language": "en",       // "en" English or "sv" Swedish (the header button switches it too)
  "broker": "Avanza",      // "Avanza" or ""
  "taxCountry": "SE",      // tax rules: "SE" Sweden, "NO" Norway, "DK" Denmark or "FI" Finland
  "taxRules": {},          // change single numbers for NO, DK or FI, e.g. { "NO": { "shield": 3.9 } }
  "iskTax": true,          // Savings Plan starts with Swedish ISK tax on (true) or off (false)
  "accountTax": { "year": 2027, "standardRate": 1.164, "taxFree": 300000, "gainsTax": 30, "fundStandardIncome": 0.4 },
  "monthlyReminder": 25,   // day of the month the saving reminder starts (0 = off)
  "autopilotMinOrder": 100, // smallest order the monthly autopilot suggests (0 = any size)
  "csvStyle": "sv",        // Excel files: "sv" semicolons and decimal commas, "en" commas and points
  "newsKeywords": ["utdelning", "rapport", "riksbanken"],  // words the News panel flags
  "newsYahoo": true        // also fetch Yahoo Finance headlines per stock
};
```

- **homeCurrency** sets the currency for portfolio totals, dividends, fees, the simulator and the
  digest. Each security's own price stays in its trading currency. Choose it once when you start:
  prices and exchange rates you have entered under "average price paid" and the saved daily history are stored as plain
  numbers and are not converted if you change it later.
- **language** picks English (`"en"`) or Swedish (`"sv"`). The **Svenska / English** button in the
  header switches it in your browser. Tabs, headings, buttons and explanations are translated; some
  sentences built from your numbers are still in English.
- **broker** set to `"Avanza"` shows the Avanza copy-paste import of holdings and Avanza's loan-to-value
  (belåningsvärde) columns and cards. With `""` those parts are hidden, because the loan values
  are Avanza's own rules. The trade import works for both Avanza and Nordnet files, whatever this says.
- **taxCountry** picks the tax rules the Savings Plan (its tax, FIRE), the account calculator and
  Accounts on My Portfolio use. `"SE"` Sweden: ISK, KF and depå. `"NO"` Norway: aksjesparekonto and a
  regular account (37.84% on gains and dividends after the shielding deduction, plus a note on wealth tax).
  `"DK"` Denmark: aktiesparekonto (17% on each year's gain, with a deposit limit) and a regular account
  (27% / 42% share income). `"FI"` Finland: osakesäästötili (only shares, deposit limit, the gain part of a
  withdrawal is taxed) and a regular account (30% / 34% capital income). The rules, with links to the tax
  agencies they come from, are in `js/tax-rules.js`; change single numbers with **taxRules**, for example
  `{ "DK": { "askCap": 185000 } }`. The K4 tax report is only shown for Sweden. Rough estimates, not tax advice.
- **iskTax** switches Swedish ISK tax on in the Savings Plan tab when it first opens. Set it to
  `false` if you do not save on a Swedish ISK; it can still be switched on or off in the tab.
- **accountTax** holds the Swedish tax rules (Sweden only; the other countries use **taxRules**) for the Savings Plan tab (its ISK tax, FIRE and the
  "ISK, KF or depå?" calculator; when you change them, tax numbers saved in the browser follow): `standardRate` is the ISK and KF tax in percent of the capital base a year (30% of the
  government borrowing rate on 30 November plus 1 point, so it changes every year), `taxFree` the
  tax-free amount in SEK, `gainsTax` the depå tax on gains and dividends, and `fundStandardIncome` the
  yearly standard income on funds in a depå. Update them each December. Use `false` to switch off every tax part (no tax country).
- **benchmarks** lists the funds or ETFs suggested first in "Your return vs an index" on the
  Overview, by their exact names. The first one with a price history is the starting choice; the list
  there can pick any fund or ETF with a price history. Change it to an index of your own market.
- **setupWizard** `true` opens the setup wizard by itself the first time the dashboard is opened in
  a browser with no holdings saved. `false` never opens it by itself (the **Setup** button still works).
- **newsKeywords** are the words the News panel on the Overview flags (the starting list: you can
  also add and remove words with **Edit keywords** in the panel, which saves your own list in the browser). Case does not matter and
  only whole words match, so `"AI"` does not match "maj". A trailing `s` is allowed ("Riksbankens").
  End a word with `*` to match every word that starts with it: `"ränt*"` finds "räntan" and "räntebesked".
- **monthlyReminder** is the day of the month (1 to 28) from which the Overview reminds you to log
  the month's saving and trades. `0` turns it off. The day can also be changed on the Savings Plan tab.
- **csvStyle** picks the format of the **Open in Excel** files in the Backup window: `"sv"` uses
  semicolons and decimal commas (Excel in Swedish and most of Europe), `"en"` commas and decimal
  points (Excel in English).
- **newsYahoo** `false` skips the Yahoo Finance headlines.
- **newsSourcesOff** lists news sources to skip, for example `["Cision", "SCB"]`.
- **newsSummary**, **newsSummaryModel**, **newsSummaryCompanies**, **newsSummaryLanguage** and
  **newsSummaryEveryHours** control the AI news summary (see below).

## News

The updater also saves the latest headlines in `news.js`, from Placera and Affärsvärlden
(Swedish market news), Cision (company press releases), Riksbanken, the Federal Reserve, the ECB,
Finansinspektionen, SCB and Yahoo Finance. `news.js`, which is not shared in Git. The News panel on the Overview marks headlines
that name a stock you own, a stock on a watchlist, or one of your keywords, and "Needs attention"
says when a new headline mentions your holdings. News from the central banks, Finansinspektionen
and SCB always shows under "For you", and a source menu shows one kind of source at a time. Skip a
source with `newsSourcesOff` in `settings.js`. MFN is not included because its robots.txt asks
automatic readers to stay away from its feeds. Only headlines and links are saved; the articles
open on the source site. Companies are found by name, so a headline about "Volvo Cars" is also
shown for Volvo A and B. Next to it, a card links to Capitol Trades, which lists US politicians' stock trades
(their site blocks automatic downloads, so the dashboard only links to it). Run `py news_updater.py` to fetch news without updating prices, or add
`--no-news` to the updater to skip it.

### AI news summary

Above the News panel, **News summary** sums up the companies with the most headlines in the last
three days (your holdings and watchlists first, plus one card for interest rates and the
economy): a few sentences, whether the news reads as good, bad or mixed, and a few things worth
checking. `news_summary.py` (run after the news) sends only the headlines and the short teasers
the sites publish to Claude Haiku 5.5 with your own Anthropic API key, and saves the result in
`news_summary.js`, which is not shared in Git. It costs about one US cent per run and runs at most
every 12 hours. Without a key it is skipped and the section explains how to add one; see step 8 in
`SETUP.md`. The key lives in `anthropic_key.txt` (git-ignored) or the `ANTHROPIC_API_KEY`
environment variable, never in the dashboard. The summary is written by an AI from headlines
only: it can be wrong, and it is not financial advice.

What Anthropic sees: your holdings themselves are never sent, but the companies you own (read from
`portfolio.json`, if it is there) are picked first and need fewer headlines to get a card. So the
list of companies in the request hints at what you own. Anthropic does not use API requests to train
its models by default. If you would rather not give that hint, set `"newsSummary": false` in
`settings.js`, or keep `portfolio.json` out of the dashboard folder.

## Price alerts

Give a security on a watchlist a target price (Plan & simulate tab, Watchlists & Simulator, "Target price" column).
When a price update shows the price at or below that target, a green notice appears at the top of
the dashboard on every tab, and the Plan & simulate tab button shows how many targets are met. Press
"Got it" to hide the notice; the alert still shows in "Needs attention" on the Overview while the
price stays low. When the price rises above the target again, the alert is armed for the next drop.
A target that is already met when you type it shows in the table, not as a new notice. Prices are
checked when you open the dashboard and after each Refresh, so a drop found by the weekday evening
update shows the next time you open it. Alerts are saved in your browser and in the full backup file.

## Your own securities

The dashboard ships with a starter list of about 85 Nordic and European stocks, Swedish mutual
funds and ETFs, plus the 50 largest companies in the US, in Sweden (Nasdaq Stockholm) and on
other big European exchanges, which are added automatically. The ETF list covers the world,
the US, Europe, Sweden and the Nordics, Japan, Asia, China, India and emerging markets, plus bond
and cash-like ETFs; most are UCITS ETFs on Xetra, which Swedish and other European brokers sell.
The fund list has about 75 Swedish funds that Avanza and Nordnet sell: cheap index funds for the
world, the US, Europe, Sweden and emerging markets, active funds, small companies, industry and
theme funds (technology, health care, clean energy, property), a mixed fund and interest funds
(räntefonder), so the fund score and the cheaper-funds check have more to compare.

- To add a stock or ETF, add one line to `STOCK_TICKERS` or `ETF_TICKERS` near the top of
  `permanent_dashboard_auto_updater.py` and run the updater. The dashboard's Data Sync window
  (Updating Guide) can write the line for you.
- Mutual funds without a Yahoo code go in `manual_overrides.json`.
- Every security keeps a permanent id. Saved holdings and watchlists point to those ids, so do not
  renumber or delete rows in the data files. A security you remove from the ticker lists stays in
  the dashboard with its last known price.

## Your data stays private

- Holdings, watchlists and settings you change in the dashboard are saved in your browser
  (localStorage). Use **Backup** in the header, then **Save full backup**, to keep them in a file, and
  **Restore full backup** to load them in another browser or computer.
- `portfolio.json` (holdings for the text digest), `refresh_helper_config.js` (the Refresh
  button's private key) and `anthropic_key.txt` (your Anthropic API key) are listed in
  `.gitignore`, so they are never shared. See
  `portfolio.example.json` for the format.
- **Import from Avanza or Nordnet** (My Portfolio > Accounts & tax > Trade history) reads the
  broker's transaction file in your browser; it sees from the columns which broker it is from. Nothing is uploaded. The file lists every trade you made, so keep it private:
  don't save it in the dashboard folder and never commit it to a repository, above all a public one.
  `.gitignore` skips all `.csv` files and files named `transaktioner*` as a safety net.
  Nordnet rows that Nordnet cancelled later (makulerade) are left out.
- On a shared computer, anyone using the same browser can open the dashboard and see your data.
  **Backup** > **Clear all data in this browser** removes everything the dashboard saved there. It
  first shows what will be removed and offers **Save a backup first**; nothing goes until you press
  the button that clears. In the demo it clears only the demo.
- Backup files and the Excel (CSV) files contain your holdings and trades too. Keep them somewhere
  private, not in the repository.
- A new copy starts with an empty portfolio. The setup wizard's answers are saved in the browser too
  and are part of the full backup.

## Files

| File | What it is |
| --- | --- |
| `dashboard.html` | The dashboard. Open this one. |
| `settings.js` | Currency, broker and news keyword settings |
| `js/`, `css/` | The dashboard's code, one file per tab |
| `permanent_dashboard_auto_updater.py` | Fetches prices and key figures from Yahoo Finance |
| `news_updater.py` | Fetches news headlines into `news.js` (run by the updater) |
| `news_summary.py` | Writes the AI news summary into `news_summary.js` (run after the news; needs your own API key) |
| `refresh_helper.py`, `Start dashboard.bat` | Make the Refresh button in the dashboard work (Windows) |
| `dashboard_insights.py` | Writes a short text digest of your portfolio to `insights/` |
| `manual_overrides.json` | Values you enter by hand, mainly for funds |
| `us_stocks.json`, `se_stocks.json`, `eu_stocks.json` | The automatically added US, Swedish and European companies and their ids |
| `portfolio.example.json` | Example of the file the digest reads |
| `js/data-fallback.js` | The saved prices the dashboard uses until you run the updater |
| `js/demo.js` | Demo mode: the made-up sample portfolio, and the Try with demo data, Reset demo and Leave the demo buttons |
| `manifest.webmanifest`, `sw.js`, `js/pwa.js`, `icons/` | Make it installable as an app on a phone, and open offline (see above) |
| `make_demo_site.py` | Copies the dashboard into a public repository for a GitHub Pages demo (and template) |
| `checks/check_dashboard.py`, `.github/workflows/checks.yml` | Automatic checks GitHub runs on every pull request: broken pages, missing files, Python syntax (see SETUP.md) |
| `docs/GUIDE.md`, `docs/images/` | The picture guide for first-time users (screenshots of the demo) |
| `docs/VIDEO_SCRIPT.md`, `docs/VIDEO_SCRIPT.sv.md`, `docs/images/video/` | Script for a 10-minute setup video, in English and Swedish, with screenshots of the demo |

## Requirements

- A modern browser (Chrome, Edge or Firefox). The page loads Tailwind CSS, Chart.js and a font
  from the internet, so it needs a connection to look right the first time. Installed as an app
  from an https address, it keeps a copy and also opens offline.
- For fresh prices: Python 3.10 or newer and the `yfinance` package.
