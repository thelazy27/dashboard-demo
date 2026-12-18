    // =========================================================================
    // LANGUAGE SWITCH: English (the language the code is written in) or Swedish.
    // In Swedish, every text on the page that has an exact match in LANG_SV (js/lang-sv.js) is swapped,
    // also texts drawn later by the tabs (a MutationObserver watches the page). Texts without a match,
    // such as most sentences built from your numbers, stay in English for now.
    // The starting language is "language" in settings.js; the header button saves your choice in
    // this browser (dashboard_language_v1), which wins. Switching reloads the page.
    // =========================================================================
    const STORAGE_LANGUAGE_KEY = "dashboard_language_v1";
    const I18N_ATTRS = ["placeholder", "title", "aria-label", "data-helptitle", "data-helptext"];

    function i18nClean(v) { return v === "sv" || v === "en" ? v : null; }
    const I18N_LANG = (() => {
      let saved = null;
      try { saved = i18nClean(JSON.parse(localStorage.getItem(STORAGE_LANGUAGE_KEY) || "null")); } catch (e) {}
      return saved || i18nClean(String((window.DASHBOARD_SETTINGS || {}).language || "").toLowerCase()) || "en";
    })();

    // Exact lookup with spaces trimmed; the spaces around the text are kept.
    const I18N_MAP = I18N_LANG === "sv" && typeof LANG_SV === "object" ? new Map(Object.entries(LANG_SV).map(([k, v]) => [k.replace(/\s+/g, " ").trim(), v])) : null;
    function i18nText(s) {
      if (!I18N_MAP || !s) return null;
      const key = s.replace(/\s+/g, " ").trim();
      if (!key || !/[A-Za-z]/.test(key)) return null;
      const t = I18N_MAP.get(key);
      if (t === undefined || t === key) return null;
      const lead = s.match(/^\s*/)[0], trail = s.match(/\s*$/)[0];
      return lead + t + trail;
    }
    // A text in the chosen language, for code that builds its own messages.
    window.tr = s => (I18N_MAP && I18N_MAP.get(String(s).trim())) || s;

    function i18nNode(n) {
      if (n.nodeType === 3) {
        const p = n.parentNode;
        if (p && (p.nodeName === "SCRIPT" || p.nodeName === "STYLE" || p.nodeName === "TEXTAREA" || p.nodeName === "CODE" || p.nodeName === "PRE")) return;
        const t = i18nText(n.nodeValue);
        if (t !== null) n.nodeValue = t;
        return;
      }
      if (n.nodeType !== 1 || n.hasAttribute("data-no-translate")) return;
      I18N_ATTRS.forEach(a => { const v = n.getAttribute(a); if (v) { const t = i18nText(v); if (t !== null) n.setAttribute(a, t); } });
      if (n.nodeName === "SCRIPT" || n.nodeName === "STYLE" || n.nodeName === "TEXTAREA" || n.nodeName === "CODE" || n.nodeName === "PRE") return;
      for (let c = n.firstChild; c; c = c.nextSibling) i18nNode(c);
    }

    function i18nStart() {
      if (!I18N_MAP) return;
      document.documentElement.lang = "sv";
      i18nNode(document.body);
      new MutationObserver(list => list.forEach(m => {
        if (m.type === "characterData") i18nNode(m.target);
        else if (m.type === "attributes") i18nNode(m.target.nodeType === 1 ? m.target : m.target.parentNode);
        else m.addedNodes.forEach(i18nNode);
      })).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: I18N_ATTRS });
    }

    window.i18nSwitch = () => {
      try { localStorage.setItem(STORAGE_LANGUAGE_KEY, JSON.stringify(I18N_LANG === "sv" ? "en" : "sv")); } catch (e) {}
      window.location.reload();
    };

    (function i18nButton() {
      const b = document.getElementById("languageBtn");
      if (b) {
        b.textContent = I18N_LANG === "sv" ? "English" : "Svenska";
        b.setAttribute("data-no-translate", "");
        b.title = I18N_LANG === "sv" ? "Switch the dashboard to English" : "Byt översiktens språk till svenska";
      }
    })();
    i18nStart();
