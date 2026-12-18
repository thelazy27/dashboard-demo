    // switchTab, event listeners and startup. Must load last.
    function switchTab(tabName) {
      activeTab = tabName;
      const tabs = ["overview", "stocks", "funds", "etfs", "holdings", "portfolio", "savings", "compare", "lab", "winners", "health"];
      tabs.forEach(t => {
        const viewEl = document.getElementById(`view-${t}`);
        if (viewEl) {
          if (t === tabName) viewEl.classList.remove("hidden");
          else viewEl.classList.add("hidden");
        }
      });

      // A main tab can hold several views (data-group on its button): Find investments holds Stocks, Funds, ETFs
      // and Winner Finder, Plan & simulate holds Watchlists & Simulator and the 60/40 Builder. A row of buttons
      // (.tab-group-bar, data-for) above the views picks one.
      document.querySelectorAll(".tab-group-bar").forEach(bar => {
        bar.classList.toggle("hidden", !bar.dataset.for.split(" ").includes(tabName));
        bar.querySelectorAll("[data-find]").forEach(b => b.setAttribute("aria-current", String(b.dataset.find === tabName)));
      });
      document.querySelectorAll(".main-tab-btn").forEach(btn => {
        if (btn.dataset.tab === tabName || (btn.dataset.group || "").split(" ").includes(tabName)) {
          btn.setAttribute("aria-current", "page"); // styled in css/dashboard.css
          btn.scrollIntoView({ block: "nearest", inline: "nearest" });
        } else btn.removeAttribute("aria-current");
      });

      if (tabName === "overview") { renderOverview(); return; }

      requestAnimationFrame(() => {
        if (tabName === "stocks") updateStocksView();
        else if (tabName === "funds") updateFundsView();
        else if (tabName === "etfs") updateEtfsView();
        else if (tabName === "holdings") renderCurrentPortfolioView();
        else if (tabName === "portfolio") renderPortfolioBuilderView();
        else if (tabName === "savings") { renderSavingsPlan(); renderAccountCompare(); }
        else if (tabName === "compare") renderQuickCompareView();
        else if (tabName === "lab") renderLab();
        else if (tabName === "winners") renderWinnerFinder();
        else if (tabName === "health") renderDataHealth();
      });
    }

    // =========================================================================
    // 12. EVENT LISTENERS & INITIALIZATION
    // =========================================================================
    function initEvents() {
      document.querySelectorAll(".main-tab-btn").forEach(btn => {
        btn.addEventListener("click", () => switchTab(btn.dataset.tab));
      });

      // Stock filters
      document.getElementById("stockSearchInput")?.addEventListener("input", e => {
        stockState.search = e.target.value.trim();
        updateStocksView();
      });

      document.querySelectorAll(".stock-quick-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          stockState.quick = btn.dataset.squick;
          document.querySelectorAll(".stock-quick-btn").forEach(b => {
            b.className = "stock-quick-btn rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800";
          });
          btn.className = "stock-quick-btn rounded-lg bg-cyan-500 px-2.5 py-1.5 text-xs font-semibold text-slate-950 transition";
          updateStocksView();
        });
      });

      document.querySelectorAll(".stock-sector-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          stockState.sector = btn.dataset.sector;
          document.querySelectorAll(".stock-sector-btn").forEach(b => {
            b.className = "stock-sector-btn rounded-full border border-slate-700/80 bg-slate-800/60 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-600";
          });
          btn.className = "stock-sector-btn rounded-full border border-cyan-500/60 bg-cyan-500/20 px-3 py-1.5 text-xs font-semibold text-cyan-300 transition";
          updateStocksView();
        });
      });

      document.getElementById("stockMinYieldSlider")?.addEventListener("input", e => {
        stockState.minYield = parseFloat(e.target.value) || 0;
        const lbl = document.getElementById("stockMinYieldLabel");
        if (lbl) lbl.textContent = `${formatNum(stockState.minYield, 2)}%`;
        updateStocksView();
      });

      document.getElementById("stockMaxPeSlider")?.addEventListener("input", e => {
        stockState.maxPe = parseInt(e.target.value, 10) || 60;
        const lbl = document.getElementById("stockMaxPeLabel");
        if (lbl) lbl.textContent = stockState.maxPe >= 60 ? "All" : `≤ ${stockState.maxPe}x`;
        updateStocksView();
      });

      document.getElementById("resetStockFiltersBtn")?.addEventListener("click", () => {
        stockState.search = "";
        stockState.quick = "ALL";
        stockState.sector = "ALL";
        stockState.minYield = 0;
        stockState.maxPe = 60;
        document.getElementById("stockSearchInput").value = "";
        document.getElementById("stockMinYieldSlider").value = "0";
        document.getElementById("stockMaxPeSlider").value = "60";
        document.getElementById("stockMinYieldLabel").textContent = "0.00%";
        document.getElementById("stockMaxPeLabel").textContent = "All";
        document.querySelectorAll(".stock-quick-btn").forEach(b => {
          b.className = b.dataset.squick === "ALL"
            ? "stock-quick-btn rounded-lg bg-cyan-500 px-2.5 py-1.5 text-xs font-semibold text-slate-950 transition"
            : "stock-quick-btn rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800";
        });
        document.querySelectorAll(".stock-sector-btn").forEach(b => {
          b.className = b.dataset.sector === "ALL"
            ? "stock-sector-btn rounded-full border border-cyan-500/60 bg-cyan-500/20 px-3 py-1.5 text-xs font-semibold text-cyan-300 transition"
            : "stock-sector-btn rounded-full border border-slate-700/80 bg-slate-800/60 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-600";
        });
        updateStocksView();
      });

      document.getElementById("stockSimAmountInput")?.addEventListener("input", e => {
        stockState.simAmount = parseFloat(e.target.value) || 25000;
        renderStockComparisonGrid();
      });

      document.getElementById("presetStockCoreBtn")?.addEventListener("click", () => {
        stockState.selectedIds = [117, 110, 124, 132];
        updateStocksView();
      });
      document.getElementById("presetStockHighYieldBtn")?.addEventListener("click", () => {
        stockState.selectedIds = [...STOCKS_DATA].sort((a, b) => b.divYield - a.divYield).slice(0, 4).map(s => s.id);
        updateStocksView();
      });
      document.getElementById("presetStockBanksBtn")?.addEventListener("click", () => {
        stockState.selectedIds = [132, 133, 134, 135];
        updateStocksView();
      });

      document.querySelectorAll(".stock-table-mode-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          stockState.tableMode = btn.dataset.stablemode;
          document.querySelectorAll(".stock-table-mode-btn").forEach(b => {
            b.className = "stock-table-mode-btn rounded-lg px-3 py-1 text-xs font-medium text-slate-300 transition hover:bg-slate-800";
          });
          btn.className = "stock-table-mode-btn rounded-lg bg-cyan-500 px-3 py-1 text-xs font-semibold text-slate-950 transition";
          renderStocksTable(getSortedStocks(getFilteredStocks()));
        });
      });

      // Fund filters
      document.getElementById("fundSearchInput")?.addEventListener("input", e => {
        fundState.search = e.target.value.trim();
        updateFundsView();
      });

      document.querySelectorAll(".fund-list-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          fundState.list = btn.dataset.flist;
          document.querySelectorAll(".fund-list-btn").forEach(b => {
            b.className = "fund-list-btn rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800";
          });
          btn.className = "fund-list-btn rounded-lg bg-cyan-500 px-2.5 py-1.5 text-xs font-semibold text-slate-950 transition";
          updateFundsView();
        });
      });

      document.querySelectorAll(".fund-quick-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          fundState.quick = btn.dataset.fquick;
          document.querySelectorAll(".fund-quick-btn").forEach(b => {
            b.className = "fund-quick-btn rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800";
          });
          btn.className = "fund-quick-btn rounded-lg bg-cyan-500 px-2.5 py-1.5 text-xs font-semibold text-slate-950 transition";
          updateFundsView();
        });
      });

      document.querySelectorAll(".fund-cat-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          fundState.category = btn.dataset.fcat;
          document.querySelectorAll(".fund-cat-btn").forEach(b => {
            b.className = "fund-cat-btn rounded-full border border-slate-700/80 bg-slate-800/60 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-600";
          });
          btn.className = "fund-cat-btn rounded-full border border-cyan-500/60 bg-cyan-500/20 px-3 py-1.5 text-xs font-semibold text-cyan-300 transition";
          updateFundsView();
        });
      });

      document.getElementById("fundMaxFeeSlider")?.addEventListener("input", e => {
        fundState.maxFee = parseFloat(e.target.value) || 2.50;
        const lbl = document.getElementById("fundMaxFeeLabel");
        if (lbl) lbl.textContent = `${formatNum(fundState.maxFee, 2)}%`;
        updateFundsView();
      });

      document.getElementById("resetFundFiltersBtn")?.addEventListener("click", () => {
        fundState.search = "";
        fundState.list = "ALL";
        fundState.quick = "ALL";
        fundState.category = "ALL";
        fundState.maxFee = 2.50;
        document.getElementById("fundSearchInput").value = "";
        document.getElementById("fundMaxFeeSlider").value = "2.50";
        document.getElementById("fundMaxFeeLabel").textContent = "2.50%";
        document.querySelectorAll(".fund-list-btn").forEach(b => {
          b.className = b.dataset.flist === "ALL"
            ? "fund-list-btn rounded-lg bg-cyan-500 px-2.5 py-1.5 text-xs font-semibold text-slate-950 transition"
            : "fund-list-btn rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800";
        });
        document.querySelectorAll(".fund-quick-btn").forEach(b => {
          b.className = b.dataset.fquick === "ALL"
            ? "fund-quick-btn rounded-lg bg-cyan-500 px-2.5 py-1.5 text-xs font-semibold text-slate-950 transition"
            : "fund-quick-btn rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800";
        });
        document.querySelectorAll(".fund-cat-btn").forEach(b => {
          b.className = b.dataset.fcat === "ALL"
            ? "fund-cat-btn rounded-full border border-cyan-500/60 bg-cyan-500/20 px-3 py-1.5 text-xs font-semibold text-cyan-300 transition"
            : "fund-cat-btn rounded-full border border-slate-700/80 bg-slate-800/60 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-600";
        });
        updateFundsView();
      });

      document.querySelectorAll(".fund-bar-metric-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          fundState.barMetric = btn.dataset.fbarmetric;
          document.querySelectorAll(".fund-bar-metric-btn").forEach(b => {
            b.className = "fund-bar-metric-btn rounded-lg px-2.5 py-1 text-xs font-medium text-slate-300 hover:bg-slate-800";
          });
          btn.className = "fund-bar-metric-btn rounded-lg bg-cyan-500 px-2.5 py-1 text-xs font-semibold text-slate-950";
          renderFundCharts(getFilteredFunds());
        });
      });

      document.getElementById("fundSimAmountInput")?.addEventListener("input", e => {
        fundState.simAmount = parseFloat(e.target.value) || 100000;
        renderFundComparisonGrid();
      });

      document.getElementById("presetFundGlobalBtn")?.addEventListener("click", () => { fundState.selectedIds = [17, 13, 2]; updateFundsView(); });
      document.getElementById("presetFundSwedenBtn")?.addEventListener("click", () => { fundState.selectedIds = [3, 18, 21, 10]; updateFundsView(); });
      document.getElementById("presetFundSmallCapBtn")?.addEventListener("click", () => { fundState.selectedIds = [7, 25, 29, 31]; updateFundsView(); });
      document.getElementById("presetFundEmBtn")?.addEventListener("click", () => { fundState.selectedIds = [1, 14, 19, 23]; updateFundsView(); });

      document.querySelectorAll(".fund-sort-th").forEach(th => {
        th.addEventListener("click", () => {
          const key = th.dataset.fsort;
          if (!key) return;
          if (fundState.sortKey === key) fundState.sortDir = fundState.sortDir === "asc" ? "desc" : "asc";
          else { fundState.sortKey = key; fundState.sortDir = key === "name" || key === "category" ? "asc" : "desc"; }
          renderFundsTable(getSortedFunds(getFilteredFunds()));
        });
      });

      // ETF filters
      document.getElementById("etfSearchInput")?.addEventListener("input", e => {
        etfState.search = e.target.value.trim();
        updateEtfsView();
      });

      document.querySelectorAll(".etf-quick-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          etfState.quick = btn.dataset.equick;
          document.querySelectorAll(".etf-quick-btn").forEach(b => {
            b.className = "etf-quick-btn rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800";
          });
          btn.className = "etf-quick-btn rounded-lg bg-cyan-500 px-2.5 py-1.5 text-xs font-semibold text-slate-950 transition";
          updateEtfsView();
        });
      });

      document.querySelectorAll(".etf-cat-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          etfState.category = btn.dataset.ecat;
          document.querySelectorAll(".etf-cat-btn").forEach(b => {
            b.className = "etf-cat-btn rounded-full border border-slate-700/80 bg-slate-800/60 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-600";
          });
          btn.className = "etf-cat-btn rounded-full border border-cyan-500/60 bg-cyan-500/20 px-3 py-1.5 text-xs font-semibold text-cyan-300 transition";
          updateEtfsView();
        });
      });

      document.getElementById("etfMarketSelect")?.addEventListener("change", e => {
        etfState.market = e.target.value || "ALL";
        updateEtfsView();
      });

      document.getElementById("etfMaxFeeSlider")?.addEventListener("input", e => {
        etfState.maxFee = parseFloat(e.target.value) || 0.70;
        const lbl = document.getElementById("etfMaxFeeLabel");
        if (lbl) lbl.textContent = `${formatNum(etfState.maxFee, 2)}%`;
        updateEtfsView();
      });

      document.getElementById("resetEtfFiltersBtn")?.addEventListener("click", () => {
        etfState.search = "";
        etfState.quick = "ALL";
        etfState.category = "ALL";
        etfState.market = "ALL";
        etfState.maxFee = 0.70;
        document.getElementById("etfSearchInput").value = "";
        document.getElementById("etfMaxFeeSlider").value = "0.70";
        document.getElementById("etfMaxFeeLabel").textContent = "0.70%";
        document.querySelectorAll(".etf-quick-btn").forEach(b => {
          b.className = b.dataset.equick === "ALL"
            ? "etf-quick-btn rounded-lg bg-cyan-500 px-2.5 py-1.5 text-xs font-semibold text-slate-950 transition"
            : "etf-quick-btn rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800";
        });
        document.querySelectorAll(".etf-cat-btn").forEach(b => {
          b.className = b.dataset.ecat === "ALL"
            ? "etf-cat-btn rounded-full border border-cyan-500/60 bg-cyan-500/20 px-3 py-1.5 text-xs font-semibold text-cyan-300 transition"
            : "etf-cat-btn rounded-full border border-slate-700/80 bg-slate-800/60 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-600";
        });
        updateEtfsView();
      });

      document.querySelectorAll(".etf-bar-metric-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          etfState.barMetric = btn.dataset.ebarmetric;
          document.querySelectorAll(".etf-bar-metric-btn").forEach(b => {
            b.className = "etf-bar-metric-btn rounded-lg px-2.5 py-1 text-xs font-medium text-slate-300 hover:bg-slate-800";
          });
          btn.className = "etf-bar-metric-btn rounded-lg bg-cyan-500 px-2.5 py-1 text-xs font-semibold text-slate-950";
          renderEtfCharts(getFilteredEtfs());
        });
      });

      document.querySelectorAll(".etf-table-mode-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          etfState.tableMode = btn.dataset.etablemode;
          document.querySelectorAll(".etf-table-mode-btn").forEach(b => {
            b.className = "etf-table-mode-btn rounded-lg px-3 py-1 text-xs font-medium text-slate-300 transition hover:bg-slate-800";
          });
          btn.className = "etf-table-mode-btn rounded-lg bg-cyan-500 px-3 py-1 text-xs font-semibold text-slate-950 transition";
          renderEtfsTable(getSortedEtfs(getFilteredEtfs()));
        });
      });

      document.getElementById("presetEtfDivBtn")?.addEventListener("click", () => { etfState.selectedIds = [211, 205, 207, 214]; updateEtfsView(); });
      document.getElementById("presetEtfCoveredBtn")?.addEventListener("click", () => { etfState.selectedIds = [201, 202, 203, 204]; updateEtfsView(); });
      document.getElementById("presetEtfIndexBtn")?.addEventListener("click", () => { etfState.selectedIds = [208, 210, 212, 213]; updateEtfsView(); });

      // 60/40 Portfolio Builder
      document.getElementById("p6040CapitalInput")?.addEventListener("input", e => {
        portfolioState.capital = Math.max(1000, parseFloat(e.target.value) || 100000);
        const sld = document.getElementById("p6040CapitalSlider");
        if (sld) sld.value = String(Math.min(1000000, portfolioState.capital));
        renderPortfolioBuilderView();
      });

      document.getElementById("p6040CapitalSlider")?.addEventListener("input", e => {
        portfolioState.capital = parseInt(e.target.value, 10) || 100000;
        const inp = document.getElementById("p6040CapitalInput");
        if (inp) inp.value = String(portfolioState.capital);
        renderPortfolioBuilderView();
      });

      document.getElementById("p6040Auto6040Btn")?.addEventListener("click", applyAuto6040Weights);
      document.getElementById("p6040EqualBtn")?.addEventListener("click", applyEqualPortfolioWeights);
      document.getElementById("p6040NormalizeBtn")?.addEventListener("click", normalizePortfolioWeights);

      document.querySelectorAll(".p6040-preset-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          const p = btn.dataset.ppreset;
          if (p === "core6040") {
            portfolioState.basketIds = [17, 23, 117, 110, 124, 211];
            portfolioState.allocations = { 17: 30, 23: 20, 117: 10, 110: 10, 124: 15, 211: 15 };
          } else if (p === "banks6040") {
            portfolioState.basketIds = [17, 18, 132, 133, 134, 135];
            portfolioState.allocations = { 17: 40, 18: 20, 132: 10, 133: 10, 134: 10, 135: 10 };
          } else if (p === "monthlyDiv") {
            portfolioState.basketIds = [17, 117, 110, 112, 205, 211];
            portfolioState.allocations = { 17: 40, 117: 20, 110: 15, 112: 10, 205: 10, 211: 5 };
          }
          renderPortfolioBuilderView();
        });
      });

      document.querySelectorAll(".p6040-filter-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          portfolioState.filter = btn.dataset.pfilter;
          document.querySelectorAll(".p6040-filter-btn").forEach(b => {
            b.className = "p6040-filter-btn rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-cyan-500/50";
          });
          btn.className = "p6040-filter-btn rounded-xl bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition";
          renderPortfolioBuilderView();
        });
      });

      document.getElementById("p6040SearchInput")?.addEventListener("input", e => {
        portfolioState.search = e.target.value.trim();
        renderPortfolioBuilderView();
      });

      // Comparison, History & DCF
      [0, 1, 2, 3].forEach(idx => {
        document.getElementById(`compareSlot${idx}`)?.addEventListener("change", e => {
          compareState.slots[idx] = e.target.value ? Number(e.target.value) : null;
          renderQuickCompareView();
        });
      });

      document.querySelectorAll(".compare-preset-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          const p = btn.dataset.cpreset;
          const map = {
            banks: [132, 133, 134, 135],
            highdivstocks: [110, 124, 135, 132],
            realestate: [110, 112, null, null],
            invest: [117, 115, null, null],
            industry: [101, 107, 120, 128],
            globalfunds: [17, 13, 2, null],
            smallcapfunds: [7, 25, 29, 31],
            divetfs: [211, 205, 207, 214],
            divmix: [110, 124, 211, 205]
          };
          compareState.slots = map[p] || [132, 133, 134, 135];
          populateCompareDropdowns();
          applyEqualCompareWeights();
        });
      });

      document.getElementById("compareTotalCapitalInput")?.addEventListener("input", e => {
        compareState.totalCapital = parseFloat(e.target.value) || 100000;
        renderQuickCompareView();
      });

      document.getElementById("compareEqualWeightBtn")?.addEventListener("click", applyEqualCompareWeights);

      document.getElementById("histStartCapitalInput")?.addEventListener("input", e => {
        compareState.histStartCapital = parseFloat(e.target.value) || 100000;
        renderQuickCompareView();
      });

      document.querySelectorAll(".hist-chart-mode-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          compareState.histChartMode = btn.dataset.histchartmode;
          document.querySelectorAll(".hist-chart-mode-btn").forEach(b => {
            b.className = "hist-chart-mode-btn rounded-lg px-3 py-1 text-xs font-medium text-slate-300 transition hover:bg-slate-800";
          });
          btn.className = "hist-chart-mode-btn rounded-lg bg-cyan-500 px-3 py-1 text-xs font-semibold text-slate-950 transition";
          renderQuickCompareView();
        });
      });

      document.querySelectorAll(".dcf-input").forEach(inp => {
        inp.addEventListener("input", calculateSimpleDCF);
      });

      document.getElementById("dcfResetBtn")?.addEventListener("click", () => {
        document.getElementById("dcfFcf").value = "100";
        document.getElementById("dcfGrowth").value = "8";
        document.getElementById("dcfDiscount").value = "10";
        document.getElementById("dcfTerminal").value = "2.5";
        document.getElementById("dcfNetDebt").value = "220";
        document.getElementById("dcfShares").value = "10";
        document.getElementById("dcfMos").value = "20";
        calculateSimpleDCF();
      });
    }

    document.addEventListener("DOMContentLoaded", () => {
      try {
        updateSyncStatusUI(window.DASHBOARD_DATA && window.DASHBOARD_DATA.generatedAt ? "Updater data " + window.DASHBOARD_DATA.generatedAt : "Using built-in snapshot", false);
        loadPersistedMarketData();
        normalizeStockCountries();
        loadPersistedHoldings();
        labLoad();
        applyMovedIds(movedOwnIds);
        updateOwnedFlags();
        updateAddNewCategoryOptions();
        initHelpTooltipSystem();
        attachStaticHelpBadges();
        populateCompareDropdowns();
        initEvents();
        initHoldingsEvents();
        initAutomationEvents();
        initOverview();

        try {
          const savedSheets = JSON.parse(localStorage.getItem(STORAGE_SHEETS_KEY) || "null");
          if (savedSheets) {
            if (savedSheets.sUrl) document.getElementById("sheetStocksCsvUrl").value = savedSheets.sUrl;
            if (savedSheets.fUrl) document.getElementById("sheetFundsCsvUrl").value = savedSheets.fUrl;
            if (savedSheets.eUrl) document.getElementById("sheetEtfsCsvUrl").value = savedSheets.eUrl;
            if (savedSheets.autoSync) {
              document.getElementById("sheetAutoSyncCheckbox").checked = true;
              syncFromGoogleSheets(true);
            }
          }
        } catch (e) {}

        updateStocksView();
        calculateSimpleDCF();
        paCheck();
        rmRender();
        switchTab("overview");
        initRefresh();
        initSetupWizard();
      } catch (err) {
        console.error("Dashboard startup error:", err);
      }
    });
