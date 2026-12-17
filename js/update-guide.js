    // UPDATING GUIDE: ticker and fund line builders in the Data Sync window.
    function initGuideTickerBuilder() {
      const nameInp = document.getElementById("guideNewTickerName");
      const symInp = document.getElementById("guideNewTickerSymbol");
      const mktSel = document.getElementById("guideNewTickerMarket");
      const typeSel = document.getElementById("guideNewTickerType");
      const ltvSel = document.getElementById("guideNewTickerLtv");
      const secSel = document.getElementById("guideNewTickerSector");
      const discChk = document.getElementById("guideNewTickerRateDisc");
      const badgeEl = document.getElementById("guideResolvedTickerBadge");
      const codeEl = document.getElementById("guideGeneratedPyLine");
      if (!nameInp || !symInp || !codeEl) return;

      const formatYahooTicker = (rawSym, market) => {
        let s = String(rawSym || "").trim().toUpperCase().replace(/\s+/g, "-");
        if (!s) return "";
        if (market === "RAW") return s;
        s = s.replace(/\.(ST|HE|OL|CO|DE|F)$/i, "");
        if (market === "US") return s.replace(/\./g, "-");
        const suffixMap = { SE: ".ST", FI: ".HE", NO: ".OL", DK: ".CO", DE: ".DE" };
        return s + (suffixMap[market] || "");
      };

      const buildEntryData = () => {
        const cleanName = nameInp.value.trim().replace(/"/g, '\\"');
        const market = mktSel?.value || "SE";
        const assetType = typeSel?.value || "Stock";
        const yahooSym = formatYahooTicker(symInp.value, market);
        const ltv = parseInt(ltvSel?.value || "0", 10) || 0;
        const sector = secSel?.value || "Defense & Tech";
        const rateDisc = Boolean(discChk?.checked);

        if (badgeEl) {
          badgeEl.textContent = yahooSym ? `Yahoo Ticker: ${yahooSym}` : "Yahoo Ticker: —";
        }

        if (!cleanName || !yahooSym) {
          codeEl.textContent = "    # Enter a company name and short name above to generate the Python updater line...";
          return null;
        }

        const pyLine = assetType === "ETF"
          ? `    "${cleanName}": "${yahooSym}",`
          : `    "${cleanName}": {"symbol": "${yahooSym}", "sector": "${sector}", "leverage": ${ltv}, "rateDiscount": ${rateDisc ? "True" : "False"}},`;

        codeEl.textContent = pyLine;
        return { cleanName, rawName: nameInp.value.trim(), yahooSym, market, assetType, ltv, sector, rateDisc, pyLine };
      };

      [nameInp, symInp, mktSel, typeSel, ltvSel, secSel, discChk].forEach(el => {
        el?.addEventListener("input", buildEntryData);
        el?.addEventListener("change", buildEntryData);
      });

      const buildPowerShellCommand = data => {
        const bytes = new TextEncoder().encode(data.pyLine);
        let bin = "";
        bytes.forEach(b => { bin += String.fromCharCode(b); });
        const lineB64 = btoa(bin);
        const keyEsc = data.rawName.replace(/'/g, "''");
        const anchorPattern = data.assetType === "ETF"
          ? `(?m)^(\\s*ETF_TICKERS[^\\r\\n]*\\r?\\n)`
          : `(?m)^(\\s*# --- Add Your US Watchlist Companies Below[^\\r\\n]*\\r?\\n)`;

        return `$f = if (Test-Path 'permanent_dashboard_auto_updater.py') {'permanent_dashboard_auto_updater.py'} else {'update_dashboard.py'}; $c = [IO.File]::ReadAllText($f, [Text.Encoding]::UTF8); $line = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${lineB64}')); if ($c -notmatch [regex]::Escape('"${keyEsc}":')) { $c = $c -replace '${anchorPattern}', "\`$1$line\`r\`n"; [IO.File]::WriteAllText($f, $c, [Text.UTF8Encoding]::new($false)); Write-Host "Added ${keyEsc} to $f!" -ForegroundColor Green } else { Write-Host "${keyEsc} is already in $f" -ForegroundColor Yellow }; py $f`;
      };

      document.getElementById("guideCopyPyLineBtn")?.addEventListener("click", () => {
        const data = buildEntryData();
        if (!data) {
          showToast("Enter both a security name and short ticker first.");
          return;
        }
        navigator.clipboard?.writeText(data.pyLine);
        showToast(`Copied Python line for ${data.rawName} (${data.yahooSym})!`);
      });

      document.getElementById("guideCopyPsInjectBtn")?.addEventListener("click", () => {
        const data = buildEntryData();
        if (!data) {
          showToast("Enter both a security name and short ticker first.");
          return;
        }
        const psCmd = buildPowerShellCommand(data);
        navigator.clipboard?.writeText(psCmd);
        showToast("Copied PowerShell command! Paste in PowerShell to add & run.");
      });

      document.getElementById("guideWritePyFileBtn")?.addEventListener("click", async () => {
        const data = buildEntryData();
        if (!data) {
          showToast("Enter both a security name and short ticker first.");
          return;
        }

        if (typeof window.showOpenFilePicker === "function") {
          try {
            const [handle] = await window.showOpenFilePicker({
              types: [{ description: "Python Updater Script", accept: { "text/x-python": [".py"] } }],
              multiple: false
            });
            const file = await handle.getFile();
            let text = await file.text();
            if (text.includes(`"${data.cleanName}":`)) {
              showToast(`${data.rawName} is already in ${file.name}!`);
              return;
            }
            const anchorRegex = data.assetType === "ETF"
              ? /^(\s*ETF_TICKERS[^\r\n]*\r?\n)/m
              : /^(\s*# --- Add Your US Watchlist Companies Below[^\r\n]*\r?\n)/m;
            if (!anchorRegex.test(text)) {
              showToast(`Could not find ${data.assetType === "ETF" ? "ETF_TICKERS" : "STOCK_TICKERS"} block in ${file.name}.`);
              return;
            }
            text = text.replace(anchorRegex, `$1${data.pyLine}\n`);
            const writable = await handle.createWritable();
            await writable.write(text);
            await writable.close();
            showToast(`Saved ${data.rawName} (${data.yahooSym}) directly into ${file.name}!`);
            return;
          } catch (err) {
            if (err && err.name === "AbortError") return;
          }
        }

        const psCmd = buildPowerShellCommand(data);
        navigator.clipboard?.writeText(psCmd);
        showToast("Direct file write isn't enabled in this browser — copied PowerShell auto-add command instead!");
      });

      document.getElementById("guideAddToBrowserNowBtn")?.addEventListener("click", () => {
        const data = buildEntryData();
        if (!data) {
          showToast("Enter both a security name and short ticker first.");
          return;
        }

        const currency = data.market === "US" ? "USD" : (data.market === "DE" || data.market === "FI" ? "EUR" : "SEK");
        if (data.assetType === "ETF") {
          if (ETFS_DATA.some(e => e.name.toLowerCase() === data.rawName.toLowerCase())) {
            showToast(`${data.rawName} is already in your ETFs list.`);
            return;
          }
          ETFS_DATA.push({
            id: nextOwnId(), own: true,
            name: data.rawName,
            country: data.market === "RAW" ? "SE" : data.market,
            category: "Equity Index",
            group: "Equity Index & Sustainability",
            divYield: 0, price: null, d1Change: null, bid: null, ask: null, high: null, low: null, volume: null,
            updatedAt: new Date().toLocaleDateString("sv-SE"),
            currency, direction: "Long", leverageFactor: "1x", fee: 0.25, spread: 0.05,
            d1: null, w1: null, m1: null, m3: null, m6: null, ytd: null, y1: null, y3: null, y5: null, holding: false
          });
        } else {
          if (STOCKS_DATA.some(s => s.name.toLowerCase() === data.rawName.toLowerCase())) {
            showToast(`${data.rawName} is already in your Stocks list.`);
            return;
          }
          STOCKS_DATA.push({
            id: nextOwnId(), own: true,
            name: data.rawName,
            country: data.market === "RAW" ? "SE" : data.market,
            sector: data.sector,
            holding: false,
            price: null, d1Change: null, bid: null, ask: null, high: null, low: null, volume: null,
            updatedAt: new Date().toLocaleDateString("sv-SE"),
            divYield: 0, divAmount: 0, currency, divFreq: data.market === "US" ? 4 : 1,
            roe: null, volatility: null, beta: null, pb: null, pe: null, ps: null, eps: null, evEbit: null, netDebtEbitda: null,
            leverage: data.ltv, marketCap: "—", marketCapSek: null, rateDiscount: data.rateDisc,
            d1: null, w1: null, m1: null, m3: null, m6: null, ytd: null, y1: null, y3: null, y5: null
          });
        }

        savePersistedMarketData(`Added ${data.rawName} (${data.yahooSym})`);
        refreshActiveViewsAfterDataChange();
        showToast(`Added ${data.rawName} to dashboard! Run Python updater to fetch live figures.`);
      });
    }

    function initGuideFundBuilder() {
      const pasteInp = document.getElementById("guideFundAvanzaQuickPaste");
      const nameInp = document.getElementById("guideNewFundName");
      const catSel = document.getElementById("guideNewFundCategory");
      const feeInp = document.getElementById("guideNewFundFee");
      const navInp = document.getElementById("guideNewFundNav");
      const y1Inp = document.getElementById("guideNewFundY1");
      const y3Inp = document.getElementById("guideNewFundY3");
      const y5Inp = document.getElementById("guideNewFundY5");
      const sharpeInp = document.getElementById("guideNewFundSharpe");
      const ratingSel = document.getElementById("guideNewFundRating");
      const riskSel = document.getElementById("guideNewFundRisk");
      const holdChk = document.getElementById("guideNewFundHolding");
      const jsonOutEl = document.getElementById("guideGeneratedFundJson");
      if (!nameInp || !jsonOutEl) return;

      const parseOptNum = inp => {
        if (!inp) return null;
        const raw = String(inp.value ?? "").trim().replace(",", ".");
        if (!raw) return null;
        const n = parseFloat(raw);
        return isNaN(n) ? null : n;
      };

      const buildFundPayload = () => {
        const rawName = nameInp.value.trim();
        if (!rawName) {
          jsonOutEl.textContent = "  // Enter a fund name above to generate the manual_overrides.json entry...";
          return null;
        }

        const category = catSel?.value || "Global";
        const fee = parseOptNum(feeInp);
        const nav = parseOptNum(navInp);
        const y1 = parseOptNum(y1Inp);
        const y3 = parseOptNum(y3Inp);
        const y5 = parseOptNum(y5Inp);
        const sharpe = parseOptNum(sharpeInp);
        const rating = ratingSel?.value ? parseInt(ratingSel.value, 10) : null;
        const risk = riskSel?.value ? parseInt(riskSel.value, 10) : 4;
        const holding = Boolean(holdChk?.checked);

        const obj = {
          assetType: "Fund",
          category
        };
        if (fee !== null) obj.fee = fee;
        if (nav !== null) obj.nav = nav;
        if (y1 !== null) obj.y1 = y1;
        if (y3 !== null) obj.y3 = y3;
        if (y5 !== null) obj.y5 = y5;
        if (sharpe !== null) obj.sharpe = sharpe;
        if (rating !== null) obj.rating = rating;
        if (risk !== null) obj.risk = risk;

        const wrapped = { [rawName]: obj };
        const fullFormatted = JSON.stringify(wrapped, null, 2);
        const innerEntry = fullFormatted.split("\n").slice(1, -1).join("\n");
        jsonOutEl.textContent = innerEntry;

        return { rawName, obj, wrapped, innerEntry, holding }; // what you own stays in the browser, not in the JSON file
      };

      // Optional 1-row Avanza fund quick-fill parser
      pasteInp?.addEventListener("input", () => {
        const raw = pasteInp.value.trim();
        if (!raw) return;
        const lines = stitchMultilineAvanzaRows(raw.split(/\r?\n/));
        const cols = splitTableRow(lines[0] || "");
        if (cols.length < 2) return;

        let idx = 0;
        while (idx < cols.length && /^(?:köp|sälj|buy|sell)$/i.test(cols[idx])) idx++;
        const parsedName = (cols[idx] || "").replace(/^(?:köp|sälj|buy|sell)\s+/gi, "").trim();
        if (isValidSecurityName(parsedName)) {
          nameInp.value = parsedName;
          const low = parsedName.toLowerCase();
          if (low.includes("småbolag") || low.includes("small cap")) catSel.value = "Small Cap";
          else if (low.includes("sverige") || low.includes("sweden") || low.includes("spiltan aktiefond")) catSel.value = "Sweden";
          else if (low.includes("emerging") || low.includes("tillväxt") || low.includes("asien")) catSel.value = "Emerging Markets";
          else if (low.includes("europa") || low.includes("europe")) catSel.value = "Europe";
          else if (low.includes("usa") || low.includes("north america")) catSel.value = "USA";
          else if (low.includes("global")) catSel.value = "Global";
        }

        const rest = cols.slice(idx + 1).filter(c => c !== "%");
        const nums = rest.map(parseSwNumber);
        if (rest.length >= 9 && rest.every(c => c.includes("%") || /\d/.test(c))) {
          // History layout: 1D, 1W, 1M, 3M, 6M, YTD, 1Y, 3Y, 5Y, [Fee], [NAV]
          if (nums[6] !== null && y1Inp) y1Inp.value = String(nums[6]);
          if (nums[7] !== null && y3Inp) y3Inp.value = String(nums[7]);
          if (nums[8] !== null && y5Inp) y5Inp.value = String(nums[8]);
          if (nums[9] !== null && feeInp) feeInp.value = String(nums[9]);
          if (nums[10] !== null && navInp) navInp.value = String(nums[10]);
        } else if (nums.length >= 2) {
          // Key metrics / Quote layout: NAV, 1D%, [Fee], [Sharpe]
          if (nums[0] !== null && nums[0] > 10 && navInp) navInp.value = String(nums[0]);
          if (nums[2] !== null && nums[2] >= 0 && nums[2] <= 5 && feeInp) feeInp.value = String(nums[2]);
          if (nums[3] !== null && sharpeInp) sharpeInp.value = String(nums[3]);
        }

        buildFundPayload();
        showToast(`Parsed "${parsedName || "fund row"}" into Fund Builder!`);
      });

      [nameInp, catSel, feeInp, navInp, y1Inp, y3Inp, y5Inp, sharpeInp, ratingSel, riskSel, holdChk].forEach(el => {
        el?.addEventListener("input", buildFundPayload);
        el?.addEventListener("change", buildFundPayload);
      });

      const buildFundPowerShellCommand = data => {
        const bytes = new TextEncoder().encode(JSON.stringify(data.wrapped));
        let bin = "";
        bytes.forEach(b => { bin += String.fromCharCode(b); });
        const b64 = btoa(bin);
        const safeLabel = data.rawName.replace(/'/g, "''");
        return `$f = 'manual_overrides.json'; $root = if (Test-Path $f) { [IO.File]::ReadAllText($f, [Text.Encoding]::UTF8) | ConvertFrom-Json } else { [PSCustomObject]@{ '_comment' = 'Override existing securities OR add brand-new mutual funds.' } }; $entry = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${b64}')) | ConvertFrom-Json; foreach ($p in $entry.PSObject.Properties) { Add-Member -InputObject $root -MemberType NoteProperty -Name $p.Name -Value $p.Value -Force }; [IO.File]::WriteAllText($f, ($root | ConvertTo-Json -Depth 5), [Text.UTF8Encoding]::new($false)); Write-Host "Saved '${safeLabel}' to $f!" -ForegroundColor Green; $py = if (Test-Path 'permanent_dashboard_auto_updater.py') {'permanent_dashboard_auto_updater.py'} else {'update_dashboard.py'}; py $py`;
      };

      document.getElementById("guideCopyFundJsonBtn")?.addEventListener("click", () => {
        const data = buildFundPayload();
        if (!data) {
          showToast("Enter a fund name first.");
          return;
        }
        navigator.clipboard?.writeText(data.innerEntry);
        showToast(`Copied JSON entry for ${data.rawName}!`);
      });

      document.getElementById("guideCopyFundPsBtn")?.addEventListener("click", () => {
        const data = buildFundPayload();
        if (!data) {
          showToast("Enter a fund name first.");
          return;
        }
        const psCmd = buildFundPowerShellCommand(data);
        navigator.clipboard?.writeText(psCmd);
        showToast("Copied PowerShell command! Paste in PowerShell to save & run.");
      });

      document.getElementById("guideWriteOverridesFileBtn")?.addEventListener("click", async () => {
        const data = buildFundPayload();
        if (!data) {
          showToast("Enter a fund name first.");
          return;
        }

        if (typeof window.showOpenFilePicker === "function") {
          try {
            const [handle] = await window.showOpenFilePicker({
              types: [{ description: "Manual Overrides JSON", accept: { "application/json": [".json"] } }],
              multiple: false
            });
            const file = await handle.getFile();
            const rawText = await file.text();
            const parsed = rawText.trim() ? JSON.parse(rawText) : { _comment: "Override existing securities OR add brand-new mutual funds." };
            parsed[data.rawName] = data.obj;
            const writable = await handle.createWritable();
            await writable.write(JSON.stringify(parsed, null, 2) + "\n");
            await writable.close();
            showToast(`Saved ${data.rawName} directly into ${file.name}!`);
            return;
          } catch (err) {
            if (err && err.name === "AbortError") return;
          }
        }

        const psCmd = buildFundPowerShellCommand(data);
        navigator.clipboard?.writeText(psCmd);
        showToast("Direct file write isn't enabled in this browser — copied PowerShell auto-add command instead!");
      });

      document.getElementById("guideAddFundToBrowserBtn")?.addEventListener("click", () => {
        const data = buildFundPayload();
        if (!data) {
          showToast("Enter a fund name first.");
          return;
        }

        const existing = FUNDS_DATA.find(f => f.name.toLowerCase() === data.rawName.toLowerCase());
        const patch = {
          category: data.obj.category,
          list: data.obj.category === "Small Cap" ? "Small Cap Funds" : "Funds",
          updatedAt: new Date().toISOString().slice(0, 10)
        };
        if (data.obj.fee !== undefined) patch.fee = data.obj.fee;
        if (data.obj.nav !== undefined) patch.nav = data.obj.nav;
        if (data.obj.y1 !== undefined) patch.y1 = data.obj.y1;
        if (data.obj.y3 !== undefined) patch.y3 = data.obj.y3;
        if (data.obj.y5 !== undefined) patch.y5 = data.obj.y5;
        if (data.obj.sharpe !== undefined) patch.sharpe = data.obj.sharpe;
        if (data.obj.rating !== undefined) patch.rating = data.obj.rating;
        if (data.obj.risk !== undefined) patch.risk = data.obj.risk;

        let targetId = null;
        if (existing) {
          Object.assign(existing, patch);
          targetId = existing.id;
        } else {
          const nextId = nextOwnId();
          targetId = nextId;
          FUNDS_DATA.push({
            id: nextId, own: true,
            name: data.rawName,
            list: patch.list,
            category: patch.category,
            nav: patch.nav ?? null,
            fee: patch.fee ?? 0.40,
            sharpe: patch.sharpe ?? null,
            rating: patch.rating ?? null,
            risk: patch.risk ?? 4,
            d1: null, w1: null, m1: null, m3: null, m6: null, ytd: null,
            y1: patch.y1 ?? null,
            y3: patch.y3 ?? null,
            y5: patch.y5 ?? null,
            updatedAt: patch.updatedAt,
            holding: data.holding
          });
        }

        if (data.holding && targetId !== null && !holdingsState.items.some(x => x.uid === targetId)) {
          holdingsState.items.push({ uid: targetId, qty: 10 });
          savePersistedHoldings();
        }

        savePersistedMarketData(`${existing ? "Updated" : "Added"} fund ${data.rawName}`);
        refreshActiveViewsAfterDataChange();
        showToast(`${existing ? "Updated" : "Added"} ${data.rawName} in Funds & Portfolio!`);
      });
    }
