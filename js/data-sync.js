    // =========================================================================
    // 10. DATA AUTOMATION, AVANZA PARSER, BULK IMPORT & STANDALONE EXPORT
    // =========================================================================
    const STORAGE_DATA_KEY = "dashboard_market_data_v1";
    const STORAGE_SHEETS_KEY = "dashboard_sheets_config_v1";
    let pendingAvanzaPatches = [];

    function isValidSecurityName(rawName) {
      if (!rawName) return false;
      const cleaned = String(rawName)
        .replace(/^(?:köp|sälj|buy|sell)\s+/gi, "")
        .replace(/^(?:köp|sälj|buy|sell)\s+/gi, "")
        .trim();
      if (cleaned.length < 2) return false;
      if (!/[A-Za-zÅÄÖåäö]/.test(cleaned)) return false;
      if (/^(?:köp|sälj|buy|sell|namn|name|senast|kurs|utveckling|idag|1\s*dag|handla)$/i.test(cleaned)) return false;
      return true;
    }

    function cleanInvalidRows(silent = false) {
      const before = STOCKS_DATA.length + FUNDS_DATA.length + ETFS_DATA.length;
      STOCKS_DATA = STOCKS_DATA.filter(s => isValidSecurityName(s.name));
      FUNDS_DATA = FUNDS_DATA.filter(f => isValidSecurityName(f.name));
      ETFS_DATA = ETFS_DATA.filter(e => isValidSecurityName(e.name));
      const removed = before - (STOCKS_DATA.length + FUNDS_DATA.length + ETFS_DATA.length);
      if (removed > 0) {
        savePersistedMarketData("Cleaned invalid rows");
        refreshActiveViewsAfterDataChange();
        if (!silent) showToast(`Removed ${removed} malformed row(s).`);
      } else if (!silent) {
        showToast("No invalid rows found.");
      }
    }

    function updateSyncStatusUI(label, isLive = false) {
      const badge = document.getElementById("headerSyncBadge");
      const pill = document.getElementById("modalSyncStatusPill");
      if (badge) {
        // A paste or Sheets import is newer than the updater file, so say so instead of the file's time.
        badge.textContent = isLive && label && !/^(Updater data|Using built-in)/.test(label) ? "Synced in browser" : syncBadgeText(isLive);
        badge.title = label || "";
      }
      if (pill) pill.textContent = label;
    }

    // Header badge: when the prices were last fetched, so a fresh update never reads as an old snapshot.
    function syncBadgeText(isLive) {
      const ms = Number((window.DASHBOARD_DATA || {}).generatedAtMs) || 0;
      if (ms) {
        const d = new Date(ms), now = new Date();
        const time = d.toLocaleTimeString("sv-SE", { hour: "2-digit", minute: "2-digit" });
        const day = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
        if (day === 0) return "Prices today " + time;
        if (day === 1) return "Prices yesterday " + time;
        return "Prices " + d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
      }
      return isLive ? "Synced" : "Built-in prices";
    }

    // Securities you add yourself are marked own: true and get ids from OWN_FIRST_ID, which the updater
    // never uses. An update therefore neither removes them nor gives their id to something else.
    const OWN_FIRST_ID = 900001;
    const nextOwnId = () => Math.max(OWN_FIRST_ID - 1, ...[STOCKS_DATA, FUNDS_DATA, ETFS_DATA].flat().map(r => Number(r.id) || 0)) + 1;
    let movedOwnIds = new Map(); // old id -> { id, name }, for holdings, watchlists and history that point to it

    // Adds the own securities in `mine` to the new rows (both are [stocks, funds, etfs]).
    // If the updater has started to follow one of them (same name), the updater's row replaces it.
    function addOwnSecurities(rows, mine) {
      const moved = new Map();
      const used = new Set(rows.concat(mine).flat().map(r => Number(r.id)));
      let added = 0;
      const out = rows.map((list, k) => {
        const byName = new Map(list.map(r => [r.name.toLowerCase(), r]));
        return list.concat(mine[k].filter(r => {
          const same = byName.get(r.name.toLowerCase());
          if (same && Number(same.id) !== Number(r.id)) moved.set(Number(r.id), { id: Number(same.id), name: same.name });
          return !same;
        }).map(r => {
          added++;
          let id = Number(r.id);
          if (!(id >= OWN_FIRST_ID)) { // added before own securities had ids of their own
            id = Math.max(OWN_FIRST_ID - 1, ...used) + 1;
            used.add(id);
            moved.set(Number(r.id), { id, name: r.name });
          }
          return Object.assign({}, r, { id, own: true });
        }));
      });
      return { rows: out, added, moved };
    }

    // Points holdings, watchlists, simulations and the saved history to the new ids.
    function applyMovedIds(moved) {
      if (!moved.size) return;
      const to = v => (moved.get(Number(v)) || { id: v }).id;
      const items = new Map();
      holdingsState.items.forEach(h => {
        const uid = to(h.uid), there = items.get(uid);
        if (there) there.qty = (Number(there.qty) || 0) + (Number(h.qty) || 0);
        else items.set(uid, Object.assign(h, { uid }));
      });
      holdingsState.items = [...items.values()];
      savePersistedHoldings();
      [...labState.watchlists, ...labState.sims].forEach(l => l.items.forEach(x => { const m = moved.get(x.uid); if (m) { x.uid = m.id; x.name = m.name; } }));
      labSave();
      const history = histLoad();
      if (history && history.length) {
        history.forEach(e => { e.h = e.h.map(([uid, qty]) => [to(uid), qty]); });
        try { localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(history)); } catch (e) { console.warn("Could not save the portfolio history:", e); }
      }
    }

    function loadPersistedMarketData() {
      try {
        const raw = localStorage.getItem(STORAGE_DATA_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        const ext = window.DASHBOARD_DATA;
        if (ext && ext.generatedAtMs && parsed) {
          const stale = !(Number(parsed.savedAt) >= ext.generatedAtMs);
          const now = [STOCKS_DATA, FUNDS_DATA, ETFS_DATA], saved = [parsed.stocks, parsed.funds, parsed.etfs].map(l => (Array.isArray(l) ? l : []).filter(r => r && isValidSecurityName(r.name)));
          // Rows saved before the own mark existed: in fresh data every extra row is your own. In older data it may
          // also be one the updater has dropped, so only those you hold or watch are kept.
          const ids = new Set(now.flat().map(r => Number(r.id))), names = new Set(now.flat().map(r => r.name.toLowerCase()));
          const lab = bkRead(STORAGE_LAB_KEY) || {}, used = new Set([bkRead(STORAGE_HOLDINGS_KEY) || {}, ...(lab.watchlists || []), ...(lab.sims || [])].flatMap(l => (l.items || []).map(x => Number(x.uid))));
          const isOwn = r => r.own || (!names.has(r.name.toLowerCase()) && !ids.has(Number(r.id)) && (!stale || used.has(Number(r.id))));
          const mine = saved.map(l => l.filter(isOwn));
          const base = stale ? now : saved.map(l => l.filter(r => !isOwn(r)));
          const res = addOwnSecurities(base, mine);
          [STOCKS_DATA, FUNDS_DATA, ETFS_DATA] = res.rows;
          movedOwnIds = res.moved;
          normalizeStockCountries();
          if (!stale && !res.moved.size) updateSyncStatusUI(parsed.label || "Saved in browser", true);
          else if (res.added || res.moved.size) savePersistedMarketData("Updater data " + ext.generatedAt + " + your own entries");
          else updateSyncStatusUI("Updater data " + ext.generatedAt, true);
          return;
        }
        if (parsed && Array.isArray(parsed.stocks)) STOCKS_DATA = parsed.stocks.filter(s => isValidSecurityName(s.name));
        if (parsed && Array.isArray(parsed.funds)) FUNDS_DATA = parsed.funds.filter(f => isValidSecurityName(f.name));
        if (parsed && Array.isArray(parsed.etfs)) ETFS_DATA = parsed.etfs.filter(e => isValidSecurityName(e.name));
        normalizeStockCountries();
        if (parsed && parsed.label) updateSyncStatusUI(parsed.label, true);
      } catch (e) {
        console.warn("Could not load persisted market data:", e);
      }
    }

    function savePersistedMarketData(label = "Saved in browser") {
      try {
        localStorage.setItem(STORAGE_DATA_KEY, JSON.stringify({
          stocks: STOCKS_DATA,
          funds: FUNDS_DATA,
          etfs: ETFS_DATA,
          label,
          savedAt: Date.now()
        }));
        updateSyncStatusUI(label, true);
      } catch (e) {
        console.warn("Could not save market data:", e);
      }
    }

    // Splits one table row. Empty cells are kept, so later values stay in the right column,
    // and separators inside "quoted" cells are ignored.
    function splitTableRow(line) {
      const s = String(line ?? "");
      const bare = s.replace(/"(?:[^"]|"")*"/g, "");
      const sep = ["\t", ";", ","].find(d => bare.includes(d));
      if (!sep) return s.split(/\s{2,}/).map(c => c.trim().replace(/^"([\s\S]*)"$/, "$1")).filter(c => c !== "");
      const cells = [];
      let i = 0;
      while (i <= s.length) {
        while (s[i] === " ") i++;
        let cell = "";
        if (s[i] === '"') {
          for (i++; i < s.length; i++) {
            if (s[i] !== '"') cell += s[i];
            else if (s[i + 1] === '"') { cell += '"'; i++; }
            else { i++; break; }
          }
        }
        while (i < s.length && s[i] !== sep) cell += s[i++];
        cells.push(cell.trim());
        i++;
      }
      return cells;
    }

    function stitchMultilineAvanzaRows(rawLines) {
      const stitched = [];
      for (let i = 0; i < rawLines.length; i++) {
        const line = rawLines[i].replace(/^\s+|[ \r]+$/g, ""); // keep trailing tabs: they are empty cells
        if (!line.trim()) continue;
        if (/^(?:köp|sälj|buy|sell)$/i.test(line)) continue;

        const startsWithPctOrSymbol = /^[%+\-−\d]/.test(line);
        if (startsWithPctOrSymbol && stitched.length > 0) {
          stitched[stitched.length - 1] = `${stitched[stitched.length - 1]}\t${line}`;
          continue;
        }

        const cols = splitTableRow(line);
        const firstClean = (cols[0] || "").replace(/^(?:köp|sälj|buy|sell)\s+/gi, "").trim();
        const hasNumericCol = cols.slice(1).some(c => /\d/.test(c));
        if (isValidSecurityName(firstClean) && !hasNumericCol && i + 1 < rawLines.length) {
          const nextLine = rawLines[i + 1].trim();
          if (nextLine && /^[%+\-−\d]/.test(nextLine)) {
            stitched.push(`${firstClean}\t${nextLine}`);
            i++;
            continue;
          }
        }

        stitched.push(line);
      }
      return stitched;
    }

    function parseSwNumber(rawCell) {
      if (rawCell === null || rawCell === undefined) return null;
      let s = String(rawCell).trim();
      if (!s || s === "-" || s === "—" || s === "–" || s.toLowerCase() === "n/a") return null;
      s = s.replace(/\u2212/g, "-").replace(/%/g, "").replace(/\s+/g, "");
      // With both . and , the last one is the decimal sign; a repeated one separates thousands
      const dot = s.lastIndexOf("."), comma = s.lastIndexOf(",");
      if (dot >= 0 && comma >= 0) s = comma > dot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
      else if (s.split(",").length > 2) s = s.replace(/,/g, "");
      else if (s.split(".").length > 2) s = s.replace(/\./g, "");
      else s = s.replace(",", ".");
      s = s.replace(/[^0-9.\-]/g, "");
      if (!s || s === "-" || s === ".") return null;
      const n = parseFloat(s);
      return isNaN(n) ? null : n;
    }

    function matchSecurityByName(rawName, targetType) {
      const clean = String(rawName || "")
        .replace(/^(?:köp|sälj|buy|sell)\s+/gi, "")
        .replace(/^(?:köp|sälj|buy|sell)\s+/gi, "")
        .trim();
      if (!isValidSecurityName(clean)) return null;

      const isTruncated = clean.endsWith("...");
      const prefix = isTruncated ? clean.slice(0, -3).trim().toLowerCase() : clean.toLowerCase();

      const pools = [];
      if (targetType === "AUTO" || targetType === "Stock") pools.push({ type: "Stock", list: STOCKS_DATA });
      if (targetType === "AUTO" || targetType === "Fund") pools.push({ type: "Fund", list: FUNDS_DATA });
      if (targetType === "AUTO" || targetType === "ETF") pools.push({ type: "ETF", list: ETFS_DATA });

      for (const p of pools) {
        const exact = p.list.find(item => item.name.toLowerCase() === prefix);
        if (exact) return { type: p.type, item: exact };
      }
      if (isTruncated && prefix.length >= 6) {
        for (const p of pools) {
          const prefMatch = p.list.find(item => item.name.toLowerCase().startsWith(prefix));
          if (prefMatch) return { type: p.type, item: prefMatch };
        }
      }
      return null;
    }

    const PASTE_HISTORY = ["d1", "w1", "m1", "m3", "m6", "ytd", "y1", "y3", "y5"];
    const PASTE_QUOTE = ["d1", "d1Change", "bid", "ask", "price", "high", "low", "volume", "updatedAt"];
    const PASTE_LAYOUTS = {
      STOCK_QUOTE: PASTE_QUOTE, ETF_QUOTE: PASTE_QUOTE,
      STOCK_HISTORY: PASTE_HISTORY, ETF_HISTORY: PASTE_HISTORY, FUND_HISTORY: [...PASTE_HISTORY, "fee", "nav"],
      STOCK_KEY: ["marketCap", "divYield", "volatility", "beta", "pe", "ps", "pb", "roe"],
      STOCK_DIV: ["divYield", "divAmount", "divFreq", "roe", "volatility", "beta", "pb", "pe", "ps", "eps", "evEbit", "netDebtEbitda", "leverage", "rateDiscount"],
      FUND_QUOTE: ["nav", "d1", "m1", "m3", "ytd", "y1", "y3", "updatedAt"],
      FUND_KEY: ["nav", "d1", "fee", "sharpe", "rating", "risk"],
      ETF_KEY: ["d1", "price", "direction", "leverageFactor", "fee", "spread"],
      ETF_DIV: ["fee", "category", "spread", "divYield"]
    };
    const PASTE_TEXT_FIELDS = new Set(["marketCap", "updatedAt", "direction", "leverageFactor", "category"]);
    const PASTE_HEADERS = {
      price: "price", senast: "price", nav: "nav", divyield: "divYield", direktavkastning: "divYield", pe: "pe", "p/e": "pe", pb: "pb", "p/b": "pb",
      ps: "ps", "p/s": "ps", roe: "roe", fee: "fee", avgift: "fee", d1: "d1", "1d": "d1", "1 dag": "d1", w1: "w1", "1w": "w1", "1 vecka": "w1",
      m1: "m1", "1m": "m1", "1 mån": "m1", m3: "m3", "3m": "m3", "3 mån": "m3", m6: "m6", "6m": "m6", "6 mån": "m6", ytd: "ytd", "i år": "ytd",
      y1: "y1", "1y": "y1", "1 år": "y1", y3: "y3", "3y": "y3", "3 år": "y3", y5: "y5", "5y": "y5", "5 år": "y5", high: "high", "högst": "high",
      low: "low", "lägst": "low", bid: "bid", "köp": "bid", ask: "ask", "sälj": "ask", volume: "volume", "omsättning": "volume",
      sharpe: "sharpe", rating: "rating", risk: "risk", spread: "spread", leverage: "leverage"
    };
    let pasteSkippedNames = []; // rows whose columns could not be matched to the header

    function parseTabularText(rawText, targetType = "AUTO", preset = "AUTO") {
      pasteSkippedNames = [];
      const rawLines = String(rawText || "").split(/\r?\n/);
      const lines = stitchMultilineAvanzaRows(rawLines);
      if (lines.length === 0) return [];

      const results = [];
      const allowBulkCreate = Boolean(document.getElementById("avanzaBulkCreateCheckbox")?.checked);
      const bulkMarket = document.getElementById("avanzaBulkMarketSelect")?.value || "US";
      const bulkCurrency = bulkMarket === "US" ? "USD" : (bulkMarket === "DE" ? "EUR" : "SEK");

      const firstCols = splitTableRow(lines[0]).map(c => c.toLowerCase());
      const hasHeader = firstCols.some(c => ["name", "namn", "bolag", "fond", "etf", "senast", "price", "p/e", "nav", "1 år", "1y"].includes(c));
      const startIdx = hasHeader ? 1 : 0;
      const nameHeaderIdx = Math.max(0, firstCols.findIndex(c => ["name", "namn", "bolag", "fond", "etf"].includes(c)));
      const headers = firstCols.slice(nameHeaderIdx + 1);

      // Without a header, a column that is empty in every row is page decoration, unless the
      // row already has exactly as many cells as a known layout.
      const rowStart = cols => { let n = 0; while (n < cols.length && (cols[n] === "" || /^(?:köp|sälj|buy|sell)$/i.test(cols[n]))) n++; return n; };
      const knownLengths = PASTE_LAYOUTS[preset] ? [PASTE_LAYOUTS[preset].length] : Object.values(PASTE_LAYOUTS).map(l => l.length);
      const bodyRows = hasHeader ? [] : lines.map(splitTableRow).map(c => c.slice(rowStart(c) + 1).filter(x => x !== "%"));
      const widest = Math.max(0, ...bodyRows.map(r => r.length));
      const emptyCols = new Set();
      if (!knownLengths.includes(widest)) for (let k = 0; k < widest; k++) if (bodyRows.every(r => !r[k])) emptyCols.add(k);

      for (let i = startIdx; i < lines.length; i++) {
        const cols = splitTableRow(lines[i]);
        if (cols.length < 2) continue;

        const nameIdx = rowStart(cols);
        const rawName = (cols[nameIdx] || "").replace(/^(?:köp|sälj|buy|sell)\s+/gi, "").trim();
        if (!isValidSecurityName(rawName)) continue;

        let dataCols = cols.slice(nameIdx + 1);
        if (!hasHeader || dataCols.length > headers.length) dataCols = dataCols.filter(c => c !== "%");
        if (!hasHeader) dataCols = dataCols.filter((c, k) => !emptyCols.has(k));
        if (!dataCols.some(c => c !== "")) continue;
        if (hasHeader) {
          while (dataCols.length > headers.length && dataCols[dataCols.length - 1] === "") dataCols.pop();
          if (dataCols.length > headers.length) { pasteSkippedNames.push(rawName); continue; } // never guess which column is which
        }

        let matched = matchSecurityByName(rawName, targetType);
        let isNew = false;

        if (!matched) {
          if (!allowBulkCreate) continue;
          const createType = targetType === "Fund" ? "Fund" : (targetType === "ETF" ? "ETF" : "Stock");
          const rowHasUsd = /\bM?USD\b/i.test(lines[i]);
          const inferredCountry = rowHasUsd ? "US" : bulkMarket;
          const inferredCurrency = rowHasUsd ? "USD" : bulkCurrency;
          matched = {
            type: createType,
            item: {
              name: rawName,
              country: inferredCountry,
              currency: inferredCurrency,
              sector: "Industrials & Engineering",
              category: createType === "Fund" ? "Global" : "Equity Index",
              leverage: inferredCountry === "US" ? 80 : 70,
              rateDiscount: inferredCountry === "US"
            }
          };
          isNew = true;
        }

        const patch = {};
        const put = (field, cell) => {
          if (cell === undefined || cell === "") return; // an empty cell leaves the current value alone
          if (field === "price" && matched.type === "Fund") field = "nav";
          else if (field === "nav" && matched.type !== "Fund") field = "price";
          if (PASTE_TEXT_FIELDS.has(field)) { patch[field] = cell; return; }
          if (field === "rateDiscount") { patch[field] = /^(ja|yes|true|1|✓)/i.test(cell); return; }
          const num = parseSwNumber(cell);
          // "-" means "no figure" for ratios and returns, but never erases a price
          if (num !== null || (hasHeader && !["price", "nav", "divYield", "fee", "leverage", "risk"].includes(field))) patch[field] = num;
        };
        if (hasHeader) {
          const text = {};
          headers.forEach((h, idx) => {
            if (PASTE_HEADERS[h]) put(PASTE_HEADERS[h], dataCols[idx]);
            else if (dataCols[idx]) text[h] = dataCols[idx];
          });
          if (isNew) {
            const cur = String(text.currency || text.valuta || "").toUpperCase();
            if (/^[A-Z]{3}$/.test(cur)) {
              matched.item.currency = cur;
              matched.item.country = text.country || (cur === "USD" ? "US" : cur === "EUR" ? "DE" : "SE");
            }
            if (SECTOR_COLORS[text.sector]) matched.item.sector = text.sector;
            if (text.category) matched.item.category = text.category;
          }
        } else {
          const pct = dataCols.filter(c => c !== "");
          let layout = preset;
          if (!PASTE_LAYOUTS[layout]) {
            if (dataCols.length >= 7 && dataCols.length <= 9 && pct.length > 1 && pct.every(c => c.includes("%"))) layout = "STOCK_HISTORY";
            else if (matched.type === "Fund" && dataCols.length >= 10) layout = "FUND_HISTORY";
            else if (matched.type === "Stock" && dataCols.length >= 7 && dataCols[0].includes("M")) layout = "STOCK_KEY";
            else if (matched.type === "Fund" && dataCols.length >= 4) layout = "FUND_KEY";
            else layout = "STOCK_QUOTE";
          }
          PASTE_LAYOUTS[layout].forEach((field, idx) => put(field, dataCols[idx]));
        }

        if (Object.keys(patch).length > 0) {
          patch.updatedAt = patch.updatedAt || new Date().toLocaleTimeString("sv-SE", { hour: "2-digit", minute: "2-digit" });
          results.push({ type: matched.type, item: matched.item, patch, isNew });
        }
      }

      return results;
    }

    function previewAvanzaPaste() {
      const txt = document.getElementById("avanzaPasteTextarea")?.value || "";
      const target = document.getElementById("avanzaTargetType")?.value || "AUTO";
      const preset = document.getElementById("avanzaColumnPreset")?.value || "AUTO";
      pendingAvanzaPatches = parseTabularText(txt, target, preset);

      const summaryEl = document.getElementById("avanzaPreviewSummary");
      const container = document.getElementById("avanzaPreviewContainer");
      const tbody = document.getElementById("avanzaPreviewTbody");
      const applyBtn = document.getElementById("applyAvanzaPasteBtn");

      const skippedNote = pasteSkippedNames.length ? ` Skipped ${pasteSkippedNames.length} row(s) with more cells than the header: ${pasteSkippedNames.slice(0, 3).join(", ")}.` : "";
      if (pendingAvanzaPatches.length === 0) {
        if (summaryEl) summaryEl.textContent = skippedNote.trim() || "No matching rows detected. Check Target Watchlist or enable 'Create new securities'.";
        if (container) container.classList.add("hidden");
        if (applyBtn) applyBtn.disabled = true;
        return;
      }

      const newCnt = pendingAvanzaPatches.filter(p => p.isNew).length;
      const updCnt = pendingAvanzaPatches.length - newCnt;
      if (summaryEl) summaryEl.textContent = `Ready: ${updCnt} updated, ${newCnt} new securities detected.` + skippedNote;
      if (applyBtn) applyBtn.disabled = false;
      if (container) container.classList.remove("hidden");

      if (tbody) {
        tbody.innerHTML = pendingAvanzaPatches.map(p => {
          const diffs = Object.entries(p.patch)
            .filter(([k]) => k !== "updatedAt")
            .map(([k, v]) => {
              const oldV = p.isNew ? "NEW" : (p.item[k] ?? "—");
              return `<span class="mr-2 inline-block rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[11px]"><span class="text-slate-400">${k}:</span> <span class="text-slate-500">${oldV}</span> → <span class="text-emerald-300 font-semibold">${v}</span></span>`;
            })
            .join("");
          return `
            <tr>
              <td class="whitespace-nowrap px-3 py-2 font-semibold text-white">${p.item.name} ${p.isNew ? '<span class="ml-1 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-300">NEW</span>' : ''}</td>
              <td class="whitespace-nowrap px-3 py-2 text-slate-400">${p.type}</td>
              <td class="px-3 py-2">${diffs}</td>
            </tr>
          `;
        }).join("");
      }
    }

    function applyAvanzaPaste() {
      if (pendingAvanzaPatches.length === 0) return;

      pendingAvanzaPatches.forEach(entry => {
        if (entry.isNew) {
          if (entry.type === "Stock") {
            STOCKS_DATA.push({
              id: nextOwnId(), own: true,
              name: entry.item.name,
              country: entry.item.country || "US",
              sector: entry.item.sector || "Industrials & Engineering",
              holding: false,
              price: null, d1Change: null, bid: null, ask: null, high: null, low: null, volume: null, updatedAt: null,
              divYield: 0, divAmount: 0, currency: entry.item.currency || "USD", divFreq: entry.item.country === "US" ? 4 : 1,
              roe: null, volatility: null, beta: null, pb: null, pe: null, ps: null, eps: null, evEbit: null, netDebtEbitda: null,
              leverage: entry.item.leverage || 80, marketCap: "—", marketCapSek: null, rateDiscount: Boolean(entry.item.rateDiscount),
              d1: null, w1: null, m1: null, m3: null, m6: null, ytd: null, y1: null, y3: null, y5: null,
              ...entry.patch
            });
          } else if (entry.type === "Fund") {
            FUNDS_DATA.push({
              id: nextOwnId(), own: true,
              name: entry.item.name,
              list: "Funds",
              category: entry.item.category || "Global",
              nav: null, fee: 0.40, sharpe: null, rating: null, risk: 4,
              d1: null, w1: null, m1: null, m3: null, m6: null, ytd: null, y1: null, y3: null, y5: null,
              updatedAt: null, holding: false,
              ...entry.patch
            });
          } else {
            ETFS_DATA.push({
              id: nextOwnId(), own: true,
              name: entry.item.name,
              country: entry.item.country || "SE",
              category: entry.item.category || "Equity Index",
              group: "Equity Index & Sustainability",
              divYield: 0, price: null, d1Change: null, bid: null, ask: null, high: null, low: null, volume: null, updatedAt: null,
              currency: entry.item.currency || "SEK", direction: "Long", leverageFactor: "1x", fee: 0.25, spread: 0.05,
              d1: null, w1: null, m1: null, m3: null, m6: null, ytd: null, y1: null, y3: null, y5: null, holding: false,
              ...entry.patch
            });
          }
        } else {
          Object.assign(entry.item, entry.patch);
        }
      });

      const count = pendingAvanzaPatches.length;
      pendingAvanzaPatches = [];
      document.getElementById("applyAvanzaPasteBtn").disabled = true;
      document.getElementById("avanzaPreviewContainer")?.classList.add("hidden");

      savePersistedMarketData(`Updated ${count} items (${new Date().toLocaleTimeString("sv-SE", { hour: "2-digit", minute: "2-digit" })})`);
      refreshActiveViewsAfterDataChange();
      showToast(`Applied updates to ${count} securities!`);
    }

    function downloadCsvTemplate(kind) {
      let headers = [];
      let rows = [];
      if (kind === "stocks") {
        headers = ["name", "country", "sector", "currency", "price", "divYield", "pe", "pb", "roe", "leverage", "d1", "y1", "y5"];
        rows = STOCKS_DATA.map(s => [s.name, s.country, s.sector, s.currency, s.price ?? "", s.divYield, s.pe ?? "", s.pb ?? "", s.roe ?? "", s.leverage, s.d1 ?? "", s.y1 ?? "", s.y5 ?? ""]);
      } else if (kind === "funds") {
        headers = ["name", "category", "nav", "fee", "sharpe", "rating", "risk", "d1", "ytd", "y1", "y3", "y5"];
        rows = FUNDS_DATA.map(f => [f.name, f.category, f.nav ?? "", f.fee, f.sharpe ?? "", f.rating ?? "", f.risk, f.d1 ?? "", f.ytd ?? "", f.y1 ?? "", f.y3 ?? "", f.y5 ?? ""]);
      } else {
        headers = ["name", "category", "currency", "price", "divYield", "fee", "spread", "d1", "ytd", "y1", "y3", "y5"];
        rows = ETFS_DATA.map(e => [e.name, e.category, e.currency, e.price ?? "", e.divYield, e.fee, e.spread, e.d1 ?? "", e.ytd ?? "", e.y1 ?? "", e.y3 ?? "", e.y5 ?? ""]);
      }
      const csv = [headers.join(","), ...rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(","))].join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `dashboard_${kind}_template.csv`;
      a.click();
    }

    async function syncFromGoogleSheets(silent = false) {
      const sUrl = document.getElementById("sheetStocksCsvUrl")?.value.trim();
      const fUrl = document.getElementById("sheetFundsCsvUrl")?.value.trim();
      const eUrl = document.getElementById("sheetEtfsCsvUrl")?.value.trim();
      const autoSync = Boolean(document.getElementById("sheetAutoSyncCheckbox")?.checked);

      try {
        localStorage.setItem(STORAGE_SHEETS_KEY, JSON.stringify({ sUrl, fUrl, eUrl, autoSync }));
      } catch (e) {}

      let totalUpdated = 0;
      const tasks = [
        { url: sUrl, type: "Stock" },
        { url: fUrl, type: "Fund" },
        { url: eUrl, type: "ETF" }
      ];

      for (const t of tasks) {
        if (!t.url) continue;
        try {
          const resp = await fetch(t.url);
          if (!resp.ok) continue;
          const text = await resp.text();
          const patches = parseTabularText(text, t.type, "AUTO");
          patches.forEach(p => {
            if (!p.isNew) {
              Object.assign(p.item, p.patch);
              totalUpdated++;
            }
          });
        } catch (err) {
          console.warn("Google Sheets fetch error:", err);
        }
      }

      if (totalUpdated > 0) {
        savePersistedMarketData(`Google Sheets (${totalUpdated} synced)`);
        refreshActiveViewsAfterDataChange();
        if (!silent) showToast(`Synced ${totalUpdated} securities from Google Sheets!`);
      } else if (!silent) {
        showToast("No updates fetched. Verify your published Google Sheets CSV URLs.");
      }
    }

    function replaceArrayConst(htmlText, varName, arrData) {
      const regex = new RegExp(`((?:var|const|let)\\s+${varName}\\s*=\\s*)\\[[\\s\\S]*?\\](\\s*;)`);
      const serialized = JSON.stringify(arrData, null, 2);
      return htmlText.replace(regex, (_, prefix, suffix) => `${prefix}${serialized}${suffix}`);
    }

    // A page opened from disk may not read its own js/ and css/ files, so build_export_source.py
    // keeps a text copy of them in js/export-source.js. It is loaded only when exporting.
    // The copy can be out of date after an update from GitHub, so the helper is asked to renew it first.
    async function loadExportSource() {
      if (!document.querySelector('script[src^="js/"]')) return {}; // already a single file
      try { await Promise.race([rfCall("/export-source", "POST"), rfSleep(5000)]); }
      catch (e) { console.info("Refresh helper:", e.message); } // not running: use the copy that is there
      return new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = "js/export-source.js?t=" + Date.now();
        s.onload = () => { s.remove(); resolve(window.EXPORT_SOURCE || {}); };
        s.onerror = () => { s.remove(); reject(new Error("js/export-source.js could not be read")); };
        document.head.appendChild(s);
      });
    }

    function inlineExportSource(root, source) {
      root.querySelectorAll('script[src^="js/"], link[href^="css/"]').forEach(el => {
        const name = el.getAttribute("src") || el.getAttribute("href");
        if (typeof source[name] !== "string") throw new Error(name + " is missing from js/export-source.js");
        const inline = document.createElement(el.tagName === "LINK" ? "style" : "script");
        inline.textContent = "\n" + source[name];
        el.replaceWith(inline);
      });
    }

    // Name of the first file whose copy has other code than this page, or undefined if all match.
    function outdatedExportFile(source) {
      const plain = s => s.replace(/\r/g, "");
      return Object.keys(source).find(name => name.endsWith(".js") && [...source[name].matchAll(/^    (?:async )?function (\w+)\(/gm)]
        .some(([, fn]) => typeof window[fn] !== "function" || !plain(source[name]).includes(plain(window[fn].toString()))));
    }

    async function exportStandaloneHtml() {
      let source;
      try {
        source = await loadExportSource();
        const old = outdatedExportFile(source);
        if (old) throw new Error(old + " is out of date in js/export-source.js");
        inlineExportSource(document.documentElement.cloneNode(true), source);
      } catch (err) {
        console.error("Export failed:", err);
        showToast("Export needs the helper. Close this page, open it with “Start dashboard.bat”, and try again.");
        return;
      }
      const modal = document.getElementById("dataSyncModal");
      const wasOpen = modal && !modal.classList.contains("hidden");
      if (wasOpen) modal.classList.add("hidden");

      const cloneDoc = document.documentElement.cloneNode(true);
      inlineExportSource(cloneDoc, source);
      cloneDoc.querySelectorAll(".help-q-badge").forEach(el => el.remove());
      // The exported file carries the current settings instead of loading settings.js.
      const settingsTag = cloneDoc.querySelector('script[src="settings.js"]');
      if (settingsTag) {
        const inline = document.createElement("script");
        inline.textContent = "\nvar DASHBOARD_SETTINGS = " + JSON.stringify(SETTINGS) + ";\n";
        settingsTag.replaceWith(inline);
      }
      const tooltipEl = cloneDoc.querySelector("#helpPopoverTooltip");
      if (tooltipEl) tooltipEl.classList.add("hidden");

      let html = "<!DOCTYPE html>\n" + cloneDoc.outerHTML;
      html = replaceArrayConst(html, "STOCKS_DATA", STOCKS_DATA);
      html = replaceArrayConst(html, "FUNDS_DATA", FUNDS_DATA);
      html = replaceArrayConst(html, "ETFS_DATA", ETFS_DATA);

      const holdingsSnapPayload = JSON.stringify({
        items: holdingsState.items,
        usdSek: holdingsState.usdSek,
        eurSek: holdingsState.eurSek,
        fxManual: holdingsState.fxManual
      });
      html = html.replace(/var\s+SAVED_HOLDINGS_SNAPSHOT\s*=\s*[\s\S]*?;/, `var SAVED_HOLDINGS_SNAPSHOT = ${holdingsSnapPayload};`);

      if (wasOpen && modal) modal.classList.remove("hidden");

      const blob = new Blob([html], { type: "text/html;charset=utf-8;" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "dashboard-export.html";
      a.click();
      showToast("Exported standalone HTML file with all updated data & holdings!");
    }

    function updateAddNewCategoryOptions() {
      const type = document.getElementById("newSecType")?.value || "Stock";
      const catSel = document.getElementById("newSecCategory");
      if (!catSel) return;

      const optionsByType = {
        Stock: Object.keys(SECTOR_COLORS),
        Fund: Object.keys(FUND_CAT_COLORS),
        ETF: Object.keys(ETF_CAT_COLORS)
      };
      catSel.innerHTML = (optionsByType[type] || []).map(c => `<option value="${c}">${c}</option>`).join("");
    }

    function createNewSecurityFromForm() {
      const type = document.getElementById("newSecType")?.value || "Stock";
      const name = (document.getElementById("newSecName")?.value || "").trim();
      if (!isValidSecurityName(name)) {
        showToast("Please enter a valid security name.");
        return;
      }
      const category = document.getElementById("newSecCategory")?.value || "Global";
      const currency = document.getElementById("newSecCurrency")?.value || "USD";
      const priceVal = parseFloat(document.getElementById("newSecPrice")?.value);
      const yieldOrFee = parseFloat(document.getElementById("newSecYieldOrFee")?.value) || 0;
      const holding = Boolean(document.getElementById("newSecHolding")?.checked);
      const rateDiscount = Boolean(document.getElementById("newSecRateDiscount")?.checked);

      let createdUid = null;
      if (type === "Stock") {
        const nextId = nextOwnId();
        createdUid = nextId;
        STOCKS_DATA.push({
          id: nextId, own: true,
          name,
          country: currency === "USD" ? "US" : (currency === "EUR" ? "DE" : "SE"),
          sector: category,
          holding,
          price: isNaN(priceVal) ? null : priceVal,
          d1Change: null, bid: null, ask: null, high: null, low: null, volume: null,
          updatedAt: new Date().toLocaleDateString("sv-SE"),
          divYield: yieldOrFee,
          divAmount: !isNaN(priceVal) ? Math.round(priceVal * (yieldOrFee / 100) * 100) / 100 : 0,
          currency,
          divFreq: currency === "USD" ? 4 : 1,
          roe: null, volatility: null, beta: null, pb: null, pe: null, ps: null, eps: null, evEbit: null, netDebtEbitda: null,
          leverage: rateDiscount ? 80 : 50,
          marketCap: "—",
          marketCapSek: null,
          rateDiscount,
          d1: null, w1: null, m1: null, m3: null, m6: null, ytd: null, y1: null, y3: null, y5: null
        });
      } else if (type === "Fund") {
        const nextId = nextOwnId();
        createdUid = nextId;
        FUNDS_DATA.push({
          id: nextId, own: true,
          name,
          list: category === "Small Cap" ? "Small Cap Funds" : "Funds",
          category,
          nav: isNaN(priceVal) ? null : priceVal,
          fee: yieldOrFee,
          sharpe: null,
          rating: null,
          risk: 4,
          d1: null, w1: null, m1: null, m3: null, m6: null, ytd: null, y1: null, y3: null, y5: null,
          updatedAt: new Date().toLocaleDateString("sv-SE"),
          holding
        });
      } else {
        const nextId = nextOwnId();
        createdUid = nextId;
        ETFS_DATA.push({
          id: nextId, own: true,
          name,
          country: currency === "EUR" ? "DE" : "SE",
          category,
          group: yieldOrFee >= 2.5 ? "Dividend & Options" : "Equity Index & Sustainability",
          divYield: yieldOrFee,
          price: isNaN(priceVal) ? null : priceVal,
          d1Change: null, bid: null, ask: null, high: null, low: null, volume: null,
          updatedAt: new Date().toLocaleDateString("sv-SE"),
          currency,
          direction: "Long",
          leverageFactor: "1x",
          fee: 0.25,
          spread: 0.05,
          d1: null, w1: null, m1: null, m3: null, m6: null, ytd: null, y1: null, y3: null, y5: null,
          holding
        });
      }

      if (holding && createdUid !== null && !holdingsState.items.some(x => x.uid === createdUid)) {
        holdingsState.items.push({ uid: createdUid, qty: 10 });
        savePersistedHoldings();
      }

      document.getElementById("newSecName").value = "";
      savePersistedMarketData(`Added ${name}`);
      refreshActiveViewsAfterDataChange();
      showToast(`Added ${name} (${type}) to dashboard!`);
    }

    function refreshActiveViewsAfterDataChange() {
      normalizeStockCountries();
      updateOwnedFlags();
      histRecord();
      paCheck();
      updateDynamicSecurityCounts();
      populateCompareDropdowns();
      updateStocksView();
      updateFundsView();
      updateEtfsView();
      renderCurrentPortfolioView();
      renderPortfolioBuilderView();
      renderQuickCompareView();
      if (activeTab === "lab") renderLab();
      if (activeTab === "savings") renderSavingsPlan();
      if (activeTab === "overview") renderOverview();
    }

    function switchSyncModalTab(tabKey) {
      const panes = ["avanza", "sheets", "python", "addnew", "guide"];
      panes.forEach(p => {
        const el = document.getElementById(`sync-pane-${p}`);
        if (el) {
          if (p === tabKey) el.classList.remove("hidden");
          else el.classList.add("hidden");
        }
      });

      document.querySelectorAll(".sync-modal-tab-btn").forEach(btn => {
        const active = btn.dataset.synctab === tabKey;
        if (btn.dataset.synctab === "addnew") {
          btn.className = active
            ? "sync-modal-tab-btn rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition"
            : "sync-modal-tab-btn rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20";
        } else if (btn.dataset.synctab === "guide") {
          btn.className = active
            ? "sync-modal-tab-btn rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 transition"
            : "sync-modal-tab-btn rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 transition hover:bg-amber-500/20";
        } else {
          btn.className = active
            ? "sync-modal-tab-btn rounded-xl bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition"
            : "sync-modal-tab-btn rounded-xl px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800";
        }
      });
    }

    function initAutomationEvents() {
      const modal = document.getElementById("dataSyncModal");
      const openModal = (initialSubTab = USES_AVANZA ? "avanza" : "sheets") => {
        if (!modal) return;
        modal.classList.remove("hidden");
        modal.classList.add("flex");
        switchSyncModalTab(initialSubTab);
      };
      window.openUsWatchlistImportModal = () => {
        openModal();
        const targetSel = document.getElementById("avanzaTargetType");
        const bulkChk = document.getElementById("avanzaBulkCreateCheckbox");
        const mktSel = document.getElementById("avanzaBulkMarketSelect");
        if (targetSel) targetSel.value = "Stock";
        if (bulkChk) bulkChk.checked = true;
        if (mktSel) mktSel.value = "US";
        document.getElementById("avanzaPasteTextarea")?.focus();
      };
      const closeModal = () => {
        if (!modal) return;
        modal.classList.add("hidden");
        modal.classList.remove("flex");
      };

      document.getElementById("openDataSyncModalBtn")?.addEventListener("click", () => openModal());
      document.getElementById("openUpdatingGuideBtn")?.addEventListener("click", () => openModal("guide"));
      document.getElementById("closeDataSyncModalBtn")?.addEventListener("click", closeModal);
      modal?.addEventListener("click", e => { if (e.target === modal) closeModal(); });

      document.querySelectorAll(".sync-modal-tab-btn").forEach(btn => {
        btn.addEventListener("click", () => switchSyncModalTab(btn.dataset.synctab));
      });

      document.getElementById("previewAvanzaPasteBtn")?.addEventListener("click", previewAvanzaPaste);
      document.getElementById("applyAvanzaPasteBtn")?.addEventListener("click", applyAvanzaPaste);
      document.getElementById("clearAvanzaPasteBtn")?.addEventListener("click", () => {
        const ta = document.getElementById("avanzaPasteTextarea");
        if (ta) ta.value = "";
        pendingAvanzaPatches = [];
        document.getElementById("avanzaPreviewContainer")?.classList.add("hidden");
        const applyBtn = document.getElementById("applyAvanzaPasteBtn");
        if (applyBtn) applyBtn.disabled = true;
      });

      document.querySelectorAll(".download-csv-template-btn").forEach(btn => {
        btn.addEventListener("click", () => downloadCsvTemplate(btn.dataset.csvtemplate));
      });

      document.getElementById("saveAndSyncSheetsBtn")?.addEventListener("click", () => syncFromGoogleSheets(false));

      document.getElementById("copyPythonScriptBtn")?.addEventListener("click", () => {
        const code = document.getElementById("pythonAutomationScriptCode")?.textContent || "";
        navigator.clipboard?.writeText(code);
        showToast("Copied Python snippet to clipboard!");
      });

      document.getElementById("copyPsRunCmdBtn")?.addEventListener("click", () => {
        const cmd = document.getElementById("guidePsCommandText")?.textContent || "";
        navigator.clipboard?.writeText(cmd);
        showToast("Copied PowerShell command!");
      });

      document.getElementById("copyOverridesTemplateBtn")?.addEventListener("click", () => {
        const jsonTxt = document.getElementById("guideOverridesJsonExample")?.textContent || "";
        navigator.clipboard?.writeText(jsonTxt);
        showToast("Copied multi-fund JSON template!");
      });

      document.getElementById("exportStandaloneHtmlBtn")?.addEventListener("click", exportStandaloneHtml);
      document.getElementById("cleanInvalidRowsBtn")?.addEventListener("click", () => cleanInvalidRows(false));

      document.getElementById("resetSnapshotDataBtn")?.addEventListener("click", () => {
        try {
          localStorage.removeItem(STORAGE_DATA_KEY);
        } catch (e) {}
        showToast("Cleared browser cache — reloading HTML file snapshot...");
        setTimeout(() => window.location.reload(), 500);
      });

      document.getElementById("newSecType")?.addEventListener("change", updateAddNewCategoryOptions);
      document.getElementById("createNewSecurityBtn")?.addEventListener("click", createNewSecurityFromForm);

      initGuideTickerBuilder();
      initGuideFundBuilder();
    }
