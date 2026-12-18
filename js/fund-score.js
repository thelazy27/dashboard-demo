    // =========================================================================
    // FUND SCORE (Find investments > Funds): one number from 0 to 100 per fund that adds up
    // four things a saver usually weighs: the yearly fee, the Sharpe ratio (return per unit of risk),
    // the risk level (1-7) and how long a history the fund has. Funds that own much the same
    // companies as a fund with a higher score are flagged, so you can pick one of them.
    // Shown as a "Score" column in the fund list and as the "Fund score" part under it.
    // Uses fund-overlap.js (foEstimate, foTop), so it loads after it. Saves nothing.
    // =========================================================================
    // Points out of 100 for each part, and how much each part counts in the total.
    const FS_WEIGHTS = { fee: 35, sharpe: 35, risk: 15, history: 15 };
    const FS_FEE_ZERO = 1.5;                 // a fee of 1.5% a year or more gives 0 fee points
    const FS_SHARPE_LOW = 0.3, FS_SHARPE_HIGH = 1.2; // Sharpe 0.3 or less gives 0 points, 1.2 or more full points
    const FS_SHARPE_MISSING = 30;            // no Sharpe yet (usually a young fund): below average
    const FS_HISTORY = { y5: 100, y3: 60, y1: 25, none: 0 };

    const fsClamp = v => Math.max(0, Math.min(100, v));
    const fsNum = v => (v === null || v === undefined || v === "" || !isFinite(Number(v))) ? null : Number(v);

    // The four parts (0-100 each) and the weighted total.
    function fsParts(f) {
      const fee = fsNum(f.fee), sharpe = fsNum(f.sharpe), risk = fsNum(f.risk);
      const p = {
        fee: fee === null ? 0 : fsClamp(100 - fee / FS_FEE_ZERO * 100),
        sharpe: sharpe === null ? FS_SHARPE_MISSING : fsClamp((sharpe - FS_SHARPE_LOW) / (FS_SHARPE_HIGH - FS_SHARPE_LOW) * 100),
        // Risk 3 or lower gets full points, 7 gets none.
        risk: risk === null ? 50 : fsClamp((7 - risk) / 4 * 100),
        history: fsNum(f.y5) !== null ? FS_HISTORY.y5 : fsNum(f.y3) !== null ? FS_HISTORY.y3 : fsNum(f.y1) !== null ? FS_HISTORY.y1 : FS_HISTORY.none,
        noSharpe: sharpe === null,
        noFee: fee === null
      };
      const w = FS_WEIGHTS, sum = w.fee + w.sharpe + w.risk + w.history;
      p.total = Math.round((p.fee * w.fee + p.sharpe * w.sharpe + p.risk * w.risk + p.history * w.history) / sum);
      return p;
    }
    function fsScore(f) { return fsParts(f).total; }

    function fsClass(score) {
      return score >= 75 ? "bg-emerald-500/15 text-emerald-300" : score >= 55 ? "bg-cyan-500/15 text-cyan-300" : score >= 40 ? "bg-amber-500/15 text-amber-300" : "bg-rose-500/15 text-rose-300";
    }
    // A small coloured score badge, used in the fund list too.
    function fsBadge(score) {
      return '<span class="inline-block min-w-[2.5rem] rounded-md px-1.5 py-0.5 text-center font-mono font-bold ' + fsClass(score) + '">' + score + '</span>';
    }

    // For each fund: higher-scored funds of the same kind in the list that own much the same companies.
    function fsTwins(ranked) {
      const assets = typeof getUnifiedAssets === "function" ? getUnifiedAssets() : [];
      const byId = new Map(assets.filter(a => a.assetType === "Fund").map(a => [a.uid, a]));
      const canCheck = typeof foEstimate === "function" && typeof foTop === "function";
      const out = new Map();
      ranked.forEach((r, i) => {
        const a = byId.get(Number(r.f.id));
        const twins = [];
        if (a && canCheck) {
          const ta = foTop(a);
          for (let j = 0; j < i; j++) {
            const b = byId.get(Number(ranked[j].f.id));
            // Only funds of the same kind: a Swedish small-cap fund and a Swedish index fund own different companies.
            if (!b || (a.category || "") !== (b.category || "")) continue;
            let high = foEstimate(a, b).level === "high";
            const tb = foTop(b);
            if (!high && ta && tb) {
              let shared = 0;
              Object.keys(ta).forEach(k => { if (tb[k]) shared += Math.min(ta[k], tb[k]); });
              high = shared >= 40;
            }
            if (high) twins.push(ranked[j]);
          }
        }
        out.set(r.f.id, twins);
      });
      return out;
    }

    function renderFundScore() {
      const body = document.getElementById("fsBody");
      if (!body) return;
      const esc = typeof dhEsc === "function" ? dhEsc : String;
      const funds = typeof getFilteredFunds === "function" ? getFilteredFunds() : FUNDS_DATA;
      const ranked = funds.map(f => ({ f, p: fsParts(f) }))
        .sort((x, y) => y.p.total - x.p.total || (Number(x.f.fee) || 0) - (Number(y.f.fee) || 0) || String(x.f.name).localeCompare(y.f.name));
      const twins = fsTwins(ranked);
      const rankOf = new Map(ranked.map((r, i) => [r.f.id, i + 1]));

      // Best fund of each kind among the funds shown.
      const best = document.getElementById("fsBest");
      if (best) {
        const seen = new Set(), cards = [];
        ranked.forEach(r => {
          const cat = r.f.category || "Other";
          if (seen.has(cat)) return;
          seen.add(cat);
          cards.push('<div class="rounded-xl border border-slate-800 bg-slate-950/70 p-3">' +
            '<div class="text-xs text-slate-400"><span>Best score:</span> <span>' + esc(cat) + '</span></div>' +
            '<div class="mt-1 flex items-center gap-2">' + fsBadge(r.p.total) + '<span class="text-sm font-semibold text-white">' + esc(r.f.name) + '</span></div>' +
            '<div class="mt-0.5 text-xs text-slate-400"><span>Fee</span> <span class="font-mono">' + (r.p.noFee ? '—' : formatNum(r.f.fee, 2) + '%') + '</span> · Sharpe <span class="font-mono">' + (r.p.noSharpe ? '—' : formatNum(r.f.sharpe, 2)) + '</span></div></div>');
        });
        best.innerHTML = cards.join("");
      }

      if (!ranked.length) {
        body.innerHTML = '<tr><td colspan="9" class="px-3 py-6 text-center text-slate-400">No funds match the filters above the fund list.</td></tr>';
        return;
      }
      const bar = (v, color) => '<div class="flex items-center justify-end gap-1.5"><span class="font-mono text-slate-200">' + Math.round(v) + '</span>' +
        '<div class="h-1.5 w-12 overflow-hidden rounded bg-slate-800"><div class="h-full ' + color + '" style="width:' + Math.round(v) + '%"></div></div></div>';
      body.innerHTML = ranked.map((r, i) => {
        const f = r.f, p = r.p, tw = twins.get(f.id) || [];
        const notes = [];
        if (p.noSharpe) notes.push('<span>No Sharpe yet, so it gets 30 of 100 for that part.</span>');
        if (p.history < 100) notes.push('<span>Less than 5 years of history.</span>');
        const overlap = tw.length
          ? '<span class="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-xs font-semibold text-amber-300">Pick one</span> <span>Overlaps a lot with</span> ' +
            tw.slice(0, 2).map(t => esc(t.f.name) + ' <span class="font-mono text-slate-400">(#' + rankOf.get(t.f.id) + ')</span>').join(", ") +
            (tw.length > 2 ? ' <span class="text-slate-400">+' + (tw.length - 2) + '</span>' : '')
          : '<span class="text-slate-500">—</span>';
        return '<tr class="align-top hover:bg-slate-800/40">' +
          '<td class="px-3 py-2 font-mono text-slate-400">' + (i + 1) + '</td>' +
          '<td class="whitespace-nowrap px-3 py-2 font-semibold text-white">' + esc(f.name) +
            (f.holding ? ' <span class="ml-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-xs font-bold text-amber-300">OWNED</span>' : '') +
            '<div class="text-xs font-normal text-slate-400">' + esc(f.category || "") + '</div>' +
            (notes.length ? '<div class="max-w-[260px] whitespace-normal text-xs font-normal text-slate-500">' + notes.join(" ") + '</div>' : '') + '</td>' +
          '<td class="px-3 py-2 text-center">' + fsBadge(p.total) + '</td>' +
          '<td class="whitespace-nowrap px-3 py-2 text-right">' + bar(p.fee, "bg-cyan-400") + '<div class="text-right font-mono text-xs text-slate-500">' + (p.noFee ? '—' : formatNum(f.fee, 2) + '%') + '</div></td>' +
          '<td class="whitespace-nowrap px-3 py-2 text-right">' + bar(p.sharpe, "bg-emerald-400") + '<div class="text-right font-mono text-xs text-slate-500">' + (p.noSharpe ? '—' : formatNum(f.sharpe, 2)) + '</div></td>' +
          '<td class="whitespace-nowrap px-3 py-2 text-right">' + bar(p.risk, "bg-violet-400") + '<div class="text-right font-mono text-xs text-slate-500">' + (fsNum(f.risk) === null ? '—' : f.risk + '/7') + '</div></td>' +
          '<td class="whitespace-nowrap px-3 py-2 text-right">' + bar(p.history, "bg-amber-400") + '<div class="text-right text-xs text-slate-500">' + (p.history === 100 ? '<span>5+ years</span>' : p.history >= 60 ? '<span>3-5 years</span>' : p.history > 0 ? '<span>1-3 years</span>' : '<span>Under 1 year</span>') + '</div></td>' +
          '<td class="min-w-[240px] px-3 py-2 text-xs text-slate-300">' + overlap + '</td></tr>';
      }).join("");
    }
