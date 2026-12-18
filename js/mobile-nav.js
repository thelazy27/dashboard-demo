    // =========================================================================
    // PHONE NAVIGATION (small screens only; css/dashboard.css hides it from 640px up):
    // a tab picker instead of the sideways tab bar, an "On this page" list that
    // jumps to each section of the open tab, and a floating "Sections" button that
    // goes back up and opens that list.
    // Follows the tab bar, so switchTab (app.js) needs no changes. Saves nothing.
    // =========================================================================
    (function mobileNav() {
      const nav = document.querySelector(".main-tabs"), sel = document.getElementById("mobileTabSelect");
      const index = document.getElementById("mobilePageIndex"), top = document.getElementById("backToTopBtn");
      if (!nav || !sel || !index || !top) return;
      const tabs = () => [...nav.querySelectorAll(".main-tab-btn")];
      const label = btn => { const c = btn.cloneNode(true); c.querySelectorAll(".help-q-badge").forEach(x => x.remove()); return c.textContent.replace(/\s+/g, " ").trim(); };

      // The tab picker: one option per tab, with the number of securities where the tab shows one.
      function fillTabs() {
        const cur = tabs().find(b => b.hasAttribute("aria-current"));
        sel.innerHTML = tabs().map(b => '<option value="' + b.dataset.tab + '"' + (b === cur ? " selected" : "") + ">" + dhEsc(label(b)) + "</option>").join("");
      }
      sel.addEventListener("change", () => { switchTab(sel.value); window.scrollTo({ top: 0 }); });

      // Sections of the open tab: its visible h2 and h3 headings, in page order.
      let slug = 0;
      function sections() {
        const view = document.querySelector('[id^="view-"]:not(.hidden)');
        if (!view) return [];
        return [...view.querySelectorAll("h2, h3")].filter(h => h.offsetParent !== null && label(h).length > 1 && !h.closest("[role=dialog], details:not([open])"))
          .map(h => { if (!h.id) h.id = "sec-" + (++slug); return { id: h.id, text: label(h) }; });
      }
      function fillIndex() {
        const list = sections();
        index.classList.toggle("hidden", list.length < 3);
        index.innerHTML = '<details id="mobilePageIndexBox" class="rounded-xl border border-cyan-500/40 bg-slate-900/80"><summary class="flex cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-sm font-semibold text-cyan-300">' +
          '<span>On this page</span><span class="text-xs font-normal text-slate-400">' + list.length + " sections ▾</span></summary>" +
          '<div class="border-t border-slate-800 px-1.5 py-1.5">' + list.map(s => '<button type="button" data-sec="' + s.id + '" class="block w-full rounded-lg px-2 py-2 text-left text-sm text-white hover:bg-slate-800">' + dhEsc(s.text) + "</button>").join("") + "</div></details>";
      }
      index.addEventListener("click", e => {
        const b = e.target.closest("[data-sec]");
        if (!b) return;
        const el = document.getElementById(b.dataset.sec);
        index.querySelector("details").open = false;
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      // Sections can appear after the tab has drawn, so the list is redone when it is opened.
      index.addEventListener("toggle", e => { if (e.target.open) { const n = sections().length; if (n !== index.querySelectorAll("[data-sec]").length) { fillIndex(); index.querySelector("details").open = true; } } }, true);

      // Follow tab changes (aria-current moves in switchTab) and new tab counts.
      let timer = null;
      new MutationObserver(() => { fillTabs(); clearTimeout(timer); timer = setTimeout(fillIndex, 300); })
        .observe(nav, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["aria-current"] });
      fillTabs(); setTimeout(fillIndex, 300);

      window.addEventListener("scroll", () => top.classList.toggle("hidden", window.scrollY < 600), { passive: true });
      // The floating button goes back up and opens "On this page", so another section is one tap away.
      top.addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: "smooth" });
        const box = index.querySelector("details");
        if (box && !index.classList.contains("hidden")) { fillIndex(); index.querySelector("details").open = true; }
      });
    })();
