    // =========================================================================
    // NEWS (on the Overview): headlines from Placera and Yahoo Finance, collected by the
    // evening update into news.js. Flags the ones that name your holdings, your watchlists
    // or one of your keywords (newsKeywords in settings.js).
    // =========================================================================
    const NEWS_NEW_HOURS = 24;   // headlines this recent count as new and get a mark
    const NEWS_SHOW = 60;        // most headlines listed at once
    const STORAGE_NEWS_KEYWORDS_KEY = "dashboard_news_keywords_v1"; // your own list; none saved = the one in settings.js
    const NEWS_MAX_WORDS = 50;
    const nwState = { show: "relevant", word: null, edit: false, group: "" };
    // Official sources: few headlines and often about rates or the economy, so they always count as "For you".
    const NEWS_OFFICIAL_GROUPS = ["Central banks", "Authorities"];
    const nwGroup = it => it.group || (String(it.source || "").startsWith("Yahoo") ? "Yahoo Finance" : "Market news"); // older news.js files have no group

    const nwEsc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    // Only web links open: a link from a news source that is not http(s), such as javascript:, becomes "#".
    const nwSafeUrl = u => /^https?:\/\//i.test(String(u || "")) ? String(u) : "#";
    const nwReEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const NW_EDGE_L = "(?<![\\p{L}\\p{N}])", NW_EDGE_R = "(?![\\p{L}\\p{N}])";

    // A whole-word, case-insensitive pattern. "word" also matches "words" (Swedish genitive:
    // "Saabs", "Riksbankens"); "word*" matches anything that starts with "word".
    function nwWordRe(word) {
      const w = String(word || "").trim();
      if (!w) return null;
      const body = w.endsWith("*") ? nwReEsc(w.slice(0, -1).trim()) + "[\\p{L}\\p{N}]*" : nwReEsc(w) + "s?" + NW_EDGE_R;
      try { return new RegExp(NW_EDGE_L + body.replace(/\s+/g, "\\s+"), "iu"); } catch (e) { return null; }
    }

    // Trimmed, without repeats (any case), at most NEWS_MAX_WORDS words of up to 40 characters.
    function nwCleanWords(list) {
      const seen = new Set();
      return (Array.isArray(list) ? list : []).map(w => String(w ?? "").trim().slice(0, 40))
        .filter(w => w && w !== "*" && !seen.has(w.toLowerCase()) && seen.add(w.toLowerCase())).slice(0, NEWS_MAX_WORDS);
    }
    function nwSavedWords() {
      try { const v = JSON.parse(localStorage.getItem(STORAGE_NEWS_KEYWORDS_KEY) || "null"); return Array.isArray(v) ? nwCleanWords(v) : null; } catch (e) { return null; }
    }
    function nwWordList() { return nwSavedWords() || nwCleanWords(SETTINGS.newsKeywords); }
    function nwKeywords() { return nwWordList().map(w => ({ word: w, re: nwWordRe(w) })).filter(k => k.re); }

    function nwSaveWords(list) {
      try { localStorage.setItem(STORAGE_NEWS_KEYWORDS_KEY, JSON.stringify(nwCleanWords(list))); }
      catch (e) { showToast("The keywords could not be saved in this browser."); }
      if (nwState.word && !nwWordList().includes(nwState.word)) nwState.word = null;
      renderOverview(); // the Needs attention list uses the keywords too
    }
    window.nwAddWord = () => {
      const input = document.getElementById("newsWordInput"), list = nwWordList();
      const add = nwCleanWords(String(input.value).split(",")).filter(w => !list.some(x => x.toLowerCase() === w.toLowerCase()));
      if (!add.length) { input.value = ""; return; }
      if (list.length + add.length > NEWS_MAX_WORDS) { showToast("At most " + NEWS_MAX_WORDS + " keywords. Remove some first."); return; }
      nwSaveWords(list.concat(add));
      const again = document.getElementById("newsWordInput");
      if (again) again.focus();
    };
    window.nwRemoveWord = w => nwSaveWords(nwWordList().filter(x => x !== w));
    window.nwResetWords = () => {
      try { localStorage.removeItem(STORAGE_NEWS_KEYWORDS_KEY); } catch (e) {}
      nwState.word = null;
      renderOverview();
    };

    // Names a headline might use for a company: "SAAB B" -> "SAAB", "Avanza Bank Holding" -> "Avanza Bank".
    function nwAliases(name) {
      const out = new Set([name]);
      let n = name.replace(/\s*\(.*?\)\s*/g, " ").trim(), prev;
      do { prev = n; n = n.replace(/\s+(A|B|C|D|R|SE|AB|ASA|Oyj|SDB|Inc\.?|Corp\.?|Corporation|Holding|Holdings|Group|plc|Ltd\.?|Co\.?)$/i, "").trim(); } while (n !== prev);
      out.add(n);
      return [...out].filter(a => a.length >= 3);
    }

    // Every stock with the patterns that find it in a headline (built once per data set).
    let nwStockCache = { key: null, list: [] };
    function nwStocks(all) {
      const stocks = all.filter(a => a.assetType === "Stock"), key = stocks.map(a => a.uid + a.name).join("|");
      if (nwStockCache.key !== key) nwStockCache = { key, list: stocks.map(a => ({ a, res: nwAliases(a.name).map(nwWordRe).filter(Boolean) })) };
      return nwStockCache.list;
    }

    // Each headline with the stocks and keywords it mentions, newest first.
    function nwItems(all) {
      const data = window.DASHBOARD_NEWS;
      if (!data || !Array.isArray(data.items)) return null;
      const stocks = nwStocks(all), byUid = new Map(all.map(a => [a.uid, a])), words = nwKeywords();
      const owned = new Set(holdingsState.items.filter(h => h.qty > 0).map(h => h.uid));
      const watched = new Set(labState.watchlists.flatMap(w => w.items.map(x => labFind(all, x))).filter(Boolean).map(a => a.uid));
      const now = Date.now();
      return data.items.filter(it => it && it.title && it.url).map(it => {
        const found = new Map();
        (it.ids || []).forEach(id => { const a = byUid.get(Number(id)); if (a) found.set(a.uid, a); });
        stocks.forEach(s => { if (!found.has(s.a.uid) && s.res.some(re => re.test(it.title))) found.set(s.a.uid, s.a); });
        const assets = [...found.values()], ms = Date.parse(it.time);
        return { it, ms, fresh: now - ms < NEWS_NEW_HOURS * 36e5, assets, group: nwGroup(it),
          mine: assets.filter(a => owned.has(a.uid)), watch: assets.filter(a => watched.has(a.uid) && !owned.has(a.uid)),
          words: words.filter(k => k.re.test(it.title)).map(k => k.word) };
      }).filter(x => isFinite(x.ms)).sort((a, b) => b.ms - a.ms);
    }

    // Used by the Overview's "Needs attention" list.
    function newsAboutHoldings(all) {
      return (nwItems(all) || []).filter(x => x.fresh && x.mine.length);
    }

    window.nwSet = (key, value) => {
      nwState[key] = nwState[key] === value && key === "word" ? null : value;
      renderNews();
      if (key === "edit" && value) document.getElementById("newsWordInput").focus();
    };
    window.nwShowMine = () => {
      nwState.show = "mine"; nwState.word = null; renderNews();
      if (typeof subtabOpen === "function") subtabOpen("newsPanel");
      document.getElementById("newsList").closest("section").scrollIntoView({ behavior: "smooth", block: "start" });
    };

    function nwAgo(ms) {
      const h = (Date.now() - ms) / 36e5;
      if (h < 1) return Math.max(1, Math.round(h * 60)) + " min ago";
      if (h < 24) return Math.round(h) + " h ago";
      return new Date(ms).toLocaleString("sv-SE", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
    }

    // Keyword buttons (click to show only that word), or the editor to add and remove words.
    function nwRenderWords(items, words) {
      const bar = document.getElementById("newsKeywordBar"), js = w => nwEsc(JSON.stringify(w));
      const editBtn = '<button type="button" aria-expanded="' + nwState.edit + '" onclick="nwSet(\'edit\',' + !nwState.edit + ')" class="rounded-lg border border-slate-700 px-2 py-0.5 text-xs font-semibold text-cyan-300 hover:bg-slate-800">' + (nwState.edit ? "Done" : "Edit keywords") + '</button>';
      if (!nwState.edit) {
        bar.innerHTML = '<span class="self-center text-xs text-slate-400">Keywords:</span>' + words.map(k => {
          const n = items.filter(x => x.words.includes(k.word)).length, on = nwState.word === k.word;
          return '<button type="button" aria-pressed="' + on + '" onclick="nwSet(\'word\',' + js(k.word) + ')" class="rounded-full px-2 py-0.5 text-xs ' + (on ? "bg-amber-400 font-semibold text-slate-950" : n ? "border border-amber-500/40 text-amber-200 hover:bg-amber-500/10" : "border border-slate-700 text-slate-500") + '">' + nwEsc(k.word) + " " + n + '</button>';
        }).join("") + (words.length ? "" : '<span class="self-center text-xs text-slate-500">none yet</span>') + editBtn;
        return;
      }
      const own = nwSavedWords() !== null;
      bar.innerHTML = '<div class="w-full rounded-xl border border-slate-700 bg-slate-900/80 p-3">' +
        '<div class="flex flex-wrap gap-1.5">' + (words.map(k => '<span class="inline-flex items-center gap-1 rounded-full bg-amber-500/15 py-0.5 pl-2 pr-1 text-xs text-amber-200">' + nwEsc(k.word) +
          '<button type="button" onclick="nwRemoveWord(' + js(k.word) + ')" aria-label="Remove ' + nwEsc(k.word) + '" class="rounded-full px-1 font-bold text-amber-300 hover:bg-amber-500/30 hover:text-white">✕</button></span>').join("") || '<span class="text-xs text-slate-500">No keywords. Add one below.</span>') + '</div>' +
        '<div class="mt-3 flex flex-wrap items-center gap-2"><label for="newsWordInput" class="sr-only">New keyword</label>' +
        '<input id="newsWordInput" type="text" maxlength="200" placeholder="New word, e.g. utdelning or ränt*" onkeydown="if (event.key === \'Enter\') nwAddWord()" class="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-cyan-500 focus:outline-none" />' +
        '<button type="button" onclick="nwAddWord()" class="rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400">Add</button>' + editBtn + '</div>' +
        '<p class="mt-2 text-xs text-slate-400">Whole words, any case: "AI" does not match "maj", and an extra s is fine. End a word with * to match every word that starts with it ("ränt*" finds "räntan"). Separate several with commas. ' +
        (own ? 'Your list is saved in this browser and included in the full backup. <button type="button" onclick="nwResetWords()" class="font-semibold text-cyan-300 hover:underline">Go back to the list in settings.js</button>' : "Changes are saved in this browser; settings.js stays as it is.") + '</p></div>';
    }

    function renderNews() {
      const list = document.getElementById("newsList");
      if (!list) return;
      const all = getUnifiedAssets(), items = nwItems(all), words = nwKeywords(), data = window.DASHBOARD_NEWS || {};
      const pill = (on, label, click) => '<button type="button" aria-pressed="' + on + '" onclick="' + click + '" class="rounded-lg px-2.5 py-1 text-xs font-semibold ' + (on ? "bg-cyan-500 text-slate-950" : "border border-slate-700 text-slate-300 hover:bg-slate-800") + '">' + label + '</button>';
      const note = document.getElementById("newsNote");
      if (!items) {
        document.getElementById("newsControls").innerHTML = document.getElementById("newsCount").textContent = "";
        nwRenderWords([], words);
        list.innerHTML = '<p class="rounded-xl border border-dashed border-slate-700 px-4 py-6 text-center text-xs text-slate-400">No news yet. Headlines are collected by the evening update (or the Refresh button) and saved in news.js next to the dashboard.</p>';
        note.textContent = "";
        return;
      }
      const relevant = x => x.mine.length || x.watch.length || x.words.length || NEWS_OFFICIAL_GROUPS.includes(x.group);
      const views = [["relevant", "For you", relevant], ["mine", "My holdings", x => x.mine.length], ["watch", "Watchlists", x => x.watch.length],
        ["words", "Keywords", x => x.words.length], ["all", "All", () => true]];
      const view = views.find(v => v[0] === nwState.show) || views[0];
      const count = items.filter(x => x.fresh && relevant(x)).length;
      document.getElementById("newsCount").textContent = count ? count + " new" : "";
      document.getElementById("newsControls").innerHTML = views.map(v => pill(v[0] === view[0], v[1] + " (" + items.filter(v[2]).length + ")", "nwSet('show','" + v[0] + "')")).join("");
      nwRenderWords(items, words);

      const groups = [...new Set(items.map(x => x.group))].sort();
      if (nwState.group && !groups.includes(nwState.group)) nwState.group = "";
      document.getElementById("newsControls").innerHTML += '<label for="newsGroup" class="sr-only">Source</label><select id="newsGroup" onchange="nwSet(\'group\', this.value)" class="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-200">' +
        '<option value="">All sources</option>' + groups.map(g => '<option value="' + nwEsc(g) + '"' + (g === nwState.group ? " selected" : "") + '>' + nwEsc(g) + " (" + items.filter(x => x.group === g).length + ")</option>").join("") + '</select>';
      const shown = items.filter(x => view[2](x) && (!nwState.word || x.words.includes(nwState.word)) && (!nwState.group || x.group === nwState.group));
      const chip = (a, cls, label) => '<button type="button" onclick="ovOpen(' + a.uid + ')" class="rounded-full px-2 py-0.5 text-xs ' + cls + '" title="' + label + '">' + nwEsc(a.name) + '</button>';
      list.innerHTML = shown.length ? shown.slice(0, NEWS_SHOW).map(x => {
        const others = x.assets.filter(a => !x.mine.includes(a) && !x.watch.includes(a));
        const tags = x.mine.map(a => chip(a, "bg-cyan-500/15 font-semibold text-cyan-200", "You own this")).join("") +
          x.watch.map(a => chip(a, "bg-violet-500/15 text-violet-200", "On a watchlist")).join("") +
          others.map(a => chip(a, "border border-slate-700 text-slate-300", "In the dashboard")).join("") +
          x.words.map(w => '<span class="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-200">' + nwEsc(w) + '</span>').join("") +
          (NEWS_OFFICIAL_GROUPS.includes(x.group) ? '<span class="rounded-full bg-sky-500/15 px-2 py-0.5 text-xs text-sky-200">' + nwEsc(x.group === "Central banks" ? "Central bank" : "Authority") + '</span>' : "");
        return '<article class="border-t border-slate-800 py-2.5 text-xs first:border-t-0">' +
          '<a href="' + nwEsc(nwSafeUrl(x.it.url)) + '" target="_blank" rel="noopener noreferrer" class="text-sm font-semibold text-white hover:text-cyan-300 hover:underline">' + nwEsc(x.it.title) + '</a>' +
          '<div class="mt-1 flex flex-wrap items-center gap-1.5 text-slate-400">' + (x.fresh ? '<span class="rounded bg-emerald-500/15 px-1.5 font-semibold text-emerald-300">New</span>' : "") +
          '<span>' + nwEsc(x.it.source || "") + " • " + nwAgo(x.ms) + '</span>' + tags + '</div></article>';
      }).join("") + (shown.length > NEWS_SHOW ? '<p class="pt-2 text-xs text-slate-400">' + (shown.length - NEWS_SHOW) + " older headlines not shown.</p>" : "")
        : '<p class="rounded-xl border border-dashed border-slate-700 px-4 py-6 text-center text-xs text-slate-400">' +
          (view[0] === "all" ? "No headlines saved yet." : "No headlines here right now. Choose All or another source to see more, or add keywords with Edit keywords.") + '</p>';
      note.textContent = "Headlines only; open one to read it on the source site. Last collected " + (data.generatedAt || "?") + ": " + (data.sources || []).join(", ") +
        ". Official news (central banks, Finansinspektionen, SCB) is always under For you. A headline is information, not a reason to buy or sell.";
    }

    // ---------------------------------------------------------------------------------------
    // News summary: short AI summaries per company from news_summary.js (written by
    // news_summary.py with the user's own Anthropic API key). Holdings first, then watchlists.
    // ---------------------------------------------------------------------------------------
    const NEWS_SUMMARY_SHOW = 6;
    let nwSummaryAll = false;
    const NW_TONES = { positive: ["Mostly good news", "bg-emerald-500/15 text-emerald-200"], negative: ["Mostly bad news", "bg-rose-500/15 text-rose-200"],
      mixed: ["Mixed news", "bg-amber-500/15 text-amber-200"], neutral: ["Neutral news", "bg-slate-700/60 text-slate-200"] };

    window.nwSummaryToggle = () => { nwSummaryAll = !nwSummaryAll; renderNewsSummary(); };

    function renderNewsSummary() {
      const box = document.getElementById("newsSummaryList"), note = document.getElementById("newsSummaryNote");
      if (!box) return;
      const data = window.DASHBOARD_NEWS_SUMMARY;
      if (!data || !Array.isArray(data.groups) || !data.groups.length) {
        box.innerHTML = '<div class="rounded-xl border border-dashed border-slate-700 px-4 py-5 text-xs text-slate-300">' +
          '<p class="font-semibold text-white">Not turned on yet.</p>' +
          '<p class="mt-1">The evening update can ask Claude, Anthropic\'s AI, to sum up the companies with the most headlines, so you don\'t have to read them all. It needs your own Anthropic API key (about one US cent per run with the default model):</p>' +
          '<ol class="mt-2 list-decimal space-y-1 pl-5"><li>Create an account at <a href="https://console.anthropic.com" target="_blank" rel="noopener noreferrer" class="font-semibold text-cyan-300 hover:underline">console.anthropic.com</a> and add a little credit.</li>' +
          '<li>Create an API key there (API keys, Create key) and copy it.</li>' +
          '<li>Make a text file called <span class="font-mono">anthropic_key.txt</span> next to the dashboard, paste the key in it and save. That file is never committed or shown here.</li>' +
          '<li>Press Refresh, or wait for the evening update. SETUP.md has the details.</li></ol></div>';
        note.textContent = "";
        return;
      }
      const all = getUnifiedAssets(), byUid = new Map(all.map(a => [a.uid, a]));
      const owned = new Set(holdingsState.items.filter(h => h.qty > 0).map(h => h.uid));
      const watched = new Set(labState.watchlists.flatMap(w => w.items.map(x => labFind(all, x))).filter(Boolean).map(a => a.uid));
      const rank = g => (g.ids || []).some(id => owned.has(id)) ? 0 : (g.ids || []).some(id => watched.has(id)) ? 1 : g.key === "market" ? 2 : 3;
      const groups = data.groups.map((g, i) => ({ g, i, r: rank(g) })).sort((a, b) => a.r - b.r || a.i - b.i);
      const shown = nwSummaryAll ? groups : groups.slice(0, NEWS_SUMMARY_SHOW);
      box.innerHTML = '<div class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">' + shown.map(({ g, r }) => {
        const asset = (g.ids || []).map(id => byUid.get(Number(id))).find(Boolean), tone = NW_TONES[g.tone] || NW_TONES.neutral;
        const title = asset ? '<button type="button" onclick="ovOpen(' + asset.uid + ')" class="text-left text-sm font-bold text-white hover:text-cyan-300 hover:underline">' + nwEsc(g.name) + '</button>'
          : '<span class="text-sm font-bold text-white">' + nwEsc(g.name) + '</span>';
        const tag = r === 0 ? '<span class="rounded-full bg-cyan-500/15 px-2 py-0.5 text-xs font-semibold text-cyan-200">You own this</span>'
          : r === 1 ? '<span class="rounded-full bg-violet-500/15 px-2 py-0.5 text-xs text-violet-200">On a watchlist</span>' : "";
        return '<article class="flex flex-col rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs">' +
          '<div class="flex flex-wrap items-center gap-1.5">' + title + tag + '<span class="rounded-full px-2 py-0.5 text-xs ' + tone[1] + '">' + tone[0] + '</span></div>' +
          '<p class="mt-2 leading-relaxed text-slate-200">' + nwEsc(g.summary) + '</p>' +
          ((g.watch || []).length ? '<p class="mt-2 font-semibold text-slate-300">Things to check</p><ul class="mt-1 list-disc space-y-0.5 pl-4 text-slate-300">' + g.watch.map(w => '<li>' + nwEsc(w) + '</li>').join("") + '</ul>' : "") +
          '<details class="mt-auto pt-2 text-slate-400"><summary class="cursor-pointer hover:text-cyan-300">Based on ' + g.count + ' headline' + (g.count === 1 ? "" : "s") + '</summary><ul class="mt-1 space-y-1">' +
          (g.links || []).map(l => '<li><a href="' + nwEsc(nwSafeUrl(l.url)) + '" target="_blank" rel="noopener noreferrer" class="text-slate-200 hover:text-cyan-300 hover:underline">' + nwEsc(l.title || "") + '</a> <span class="text-slate-500">' + nwEsc(l.source || "") + '</span></li>').join("") + '</ul></details></article>';
      }).join("") + '</div>' + (groups.length > NEWS_SUMMARY_SHOW ? '<button type="button" onclick="nwSummaryToggle()" class="mt-3 text-xs font-semibold text-cyan-300 hover:underline">' + (nwSummaryAll ? "Show fewer" : "Show all " + groups.length) + '</button>' : "");
      const cost = typeof data.costUsd === "number" ? ", cost about " + (data.costUsd * 100).toFixed(2) + " US cents" : "";
      note.textContent = "Written by AI (" + (data.model || "Claude") + ") on " + (data.generatedAt || "?") + " from the headlines of the last " + (data.days || 3) + " days" + cost +
        ". It only sees headlines and short teasers, so it can be wrong or miss things: open the headlines before you act. This is not financial advice; the points to check are not buy or sell advice.";
    }
