# Setting up the dashboard

Prefer pictures? [docs/GUIDE.md](docs/GUIDE.md) shows the first steps with screenshots.

This guide takes about 15 minutes. Steps 1 to 3 are enough to use the dashboard with the prices
saved in the folder. Steps 4 to 6 give you fresh prices.

The examples are for Windows. On a Mac or Linux, use `python3` where it says `py`, and skip the
parts about `.bat` files and Task Scheduler.

## 1. Get the folder

If the repository shows a green **Use this template** button, press it, then **Create a new
repository**, choose **Private** and press **Create repository**. That gives you your own copy on
GitHub. Then download it (or clone it) as below.

Download the repository as a ZIP from GitHub (**Code**, then **Download ZIP**) and unpack it, or clone it with Git:

```
git clone https://github.com/<owner>/<repository>.git
```

Put it somewhere that is backed up, for example in Documents.

## 2. Choose your settings

The easy way: skip to step 3. The first time you open the dashboard, a setup wizard asks for your
country, currency, broker, account type, holdings and monthly saving, and saves the answers in your
browser. You can change them later with **Setup** at the top of the dashboard.

The file way (also needed if you run the Python digest in another currency than SEK): open `settings.js` in Notepad (right-click, Open with, Notepad) and change the values after the
colons. Keep the quotes and commas.

| Setting | Choose |
| --- | --- |
| `homeCurrency` | `"SEK"`, `"USD"`, `"EUR"`, `"NOK"` or `"DKK"`. Portfolio totals, dividends and fees are shown in it. |
| `taxCountry` | Whose tax rules to use: `"SE"` Sweden (ISK, KF, depå), `"NO"` Norway (aksjesparekonto), `"DK"` Denmark (aktiesparekonto) or `"FI"` Finland (osakesäästötili), each also with a regular account. The setup wizard asks for it too. The rules and their sources are in `js/tax-rules.js`. |
| `taxRules` | Norway, Denmark and Finland only: change single numbers of the built-in rules, for example `{ "NO": { "shield": 3.9 } }` when Skatteetaten publishes a new shielding rate in January, or `{ "DK": { "askCap": 185000 } }` for a new deposit limit. |
| `currencyShort` | What chart axes show after a number, for example `"kr"`, `"$"` or `"€"`. |
| `broker` | `"Avanza"` if you use Avanza, otherwise `""`. This shows or hides the Avanza copy-paste import of holdings and the loan-to-value parts. The trade history import reads both Avanza and Nordnet files either way. |
| `language` | `"en"` for English or `"sv"` for Swedish. The **Svenska / English** button in the header switches it in your browser too. Most fixed texts are translated; some sentences built from your numbers are still in English. To translate more, add lines to `js/lang-sv.js`. |
| `iskTax` | `true` to start the Savings Plan with Swedish ISK tax included, `false` if you do not save on an ISK. |
| `setupWizard` | `true` opens the setup wizard by itself the first time (in a browser with no holdings saved), `false` never by itself. The **Setup** button always works. |
| `accountTax` | The Swedish tax rules for the Savings Plan (its ISK tax, FIRE and the "ISK, KF or depå?" calculator). Change `standardRate` each December when the new ISK rate is known (2027: `1.164`); tax numbers saved in the browser then switch to the new rules by themselves. `taxFree` is the tax-free amount in SEK (`300000`). Sweden only. Use `false` to switch off every tax part (the calculator, and the K4 tax report on My Portfolio) if you pay tax in none of the countries in `taxCountry`. |
| `bufferMonths` | The Emergency fund on the Savings Plan tab: how many months of costs your cash buffer should cover to start with. The starting value is `3`; you can change it on the tab. |
| `rebalanceAlertPoints` | The rebalancing alert on the Overview: a note when a holding is more than this many percentage points away from the target share you set in My Portfolio > New money > Rebalancing. The starting value is `5`; you can change it in the helper, and `false` turns it off. |
| `benchmarks` | "Your return vs an index" on the Overview: the funds or ETFs suggested first to compare your return with, by their exact names from Find investments (Funds or ETFs), for example `["Vanguard FTSE All-World UCITS ETF"]`. The first one with a price history is the starting choice. Funds without a Yahoo ticker have no price history and are skipped. |
| `healthLimits` | The health check on My Portfolio: the most you want in one company (`holding`), one sector and one country, in percent, plus `cheapFee`, the yearly fee of a cheap index fund in percent. The starting values are `10`, `30`, `60` and `0.2`. |
| `newsKeywords` | The starting list of words the News panel on the Overview flags (you can also use **Edit keywords** in the panel), for example `["utdelning", "rapport"]`. Whole words, any case; end a word with `*` to match words that start with it. |
| `autopilotMinOrder` | My Portfolio > New money > Monthly autopilot: orders smaller than this many kronor (or your home currency) are left out and their money goes to the other holdings, so you do not place many tiny orders. The starting value is `100`; `0` allows any size. You can change it in the autopilot. |
| `monthlyReminder` | The day of the month (1 to 28) from which the Overview reminds you to log the month's saving and trades, for example `25`. `0` turns it off. You can also change it under the Monthly and yearly report on the Savings Plan tab. |
| `csvStyle` | The format of the **Open in Excel** files in the Backup window: `"sv"` (semicolons and decimal commas, for Excel in Swedish) or `"en"` (commas and decimal points, for Excel in English). |
| `newsYahoo` | `true` also fetches Yahoo Finance headlines per stock, `false` skips them. |
| `newsSourcesOff` | News sources to skip, for example `["Cision"]`. The sources are Placera, Affärsvärlden, Cision, Riksbanken, Federal Reserve, ECB, Finansinspektionen and SCB. |
| `newsSummary` | `true` makes the AI news summary when an Anthropic API key is set (step 8), `false` never does. |
| `newsSummaryModel` | The Claude model for the summary. `"claude-haiku-5-5"` is the cheapest. |
| `newsSummaryCompanies` | How many companies to summarise per run (1 to 25), for example `10`. |
| `newsSummaryLanguage` | The language of the summaries, for example `"English"` or `"Swedish"`. |
| `newsSummaryEveryHours` | Make a new summary at most this often, for example `12`, so the Refresh button does not add cost. |

