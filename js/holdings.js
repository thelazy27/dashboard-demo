    // =========================================================================
    // 7B. VIEW 3B: CURRENT PORTFOLIO (LIVE HOLDINGS x QUANTITY)
    // =========================================================================
    const STORAGE_HOLDINGS_KEY = "dashboard_current_holdings_v1";

    // Holdings saved before live rates existed: anything but the old fixed 10.50 / 11.40 was typed by you.
    function readFxManual(saved) {
      holdingsState.fxManual = {
        usdSek: saved.fxManual ? Boolean(saved.fxManual.usdSek) : Boolean(saved.usdSek) && Number(saved.usdSek) !== 10.5,
        eurSek: saved.fxManual ? Boolean(saved.fxManual.eurSek) : Boolean(saved.eurSek) && Number(saved.eurSek) !== 11.4
      };
    }

    // A holding: uid, qty and, when entered, cost (average price paid per unit), bought (first purchase date),
    // costCur (currency of cost; missing means the home currency) and costFx (home currency per unit of that currency when bought; missing means today's rate).
    const holdingDate = v => /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v)) && v <= labToday() ? v : null;
    function holdingClean(x) {
      const out = { uid: Number(x.uid), qty: Math.max(0, Number(x.qty) || 0) };
      if (Number(x.cost) > 0 && isFinite(Number(x.cost))) out.cost = Number(x.cost);
      if (holdingDate(x.bought)) out.bought = x.bought;
      if (/^([A-Z]{3}|GBp)$/.test(String(x.costCur || ""))) out.costCur = x.costCur;
      if (Number(x.costFx) > 0 && isFinite(Number(x.costFx))) out.costFx = Number(x.costFx);
      return out;
    }
    // Prices saved before the currency switch are in the home currency; a new price starts in the currency the security trades in.
    const holdingCostCur = (h, native) => h.costCur || (h.cost ? HOME_CUR : native);

    function loadPersistedHoldings() {
      if (SAVED_HOLDINGS_SNAPSHOT && Array.isArray(SAVED_HOLDINGS_SNAPSHOT.items)) {
        holdingsState.items = SAVED_HOLDINGS_SNAPSHOT.items.map(holdingClean);
        if (SAVED_HOLDINGS_SNAPSHOT.usdSek) holdingsState.usdSek = Number(SAVED_HOLDINGS_SNAPSHOT.usdSek) || 10.50;
        if (SAVED_HOLDINGS_SNAPSHOT.eurSek) holdingsState.eurSek = Number(SAVED_HOLDINGS_SNAPSHOT.eurSek) || 11.40;
        readFxManual(SAVED_HOLDINGS_SNAPSHOT);
      }

      try {
        const raw = localStorage.getItem(STORAGE_HOLDINGS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && Array.isArray(parsed.items)) {
            holdingsState.items = parsed.items
              .filter(x => x && x.uid !== undefined)
              .map(holdingClean);
          }
          if (parsed && parsed.usdSek) holdingsState.usdSek = Math.max(0.1, Number(parsed.usdSek) || 10.50);
          if (parsed && parsed.eurSek) holdingsState.eurSek = Math.max(0.1, Number(parsed.eurSek) || 11.40);
          if (parsed) readFxManual(parsed);
        }
      } catch (e) {
        console.warn("Could not load persisted holdings:", e);
      }
      applyLiveFx();
      updateDynamicSecurityCounts();
    }

    // Exchange rates follow the updater's latest figures until you type your own.
    function applyLiveFx() {
      const fx = ((window.DASHBOARD_DATA || {}).meta || {}).fx || {};
      [["usdSek", "USDSEK"], ["eurSek", "EURSEK"]].forEach(([key, pair]) => {
        if (!holdingsState.fxManual[key] && Number(fx[pair]) > 0) holdingsState[key] = Math.round(Number(fx[pair]) * 100) / 100;
      });
    }

    const STORAGE_DIGEST_KEY = "dashboard_digest_saved_v1";
    function digestHoldings() {
      const names = new Map(getUnifiedAssets().map(a => [a.uid, a.name]));
      return holdingsState.items.filter(h => h.qty > 0).map(h => ({ uid: h.uid, name: names.get(h.uid) || "", qty: h.qty }));
    }
    const digestFx = () => ["usdSek", "eurSek"].reduce((o, k) => (holdingsState.fxManual[k] ? Object.assign(o, { [k]: holdingsState[k] }) : o), {});
    const digestSignature = () => JSON.stringify([digestHoldings(), digestFx()]);

    function updateDigestButton() {
      const btn = document.getElementById("cpSaveDigestBtn");
      if (!btn) return;
      let saved = null;
      try { saved = localStorage.getItem(STORAGE_DIGEST_KEY); } catch (e) {}
      btn.textContent = "Save holdings for digest" + (saved !== null && saved !== digestSignature() ? " (changed since last save)" : "");
    }

    async function saveHoldingsForDigest() {
      const body = JSON.stringify({ savedAt: new Date().toLocaleString("sv-SE").slice(0, 16), ...digestFx(), holdings: digestHoldings() }, null, 2);
      if (typeof window.showSaveFilePicker === "function") {
        try {
          const handle = await window.showSaveFilePicker({ id: "dashboard", suggestedName: "portfolio.json", types: [{ description: "Holdings", accept: { "application/json": [".json"] } }] });
          const w = await handle.createWritable();
          await w.write(body);
          await w.close();
          showToast("Saved. The digest uses it when portfolio.json is in the dashboard folder.");
        } catch (err) {
          if (!err || err.name !== "AbortError") showToast("Could not save portfolio.json: " + ((err && err.message) || "unknown error"));
          return;
        }
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([body], { type: "application/json" }));
        a.download = "portfolio.json";
        a.click();
        showToast("Downloaded portfolio.json. Move it to the dashboard folder.");
      }
      try { localStorage.setItem(STORAGE_DIGEST_KEY, digestSignature()); } catch (e) {}
      updateDigestButton();
    }

    function savePersistedHoldings() {
      updateOwnedFlags();
      try {
        localStorage.setItem(STORAGE_HOLDINGS_KEY, JSON.stringify({
          items: holdingsState.items,
          usdSek: holdingsState.usdSek,
          eurSek: holdingsState.eurSek,
          fxManual: holdingsState.fxManual
        }));
      } catch (e) {
        console.warn("Could not save persisted holdings:", e);
      }
      histRecord();
      updateDynamicSecurityCounts();
    }

    function getHoldingUnitPrice(asset) {
      if (!asset || !asset.raw) return null;
      if (asset.assetType === "Fund") {
        return (asset.raw.nav !== null && asset.raw.nav !== undefined && !isNaN(asset.raw.nav)) ? Number(asset.raw.nav) : null;
      }
      return (asset.raw.price !== null && asset.raw.price !== undefined && !isNaN(asset.raw.price)) ? Number(asset.raw.price) : null;
    }

    function getHoldingCurrency(asset) {
      if (!asset || !asset.raw || asset.assetType === "Fund") return "SEK";
      return asset.raw.currency || (asset.raw.country === "US" ? "USD" : (asset.raw.country === "DE" || asset.raw.country === "FI" ? "EUR" : "SEK"));
    }

    // SEK for one unit of a currency. USD/SEK and EUR/SEK can be typed on My Portfolio; other
    // currencies (GBP, CHF, DKK, NOK...) follow the updater's latest rates. London prices are in pence.
    const FX_FALLBACK_SEK = { GBP: 13.5, CHF: 12.0, DKK: 1.5, NOK: 0.95 };
    const FX_MISSING = new Set(); // currencies with no exchange rate, counted as SEK; My Portfolio warns about them
    function sekPerUnit(currency) {
      const raw = String(currency || "SEK");
      if (raw === "GBp" || raw === "GBX" || raw === "GBx") return sekPerUnit("GBP") / 100;
      const c = raw.toUpperCase();
      if (c === "SEK") return 1;
      if (c === "USD") return Math.max(0.1, Number(holdingsState.usdSek) || 10.50);
      if (c === "EUR") return Math.max(0.1, Number(holdingsState.eurSek) || 11.40);
      const live = Number((((window.DASHBOARD_DATA || {}).meta || {}).fx || {})[c + "SEK"]);
      if (live > 0) return live;
      if (FX_FALLBACK_SEK[c]) return FX_FALLBACK_SEK[c];
      if (!FX_MISSING.has(c)) console.warn("No exchange rate for " + c + "; counted as SEK.");
      FX_MISSING.add(c);
      return 1;
    }

    // Home currency (settings.js) for one unit of a currency.
    function getFxRateToHome(currency) {
      return sekPerUnit(currency) / sekPerUnit(HOME_CUR);
    }

    const sekToHome = v => v === null || v === undefined ? v : v / sekPerUnit(HOME_CUR);

    const cpRemoved = new Map(); // holdings removed since the page was opened, so a misclick can be undone
    let cpBuyUid = null; // the holding with the Bought more form open

    window.toggleCurrentPortfolioHolding = function(uid, defaultQty = 10) {
      const numId = Number(uid);
      const idx = holdingsState.items.findIndex(x => x.uid === numId);
      if (idx !== -1) {
        const gone = holdingsState.items.splice(idx, 1)[0];
        cpRemoved.set(numId, gone);
        if (gone.cost) showToast("Removed. Tick it in the Quick Holdings Picker to bring it back with its purchase price.");
      } else if (cpRemoved.has(numId)) {
        holdingsState.items.push(cpRemoved.get(numId));
      } else {
        holdingsState.items.push({ uid: numId, qty: Math.max(0, Number(defaultQty) || 0) });
      }
      savePersistedHoldings();
      renderCurrentPortfolioView();
    };

    window.setCurrentPortfolioQty = function(uid, rawQty, fromPicker = false) {
      const numId = Number(uid);
      const strVal = String(rawQty ?? "").trim();
      const parsed = parseFloat(strVal.replace(",", "."));
      const cleanQty = isNaN(parsed) ? 0 : Math.max(0, parsed);
      const existing = holdingsState.items.find(x => x.uid === numId);
      if (existing) {
        existing.qty = cleanQty;
      } else if (strVal !== "" && cleanQty > 0) {
        holdingsState.items.push({ uid: numId, qty: cleanQty });
      }
      savePersistedHoldings();
      renderCurrentPortfolioView(fromPicker);
    };

    window.adjustCurrentPortfolioQty = function(uid, delta) {
      const numId = Number(uid);
      const existing = holdingsState.items.find(x => x.uid === numId);
      if (!existing) return;
      existing.qty = Math.max(0, Math.round((existing.qty + delta) * 10000) / 10000);
      savePersistedHoldings();
      renderCurrentPortfolioView();
    };

    // ---------------------------------------------------------------- purchase price and gain
    // Only redraws the gain figures, so you can tab through the price and date fields.
    window.cpSetPurchase = function (uid, field, value) {
      const h = holdingsState.items.find(x => x.uid === uid);
      if (!h) return;
      if (field === "cost") {
        const asset = getUnifiedAssets().find(a => a.uid === uid), cur = holdingCostCur(h, getHoldingCurrency(asset));
        if (cur !== HOME_CUR) h.costCur = cur;
      }
      const v = field === "bought" ? holdingDate(value) : labPos(value);
      if (v) h[field] = v; else delete h[field];
      if (!v && String(value).trim()) showToast(field === "bought" ? "Enter a date that is not in the future." : field === "cost" ? "Enter a price above 0." : "Enter an exchange rate above 0.");
      savePersistedHoldings();
      cpRenderGains(getHoldingRows(getUnifiedAssets()));
    };

    // Says which currency the typed price is in. The number itself is left as it is.
    window.cpSetCostCur = function (uid, cur) {
      const h = holdingsState.items.find(x => x.uid === uid);
      if (!h) return;
      h.costCur = cur;
      savePersistedHoldings();
      renderCurrentPortfolioView();
      document.getElementById("cpCur-" + uid + "-" + cur)?.focus();
    };

    // Today's rate, with more decimals when one unit is worth little (for example a krona in dollars).
    const cpFxText = cur => { const rate = getFxRateToHome(cur); return formatNum(rate, rate < 1 ? 4 : 2); };

    function cpCurrencyHtml(r) {
      if (r.currency === HOME_CUR && r.costCur === HOME_CUR) return "";
      const other = r.costCur !== HOME_CUR ? r.costCur : r.currency, name = dhEsc(r.asset.name);
      const btn = c => '<button type="button" id="cpCur-' + r.asset.uid + '-' + c + '" onclick="cpSetCostCur(' + r.asset.uid + ', \'' + c + '\')" aria-pressed="' + (c === r.costCur) + '" class="px-2 py-1 text-xs font-semibold ' +
        (c === r.costCur ? 'bg-cyan-500 text-slate-950' : 'bg-slate-950 text-slate-300 hover:bg-slate-800') + '">' + c + '</button>';
      return '<div class="mt-1.5 flex items-center justify-end gap-1.5"><div role="group" aria-label="Currency of the price paid for ' + name + '" class="inline-flex overflow-hidden rounded-lg border border-slate-700/90">' + btn(HOME_CUR) + btn(other) + '</div>' +
        (r.costCur === HOME_CUR ? "" : '<label class="flex items-center gap-1.5 text-xs text-slate-300">' + HOME_CUR + ' per ' + other + ' when bought<input type="number" min="0" step="any" value="' + (r.costFx ?? "") + '" placeholder="' + cpFxText(other) +
          '" title="Optional. Left empty, today\'s rate is used." aria-label="' + HOME_CUR + ' per ' + other + ' when you bought ' + name + ', optional" onchange="cpSetPurchase(' + r.asset.uid + ', \'costFx\', this.value)" onkeydown="if(event.key===\'Enter\'){this.blur();}" class="w-24 rounded-lg border border-slate-700/90 bg-slate-950 px-2 py-1 text-right font-mono text-xs text-white placeholder-slate-500 focus:border-cyan-500 focus:outline-none"></label>') + '</div>';
    }

    window.cpToggleBuy = function (uid) {
      cpBuyUid = cpBuyUid === uid ? null : uid;
      renderCurrentPortfolioView();
      document.getElementById("cpBuyQty")?.focus();
    };

    window.cpSaveBuy = function () {
      const h = holdingsState.items.find(x => x.uid === cpBuyUid), read = id => document.getElementById(id).value;
      const qty = labPos(read("cpBuyQty")), price = labPos(read("cpBuyPrice")), day = read("cpBuyDate");
      if (!h || !h.cost) return;
      const cur = h.costCur || HOME_CUR;
      if (!qty || !price) { showToast("Enter how many units you bought and the price per unit in " + cur + "."); return; }
      if (day && !holdingDate(day)) { showToast("Enter a date that is not in the future."); return; }
      tdLogBuy(h.uid, qty, price, cur, cur !== HOME_CUR && h.costFx ? labPos(read("cpBuyFx")) || null : null, day); // also in the trade history (trades.js)
      const old = h.qty;
      if (cur !== HOME_CUR && h.costFx) { // average rate, weighted by the amount bought at each rate
        const rate = labPos(read("cpBuyFx")) || getFxRateToHome(cur);
        h.costFx = Math.round((old * h.cost * h.costFx + qty * price * rate) / (old * h.cost + qty * price) * 1e6) / 1e6;
      }
      h.qty = Math.round((old + qty) * 1e6) / 1e6;
      h.cost = Math.round((old * h.cost + qty * price) / (old + qty) * 1e4) / 1e4;
      if (day && (!old || (h.bought && day < h.bought))) h.bought = day; // keeps the first purchase date
      cpBuyUid = null;
      savePersistedHoldings();
      renderCurrentPortfolioView();
      showToast("Saved. You now own " + formatNum(h.qty, h.qty % 1 ? 2 : 0) + " units at an average of " + formatNum(h.cost, 2) + " " + cur + ".");
    };

    function cpBuyRowHtml(r) {
      const field = (id, label, type, extra) => '<label class="text-xs text-slate-300">' + label + '<input id="' + id + '" type="' + type + '" ' + extra + ' onkeydown="if(event.key===\'Enter\')cpSaveBuy()" class="mt-1 block w-36 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white focus:border-cyan-500 focus:outline-none"></label>';
      return '<tr class="bg-slate-950/60"><td colspan="13" class="px-3 py-3"><div class="sticky left-3 flex w-fit flex-wrap items-end gap-3"><p class="w-full text-xs font-semibold text-white">Bought more ' + dhEsc(r.asset.name) + '</p>' +
        field("cpBuyQty", "Units bought", "number", 'min="0" step="any"') + field("cpBuyPrice", "Price per unit (" + r.costCur + ")", "number", 'min="0" step="any"') +
        (r.costCur !== HOME_CUR && r.costFx ? field("cpBuyFx", HOME_CUR + " per " + r.costCur + " (optional)", "number", 'min="0" step="any" placeholder="' + cpFxText(r.costCur) + '"') : "") + field("cpBuyDate", "Date (optional)", "date", 'max="' + labToday() + '"') +
        '<button type="button" onclick="cpSaveBuy()" class="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400">Add purchase</button>' +
        '<button type="button" onclick="cpToggleBuy(' + r.asset.uid + ')" class="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800">Cancel</button></div></td></tr>';
    }

    // Totals for the holdings that have both a purchase price and a current price.
    function getGainSummary(rows) {
      const held = rows.filter(r => r.qty > 0), known = held.filter(r => r.gainSek !== null);
      const cost = known.reduce((s, r) => s + r.costSek, 0), gain = known.reduce((s, r) => s + r.gainSek, 0);
      return { held: held.length, known: known.length, cost, gain, pct: cost > 0 ? gain / cost * 100 : null };
    }

    function cpRenderGains(rows) {
      const el = id => document.getElementById(id), g = getGainSummary(rows);
      rows.forEach(r => {
        const cell = el("cpGain-" + r.asset.uid), buy = el("cpBuyBtn-" + r.asset.uid), hint = el("cpCostHint-" + r.asset.uid);
        if (!cell) return;
        const pct = r.gainSek === null ? null : r.gainSek / r.costSek * 100;
        cell.innerHTML = r.gainSek === null ? '<span class="text-slate-500">—</span>'
          : '<div class="font-semibold ' + getPctColorClass(r.gainSek) + '">' + ovSek(r.gainSek, true) + '</div><div class="text-xs ' + getPctColorClass(pct) + '">' + formatPct(pct) + '</div>';
        buy.classList.toggle("hidden", !r.cost);
        // A price marked with the wrong currency looks like a huge gain or a huge loss. Only checked when the two currencies differ a lot in value.
        const ratio = r.cost && r.currency !== HOME_CUR && r.unitPrice !== null ? r.unitPrice * r.fx / (r.cost * r.costRate) : 1;
        const other = r.costCur === HOME_CUR ? r.currency : HOME_CUR, swap = getFxRateToHome(other) / getFxRateToHome(r.costCur);
        const wrong = swap > 3 ? ratio > 5 : swap < 1 / 3 ? ratio < 0.2 : false;
        hint.classList.toggle("hidden", !wrong);
        if (wrong) hint.textContent = "Is this price in " + other + "? Switch the currency above.";
      });
      const tone = g.known ? getPctColorClass(g.gain) : "text-white";
      el("cpGainSek").textContent = g.known ? ovSek(g.gain, true) : "—";
      el("cpGainSek").className = "font-mono text-2xl font-bold " + tone;
      el("cpGainPctBadge").textContent = g.known ? formatPct(g.pct) : "—";
      el("cpGainNote").textContent = !g.known ? "Enter the price you paid in the table below"
        : "Paid " + ovSek(g.cost) + (g.known < g.held ? " • covers " + g.known + " of " + g.held + " holdings" : "") + " • dividends not included";
      const foot = el("cpGainFoot");
      if (foot) { foot.textContent = g.known ? ovSek(g.gain, true) : "—"; foot.className = "whitespace-nowrap px-3 py-3.5 text-right " + tone; }
    }

    // The OWNED badges and "My Holdings" filters always follow the holdings saved in this browser.
    function updateOwnedFlags() {
      const owned = new Set(holdingsState.items.filter(x => x.qty > 0).map(x => Number(x.uid)));
      [STOCKS_DATA, FUNDS_DATA, ETFS_DATA].forEach(rows => rows.forEach(r => { r.holding = owned.has(Number(r.id)); }));
    }

    function renderHoldingsCharts(enrichedRows, totalSek) {
      if (typeof Chart === "undefined") return;

      const barCanvas = document.getElementById("cpHoldingsBarChart");
      const emptyText = totalSek > 0 ? "" : "Add holdings to see this chart.";
      setChartEmpty(barCanvas, emptyText);
      setChartEmpty(document.getElementById("cpAssetMixChart"), emptyText);
      const barCtx = barCanvas ? barCanvas.getContext("2d") : null;
      if (barCtx) {
        if (holdingsBarChart) holdingsBarChart.destroy();
        const sortedRows = [...enrichedRows]
          .filter(r => r.valueSek > 0)
          .sort((a, b) => b.valueSek - a.valueSek)
          .slice(0, 12);

        const typeColor = t => (TYPE_COLORS[t] || TYPE_COLORS.ETF) + "e0";

        holdingsBarChart = new Chart(barCtx, {
          type: "bar",
          data: {
            labels: sortedRows.map(r => r.asset.name.length > 26 ? r.asset.name.slice(0, 24) + "…" : r.asset.name),
            datasets: [{
              label: "Position Value (" + HOME_CUR + ")",
              data: sortedRows.map(r => Math.round(r.valueSek)),
              backgroundColor: sortedRows.map(r => typeColor(r.asset.assetType)),
              borderRadius: 6
            }]
          },
          options: {
            indexAxis: "y",
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: {
                callbacks: {
                  label: c => {
                    const row = sortedRows[c.dataIndex];
                    const pct = totalSek > 0 ? (row.valueSek / totalSek) * 100 : 0;
                    return ` ${Math.round(row.valueSek).toLocaleString("en-US")} ${HOME_CUR} (${formatNum(pct, 1)}%) • ${row.qty} units`;
                  }
                }
              }
            },
            scales: {
              x: { grid: { color: "rgba(51, 65, 85, 0.35)" }, ticks: { color: "#94a3b8", font: { size: 12 }, callback: v => `${Number(v).toLocaleString("en-US")} ${CUR_SHORT}` } },
              y: { grid: { display: false }, ticks: { color: "#e2e8f0", font: { size: 12 } } }
            }
          }
        });
      }

      const mixCanvas = document.getElementById("cpAssetMixChart");
      const mixCtx = mixCanvas ? mixCanvas.getContext("2d") : null;
      if (mixCtx) {
        if (holdingsAssetMixChart) holdingsAssetMixChart.destroy();
        const stockTotal = enrichedRows.filter(r => r.asset.assetType === "Stock").reduce((s, r) => s + r.valueSek, 0);
        const fundTotal = enrichedRows.filter(r => r.asset.assetType === "Fund").reduce((s, r) => s + r.valueSek, 0);
        const etfTotal = enrichedRows.filter(r => r.asset.assetType === "ETF").reduce((s, r) => s + r.valueSek, 0);

        holdingsAssetMixChart = new Chart(mixCtx, {
          type: "doughnut",
          data: {
            labels: ["Stocks", "Mutual Funds", "ETFs"],
            datasets: [{
              data: [Math.round(stockTotal), Math.round(fundTotal), Math.round(etfTotal)],
              backgroundColor: [TYPE_COLORS.Stock + "e0", TYPE_COLORS.Fund + "e0", TYPE_COLORS.ETF + "e0"],
              borderColor: "#0f172a",
              borderWidth: 2
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: "62%",
            plugins: {
              legend: { position: "bottom", labels: { color: "#cbd5e1", font: { size: 12 }, padding: 16 } },
              tooltip: {
                callbacks: {
                  label: c => {
                    const val = Number(c.raw) || 0;
                    const pct = totalSek > 0 ? (val / totalSek) * 100 : 0;
                    return ` ${c.label}: ${val.toLocaleString("en-US")} ${HOME_CUR} (${formatNum(pct, 1)}%)`;
                  }
                }
              }
            }
          }
        });
      }
    }

    // One row per holding with value, day change, dividend, fee and credit in SEK. Also used by the Overview tab.
    function getHoldingRows(allAssets) {
      return holdingsState.items
        .map(entry => {
          const asset = allAssets.find(a => a.uid === entry.uid);
          if (!asset) return null;
          const qty = Math.max(0, Number(entry.qty) || 0);
          const unitPrice = getHoldingUnitPrice(asset);
          const currency = getHoldingCurrency(asset);
          const fx = getFxRateToHome(currency);

          const valueNative = unitPrice !== null ? unitPrice * qty : 0;
          const valueSek = valueNative * fx;

          let dayChangeSek = 0;
          if (asset.raw.d1Change !== null && asset.raw.d1Change !== undefined && !isNaN(asset.raw.d1Change)) {
            dayChangeSek = Number(asset.raw.d1Change) * qty * fx;
          } else if (asset.raw.d1 !== null && asset.raw.d1 !== undefined && !isNaN(asset.raw.d1) && valueSek > 0) {
            const d1Pct = Number(asset.raw.d1);
            const prevSek = valueSek / (1 + d1Pct / 100);
            dayChangeSek = valueSek - prevSek;
          }

          let annualDivSek = 0;
          if (asset.assetType === "Stock" && asset.raw.divAmount > 0) {
            annualDivSek = Number(asset.raw.divAmount) * qty * fx;
          } else if ((asset.assetType === "Stock" || asset.assetType === "ETF") && asset.raw.divYield > 0) {
            annualDivSek = valueSek * (Number(asset.raw.divYield) / 100);
          }

          const feePct = (asset.assetType === "Fund" || asset.assetType === "ETF") ? (Number(asset.raw.fee) || 0) : 0;
          const annualFeeSek = valueSek * (feePct / 100);
          const ltvCreditSek = valueSek * ((Number(asset.leverage) || 0) / 100);

          const cost = Number(entry.cost) > 0 ? Number(entry.cost) : null;
          const costCur = holdingCostCur(entry, currency), costFx = Number(entry.costFx) > 0 ? Number(entry.costFx) : null;
          const costRate = costCur === HOME_CUR ? 1 : costFx || getFxRateToHome(costCur);
          const costSek = cost !== null ? cost * costRate * qty : null;
          const gainSek = costSek > 0 && unitPrice !== null ? valueSek - costSek : null;

          return {
            asset,
            qty,
            cost,
            costCur,
            costFx,
            costRate,
            bought: entry.bought || "",
            costSek,
            gainSek,
            unitPrice,
            currency,
            fx,
            valueNative,
            valueSek,
            dayChangeSek,
            annualDivSek,
            annualFeeSek,
            ltvCreditSek
          };
        })
        .filter(Boolean);
    }

    function renderCurrentPortfolioView(preservePickerDom = false) {
      const allAssets = getUnifiedAssets();

      const usdInput = document.getElementById("cpUsdSekInput");
      const eurInput = document.getElementById("cpEurSekInput");
      if (usdInput && document.activeElement !== usdInput) usdInput.value = formatNum(holdingsState.usdSek, 2);
      if (eurInput && document.activeElement !== eurInput) eurInput.value = formatNum(holdingsState.eurSek, 2);
      [["cpUsdFxTag", "usdSek"], ["cpEurFxTag", "eurSek"]].forEach(([id, key]) => {
        const tag = document.getElementById(id), own = holdingsState.fxManual[key];
        if (tag) { tag.textContent = own ? "Own" : "Live"; tag.title = own ? "You typed this rate. Click to use the latest rate from each refresh." : "Updated with each refresh. Type a rate, or click, to keep your own."; }
      });
      updateDigestButton();

      const addSel = document.getElementById("cpAddSecuritySelect");
      if (addSel) {
        const prevVal = addSel.value;
        const usStocksList = STOCKS_DATA.filter(s => stockMarket(s) === "US");
        const seStocksList = STOCKS_DATA.filter(s => stockMarket(s) === "SE");
        const otherStocksList = STOCKS_DATA.filter(s => stockMarket(s) === "EU");
        const renderStockOpt = s => `<option value="${s.id}">${dhEsc(s.name)} (${s.price !== null ? formatNum(s.price, 2) + ' ' + s.currency : 'No price'})</option>`;
        const usOpts = usStocksList.map(renderStockOpt).join("");
        const seOpts = seStocksList.map(renderStockOpt).join("");
        const nordicOpts = otherStocksList.map(renderStockOpt).join("");
        const fundsOpts = FUNDS_DATA.map(f => `<option value="${f.id}">${dhEsc(f.name)} (NAV ${f.nav !== null ? formatNum(f.nav, 2) + ' SEK' : '—'})</option>`).join("");
        const etfsOpts = ETFS_DATA.map(e => `<option value="${e.id}">${dhEsc(e.name)} (${e.price !== null ? formatNum(e.price, 2) + ' ' + e.currency : 'No price'})</option>`).join("");
        addSel.innerHTML = `
          ${usStocksList.length > 0 ? `<optgroup label="US Stocks (${usStocksList.length})">${usOpts}</optgroup>` : ''}
          <optgroup label="Swedish Stocks (${seStocksList.length})">${seOpts}</optgroup>
          ${otherStocksList.length > 0 ? `<optgroup label="Other European Stocks (${otherStocksList.length})">${nordicOpts}</optgroup>` : ''}
          <optgroup label="Funds (${FUNDS_DATA.length})">${fundsOpts}</optgroup>
          <optgroup label="ETFs (${ETFS_DATA.length})">${etfsOpts}</optgroup>
        `;
        if (prevVal) addSel.value = prevVal;
      }

      const cpUsBtn = document.getElementById("cpPickerUsBtn");
      if (cpUsBtn) {
        const usCount = STOCKS_DATA.filter(s => isUsStock(s)).length;
        const setPickerBtnTxt = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
        setPickerBtnTxt("cpPickerAllBtn", `All (${allAssets.length})`);
        setPickerBtnTxt("cpPickerStockBtn", `Stocks (${STOCKS_DATA.length})`);
        setPickerBtnTxt("cpPickerUsBtn", `US Stocks (${usCount})`);
        setPickerBtnTxt("cpPickerFundBtn", `Funds (${FUNDS_DATA.length})`);
        setPickerBtnTxt("cpPickerEtfBtn", `ETFs (${ETFS_DATA.length})`);
        setPickerBtnTxt("cpPickerOwnedBtn", `In Portfolio (${holdingsState.items.length})`);
      }

      const enriched = getHoldingRows(allAssets);

      const totalSek = enriched.reduce((s, r) => s + r.valueSek, 0);
      const totalDayChangeSek = enriched.reduce((s, r) => s + r.dayChangeSek, 0);
      const prevTotalSek = totalSek - totalDayChangeSek;
      const totalDayChangePct = prevTotalSek > 0 ? (totalDayChangeSek / prevTotalSek) * 100 : 0;

      const totalAnnualDivSek = enriched.reduce((s, r) => s + r.annualDivSek, 0);
      const totalMonthlyDivSek = totalAnnualDivSek / 12;
      const totalAnnualFeeSek = enriched.reduce((s, r) => s + r.annualFeeSek, 0);
      const totalCreditSek = enriched.reduce((s, r) => s + r.ltvCreditSek, 0);

      const portfolioYieldPct = totalSek > 0 ? (totalAnnualDivSek / totalSek) * 100 : 0;
      const weightedFeePct = totalSek > 0 ? (totalAnnualFeeSek / totalSek) * 100 : 0;
      const avgLtvPct = totalSek > 0 ? (totalCreditSek / totalSek) * 100 : 0;

      const stockCnt = enriched.filter(r => r.asset.assetType === "Stock").length;
      const fundCnt = enriched.filter(r => r.asset.assetType === "Fund").length;
      const etfCnt = enriched.filter(r => r.asset.assetType === "ETF").length;

      const setTxt = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
      setTxt("cpPositionsCountBadge", `${enriched.length} Holdings`);
      setTxt("cpTotalValueSek", `${Math.round(totalSek).toLocaleString("en-US")} ${HOME_CUR}`);
      setTxt("cpAssetSplitSummary", `${stockCnt} Stocks • ${fundCnt} Funds • ${etfCnt} ETFs`);

      const daySekEl = document.getElementById("cpDayChangeSek");
      const dayPctBadge = document.getElementById("cpDayChangePctBadge");
      const daySign = totalDayChangeSek > 0 ? "+" : "";
      if (daySekEl) {
        daySekEl.textContent = `${daySign}${Math.round(totalDayChangeSek).toLocaleString("en-US")} ${HOME_CUR}`;
        daySekEl.className = `font-mono text-2xl font-bold ${totalDayChangeSek > 0 ? 'text-emerald-400' : (totalDayChangeSek < 0 ? 'text-rose-400' : 'text-white')}`;
      }
      if (dayPctBadge) {
        dayPctBadge.textContent = formatPct(totalDayChangePct);
        dayPctBadge.className = `rounded-lg px-2 py-0.5 font-mono text-xs font-semibold ${totalDayChangePct > 0 ? 'bg-emerald-500/15 text-emerald-300' : (totalDayChangePct < 0 ? 'bg-rose-500/15 text-rose-300' : 'bg-slate-800 text-slate-300')}`;
      }

      setTxt("cpAnnualDivSek", `${Math.round(totalAnnualDivSek).toLocaleString("en-US")} ${HOME_CUR}/yr`);
      setTxt("cpMonthlyDivBadge", `~${Math.round(totalMonthlyDivSek).toLocaleString("en-US")} ${HOME_CUR}/mo`);
      setTxt("cpPortfolioYieldPct", `${formatNum(portfolioYieldPct, 2)}%`);
      setTxt("cpWeightedFeePct", `• ${formatNum(weightedFeePct, 2)}% fee`);
      setTxt("cpAnnualFeeBadge", `~${Math.round(totalAnnualFeeSek).toLocaleString("en-US")} ${HOME_CUR}/yr fee`);
      setTxt("cpTotalCreditSek", `${Math.round(totalCreditSek).toLocaleString("en-US")} ${HOME_CUR}`);
      setTxt("cpAvgLtvBadge", `${Math.round(avgLtvPct)}% avg LTV`);
      try {
        const cpItems = enriched.filter(r => r.valueSek > 0).map(r => ({
          asset: r.asset, weightPct: totalSek > 0 ? (r.valueSek / totalSek) * 100 : 0, amountSek: r.valueSek,
          yieldPct: r.annualDivSek / r.valueSek * 100, feePct: r.valueSek > 0 ? r.annualFeeSek / r.valueSek * 100 : 0,
          annualDivSek: r.annualDivSek, annualFeeSek: r.annualFeeSek, creditSek: r.ltvCreditSek
        }));
        renderPortfolioAdvisor(cpItems, allAssets, { totalWeight: 100, portfolioFee: weightedFeePct, portfolioYield: portfolioYieldPct }, { pre: "cpAdvisor", holdings: true });
        renderBuyNext(cpItems, allAssets);
        try { renderRebalance(cpItems); } catch (err) { console.error("Rebalancing helper error", err); }
        try { renderAutopilot(cpItems); } catch (err) { console.error("Autopilot error", err); }
      } catch (err) { console.error("Holdings advisor error", err); }
      try { renderPortfolioHealth(enriched); } catch (err) { console.error("Health check error", err); }
      try { renderCurrencyExposure(enriched); } catch (err) { console.error("Currency exposure error", err); }
      try { renderFundOverlap(enriched); } catch (err) { console.error("Fund overlap error", err); }
      try { renderFeeCheck(enriched); } catch (err) { console.error("Fee check error", err); }
      try { renderAccounts(enriched); } catch (err) { console.error("Accounts error", err); }
      try { renderTrades(); } catch (err) { console.error("Trade history error", err); }
      try { renderTaxReport(); } catch (err) { console.error("Tax report error", err); }
      setTxt("cpActiveTableCount", String(enriched.length));
      // A holding in a currency with no exchange rate is counted as if one unit were 1 SEK, which can make totals far off.
      const fxBox = document.getElementById("cpFxMissing"), fxNone = [...new Set(enriched.map(r => String(getHoldingCurrency(r.asset) || "SEK").toUpperCase()).filter(c => FX_MISSING.has(c)))];
      if (fxBox) {
        fxBox.classList.toggle("hidden", !fxNone.length);
        fxBox.innerHTML = fxNone.length ? '<strong>' + dhEsc(fxNone.join(", ")) + ':</strong> <span>There is no exchange rate for this currency, so these holdings are counted as if one unit were worth 1 SEK, and the totals can be far off. Run a price update, or ask for the currency to be added to the updater.</span>' : "";
      }

      const tbody = document.getElementById("cpHoldingsTableBody");
      const tfoot = document.getElementById("cpHoldingsTableFoot");

      if (tbody) {
        if (enriched.length === 0) {
          tbody.innerHTML = `<tr><td colspan="13" class="px-4 py-8 text-center text-xs text-slate-400">Your Current Portfolio is empty. Use the dropdown above or check securities in the Quick Holdings Picker below to add your holdings.</td></tr>`;
        } else {
          tbody.innerHTML = enriched.map(r => {
            const dec = r.unitPrice !== null && r.unitPrice < 25 ? 3 : 2;
            const weightPct = totalSek > 0 ? (r.valueSek / totalSek) * 100 : 0;
            const typeBadge = r.asset.assetType === "Stock"
              ? `<span class="rounded ${TYPE_BADGE_CLASSES.Stock} px-2 py-0.5 text-[11px] font-semibold">${r.asset.raw.country === 'US' ? 'US Stock' : 'Stock'}</span>`
              : (r.asset.assetType === "Fund"
                ? `<span class="rounded ${TYPE_BADGE_CLASSES.Fund} px-2 py-0.5 text-[11px] font-semibold">Fund</span>`
                : `<span class="rounded ${TYPE_BADGE_CLASSES.ETF} px-2 py-0.5 text-[11px] font-semibold">ETF</span>`);

            return `
              <tr class="hover:bg-slate-800/40 transition-colors">
                <td class="sticky left-0 z-10 whitespace-nowrap bg-slate-900/95 px-3 py-3">
                  <div class="font-semibold text-white">${dhEsc(r.asset.name)}</div>
                  <div class="text-[10px] text-slate-400">${dhEsc(r.asset.category)}${r.asset.raw.updatedAt ? ` • Synced ${r.asset.raw.updatedAt}` : ''}</div>
                </td>
                <td class="whitespace-nowrap px-3 py-3">${typeBadge}</td>
                <td class="whitespace-nowrap px-3 py-3 text-right">
                  <div class="inline-flex items-center gap-1 rounded-xl border border-slate-700/90 bg-slate-950 px-1.5 py-1">
                    <button type="button" onclick="adjustCurrentPortfolioQty(${r.asset.uid}, -1)" class="rounded px-1.5 py-0.5 text-xs font-bold text-slate-400 hover:bg-slate-800 hover:text-white" title="Decrease by 1">−</button>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value="${r.qty}"
                      onchange="setCurrentPortfolioQty(${r.asset.uid}, this.value)"
                      onkeydown="if(event.key==='Enter'){this.blur();}"
                      class="w-20 bg-transparent text-right font-mono text-xs font-bold text-cyan-300 focus:outline-none"
                    />
                    <button type="button" onclick="adjustCurrentPortfolioQty(${r.asset.uid}, 1)" class="rounded px-1.5 py-0.5 text-xs font-bold text-slate-400 hover:bg-slate-800 hover:text-white" title="Increase by 1">+</button>
                  </div>
                </td>
                <td class="whitespace-nowrap px-3 py-3 text-right">
                  <div class="flex items-center justify-end gap-1.5">
                    <input type="number" min="0" step="any" value="${r.cost ?? ''}" placeholder="Price paid" aria-label="Average price paid per unit in ${r.costCur} for ${dhEsc(r.asset.name)}"
                      onchange="cpSetPurchase(${r.asset.uid}, 'cost', this.value)" onkeydown="if(event.key==='Enter'){this.blur();}"
                      class="w-24 rounded-lg border border-slate-700/90 bg-slate-950 px-2 py-1 text-right font-mono text-xs font-semibold text-white placeholder-slate-500 focus:border-cyan-500 focus:outline-none" />
                    <input type="date" max="${labToday()}" value="${r.bought}" title="First purchase date (optional)" aria-label="First purchase date for ${dhEsc(r.asset.name)}"
                      onchange="cpSetPurchase(${r.asset.uid}, 'bought', this.value)"
                      class="rounded-lg border border-slate-700/90 bg-slate-950 px-2 py-1 text-xs text-slate-300 focus:border-cyan-500 focus:outline-none" style="color-scheme:dark" />
                  </div>
                  ${cpCurrencyHtml(r)}
                  <button type="button" id="cpBuyBtn-${r.asset.uid}" onclick="cpToggleBuy(${r.asset.uid})" aria-expanded="${cpBuyUid === r.asset.uid}" class="mt-1 text-xs font-semibold text-cyan-300 hover:underline">Bought more</button>
                  <div id="cpCostHint-${r.asset.uid}" class="mt-1 text-xs text-amber-300"></div>
                </td>
                <td class="whitespace-nowrap px-3 py-3 text-right font-mono text-slate-200">
                  ${r.unitPrice !== null ? `${formatNum(r.unitPrice, dec)} ${r.currency}` : '<span class="text-slate-500">No quote</span>'}
                </td>
                <td class="whitespace-nowrap px-3 py-3 text-right font-mono">
                  <div class="font-semibold ${getPctColorClass(r.asset.raw.d1)}">${formatPct(r.asset.raw.d1)}</div>
                  <div class="text-[10px] ${getPctColorClass(r.dayChangeSek)}">${r.dayChangeSek !== 0 ? (r.dayChangeSek > 0 ? '+' : '') + Math.round(r.dayChangeSek).toLocaleString("en-US") + ' ' + HOME_CUR + '' : '—'}</div>
                </td>
                <td class="whitespace-nowrap px-3 py-3 text-right font-mono text-slate-300">
                  ${r.unitPrice !== null ? `${formatNum(r.valueNative, 2)} ${r.currency}` : '—'}
                </td>
                <td class="whitespace-nowrap px-3 py-3 text-right font-mono font-bold text-white">
                  ${Math.round(r.valueSek).toLocaleString("en-US")} ${HOME_CUR}
                </td>
                <td id="cpGain-${r.asset.uid}" class="whitespace-nowrap px-3 py-3 text-right font-mono"></td>
                <td class="whitespace-nowrap px-3 py-3 text-right font-mono text-cyan-300">
                  ${formatNum(weightPct, 1)}%
                </td>
                <td class="whitespace-nowrap px-3 py-3 text-right font-mono ${r.annualDivSek > 0 ? 'text-emerald-400 font-semibold' : 'text-slate-500'}">
                  ${r.annualDivSek > 0 ? `${Math.round(r.annualDivSek).toLocaleString("en-US")} ${HOME_CUR}/yr` : '0 ' + HOME_CUR + ''}
                </td>
                <td data-avanza class="whitespace-nowrap px-3 py-3 text-right font-mono text-purple-300">
                  ${Math.round(r.ltvCreditSek).toLocaleString("en-US")} ${HOME_CUR}
                </td>
                <td class="whitespace-nowrap px-3 py-3 text-center">
                  <button type="button" onclick="toggleCurrentPortfolioHolding(${r.asset.uid})" class="rounded-lg bg-slate-800/80 px-2 py-1 text-[11px] text-slate-400 hover:bg-rose-500/20 hover:text-rose-300" title="Remove holding">✕</button>
                </td>
              </tr>
            ` + (cpBuyUid === r.asset.uid && r.cost ? cpBuyRowHtml(r) : "");
          }).join("");
        }
      }

      if (tfoot) {
        tfoot.innerHTML = `
          <tr>
            <td colspan="5" class="px-3 py-3.5 text-left font-sans text-xs font-bold text-slate-300">Total Current Portfolio</td>
            <td class="whitespace-nowrap px-3 py-3.5 text-right ${getPctColorClass(totalDayChangeSek)}">${daySign}${Math.round(totalDayChangeSek).toLocaleString("en-US")} ${HOME_CUR}</td>
            <td class="px-3 py-3.5 text-right text-slate-400">—</td>
            <td class="whitespace-nowrap px-3 py-3.5 text-right text-cyan-300">${Math.round(totalSek).toLocaleString("en-US")} ${HOME_CUR}</td>
            <td id="cpGainFoot"></td>
            <td class="whitespace-nowrap px-3 py-3.5 text-right text-slate-200">${enriched.length > 0 ? '100.0%' : '0.0%'}</td>
            <td class="whitespace-nowrap px-3 py-3.5 text-right text-emerald-400">${Math.round(totalAnnualDivSek).toLocaleString("en-US")} ${HOME_CUR}/yr</td>
            <td data-avanza class="whitespace-nowrap px-3 py-3.5 text-right text-purple-300">${Math.round(totalCreditSek).toLocaleString("en-US")} ${HOME_CUR}</td>
            <td></td>
          </tr>
        `;
      }

      cpRenderGains(enriched);
      renderHoldingsCharts(enriched, totalSek);
      renderDividendCalendarSection(
        enriched.map(r => ({ asset: r.asset, qty: r.qty, annualDivSek: r.annualDivSek })),
        {
          listId: "cpDivPayList",
          peakBadgeId: "cpDivCalPeakBadge",
          avgMonthlyId: "cpDivCalAvgMonthly",
          gridId: "cpDividendCalendarGrid",
          chartId: "cpDividendCalendarChart",
          chartVar: "cpDividendCalendarChart",
          stackedByAsset: false
        }
      );
      try { renderDividendGrowth(enriched); } catch (err) { console.error("Passive income error", err); }
      try { if (typeof renderDividendsReceived === "function") renderDividendsReceived(); } catch (err) { console.error("Dividends received error", err); }
      try { if (typeof rmRender === "function") rmRender(); } catch (err) { console.error("Monthly reminder error", err); }

      const pickerTbody = document.getElementById("cpPickerTableBody");
      const qtyMap = new Map(holdingsState.items.map(x => [x.uid, x.qty]));

      if (pickerTbody && preservePickerDom) {
        allAssets.forEach(a => {
          const rowEl = document.getElementById(`cp-picker-row-${a.uid}`);
          if (!rowEl) return;
          const isOwned = qtyMap.has(a.uid);
          const qty = isOwned ? qtyMap.get(a.uid) : 0;
          const unitPrice = getHoldingUnitPrice(a);
          const currency = getHoldingCurrency(a);
          const fx = getFxRateToHome(currency);
          const valSek = (isOwned && unitPrice !== null) ? unitPrice * qty * fx : 0;

          rowEl.className = `hover:bg-slate-800/40 transition-colors ${isOwned ? 'bg-cyan-950/20' : ''}`;
          const chk = rowEl.querySelector(".cp-picker-owned-chk");
          if (chk) chk.checked = isOwned;
          const valCell = rowEl.querySelector(".cp-picker-val-cell");
          if (valCell) {
            valCell.className = `cp-picker-val-cell whitespace-nowrap px-3 py-2.5 text-right font-mono ${valSek > 0 ? 'font-bold text-white' : 'text-slate-500'}`;
            valCell.textContent = valSek > 0 ? `${Math.round(valSek).toLocaleString("en-US")} ${HOME_CUR}` : "0 " + HOME_CUR + "";
          }
        });
      } else if (pickerTbody) {
        const filteredPicker = allAssets.filter(a => {
          if (holdingsState.pickerSearch && !a.name.toLowerCase().includes(holdingsState.pickerSearch.toLowerCase())) return false;
          const pf = holdingsState.pickerFilter;
          if (pf === "Stock") return a.assetType === "Stock";
          if (pf === "US") return a.assetType === "Stock" && isUsStock(a.raw);
          if (pf === "Fund") return a.assetType === "Fund";
          if (pf === "ETF") return a.assetType === "ETF";
          if (pf === "OWNED_ONLY") return qtyMap.has(a.uid);
          return true;
        });

        pickerTbody.innerHTML = filteredPicker.map(a => {
          const isOwned = qtyMap.has(a.uid);
          const qty = isOwned ? qtyMap.get(a.uid) : 0;
          const unitPrice = getHoldingUnitPrice(a);
          const currency = getHoldingCurrency(a);
          const fx = getFxRateToHome(currency);
          const valSek = (isOwned && unitPrice !== null) ? unitPrice * qty * fx : 0;
          const dec = unitPrice !== null && unitPrice < 25 ? 3 : 2;

          return `
            <tr id="cp-picker-row-${a.uid}" class="hover:bg-slate-800/40 transition-colors ${isOwned ? 'bg-cyan-950/20' : ''}">
              <td class="px-3 py-2.5 text-center">
                <input type="checkbox" ${isOwned ? 'checked' : ''} onchange="toggleCurrentPortfolioHolding(${a.uid}, 10)" class="cp-picker-owned-chk h-4 w-4 rounded border-slate-600 bg-slate-800 text-cyan-500 focus:ring-0" />
              </td>
              <td class="whitespace-nowrap px-3 py-2.5 font-semibold text-white">
                ${a.assetType === "Stock"
                  ? `<button type="button" onclick="toggleStockCountryFlag(${a.uid})" title="Click to toggle US / Nordic tag" class="mr-1.5 rounded bg-slate-800 px-1.5 py-0.5 text-[11px] hover:bg-slate-700">${isUsStock(a.raw) ? 'US' : 'SE'}</button>`
                  : ''}${dhEsc(a.name)}
              </td>
              <td class="whitespace-nowrap px-3 py-2.5 text-slate-400">${a.assetType} • ${dhEsc(a.category)}</td>
              <td class="whitespace-nowrap px-3 py-2.5 text-right font-mono text-slate-300">
                ${unitPrice !== null ? `${formatNum(unitPrice, dec)} ${currency}` : '—'}
              </td>
              <td class="whitespace-nowrap px-3 py-2.5 text-right">
                <input
                  type="number"
                  min="0"
                  step="any"
                  value="${isOwned ? qty : ''}"
                  placeholder="0"
                  oninput="setCurrentPortfolioQty(${a.uid}, this.value, true)"
                  onchange="setCurrentPortfolioQty(${a.uid}, this.value, false)"
                  onkeydown="if(event.key==='Enter'){this.blur();}"
                  class="w-24 rounded-lg border border-slate-700/80 bg-slate-950 px-2.5 py-1 text-right font-mono text-xs font-semibold text-cyan-300 placeholder-slate-600 focus:border-cyan-500 focus:outline-none"
                />
              </td>
              <td class="cp-picker-val-cell whitespace-nowrap px-3 py-2.5 text-right font-mono ${valSek > 0 ? 'font-bold text-white' : 'text-slate-500'}">
                ${valSek > 0 ? `${Math.round(valSek).toLocaleString("en-US")} ${HOME_CUR}` : '0 ' + HOME_CUR + ''}
              </td>
            </tr>
          `;
        }).join("");

        if (filteredPicker.length === 0) {
          const isUsEmpty = holdingsState.pickerFilter === "US" && STOCKS_DATA.filter(s => isUsStock(s)).length === 0;
          pickerTbody.innerHTML = isUsEmpty
            ? `<tr><td colspan="6" class="px-4 py-8 text-center text-xs text-slate-300">
                <div class="mx-auto max-w-lg space-y-2.5">
                  <p class="font-semibold text-white">No US stocks have been imported into this HTML file yet (currently ${STOCKS_DATA.length} Nordic stocks).</p>
                  <p class="text-slate-400">Import your Avanza US watchlist via Data Sync (or run <code class="text-cyan-300">py permanent_dashboard_auto_updater.py</code>) and click <strong class="text-white">⬇ Export Updated HTML</strong>.</p>
                  <div class="pt-1">
                    <button type="button" onclick="openUsWatchlistImportModal()" class="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400">+ Import US Watchlist from Avanza</button>
                  </div>
                </div>
              </td></tr>`
            : `<tr><td colspan="6" class="px-4 py-6 text-center text-xs text-slate-400">
                No securities match your current picker filter.
                <button type="button" onclick="resetCurrentPortfolioPickerFilters()" class="ml-2 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-semibold text-cyan-300 hover:border-cyan-500/50">Reset Picker Filter</button>
              </td></tr>`;
        }
      }
    }

    window.resetCurrentPortfolioPickerFilters = function() {
      holdingsState.pickerFilter = "ALL";
      holdingsState.pickerSearch = "";
      const searchInp = document.getElementById("cpPickerSearchInput");
      if (searchInp) searchInp.value = "";
      document.querySelectorAll(".cp-picker-filter-btn").forEach(b => {
        b.className = b.dataset.cppicker === "ALL"
          ? "cp-picker-filter-btn rounded-lg bg-cyan-500 px-2.5 py-1 text-xs font-semibold text-slate-950 transition"
          : "cp-picker-filter-btn rounded-lg px-2.5 py-1 text-xs font-medium text-slate-300 transition hover:bg-slate-800";
      });
      renderCurrentPortfolioView();
    };

    function initHoldingsEvents() {
      document.getElementById("cpAddHoldingBtn")?.addEventListener("click", () => {
        const sel = document.getElementById("cpAddSecuritySelect");
        const qtyInp = document.getElementById("cpAddQtyInput");
        if (!sel || !sel.value) return;
        const uid = Number(sel.value);
        const qty = Math.max(0, parseFloat(String(qtyInp?.value || "0").replace(",", ".")) || 0);
        const existing = holdingsState.items.find(x => x.uid === uid);
        if (existing) {
          existing.qty = qty;
        } else {
          holdingsState.items.push({ uid, qty });
        }
        savePersistedHoldings();
        renderCurrentPortfolioView();
        showToast("Updated holding in Current Portfolio!");
      });

      document.getElementById("cpUsdSekInput")?.addEventListener("input", e => {
        const val = parseFloat(String(e.target.value).replace(",", "."));
        if (!isNaN(val) && val > 0) {
          holdingsState.usdSek = val;
          holdingsState.fxManual.usdSek = true;
          savePersistedHoldings();
          renderCurrentPortfolioView();
        }
      });

      document.getElementById("cpEurSekInput")?.addEventListener("input", e => {
        const val = parseFloat(String(e.target.value).replace(",", "."));
        if (!isNaN(val) && val > 0) {
          holdingsState.eurSek = val;
          holdingsState.fxManual.eurSek = true;
          savePersistedHoldings();
          renderCurrentPortfolioView();
        }
      });

      document.getElementById("cpSaveDigestBtn")?.addEventListener("click", saveHoldingsForDigest);
      [["cpUsdFxTag", "usdSek"], ["cpEurFxTag", "eurSek"]].forEach(([id, key]) => {
        document.getElementById(id)?.addEventListener("click", () => {
          holdingsState.fxManual[key] = !holdingsState.fxManual[key];
          applyLiveFx();
          savePersistedHoldings();
          renderCurrentPortfolioView();
        });
      });

      document.getElementById("cpTriggerSyncModalBtn")?.addEventListener("click", () => {
        document.getElementById("openDataSyncModalBtn")?.click();
      });


      document.querySelectorAll(".cp-picker-filter-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          holdingsState.pickerFilter = btn.dataset.cppicker;
          document.querySelectorAll(".cp-picker-filter-btn").forEach(b => {
            b.className = "cp-picker-filter-btn rounded-lg px-2.5 py-1 text-xs font-medium text-slate-300 transition hover:bg-slate-800";
          });
          btn.className = "cp-picker-filter-btn rounded-lg bg-cyan-500 px-2.5 py-1 text-xs font-semibold text-slate-950 transition";
          renderCurrentPortfolioView();
        });
      });

      document.getElementById("cpPickerSearchInput")?.addEventListener("input", e => {
        holdingsState.pickerSearch = e.target.value.trim();
        renderCurrentPortfolioView();
      });
    }
