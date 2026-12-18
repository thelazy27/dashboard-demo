    // =========================================================================
    // YOUR MONEY STEPS (Overview): the emergency fund, the savings goal and "When can I stop working?"
    // side by side, in a common order: 1. a cash buffer, 2. a savings goal, 3. financial independence.
    // Reads buffer.js (bfState), goal-tracker.js (gtState) and fire.js (fiState) and their sums, so it
    // loads after them. A part that is not set up shows a "Set up" button instead of numbers. Each part
    // links to its full section on the Savings Plan tab. Saves nothing.
    // Sentences built from numbers are written in both languages here (msL), because the language
    // switch only swaps exact texts.
    // =========================================================================
    const msL = (en, sv) => (typeof I18N_LANG !== "undefined" && I18N_LANG === "sv" ? sv : en);
    const msMonths = n => n + " " + (n === 1 ? msL("month", "månad") : msL("months", "månader"));

    // Opens a part on the Savings Plan tab: "buffer", "goal" or "fire".
    window.msOpen = (part, setUp) => {
      switchTab("savings");
      if (part === "goal") subtabOpen("gtPanel");
      if (part === "fire") subtabOpen("fiPanel");
      const target = { buffer: "bfPanel", goal: "gtPanel", fire: "fiPanel" }[part];
      setTimeout(() => {
        const el = document.getElementById(target);
        if (el) el.scrollIntoView({ block: "start", behavior: "smooth" });
        const input = setUp && document.querySelector({ buffer: '[data-bf="expenses"]', goal: '[data-gt="amount"]', fire: '[data-fi="spend"]' }[part]);
        if (input) input.focus({ preventScroll: true });
      }, 60);
    };

    // Each step: { set: is it set up, done: is it finished for now, tone, badge, big, lines, share }.
    function msBuffer(money) {
      const s = bfState;
      if (!(s.expenses > 0)) return { set: false };
      const covered = s.cash / s.expenses, target = s.expenses * s.months, missing = Math.max(0, target - s.cash);
      const tone = covered >= s.months ? "emerald" : covered >= 1 ? "amber" : "rose";
      const lines = [msL(money(s.cash) + " in cash against " + money(s.expenses) + " of costs a month.", money(s.cash) + " i kontanter mot " + money(s.expenses) + " i kostnader i månaden.")];
      if (missing > 0) {
        const fill = bfMonthsToFill(missing, s.toBuffer);
        lines.push(msL(money(missing) + " missing to reach " + money(target), "Det saknas " + money(missing) + " till " + money(target)) +
          (fill !== null ? msL(", full in about " + msMonths(fill) + ".", ", full om ungefär " + msMonths(fill) + ".") : "."));
      } else lines.push(msL("Full: the target is " + money(target) + ".", "Full: målet är " + money(target) + "."));
      return {
        set: true, done: covered >= s.months, tone, share: Math.min(1, covered / s.months),
        badge: tone === "emerald" ? msL("Buffer full", "Bufferten är full") : tone === "amber" ? msL("Below target", "Under målet") : msL("Too small", "För liten"),
        big: formatNum(covered, 1) + " / " + formatNum(s.months, 0) + " " + msL("months", "månader"),
        lines
      };
    }

    function msGoal(money) {
      let saved = false;
      try { saved = localStorage.getItem(STORAGE_GOAL_KEY) !== null; } catch (e) {}
      if (!saved || !(gtState.amount > 0)) return { set: false };
      const g = gtState, have = gtSaved(), months = gtMonthsLeft(), share = Math.min(1, have / g.amount);
      const reached = have >= g.amount, onTrack = reached || gtValue(gtRun("mid", have, spState.monthly, months)) >= g.amount;
      const reach = reached ? null : gtReachYear(have), name = g.name.trim() ? '"' + dhEsc(g.name.trim()) + '"' : msL("Your goal", "Ditt mål");
      return {
        set: true, done: onTrack, tone: onTrack ? "emerald" : "amber", share,
        badge: reached ? msL("Goal reached", "Målet nått") : onTrack ? msL("On track", "I fas") : msL("Not on track", "Inte i fas"),
        big: Math.round(share * 100) + "%",
        lines: [name + ": " + msL(money(have) + " of " + money(g.amount) + " by the end of " + g.year + ".", money(have) + " av " + money(g.amount) + " till slutet av " + g.year + "."),
          reached ? msL("You already have it.", "Du har redan nått det.")
            : reach === null ? msL("With " + money(spState.monthly) + " a month the middle case does not get there within 60 years.", "Med " + money(spState.monthly) + " i månaden når mellanfallet inte dit inom 60 år.")
            : msL("With " + money(spState.monthly) + " a month the middle case gets there around " + reach + ".", "Med " + money(spState.monthly) + " i månaden når mellanfallet dit runt " + reach + ".")]
      };
    }

    function msFire(money) {
      const spend = fiSpend();
      if (!(spend > 0)) return { set: false };
      const yearly = (spend - Math.min(spend, fiState.other)) * 12, num = fiNumber(yearly, fiState.rate), have = fiSaved().v;
      const fromBuffer = !(fiState.spend > 0) ? [msL("Uses the monthly costs from your emergency fund.", "Använder månadskostnaderna från din buffert.")] : [];
      if (num === null) return { set: true, done: false, tone: "amber", share: 0, badge: msL("Not in sight", "Inte i sikte"), big: "—",
        lines: [msL("The ISK tax takes almost all of a " + formatNum(fiState.rate, 1) + "% withdrawal. Open the section to change it.", "ISK-skatten tar nästan allt av ett uttag på " + formatNum(fiState.rate, 1) + " %. Öppna delen för att ändra.")] };
      const months = fiMonthsTo(num, have, Number(spState.monthly) || 0, "mid"), w = fiWhen(months), done = have >= num, share = num > 0 ? Math.min(1, have / num) : 1;
      return {
        set: true, done, tone: done ? "emerald" : months !== null ? "cyan" : "amber", share,
        badge: done ? msL("Number reached", "Beloppet nått") : months !== null ? msL("On the way", "På väg") : msL("Not in sight", "Inte i sikte"),
        big: done ? msL("Now", "Nu") : w.year === null ? msL("Over 60 years", "Över 60 år") : String(w.year),
        lines: [msL("Your number: " + money(num) + ", what you spend in a year ÷ " + formatNum(fiState.rate, 1) + "%.", "Ditt belopp: " + money(num) + ", ett års utgifter ÷ " + formatNum(fiState.rate, 1) + " %."),
          msL("You have " + Math.round(share * 100) + "% of it" + (done || w.year === null ? "." : ". The year is the middle case" + (w.age != null ? ", at about age " + w.age : "") + "."),
            "Du har " + Math.round(share * 100) + " % av det" + (done || w.year === null ? "." : ". Året är mellanfallet" + (w.age != null ? ", vid ungefär " + w.age + " års ålder" : "") + "."))].concat(fromBuffer)
      };
    }

    function msRender() {
      const box = document.getElementById("msBody");
      if (!box || typeof bfState === "undefined" || typeof gtState === "undefined" || typeof fiState === "undefined" || typeof spState === "undefined") return;
      const money = v => formatInt(Math.round(v)) + " " + HOME_CUR;
      const steps = [
        Object.assign({ key: "buffer", title: msL("1. Emergency fund", "1. Buffert"),
          what: msL("Cash for surprises, so you never have to sell investments at a bad time. Months covered = cash ÷ monthly costs.", "Pengar för oväntade utgifter, så att du aldrig måste sälja investeringar vid fel tillfälle. Månader som täcks = kontanter ÷ månadskostnader."),
          setUp: msL("Type your monthly costs and your cash to see how many months it lasts.", "Skriv dina månadskostnader och dina kontanter för att se hur många månader de räcker."),
          open: msL("Open emergency fund", "Öppna bufferten") }, msBuffer(money)),
        Object.assign({ key: "goal", title: msL("2. Savings goal", "2. Sparmål"),
          what: msL("An amount by a year, such as 1 000 000 by 2035. The share is what you have saved of it; on track means the plan's monthly saving gets there with normal returns.", "Ett belopp till ett visst år, till exempel 1 000 000 till 2035. Andelen är hur mycket du har sparat av det; i fas betyder att planens månadssparande når dit med normal avkastning."),
          setUp: msL("Set an amount and a year to see if your monthly saving gets you there.", "Ange ett belopp och ett år för att se om ditt månadssparande räcker."),
          open: msL("Open goal tracker", "Öppna målföljaren") }, msGoal(money)),
        Object.assign({ key: "fire", title: msL("3. When can I stop working?", "3. När kan jag sluta jobba?"),
          what: msL("Your number is what you need saved to live on your savings: a year's spending ÷ the withdrawal rate (25 times at 4%). The year comes from your savings plan.", "Ditt belopp är vad du behöver ha sparat för att leva på sparandet: ett års utgifter ÷ uttagstakten (25 gånger vid 4 %). Året kommer från din sparplan."),
          setUp: msL("Type what you spend in a month to see your number and the year you could get there.", "Skriv vad du gör av med i månaden för att se ditt belopp och året du kan nå dit."),
          open: msL("Open FIRE calculator", "Öppna FIRE-kalkylen") }, msFire(money))
      ];
      // The next step is the first one that is not set up or not done yet, in the suggested order.
      const next = steps.find(s => !s.set || !s.done);
      const nextText = !next ? msL("All three steps look good. Keep saving and check in now and then.", "Alla tre stegen ser bra ut. Fortsätt spara och titta till dem då och då.")
        : next.key === "buffer" ? (next.set ? msL("Your next step: fill your emergency fund before you invest more.", "Ditt nästa steg: fyll på bufferten innan du investerar mer.") : msL("Your next step: set up an emergency fund.", "Ditt nästa steg: lägg upp en buffert."))
        : next.key === "goal" ? (next.set ? msL("Your next step: get your savings goal on track.", "Ditt nästa steg: få ditt sparmål i fas.") : msL("Your next step: set a savings goal.", "Ditt nästa steg: sätt ett sparmål."))
        : (next.set ? msL("Your next step: keep going toward the day you could stop working.", "Ditt nästa steg: fortsätt mot dagen då du kan sluta jobba.") : msL("Your next step: work out when you could stop working.", "Ditt nästa steg: räkna ut när du kan sluta jobba."));
      const btn = "rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-slate-800";
      const card = s => {
        const isNext = s === next;
        let body;
        if (!s.set) body = '<p class="mt-2 text-xs text-slate-400">' + s.setUp + '</p><button type="button" onclick="msOpen(\'' + s.key + '\', true)" class="mt-3 self-start rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400">' + msL("Set up", "Lägg upp") + '</button>';
        else body = '<div class="mt-2 flex flex-wrap items-baseline justify-between gap-2"><span class="font-mono text-2xl font-bold text-' + s.tone + '-300">' + s.big + '</span>' +
            '<span class="rounded-lg px-2 py-0.5 text-xs font-semibold bg-' + s.tone + '-500/15 text-' + s.tone + '-300">' + s.badge + '</span></div>' +
          '<div class="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800" role="img" aria-label="' + Math.round(s.share * 100) + '%"><div class="h-full rounded-full bg-' + s.tone + '-500" style="width:' + (s.share * 100).toFixed(1) + '%"></div></div>' +
          s.lines.map(t => '<p class="mt-1.5 text-xs text-slate-300">' + t + '</p>').join("") +
          '<p class="mt-2 text-xs text-slate-400">' + s.what + '</p>' +
          '<button type="button" onclick="msOpen(\'' + s.key + '\')" class="mt-3 self-start ' + btn + '">' + s.open + '</button>';
        return '<div class="flex min-w-0 flex-col rounded-2xl border ' + (isNext ? "border-cyan-500/60 bg-cyan-500/5" : "border-slate-800 bg-slate-900/75") + ' p-4">' +
          '<div class="flex flex-wrap items-center justify-between gap-2"><h4 class="text-sm font-bold text-white">' + s.title + '</h4>' +
          (isNext ? '<span class="rounded-lg bg-cyan-500/15 px-2 py-0.5 text-xs font-semibold text-cyan-300">' + msL("Next step", "Nästa steg") + '</span>' : "") + '</div>' + body + '</div>';
      };
      box.innerHTML = '<p class="text-sm font-semibold text-white">' + nextText + '</p>' +
        '<div class="mt-3 grid gap-4 md:grid-cols-3">' + steps.map(card).join("") + '</div>';
    }