Pick the currency before you enter holdings. Average purchase prices, their exchange rates and the daily history are
saved as plain numbers in the currency that was set at the time.

## 3. Open the dashboard

Double-click `dashboard.html`. Use Chrome, Edge or Firefox, and keep using the same one: your
holdings and watchlists are saved in that browser.

Then:

1. Follow the setup wizard that opens (or press **Setup** at the top). It saves your answers and
   holdings in this browser. Answers given there win over `settings.js`.
   Want to see what it does first? Press **Try with demo data** on the wizard's first page. Every tab
   fills with a made-up portfolio, saved apart from your own data. When you are done, press
   **Leave the demo, use my own data** in the yellow bar at the top, and the wizard opens again.
2. Go to **My Portfolio** to change holdings later: tick what you own in the Quick Holdings Picker (open it below the charts) and enter the number
   of units and the average price you paid.
   Under **Accounts** there, choose which account (ISK, KF, depå) each holding is in.
   From then on, log each buy, sale and dividend in the **Trade history** there (a new trade also updates the holding).
   To fill in older trades, choose "Already in My Portfolio" so the units are not counted twice.
   With Avanza you can skip the typing, see **Import your trades from Avanza** below.
3. Press **Backup** in the header and use **Save full backup** now and then. It saves everything you entered
   to a file you can restore later or on another computer.

## 4. Install Python (for fresh prices)

