    // =========================================================================
    // 11. CONTEXTUAL (?) EXPLANATION TOOLTIP SYSTEM
    // =========================================================================
    function initHelpTooltipSystem() {
      const tooltip = document.getElementById("helpPopoverTooltip");
      const titleEl = document.getElementById("helpPopoverTitle");
      const bodyEl = document.getElementById("helpPopoverBody");
      if (!tooltip || !titleEl || !bodyEl) return;

      const showTip = badge => {
        const title = badge.getAttribute("data-helptitle") || "";
        const text = badge.getAttribute("data-helptext") || "";
        if (!text) return;

        titleEl.textContent = title;
        bodyEl.textContent = text;
        tooltip.classList.remove("hidden");

        const rect = badge.getBoundingClientRect();
        const tipRect = tooltip.getBoundingClientRect();
        let left = rect.left + rect.width / 2 - tipRect.width / 2;
        left = Math.max(10, Math.min(window.innerWidth - tipRect.width - 10, left));
        let top = rect.bottom + 8;
        if (top + tipRect.height > window.innerHeight - 10) {
          top = Math.max(10, rect.top - tipRect.height - 8);
        }
        tooltip.style.left = `${left}px`;
        tooltip.style.top = `${top}px`;
      };

      const hideTip = () => tooltip.classList.add("hidden");

      document.addEventListener("mouseover", e => {
        const badge = e.target.closest(".help-q-badge");
        if (badge) showTip(badge);
      });
      document.addEventListener("mouseout", e => {
        if (e.target.closest(".help-q-badge")) hideTip();
      });
      document.addEventListener("focusin", e => {
        const badge = e.target.closest(".help-q-badge");
        if (badge) showTip(badge);
      });
      document.addEventListener("focusout", e => {
        if (e.target.closest(".help-q-badge")) hideTip();
      });
      document.addEventListener("click", e => {
        const badge = e.target.closest(".help-q-badge");
        if (badge) {
          e.preventDefault();
          e.stopPropagation();
          showTip(badge);
        } else {
          hideTip();
        }
      });
    }

    function appendBadge(el, title, text) {
      if (!el || el.querySelector(".help-q-badge")) return;
      const span = document.createElement("span");
      span.className = "help-q-badge";
      span.tabIndex = 0;
      span.textContent = "?";
      span.setAttribute("data-helptitle", title);
      span.setAttribute("data-helptext", text);
      el.appendChild(span);
    }

    function matchAndBadge(selector, needle, title, text) {
      document.querySelectorAll(selector).forEach(el => {
        if (el.textContent.trim().startsWith(needle)) {
          appendBadge(el, title, text);
        }
      });
    }

    function attachStaticHelpBadges() {
      // View 1: Stocks
      matchAndBadge("#view-stocks span", "Tracked Stocks", "Tracked Stocks", "Total number of Nordic & US stocks currently loaded in your watchlist.");
      matchAndBadge("#view-stocks span", "Avg. Dividend Yield", "Average Dividend Yield", "Mean annual cash dividend yield (%) across all tracked stocks.");
      matchAndBadge("#view-stocks span", "Avg. P/E", "Average Price-to-Earnings Ratio", "Average P/E multiple among profitable companies (share price divided by earnings per share).");
      matchAndBadge("#view-stocks span", "Avg. ROE", "Average Return on Equity", "Net income divided by shareholders' equity — measures how efficiently management generates profits.");
      matchAndBadge("#view-stocks span", "80% Loan-to-Value", "Avanza Collateral LTV", "Stocks approved by Avanza for 80% collateral lending value and discounted margin interest rates.");
      matchAndBadge("#view-stocks h2, #view-stocks h4", "Top 12 Dividend Yield", "Top Dividend Payers", "Ranks highest-yielding stocks color-coded by payout frequency (12x, 4x, 2x, or 1x per year).");
      matchAndBadge("#view-stocks h2, #view-stocks h4", "Valuation (P/E) vs. Profitability", "P/E vs. ROE Bubble Matrix", "Upper-left quadrant combines low valuation (low P/E) with high profitability (high ROE).");
      matchAndBadge("#view-stocks h2, #view-stocks h4", "Side-by-Side Stock Comparison", "Stock Comparison & Cash Flow Simulator", "Simulates annual and per-payout cash dividends for up to 4 selected stocks.");

      // View 2: Funds
      matchAndBadge("#view-funds span", "Tracked Funds", "Tracked Mutual Funds", "Broad index, active, Swedish, global, emerging market, and small-cap mutual funds.");
      matchAndBadge("#view-funds span", "Avg. Total Fee", "Total Ongoing Fund Fee", "Annual management + transaction fee (Total avgift) deducted automatically from fund NAV.");
      matchAndBadge("#view-funds span", "Avg. Sharpe Ratio", "Sharpe Ratio", "Risk-adjusted return above the risk-free rate. Above 1.0 is generally considered strong.");
      matchAndBadge("#view-funds h4", "Fund score:", "Fund score", "A score from 0 to 100 that adds up four things: the yearly fee (35%), the Sharpe ratio, which is the return per unit of risk (35%), the risk level 1-7 (15%) and how many years of history the fund has (15%). It helps you sort a long list, but it cannot see the future: a fund with a high score can still fall. Compare funds of the same kind, and check the fund's own fact sheet before you buy. A tool, not financial advice.");
      matchAndBadge("#view-funds h2, #view-funds h4", "Total Fee (%) vs. 5-Year Return", "Fee Drag vs. 5Y Performance", "Compares ongoing annual fees against 5-year cumulative return.");

      // View 3: ETFs
      matchAndBadge("#view-etfs span", "Tracked ETFs", "Tracked ETFs", "Exchange-Traded Funds listed on Nasdaq Stockholm (SEK) and Frankfurt/Xetra (EUR).");
      matchAndBadge("#view-etfs span", "Avg. Spread", "Bid-Ask Spread (%)", "Typical difference between buy and sell order prices on the exchange.");
      matchAndBadge("#view-etfs h2, #view-etfs h4", "All ETFs in Watchlist", "Full ETF Watchlist", "Sortable ETF table with switchable Dividends/History and Live Intraday Quote views.");

      // View 3B: Current Portfolio Headlines, KPIs & Columns
      matchAndBadge("#view-holdings span", "Total Portfolio Value", "Total Current Portfolio Value", "Live market value of all your owned holdings calculated as (Current Price or NAV × Shares Owned × FX Rate to " + HOME_CUR + ").");
      matchAndBadge("#view-holdings span", "Today's Change (1D)", "Today's Portfolio Change", "Combined intraday gain or loss across your owned share counts based on the latest Data Sync quotes.");
      matchAndBadge("#view-holdings span", "Gain Since Purchase", "Gain Since Purchase", "Current value minus what you paid, in " + HOME_CUR + ". Includes exchange rate changes. Dividends and tax are not included. Only holdings with a price paid are counted.");
      matchAndBadge("#view-holdings span", "Est. Annual Dividend", "Estimated Annual Dividend Income", "Expected yearly pre-tax cash dividend from your current holdings based on annual dividend per share × shares owned.");
      matchAndBadge("#view-holdings span", "Portfolio Yield & Fee", "Portfolio Yield & Weighted Fee", "Value-weighted dividend yield across your current holdings, alongside total annual fund/ETF fee drag.");
      matchAndBadge("#view-holdings span", "Borrowing Power (LTV)", "Collateral Borrowing Power", "Maximum Avanza margin credit limit (Belåningsutrymme) unlocked by your actual holdings.");
      matchAndBadge("#view-overview h2", "Your return vs an index", "Your return vs an index", "Your portfolio grows both from the market and from the money you put in. Here the money you put in is taken out. 'Return' and its 'Per year' (time-weighted) show how well your holdings did, as if you had put everything in on day one, so they can be compared directly with an index. 'Money-weighted per year' (internal rate of return) is the yearly interest your money actually earned, counting when and how much you put in. The index rows put exactly the same money into the fund or ETF you pick, on the same days. If a cheap index fund keeps beating you, that is worth knowing. A tool, not financial advice.");
      matchAndBadge("#view-holdings h3", "Trade history", "Trade history", "A list of every buy, sale and dividend. 'New trade' also changes the units and average price on My Portfolio; 'Already in My Portfolio' only adds it to the list, for filling in past trades. Units on My Portfolio that no logged trade explains count as one starting purchase at the price and date you entered there. The gain on a sale uses the average cost method: the price of the units sold is the average you paid for all units you held, with fees. Sales and dividends are money taken out, which makes the yearly return on the Overview exact. A tool, not tax advice.");
      matchAndBadge("#view-holdings h3", "Tax report (K4)", "Tax report (K4)", "In Sweden, selling shares or funds in a regular account (depå) is taxed at 30% of the gain, and you report each sale on the K4 form. Per security and year you give the units sold, the sale price after the fee (försäljningspris), what you paid for them (omkostnadsbelopp, the average price with fees) and the gain or loss. Section A is for shares, equity and mixed funds and ETFs; section C for interest funds and bonds. If you do not know what you paid, the 20% rule lets you use 20% of the sale price as the cost. An ISK or KF has no K4: it pays a yearly standard tax instead. Your broker usually reports your sales, so check against the figures already filled in. A tool, not tax advice.");
      matchAndBadge("#view-holdings h3", "Currency exposure", "Currency exposure", "When you own foreign companies, part of your result depends on exchange rates: if the dollar falls against your currency, a US share is worth less to you even if its price is the same. That holds even for funds bought in your own currency, because the fund owns the foreign shares. Stocks count in their country's currency; broad funds are split with a rough estimate for their region (a global fund is about 64% USD). Funds with 'hedged' in the name remove most of this. A spread over several currencies is normal; this shows how big that part is. An estimate, not financial advice.");
      matchAndBadge("#view-holdings h3", "Accounts", "Accounts", "In Sweden the account decides the tax. On an ISK or KF you pay a small standard tax every year on the value (above a tax-free amount), but nothing when you sell or get dividends. In a regular account (depå) you pay 30% on dividends and on gains when you sell, plus a small yearly tax on funds. 'Tax a year, about' and 'Tax if sold today' are rough estimates with the rules in settings.js. Holdings without a chosen account go to the account type you picked in Setup. The K4 tax report uses the depå holdings. A tool, not tax advice.");
      matchAndBadge("#view-holdings h3", "Portfolio health check", "Portfolio health check", "Spreading your money means one bad company, sector or country cannot sink the whole portfolio. Each holding's value is grouped by company, sector and country and compared with your limits in settings.js (healthLimits). Broad funds hold hundreds of companies in many countries, so they count as spread out and are never flagged. Fees: a fund takes its yearly fee from your money every day, and over many years it also costs the growth that money would have made. This is a check, not financial advice.");
      matchAndBadge("#view-holdings h2", "My Current Holdings", "Live Holdings Valuation Table", "Displays your owned positions and multiplies each security's live price/NAV from Data Sync by your exact share count.");
      matchAndBadge("#view-holdings h2", "Current Portfolio Value by Holding", "Top Holdings Breakdown", "Visualizes your largest positions in " + HOME_CUR + " based on current price × quantity.");
      matchAndBadge("#view-holdings h2", "Allocation Breakdown by Asset Class", "Asset Class Distribution", "Shows how your actual capital is split between Stocks, Mutual Funds, and ETFs.");
      matchAndBadge("#view-holdings h2", "Projected 12-Month Dividend Calendar", "12-Month Dividend Calendar", "Spreads each holding's yearly dividend over the months it usually pays, starting with this month. The months come from the payments in the past year, or the company's usual schedule. Amounts are before tax and in " + HOME_CUR + ".");
      matchAndBadge("#view-holdings h3", "Your passive income", "Passive income", "Passive income is money your savings pay you without selling anything, here dividends. 'So far' uses the holdings the dashboard saved at the end of each month, valued at today's dividends, so it shows the growth that comes from buying more. 'Where it could go' adds your monthly saving, a yearly dividend raise and, if ticked, reinvested dividends. Change the numbers to see what matters most. An estimate, not financial advice.");
      matchAndBadge("#view-savings h4", "When can I stop working?", "When can I stop working?", "Your number is the amount that could pay for your spending for the rest of your life. With the 4% rule you take out 4% of it the first year, then the same amount plus inflation each year; that needs about 25 times a year's spending. The year comes from your savings plan: monthly saving, returns, fees, ISK tax and inflation.");
      matchAndBadge("#view-holdings h2", "Quick Holdings Picker", "Quick Watchlist Holdings Picker", "Check any Stock, Fund, or ETF you hold and enter your exact share/unit count inline.");

      const cpColTips = {
        "Shares / Units Owned": ["Shares / Units Owned", "Exact number of shares (for stocks/ETFs) or units (for mutual funds) you currently hold."],
        "Current Price / NAV": ["Live Unit Price / NAV", "Latest price or fund NAV pulled from your dashboard and Data Sync updates."],
        "Position Value (Native)": ["Position Value (Native Currency)", "Unit Price × Shares Owned in the security's native trading currency (SEK, USD, or EUR)."],
        ["Current Value (" + HOME_CUR + ")"]: ["Current Value in " + HOME_CUR + "", "Total position market value converted to " + HOME_CUR + " using the USD/SEK and EUR/SEK rates above."],
        "Weight (%)": ["Actual Portfolio Weight (%)", "Share of your total current portfolio value held in this position."],
        "Est. Annual Div.": ["Estimated Annual Dividend", "Projected yearly cash dividend in " + HOME_CUR + " from your owned shares in this security."],
        ["LTV Credit (" + HOME_CUR + ")"]: ["Collateral Credit (" + HOME_CUR + ")", "Borrowing space in " + HOME_CUR + " unlocked by this holding based on Avanza's LTV %."]
      };
      document.querySelectorAll("#view-holdings th").forEach(th => {
        const raw = th.textContent.trim();
        if (cpColTips[raw]) appendBadge(th, cpColTips[raw][0], cpColTips[raw][1]);
      });

      // View 4: 60/40 Portfolio Builder
      matchAndBadge("#view-portfolio h2", "60/40 Allocation Calculator", "60/40 Strategy Model", "Balances 60% long-term capital growth (index funds & compounders) with 40% high-cash-flow dividend payers.");
      matchAndBadge("#view-portfolio h2", "Individual Allocation per Holding", "Custom Target Weights", "Assign exact % or " + HOME_CUR + " weights per holding to preview projected yield, fees, and borrowing power.");
      matchAndBadge("#view-portfolio h2", "Model Portfolio 12-Month Dividend Calendar", "Model 12-Month Dividend Calendar", "Shows projected monthly " + HOME_CUR + " cash payouts across January–December for your target 60/40 basket.");

      // View 5: Comparison & DCF
      matchAndBadge("#view-compare h2", "Side-by-Side Comparison", "Multi-Asset Duel", "Compare up to 4 stocks, funds, or ETFs side-by-side with automatic ★ best-in-row highlights.");
      matchAndBadge("#view-compare h4", "Advisor Quick Takeaways", "Category Champions & Auto-Verdict", "Automatically crowns the winner in Cash Yield, Valuation/Fee, Quality/Sharpe, 5Y Growth, and Lowest Volatility, flags concentration or yield-trap risks, and calculates a balanced multi-factor score.");
      matchAndBadge("#view-compare h2", "Historical Performance", "Multi-Period Return & CAGR", "Compares 1-day to 5-year cumulative performance, annualized CAGR, and 5-year capital growth.");
      matchAndBadge("#view-compare h2", "Side-by-Side 12-Month Dividend Calendar", "Side-by-Side Dividend Timing", "Color-coded stacked bar chart & monthly grid showing which months each compared security pays dividends, making it easy to combine complementary payout schedules.");
      matchAndBadge("#view-compare h2", "Quick Discounted Cash Flow", "5-Year DCF Intrinsic Valuation", "Discounts 5 years of projected Free Cash Flow plus a Gordon Growth Terminal Value back to today's fair share price.");
    }
