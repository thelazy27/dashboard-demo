    // =========================================================================
    // SPREADSHEET EXPORT (in the Backup window): your holdings, trades and daily
    // portfolio history as CSV files that open in Excel, Numbers or Google Sheets.
    // Unlike the full backup these cannot be read back in; they are for looking
    // at your numbers in a spreadsheet. "csvStyle" in settings.js picks the format:
    // "sv" = semicolons and decimal commas (Excel in Swedish and most of Europe),
    // "en" = commas and decimal points (Excel in English). Saves nothing.
    // =========================================================================
    const CSV_STYLE = (() => {
      const s = String((window.DASHBOARD_SETTINGS || {}).csvStyle || "").toLowerCase();
      return s === "sv" || s === "en" ? s : HOME_CUR === "USD" ? "en" : "sv";
    })();

    // One cell: numbers in the chosen style without thousands separators, text quoted when needed.
    function csvCell(v) {
      if (v === null || v === undefined || v === "") return "";
      if (typeof v === "number") {
        if (!isFinite(v)) return "";
        const t = String(Math.round(v * 1e6) / 1e6);
        return CSV_STYLE === "sv" ? t.replace(".", ",") : t;
      }
      const t = String(v), sep = CSV_STYLE === "sv" ? ";" : ",";
      return /[";,\n\r]/.test(t) || t.includes(sep) ? '"' + t.replace(/"/g, '""') + '"' : t;
    }
    function csvDownload(name, header, rows) {
      const sep = CSV_STYLE === "sv" ? ";" : ",";
      const text = "\ufeff" + [header, ...rows].map(r => r.map(csvCell).join(sep)).join("\r\n") + "\r\n"; // the mark at the start tells Excel it is UTF-8 (å, ä, ö)
      const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" })), a = document.createElement("a");
      a.href = url; a.download = name + "_" + labToday() + ".csv"; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    const csvRound = (v, d) => v === null || v === undefined || !isFinite(v) ? null : Math.round(v * Math.pow(10, d)) / Math.pow(10, d);
    const csvTypeName = t => ({ Stock: "Stock", Fund: "Fund", ETF: "ETF" }[t] || t || "");

    window.csvExport = kind => {
      const all = getUnifiedAssets(), byId = new Map(all.map(a => [a.uid, a])), name = uid => (byId.get(uid) || {}).name || "Unknown (id " + uid + ")";
      const H = " (" + HOME_CUR + ")";
      if (kind === "holdings") {
        const rows = getHoldingRows(all);
        if (!rows.length) { showToast("You have no holdings to export yet."); return; }
        const account = uid => (typeof axOf === "function" && axOf(uid) ? axOf(uid).name : "");
        csvDownload("holdings", ["Name", "Type", "Units", "Price", "Price currency", "Value" + H, "Purchase price", "Purchase currency", "Cost" + H, "Gain" + H, "Gain %", "Bought", "Account", "Yearly dividend" + H, "Yearly fee" + H],
          rows.map(r => [r.asset.name, csvTypeName(r.asset.assetType), r.qty, r.unitPrice, r.currency, csvRound(r.valueSek, 2), r.cost, r.cost !== null ? r.costCur : "", csvRound(r.costSek, 2), csvRound(r.gainSek, 2),
            r.gainSek !== null && r.costSek > 0 ? csvRound(r.gainSek / r.costSek * 100, 2) : null, r.bought, account(r.asset.uid), csvRound(r.annualDivSek, 2), csvRound(r.annualFeeSek, 2)]));
      } else if (kind === "trades") {
        const items = [...tdState.items].sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : a.id - b.id);
        if (!items.length) { showToast("No trades logged yet."); return; }
        const typeName = { buy: "Buy", sell: "Sell", div: "Dividend" };
        csvDownload("trades", ["Date", "Type", "Name", "Units", "Price", "Currency", "Exchange rate to " + HOME_CUR, "Fee" + H, "Total incl. fee" + H],
          items.map(x => {
            const amount = x.t === "div" ? x.amt : (x.q * x.p * tdRate(x.cur, x.fx) + (x.t === "buy" ? 1 : -1) * (x.fee || 0));
            return [x.d, typeName[x.t], name(x.uid), x.q || null, x.p || null, x.cur || HOME_CUR, x.t === "div" ? null : csvRound(tdRate(x.cur, x.fx), 4), x.fee || null, csvRound(amount, 2)];
          }));
      } else if (kind === "history") {
        const list = histLoad() || [];
        if (!list.length) { showToast("No portfolio history saved yet. It grows by one row each day you open the dashboard."); return; }
        csvDownload("portfolio_history", ["Date", "Value" + H, "Bought minus sold" + H, "Holdings"],
          list.map(e => [e.d, e.v, e.flow || 0, e.h.map(([uid, qty]) => name(uid) + " " + (Math.round(qty * 1e4) / 1e4)).join(" | ")]));
      }
    };