1. Install Python 3.10 or newer from [python.org](https://www.python.org/downloads/). On Windows,
   tick **Add python.exe to PATH** during the install.
2. Open a terminal in the dashboard folder (in File Explorer, type `cmd` in the address bar and
   press Enter) and run:

   ```
   py -m pip install yfinance truststore
   ```

   `truststore` is optional. It lets the news update check site certificates with Windows' own
   certificate store, which some sites (such as the ECB) need.

## 5. Fetch prices

In the same terminal:

```
py permanent_dashboard_auto_updater.py
```

It takes a few minutes. It writes `data.json` and `data.js`, which the dashboard reads the next
time you open or reload it. It also saves the latest news headlines in `news.js` for the News panel.

## 6. Optional: the Refresh button and a daily update

- **Refresh button (Windows):** double-click `Start dashboard.bat`. It starts a small helper in
  the background and opens the dashboard. The Refresh button then runs the updater for you. The
  helper only listens on your own computer and makes a private key in
  `refresh_helper_config.js`, which is never shared.
- **Daily update (Windows):** open Task Scheduler, choose **Create Basic Task**, run it on
  weekdays in the evening, and set the action to start `pyw` with the arguments
  `-3 refresh_helper.py --update-once` and "Start in" set to the dashboard folder.
  What happened is written to `refresh_helper.log`.

## 7. Optional: a text digest

```
py dashboard_insights.py
```

writes a short summary of your portfolio, alerts and ideas to the `insights/` folder. It reads
your holdings from `portfolio.json`: in the dashboard, go to **My Portfolio** and press
**Save holdings for digest**, then put the file in the dashboard folder. `portfolio.example.json`
shows what it looks like.

Phone alerts (optional): `py dashboard_insights.py --notify` also sends the alerts, which name your
holdings, to the free service ntfy.sh, on the topic in the `NTFY_TOPIC` environment variable.
**Anyone who knows or guesses a topic name can read it**, so do not use a short or obvious name like
`portfolio`. Use a long random one, for example made with `py -c "import secrets; print('dash-' + secrets.token_urlsafe(18))"`,
and subscribe to that topic in the ntfy app.

## 8. Optional: the AI news summary

The **News summary** on the Overview sums up the companies with the most headlines (your
holdings first) in a few sentences, with a few things worth checking. Claude, Anthropic's AI,
writes it from the headlines and short teasers only, never whole articles. It can be wrong and
is not financial advice. Your holdings are not sent, but because your companies are picked first,
the list of companies in the request hints at what you own (see "AI news summary" in `README.md`).

It needs your own Anthropic API key. You pay Anthropic per use, in advance: with the default
model (Claude Haiku 5.5) one run costs around one US cent, and the dashboard shows the cost of
each run. The update makes at most one summary every 12 hours (`newsSummaryEveryHours`).

1. Go to [console.anthropic.com](https://console.anthropic.com) and create an account. This is
   separate from a Claude.ai subscription.
2. Under **Billing**, add a small amount of credit, for example 5 US dollars. You can never spend
   more than the credit you added.
3. Under **API keys**, press **Create key**, give it a name such as "dashboard" and copy the key
   (it starts with `sk-ant-`). It is shown only once.
4. In the dashboard folder, make a new text file called `anthropic_key.txt` (in Notepad: paste the
   key, then **Save as**, choose "All files" and type the name). Put only the key in it.
   `anthropic_key.txt` is listed in `.gitignore`, so it is never committed or shared, and the key
   is never written into the dashboard.
5. Install Anthropic's Python package in the terminal:

   ```
   py -m pip install anthropic
   ```

6. Make the first summary now (later ones come with the evening update or Refresh):

   ```
   py news_summary.py --force
   ```

   It prints how many companies it summed up and what it cost. Reload the dashboard to see it.

Instead of the file you can set the `ANTHROPIC_API_KEY` environment variable, or sign in once
with Anthropic's `ant` command-line tool (`ant auth login`). Without any of them the summary is
simply skipped. If your key ever leaks, delete it under **API keys** and make a new one.

## 9. Optional: a public demo on GitHub Pages

A demo lets other people try the dashboard in their browser, with a made-up portfolio, before
they set it up. On a `*.github.io` address the dashboard starts in demo mode by itself.

GitHub Pages is free only for public repositories, and your own dashboard repository should stay
private (its history can hold old holdings). So the demo goes in a second, public repository that
only gets a clean copy: `make_demo_site.py` copies just the files Git tracks, without
`CLAUDE.md`, `.claude/` or any history. Your git-ignored private files (`portfolio.json`,
`refresh_helper_config.js`, `anthropic_key.txt`, `data.js`, `news.js`, `insights/`) are never copied.

1. On GitHub, press **+** (top right), then **New repository**. Name it, for example
   `dashboard-demo`, choose **Public**, leave "Add a README" unticked, and press
   **Create repository**.
2. Copy the address GitHub shows under "Quick setup" (the HTTPS one, ending in `.git`).
3. In the dashboard folder, open a terminal and run, with your own address:

   ```
   py make_demo_site.py https://github.com/YOUR-NAME/dashboard-demo.git
   ```

   It makes a `demo_site` folder, copies the files into it and makes a commit. Type `y` and press
   Enter when it asks to push. The first time, Git may open a window to sign in to GitHub.
4. In the new repository on GitHub, go to **Settings**, then **Pages** in the left menu.
   Under **Build and deployment**, set **Source** to **Deploy from a branch**, choose the branch
   **main** and the folder **/ (root)**, and press **Save**.
5. After a minute or two, reload that page. It shows "Your site is live at"
   `https://YOUR-NAME.github.io/dashboard-demo/`. Open it: a yellow bar says it is a demo.
6. To update the demo later, for example after new prices, run `py make_demo_site.py` again
   (no address needed the second time).

7. Optional: make the demo a template, so others get a **Use this template** button. In the
   demo repository on GitHub, go to **Settings** (the tab with the gear, top right). On the
   **General** page, right under the repository name, tick **Template repository**. It saves by
   itself. Go back to the repository's front page (the **Code** tab): the green
   **Use this template** button is now there, next to **Code**. Others press it to get their own
   copy, with none of your history.

The demo uses the prices saved in `js/data-fallback.js`, so they are as old as your last update.
Visitors' changes are saved only in their own browser.

8. Optional: put the demo on your phone's home screen. Because the demo has an https address,
   a phone can install it as an app with its own icon, full screen and working offline.
   - **Android:** open `https://YOUR-NAME.github.io/dashboard-demo/` in Chrome. Press **⋮**
     (top right), then **Add to Home screen** or **Install app**, then **Install**.
   - **iPhone:** open the same address in **Safari**. Press **Share** (the square with an arrow
     at the bottom), scroll down, press **Add to Home Screen**, then **Add**.
   - Open it once while online, so it can save its copy. After that it opens without internet
     too, with the prices from the last time it was online.
   - After you update the demo, the app picks up the new version the next time it is opened
     online. If it still looks old, close it fully and open it again.

   What makes this work is explained under "Install it as an app on your phone" in
   [README.md](README.md).

## 10. Automatic checks on GitHub

Each time a pull request is opened or updated (and each time something lands on `main`),
GitHub opens the dashboard in a browser on its own computer and looks for broken pages. You do
not have to set anything up: the file `.github/workflows/checks.yml` turns it on. It checks:

- **Python syntax:** every `.py` file, such as the price script, must be valid Python.
- **Missing files:** every file the HTML loads, and every link or picture in the `.md` guides,
  must exist.
- **Export copy:** `build_export_source.py` must run without an error.
- **Browser:** `dashboard.html` is opened straight from disk, normally, in demo mode and at
  phone width. Every tab and sub-tab is opened once, and any JavaScript error or file that fails
  to load counts as a problem. The browser starts empty, so your own holdings are never used.

A run takes two or three minutes. On a private repository it uses GitHub's free Actions minutes
(2,000 a month on a free account), so a few runs a day costs nothing.

### Reading the result, step by step

1. Open the pull request on GitHub. Scroll down to the box above the comment field. After a
   minute it shows **Dashboard checks / Check the dashboard** with a yellow dot (running), a
   green tick (passed) or a red cross (failed).
2. A green tick means nothing broken was found. You can merge as usual.
3. A red cross means something is broken. Press **Details** next to it. This opens the run.
4. On the run page, the **Summary** lists each problem on one line, for example
   `[browser] demo mode, tab 'savings': JavaScript error: ... (in js/savings.js line 261)`.
   The first word says which check found it, then where (which run and tab), then what, and the
   file and line to look at.
5. For the full text, press **Check the dashboard** in the left menu, then open the step
   **Check the dashboard**. Every problem has a `FAIL` line.
6. Fix the problem on the same branch and push again (or ask Claude to). GitHub runs the checks
   again by itself, and the red cross turns green when it is fixed.
7. If a run failed on something outside the dashboard, such as "could not load
   https://cdn.tailwindcss.com" while a website was down, press **Re-run jobs** (top right of the
   run page), then **Re-run failed jobs**.

You can also see every run under the **Actions** tab of the repository, and start one by hand
there: choose **Dashboard checks** on the left, then **Run workflow**.

### Running the checks on your own computer

```
py -m pip install playwright
py -m playwright install chromium
py checks/check_dashboard.py
```

It prints the same lines and ends with "All checks passed." or a list of problems.

## Adding and removing securities

- **Stocks and ETFs:** add a line such as `"Apple": "AAPL",` to `STOCK_TICKERS` or `ETF_TICKERS`
  at the top of `permanent_dashboard_auto_updater.py`, then run the updater. Names are what the
  dashboard shows; symbols are Yahoo Finance codes (Stockholm ends in `.ST`, Xetra in `.DE`).
  In the dashboard, **Data Sync** then **Updating Guide** can build the line for you.
  For an ETF, put the region in its name (for example "World", "S&P 500", "Europe", "Japan",
  "Emerging Markets") so the **Market** filter under Find investments, ETFs, and the health check can place it.
  You can add `"category"` and `"fee"`, e.g. `{"symbol": "EUNH.DE", "category": "Fixed Income", "fee": 0.07}`.
- **Funds:** many Swedish funds have a Yahoo code starting with `0P`; add them to `FUND_TICKERS`.
  Searching finance.yahoo.com for the fund's ISIN (on its Avanza or Nordnet page) usually finds it.
  Give the fee and risk from the fund's page, e.g.
  `"Avanza USA": {"symbol": "0P0001IVD1.ST", "category": "USA", "fee": 0.18, "risk": 4, "ifMissing": {"sharpe": 0.9, "rating": 3}}`.
  `"ifMissing"` fills values Yahoo does not have (Sharpe, rating, the 5-year return of a fund whose
  Yahoo history is shorter) and is never written over real data.
  Funds without a Yahoo code go in `manual_overrides.json`.
- **Largest companies:** the 50 largest US companies, the 50 largest Swedish companies on Nasdaq
  Stockholm and the 50 largest on other big European exchanges (London, Frankfurt, Paris,
  Amsterdam, Zurich, Copenhagen, Milan, Madrid, Helsinki, Oslo, Brussels) are added automatically.
  Change `US_TOP_COUNT`, `SE_TOP_COUNT` or `EU_TOP_COUNT` in the updater to get more or fewer, or
  `0` to stop adding new ones (for example `SE_TOP_COUNT = 0` if you do not invest in Sweden).
  A company you already follow is not added a second time. Prices stay in their own currency
  (London in pence, GBp) and totals are converted to your home currency with the latest rates.
- **Removing:** take the line out of the ticker list. The security stays in the dashboard with its
  last price, because saved holdings and watchlists refer to it by its id.

## Import your trades from Avanza

Instead of typing every old buy, sale and dividend, you can read them from a file Avanza gives you.

1. Log in on avanza.se and open **Transaktioner** (under **Min ekonomi**).
2. Choose the dates you want (for example from the day you opened the account) and press
   **Exportera transaktioner**. A `.csv` file lands in your Downloads folder.
3. In the dashboard, go to **My Portfolio** > **Accounts & tax** > **Trade history** and press
   **Choose Avanza file (CSV)**. Pick the file.
4. Check the list: each name in the Avanza file is matched to a security in the dashboard. Fix a
   wrong guess by typing another name, or leave the box empty to skip it. A security the dashboard
   does not have yet: add it on My Portfolio first, then import the file again.
5. Choose if My Portfolio should change too. If your holdings are already entered there, keep the
   first choice ("only add the trades to the history"), so nothing is counted twice.
6. Press **Add to trade history**. Importing the same file again later adds only the new rows.
7. Delete the file from your Downloads folder.

The file is read in your browser only and is never uploaded. Deposits, withdrawals and interest are
not imported, only buys, sales and dividends (foreign tax is taken off the dividend).

> **Warning: never commit your export file.** It lists every trade you made. Do not save it inside
> the dashboard folder, and never put it in a GitHub repository, above all a public one. The
> `.gitignore` file already skips all `.csv` files and files named `transaktioner*` in case one ends
> up there by mistake, but the safest place is outside the folder. The same goes for backup and
> Excel files you download from the dashboard.
>
> On a shared computer, use **Backup** > **Clear all data in this browser** when you are done.

## If something looks wrong

- **The page has no colours or charts:** the dashboard loads its styles and charts from the
  internet. Check your connection and reload.
- **Prices are old:** run the updater again (step 5) and reload. **Data Health** in the header lists
  securities with missing or old data.
- **"Python was not found":** install Python as in step 4, then close and reopen the terminal.
- **Holdings are gone:** they are saved per browser. Open the dashboard in the browser you used
  before, or use **Restore full backup** under **Backup** in the header.
