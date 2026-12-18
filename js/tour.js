    // =========================================================================
    // HOW-TO-USE TOUR: a short walk through the dashboard for new users. Each step dims the page,
    // highlights one part and says what it is for. Started from the header's Tour button, or from
    // the "New here?" card on the Overview, which shows until the tour is taken or dismissed
    // (dashboard_tour_v1). Texts go through tr() (js/i18n.js), so they follow the language switch.
    // =========================================================================
    const STORAGE_TOUR_KEY = "dashboard_tour_v1";
    const TOUR_STEPS = [
      { title: "Welcome to your dashboard", text: "This short tour shows where things are. It takes about a minute. Use Next and Back, or the arrow keys. Press Esc to stop at any time." },
      { el: ".main-tabs", title: "One tab for each tool", text: "The tabs along the top are the tools: your portfolio, lists of stocks, funds and ETFs, comparisons, the savings plan and more. Click a tab to open it." },
      { el: "#openSetupWizardBtn", title: "Setup", text: "Choose your country, currency, broker and account type here. You can run it again whenever something changes." },
      { el: "#navTabHoldingsBtn", tab: "holdings", title: "My Portfolio", text: "Enter what you own and what you paid. Then you see the value, gains, dividends and fees, a health check, a fund overlap check, a buy list for this month and a rebalancing helper." },
      { el: "#refreshNowBtn", title: "Refresh prices", text: "Fetches the latest prices. The dashboard saves your portfolio's value each day it gets fresh prices, which builds your history and monthly reports." },
      { el: '[data-tab="savings"]', tab: "savings", title: "Savings Plan", text: "Set a goal, see if your monthly saving gets you there, read your monthly report and check that your emergency fund is big enough." },
      { el: '#findBar [data-find="winners"]', tab: "winners", title: "Find investments", text: "Stocks, funds and ETFs each have a list with filters here. Winner Finder ranks every security by what you care about, such as low fees, dividends or growth. The buy list on My Portfolio starts from it." },
      { el: "#openBackupBtn", title: "Back up everything", text: "Your holdings and settings are only saved in this browser. Press Backup to save a file now and then, so nothing is lost if the browser is cleared." },
      { el: "#languageBtn", title: "Svenska / English", text: "Switch the dashboard between English and Swedish." },
      { title: "You're ready", text: "Look for the small (?) signs: hover over one or tap it to get a plain explanation. The dashboard is a tool to help you think, not financial advice. You can take this tour again with the Tour button at the top." }
    ];
    const tour = { i: -1, onKey: null, onMove: null };

    function tourSeen() { try { return Boolean((JSON.parse(localStorage.getItem(STORAGE_TOUR_KEY) || "null") || {}).seen); } catch (e) { return false; } }
    function tourSetSeen() { try { localStorage.setItem(STORAGE_TOUR_KEY, JSON.stringify({ seen: true })); } catch (e) {} renderTourOffer(); }
    const tourTr = s => (typeof tr === "function" ? tr(s) : s);

    window.tourStart = () => {
      tourSetSeen();
      tour.i = 0;
      tour.onKey = e => {
        if (e.key === "Escape") tourEnd();
        else if (e.key === "ArrowRight") tourGo(1);
        else if (e.key === "ArrowLeft") tourGo(-1);
      };
      tour.onMove = () => tourPlace();
      document.addEventListener("keydown", tour.onKey);
      window.addEventListener("resize", tour.onMove);
      window.addEventListener("scroll", tour.onMove, true);
      tourShow();
    };
    window.tourGo = d => {
      const n = tour.i + d;
      if (n < 0) return;
      if (n >= TOUR_STEPS.length) { tourEnd(); return; }
      tour.i = n; tourShow();
    };
    window.tourEnd = () => {
      tour.i = -1;
      document.removeEventListener("keydown", tour.onKey);
      window.removeEventListener("resize", tour.onMove);
      window.removeEventListener("scroll", tour.onMove, true);
      document.getElementById("tourLayer")?.remove();
    };
    window.tourDismiss = () => tourSetSeen();

    function tourShow() {
      const s = TOUR_STEPS[tour.i];
      if (s.tab && typeof switchTab === "function") switchTab(s.tab);
      let layer = document.getElementById("tourLayer");
      if (!layer) {
        layer = document.createElement("div");
        layer.id = "tourLayer";
        layer.innerHTML = '<div id="tourShade" style="position:fixed;inset:0;z-index:90;background:rgba(2,6,23,0.7)"></div>' +
          '<div id="tourRing" style="position:fixed;z-index:91;pointer-events:none;display:none;border:2px solid #22d3ee;border-radius:12px;box-shadow:0 0 0 4px rgba(34,211,238,0.25)"></div>' +
          '<div id="tourCard" role="dialog" aria-modal="true" aria-labelledby="tourTitle" style="position:fixed;z-index:92;width:min(92vw,380px)" class="rounded-2xl border border-slate-700 bg-slate-900 p-4 shadow-2xl"></div>';
        document.body.appendChild(layer);
      }
      const last = tour.i === TOUR_STEPS.length - 1;
      document.getElementById("tourCard").innerHTML =
        '<div class="text-xs font-medium text-cyan-300">' + (tour.i + 1) + ' / ' + TOUR_STEPS.length + '</div>' +
        '<h2 id="tourTitle" class="mt-1 text-base font-bold text-white">' + tourTr(s.title) + '</h2>' +
        '<p class="mt-2 text-sm text-slate-300">' + tourTr(s.text) + '</p>' +
        '<div class="mt-4 flex items-center justify-between gap-2">' +
          '<button type="button" onclick="tourEnd()" class="rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-400 hover:text-white">' + tourTr(last ? "Close" : "Skip tour") + '</button>' +
          '<div class="flex gap-2">' +
            (tour.i > 0 ? '<button type="button" onclick="tourGo(-1)" class="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800">' + tourTr("Back") + '</button>' : '') +
            '<button type="button" id="tourNext" onclick="tourGo(1)" class="rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400">' + tourTr(last ? "Finish" : "Next") + '</button>' +
          '</div></div>';
      const target = s.el ? document.querySelector(s.el) : null;
      if (target && target.scrollIntoView) target.scrollIntoView({ block: "center", inline: "nearest" });
      tourPlace();
      document.getElementById("tourNext")?.focus({ preventScroll: true });
    }

    // Puts the ring around the step's part of the page and the card next to it (or in the middle).
    function tourPlace() {
      if (tour.i < 0) return;
      const s = TOUR_STEPS[tour.i], ring = document.getElementById("tourRing"), card = document.getElementById("tourCard");
      if (!ring || !card) return;
      const target = s.el ? document.querySelector(s.el) : null;
      const r = target && target.offsetParent !== null ? target.getBoundingClientRect() : null;
      const cw = card.offsetWidth, ch = card.offsetHeight, vw = window.innerWidth, vh = window.innerHeight, pad = 6;
      if (!r || !r.width) {
        ring.style.display = "none";
        card.style.left = Math.max(8, (vw - cw) / 2) + "px"; card.style.top = Math.max(8, (vh - ch) / 2) + "px";
        return;
      }
      Object.assign(ring.style, { display: "block", left: (r.left - pad) + "px", top: (r.top - pad) + "px", width: (r.width + pad * 2) + "px", height: (r.height + pad * 2) + "px" });
      let top = r.bottom + 14;
      if (top + ch > vh - 8) top = r.top - ch - 14;
      if (top < 8) top = Math.max(8, vh - ch - 8);
      card.style.top = top + "px";
      card.style.left = Math.min(vw - cw - 8, Math.max(8, r.left + r.width / 2 - cw / 2)) + "px";
    }

    // The "New here?" card on the Overview.
    function renderTourOffer() {
      const box = document.getElementById("tourOffer");
      if (box) box.classList.toggle("hidden", tourSeen());
    }
    renderTourOffer();
