    // =========================================================================
    // MONTHLY REMINDER (a note on the Overview, settings under the Monthly report on
    // the Savings Plan): from a chosen day of the month, asks you to put this month's
    // saving to work and log what you bought, until you log a buy or sell dated on or
    // after that day, or click Done. A month you skip is still asked about in the first
    // days of the next one. "Add to my calendar" downloads a repeating calendar event
    // (.ics), so your phone or computer reminds you even when the dashboard is closed.
    // The starting day is "monthlyReminder" in settings.js. Saved in this browser
    // (dashboard_month_reminder_v1) and in the full backup.
    // =========================================================================
    const STORAGE_MONTH_REMINDER_KEY = "dashboard_month_reminder_v1";
    const RM_DEFAULT_DAY = (() => {
      const v = (window.DASHBOARD_SETTINGS || {}).monthlyReminder;
      if (v === false || v === 0) return 0;
      const n = Math.round(Number(v));
      return n >= 1 && n <= 28 ? n : 25;
    })();
    let rmState = { day: null, done: [], snooze: "", since: "" };

    function rmClean(d) {
      const out = { day: null, done: [], snooze: "", since: "" };
      if (!d || typeof d !== "object") return out;
      const n = Math.round(Number(d.day));
      if (d.day !== null && d.day !== undefined && n >= 0 && n <= 28) out.day = n;
      out.done = (Array.isArray(d.done) ? d.done : []).filter(m => /^\d{4}-\d{2}$/.test(m)).slice(-24);
      if (/^\d{4}-\d{2}-\d{2}$/.test(d.snooze)) out.snooze = d.snooze;
      if (/^\d{4}-\d{2}-\d{2}$/.test(d.since)) out.since = d.since;
      return out;
    }
    try { rmState = rmClean(JSON.parse(localStorage.getItem(STORAGE_MONTH_REMINDER_KEY) || "null")); } catch (e) {}
    // since: the first day the reminder was seen in this browser, so a new copy does not ask about months before it.
    if (!rmState.since) { rmState.since = (d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"))(new Date()); try { localStorage.setItem(STORAGE_MONTH_REMINDER_KEY, JSON.stringify(rmState)); } catch (e) {} }
    function rmSave() {
      try { localStorage.setItem(STORAGE_MONTH_REMINDER_KEY, JSON.stringify(rmState)); } catch (e) { console.warn("Could not save the monthly reminder:", e); }
    }

    const rmDay = () => rmState.day === null ? RM_DEFAULT_DAY : rmState.day;
    const rmIso = t => t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0");
    const rmMonthName = (y, m) => new Date(y, m, 1).toLocaleString(typeof I18N_LANG === "string" && I18N_LANG === "sv" ? "sv-SE" : "en-US", { month: "long", year: "numeric" });

    // The month the reminder is about now: this one from the chosen day, otherwise last month.
    function rmPeriod(now) {
      const day = rmDay(), y = now.getFullYear(), m = now.getMonth();
      const back = now.getDate() < day;
      const py = back && m === 0 ? y - 1 : y, pm = back ? (m + 11) % 12 : m;
      return { key: py + "-" + String(pm + 1).padStart(2, "0"), from: rmIso(new Date(py, pm, day)), name: rmMonthName(py, pm), late: back };
    }

    function rmIsDue(now) {
      if (!rmDay() || !holdingsState.items.length) return null;
      const p = rmPeriod(now);
      if (p.from < rmState.since || rmState.done.includes(p.key) || (rmState.snooze && rmState.snooze > rmIso(now))) return null;
      const logged = (typeof tdState === "object" ? tdState.items : []).some(x => x.t !== "div" && x.d >= p.from);
      return logged ? null : p;
    }

    window.rmDone = () => {
      const p = rmPeriod(new Date());
      if (!rmState.done.includes(p.key)) rmState.done.push(p.key);
      rmState.snooze = "";
      rmSave(); rmRender();
      showToast("Nice work. See you next month.");
    };
    window.rmSnooze = days => {
      const t = new Date(); t.setDate(t.getDate() + days);
      rmState.snooze = rmIso(t);
      rmSave(); rmRender();
    };
    window.rmSetDay = v => {
      const n = Math.round(Number(v));
      if (!(n >= 0 && n <= 28)) return;
      rmState.day = n; rmState.snooze = "";
      rmSave(); rmRender();
    };
    window.rmGo = panel => {
      switchTab("holdings");
      if (typeof subtabOpen === "function") subtabOpen(panel);
      const el = document.getElementById(panel);
      if (el) setTimeout(() => el.scrollIntoView({ block: "start", behavior: "smooth" }), 50);
    };

    // A repeating monthly calendar event on the chosen day at 18:00, with an alert at the start.
    window.rmCalendar = () => {
      const day = rmDay() || 25, now = new Date();
      let first = new Date(now.getFullYear(), now.getMonth(), day);
      if (first < new Date(now.getFullYear(), now.getMonth(), now.getDate())) first = new Date(now.getFullYear(), now.getMonth() + 1, day);
      const ymd = rmIso(first).replace(/-/g, ""), stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
      const text = s => s.replace(/[\\;,]/g, c => "\\" + c);
      const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Investment dashboard//Monthly reminder//EN", "CALSCALE:GREGORIAN", "BEGIN:VEVENT",
        "UID:dashboard-monthly-saving@dashboard.local", "DTSTAMP:" + stamp, "DTSTART:" + ymd + "T180000", "DURATION:PT30M",
        "RRULE:FREQ=MONTHLY;BYMONTHDAY=" + day, "SUMMARY:" + text(tr("Monthly saving: update the dashboard")),
        "DESCRIPTION:" + text(tr("1. Open the dashboard and see the Monthly autopilot under My Portfolio. 2. Buy at your broker. 3. Press I bought these to log the trades.")),
        "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + text(tr("Monthly saving: update the dashboard")), "TRIGGER:PT0M", "END:VALARM", "END:VEVENT", "END:VCALENDAR"];
      const url = URL.createObjectURL(new Blob([lines.join("\r\n") + "\r\n"], { type: "text/calendar;charset=utf-8" })), a = document.createElement("a");
      a.href = url; a.download = "monthly_saving_reminder.ics"; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast("Calendar file downloaded. Open it to add the reminder to your calendar.");
    };

    const RM_BTN = "rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800";
    function rmRender() {
      const box = document.getElementById("rmBanner"), set = document.getElementById("rmSettings"), now = new Date(), due = rmIsDue(now);
      if (box) {
        box.classList.toggle("hidden", !due);
        box.innerHTML = !due ? "" :
          '<div class="flex flex-wrap items-start justify-between gap-3"><div>' +
          '<h2 class="text-base font-bold text-white">' + (due.late ? "Not logged yet: last month's saving" : "Time for this month's saving") + '</h2>' +
          '<p class="mt-0.5 text-sm font-semibold capitalize text-amber-200">' + due.name + '</p>' +
          '<ol class="mt-2 list-decimal space-y-0.5 pl-5 text-xs text-slate-300"><li>See what to buy with this month\'s money.</li><li>Buy it at your broker.</li><li>Log what you bought, so your holdings and return stay right.</li></ol>' +
          (typeof apReminderLine === "function" ? apReminderLine() : "") +
          '<p class="mt-2 text-xs text-slate-400">This note goes away by itself when you log a buy or sell, or when you click Done.</p></div>' +
          '<div class="flex flex-wrap gap-2"><button type="button" onclick="rmGo(\'apPanel\')" class="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-300">See this month\'s plan</button>' +
          '<button type="button" onclick="rmGo(\'tdPanel\')" class="' + RM_BTN + '">Log a trade</button>' +
          '<button type="button" onclick="rmDone()" class="' + RM_BTN + '">Done for this month</button>' +
          '<button type="button" onclick="rmSnooze(3)" class="' + RM_BTN + '">Remind me in 3 days</button></div></div>';
      }
      if (set) {
        const day = rmDay();
        set.innerHTML = '<div class="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-slate-300">' +
          '<span class="font-semibold text-white">Monthly reminder</span>' +
          '<label class="flex items-center gap-2">Remind me from day <select onchange="rmSetDay(this.value)" class="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-sm text-white">' +
          '<option value="0"' + (day ? "" : " selected") + '>Off</option>' +
          Array.from({ length: 28 }, (_, i) => '<option value="' + (i + 1) + '"' + (day === i + 1 ? " selected" : "") + '>' + (i + 1) + '</option>').join("") +
          '</select></label>' +
          '<button type="button" onclick="rmCalendar()" class="' + RM_BTN + '">Add to my calendar</button>' +
          '<span class="text-slate-400">The note shows on the Overview. The calendar file reminds you on your phone or computer too.</span></div>';
      }
    }
