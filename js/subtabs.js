    // =========================================================================
    // SUB-TABS: a group of panels inside one tab where only one panel shows at a time, picked with a
    // row of small buttons (My Portfolio's Accounts & tax, Check-up, New money and Dividends).
    // Markup: <div class="subtabs" role="tablist"> with <button role="tab" data-subtab="panelId">;
    // the other panels get .subtab-off. A panel that its own code hides with "hidden" (the K4 report
    // when it does not apply) also hides its button. Saves nothing.
    // =========================================================================
    function subtabInit(list) {
      const btns = [...list.querySelectorAll("[data-subtab]")];
      const panel = b => document.getElementById(b.dataset.subtab);
      const usable = b => panel(b) && !panel(b).classList.contains("hidden");
      const show = (b, focus) => {
        btns.forEach(x => {
          const on = x === b;
          x.setAttribute("aria-selected", on ? "true" : "false");
          x.tabIndex = on ? 0 : -1;
          panel(x)?.classList.toggle("subtab-off", !on);
        });
        if (focus) b.focus();
      };
      const sync = () => {
        btns.forEach(b => { b.hidden = !usable(b); });
        const cur = btns.find(b => b.getAttribute("aria-selected") === "true");
        if (!cur || !usable(cur)) { const first = btns.find(usable); if (first) show(first); }
      };
      btns.forEach(b => {
        const p = panel(b);
        if (!p) return;
        b.id = b.id || "subtab-" + p.id;
        b.setAttribute("aria-controls", p.id);
        p.setAttribute("role", "tabpanel");
        p.setAttribute("aria-labelledby", b.id);
        new MutationObserver(sync).observe(p, { attributes: true, attributeFilter: ["class"] });
        b.addEventListener("click", () => show(b));
      });
      // Left and right arrows move between the buttons, as in any tab row
      list.addEventListener("keydown", e => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        const vis = btns.filter(b => !b.hidden), i = vis.indexOf(document.activeElement);
        if (i < 0) return;
        e.preventDefault();
        show(vis[(i + (e.key === "ArrowRight" ? 1 : vis.length - 1)) % vis.length], true);
      });
      show(btns.find(usable) || btns[0]);
      sync();
    }
    // Opens the panel with this id in its group, for links that point to one part
    window.subtabOpen = id => { document.querySelector('[data-subtab="' + id + '"]')?.click(); };
    document.querySelectorAll(".subtabs[role=tablist]").forEach(subtabInit);
