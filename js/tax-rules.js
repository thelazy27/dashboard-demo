    // =========================================================================
    // TAX RULES PER COUNTRY: the account types a saver in each country can pick, and how each one
    // is taxed. state.js picks the country ("taxCountry" in settings.js, or the setup wizard's answer)
    // and turns its rules into TAX_RULES (for Sweden "accountTax" in settings.js wins for single numbers, for the
    // others "taxRules": { "NO": { ... } }).
    // Sweden keeps its own code (ISK and KF in savings.js and account-compare.js, unchanged); Norway,
    // Denmark and Finland go through the general model below (TAX_ACCOUNT), used by the Savings Plan,
    // the account calculator and Accounts on My Portfolio.
    // Amounts in the rules are in the country's own currency (TAX_COUNTRIES[x].currency) and are
    // turned into the home currency when used. Rough estimates for planning, not tax advice.
    // Loaded before state.js; uses nothing at load time.
    // =========================================================================
    const TAX_COUNTRIES = {
      // Sweden: skatteverket.se/investeringssparkonto, /kapitalforsakring and /aktier (the code is in savings.js
      // and account-compare.js; these are only the names and texts for the setup wizard and Accounts).
      SE: {
        name: "Sweden", currency: "SEK", compareTitle: "ISK, KF or depå?",
        rules: { year: 2027, standardRate: 1.164, taxFree: 300000, gainsTax: 30, fundStandardIncome: 0.4 },
        accounts: [
          { key: "isk", label: "ISK (investeringssparkonto)", short: "ISK", about: "No tax on gains or dividends. Instead a small yearly tax on the value (about 1.2% of it in 2027, the first 300 000 kr are tax free)." },
          { key: "kf", label: "KF (kapitalförsäkring)", short: "KF", about: "Taxed like an ISK, but owned through an insurance company. Common for saving for children or for foreign shares." },
          { key: "depa", label: "Depå (aktie- och fondkonto)", short: "Depå", regular: true, about: "Ordinary account: 30% tax on gains when you sell and on dividends. Losses can be set against gains." }
        ]
      },
      // Norway. Sources, checked December 2026:
      // - skatteetaten.no/aksjesparekonto: listed shares and equity funds (over 80% shares) from the EEA; no tax inside
      //   the account; you can take out what you put in tax free, more than that is taxed after the shielding deduction;
      //   dividends are taxed only when taken out (since 2019); losses count only when the account is closed.
      // - skatteetaten.no/satser/faktor-for-oppjustering-av-gevinsttap-eller-utbytte-pa-aksjer: gains and dividends
      //   are multiplied by 1.72, so with the 22% tax on ordinary income they pay 37.84% (2026; the 2027 budget keeps 1.72).
      // - skatteetaten.no/satser/skjermingsrente-for-aksjer-og-enkeltpersonforetak: shielding rate 3.6% for 2025
      //   (the newest published; the rate for a year is set in January after it).
      // - Wealth tax (formuesskatt) 2027, Prop. 1 LS (2026–2027): 1.0% of net wealth above 1 990 000 kr per person
      //   (1.1% above 21.5 million), shares and equity funds valued at 80%. It does not depend on the account.
      NO: {
        name: "Norway", currency: "NOK", compareTitle: "Aksjesparekonto or regular account?",
        rules: { year: 2027, gainsTax: 37.84, shield: 3.6, wealthRate: 1.0, wealthFree: 1990000, wealthShare: 80 },
        accounts: [
          { key: "ask", label: "Aksjesparekonto (ASK)", short: "ASK", kind: "deferred", rate: "gainsTax", shield: true, stocksAndFundsOnly: true,
            about: "Buy and sell shares and equity funds inside it without tax, and dividends are not taxed while they stay in. You can take out what you put in tax free; only the gain is taxed, at 37.84%, when you take it out, after a yearly shielding deduction. ETFs and bond funds are not allowed." },
          { key: "regular", label: "Regular account (VPS or fund account)", short: "Regular account", kind: "regular", rate: "gainsTax", shield: true, regular: true,
            about: "37.84% tax on gains when you sell and on dividends the year they are paid, after the shielding deduction. Every sale is a taxable event, also when you switch from one fund to another." }
        ],
        about: "Wealth tax (formuesskatt) comes on top whatever the account: 1.0% a year of your net wealth above 1 990 000 kr, with shares and equity funds counted at 80% of their value."
      },
      // Denmark. Sources, checked December 2026:
      // - skat.dk/borger/aktier-og-andre-vaerdipapirer/aktiesparekonto: 17% on each year's return (value at the end,
      //   dividends included, minus value at the start and net deposits); a negative year is carried forward as negative
      //   tax and lost if the account is closed; net deposits at most 174 200 kr in 2026 and 179 300 kr in 2027;
      //   listed shares and equity funds (at least 50% shares) only.
      // - Share income (aktieindkomst) outside the account: 27% up to 79 400 kr in 2026 (89 600 kr in 2027 under the
      //   current rules, skat.dk via aktietip.dk/progressionsgraense-aktieindkomst-2027) and 42% above, per person.
      //   Shares are taxed when sold; most ETFs and accumulating funds are taxed every year on their change in value
      //   (lagerbeskatning, skat.dk "Investeringsbeviser").
      DK: {
        name: "Denmark", currency: "DKK", compareTitle: "Aktiesparekonto or regular account?",
        rules: { year: 2027, askTax: 17, askCap: 179300, gainsTax: 27, upperTax: 42, upperFrom: 89600 },
        accounts: [
          { key: "ask", label: "Aktiesparekonto (ASK)", short: "Aktiesparekonto", kind: "yearly", rate: "askTax", cap: "askCap", stocksAndFundsOnly: true,
            about: "17% tax every year on the year's gain, also if you sell nothing. A bad year gives negative tax that is set against later years. You can put in at most 179 300 kr (2027) in total." },
          { key: "regular", label: "Regular account (frie midler)", short: "Regular account", kind: "regular", rate: "gainsTax", progressive: true, fundsYearly: true, regular: true,
            about: "27% tax on share income up to 89 600 kr a year (2027) and 42% above. Shares are taxed when you sell and dividends when paid; most ETFs and accumulating funds are taxed every year on their gain instead." }
        ]
      },
      // Finland. Sources, checked December 2026:
      // - vero.fi/en/individuals/property/investments/equity-savings-account: deposits at most 100 000 euros; only shares;
      //   no tax inside the account; each withdrawal is part gain and part own money, and the gain part is capital income;
      //   a loss counts only when the account is closed.
      // - vero.fi/en/individuals/property/investments/pay-tax-on-investments: capital income tax 30% up to 30 000 euros
      //   a year and 34% above; dividends from listed companies are withheld at 25.5% (85% of the dividend is taxable,
      //   30% of 85%), fund profit shares at 30%.
      // - vero.fi/en/individuals/property/investments/selling-shares: instead of what you paid you may deduct a deemed
      //   acquisition cost of 20% of the sale price, or 40% for shares held at least 10 years.
      FI: {
        name: "Finland", currency: "EUR", compareTitle: "Osakesäästötili or regular account?",
        rules: { year: 2027, gainsTax: 30, upperTax: 34, upperFrom: 30000, ostCap: 100000, divTaxable: 85 },
        accounts: [
          { key: "ost", label: "Osakesäästötili (equity savings account)", short: "Osakesäästötili", kind: "deferred", rate: "gainsTax", progressive: true, cap: "ostCap", stocksOnly: true,
            about: "Buy and sell shares inside it without tax, and dividends are not taxed while they stay in. Each withdrawal is partly gain, and that part is taxed at 30% (34% above 30 000 euros a year). At most 100 000 euros can be put in, and only shares can be held, not funds or ETFs." },
          { key: "regular", label: "Regular account (arvo-osuustili)", short: "Regular account", kind: "regular", rate: "gainsTax", progressive: true, deemedCost: true, divPart: true, regular: true,
            about: "30% tax on gains when you sell (34% above 30 000 euros a year), with at least 20% of the sale price, or 40% after ten years, deducted as cost. Dividends from listed companies are taxed every year, 85% of them at 30%." }
        ]
      }
    };

    // The account definition for a type key in a country, or null.
    const taxAccountDef = (country, key) => ((TAX_COUNTRIES[country] || {}).accounts || []).find(a => a.key === key) || null;
    // The first account that is not a regular one (ISK, ASK, osakesäästötili...).
    const taxSpecialAccount = country => ((TAX_COUNTRIES[country] || {}).accounts || []).find(a => !a.regular) || null;
    const taxRegularAccount = country => ((TAX_COUNTRIES[country] || {}).accounts || []).find(a => a.regular) || null;

    // Tax on one year's income with an optional higher rate above a yearly limit (Denmark, Finland).
    // limit is already in the home currency.
    function taxProgressive(amount, rate, upper, limit) {
      if (!(amount > 0)) return 0;
      if (!(upper > 0) || !(limit > 0)) return amount * rate / 100;
      return Math.min(amount, limit) * rate / 100 + Math.max(0, amount - limit) * upper / 100;
    }

    // One account in a country with the general model, followed month by month. opts:
    //   rules  the country's rules (TAX_RULES), hold "funds" or "stocks", toHome (country currency to home currency).
    // Use: deposit(amount) at the start of a month, month(growth, dividend, fee) as fractions of the value,
    // yearEnd() after the 12th month (returns the tax paid that year), value(), exitTax(yearsHeld) = tax if all were
    // sold or taken out now. A deposit above the account's limit (Denmark's aktiesparekonto, Finland's
    // osakesäästötili) goes to a regular account in the same country instead, followed alongside (overflowPaid).
    function TAX_ACCOUNT(country, key, opts) {
      const C = TAX_COUNTRIES[country], def = taxAccountDef(country, key);
      if (!C || !def) return null;
      const R = opts.rules || C.rules, hold = opts.hold === "stocks" ? "stocks" : "funds";
      const toHome = opts.toHome || (v => v);
      const capLeft = { v: def.cap ? toHome(Number(R[def.cap]) || 0) : Infinity };
      const regDef = taxRegularAccount(country);
      const pot = d => ({ def: d, v: 0, cost: 0, shield: 0, startV: 0, startCost: 0, yDep: 0, yDiv: 0, carry: 0, taxed: 0 });
      const main = pot(def), extra = regDef && def.cap ? pot(regDef) : null;
      let overflowPaid = 0;
      const rate = d => Number(R[d.rate]) || 0;
      const upper = d => d.progressive ? Number(R.upperTax) || 0 : 0;
      const limit = d => d.progressive ? toHome(Number(R.upperFrom) || 0) : 0;
      const lagered = p => p.def.kind === "yearly" || (p.def.fundsYearly && hold === "funds");

      function deposit(a) {
        if (!(a > 0)) return;
        const inMain = extra ? Math.min(a, capLeft.v) : a;
        capLeft.v -= inMain;
        main.v += inMain; main.cost += inMain; main.yDep += inMain;
        if (extra && a > inMain) { const o = a - inMain; extra.v += o; extra.cost += o; extra.yDep += o; overflowPaid += o; }
      }
      function monthPot(p, g, div, fee) {
        if (!(p.v > 0)) return 0;
        p.v *= 1 + g;
        const d = p.v * div;
        p.v += d; p.yDiv += d;
        if (p.def.kind === "regular" && !lagered(p)) p.cost += d; // dividends reinvested: new units bought at today's price
        const f = p.v * fee; p.v -= f;
        return f;
      }
      function month(g, div, fee) { return monthPot(main, g, div, fee) + (extra ? monthPot(extra, g, div, fee) : 0); }

      // Year end for one pot: tax paid from the money in it.
      function yearEndPot(p) {
        let tax = 0;
        const shieldRate = p.def.shield ? (Number(R.shield) || 0) / 100 : 0;
        if (lagered(p)) {
          // Taxed on the year's change in value: end value minus start value and money put in (dividends are in it).
          const gain = p.v - p.startV - p.yDep;
          if (p.def.kind === "yearly") {
            let t = gain * rate(p.def) / 100; // flat rate; negative tax carried forward
            if (t < 0) { p.carry += -t; t = 0; } else { const use = Math.min(p.carry, t); t -= use; p.carry -= use; }
            tax = t;
          } else {
            let base = gain - p.carry; // a loss is set against later years' share income
            if (base < 0) { p.carry = -base; base = 0; } else p.carry = 0;
            tax = taxProgressive(base, rate(p.def), upper(p.def), limit(p.def));
          }
          p.v -= tax; p.cost = p.v;
        } else if (p.def.kind === "regular" && p.yDiv > 0) {
          // Dividends taxed the year they are paid; Norway's shielding deduction is used on them first.
          let base = p.yDiv;
          if (p.def.divPart) base *= hold === "stocks" ? (Number(R.divTaxable) || 100) / 100 : 1;
          if (shieldRate) { const use = Math.min(p.shield, base); base -= use; p.shield -= use; }
          tax = taxProgressive(base, rate(p.def), upper(p.def), limit(p.def));
          p.v -= tax; p.cost -= tax;
        }
        // Norway: this year's shielding deduction, on the lowest cost during the year (the cost at the start, as deposits
        // only add to it) plus unused shielding carried from earlier years. Unused shielding is kept for later.
        if (shieldRate) p.shield += (p.startCost + p.shield) * shieldRate;
        p.taxed += tax;
        p.startV = p.v; p.startCost = p.cost; p.yDep = 0; p.yDiv = 0;
        return tax;
      }
      function yearEnd() { return yearEndPot(main) + (extra ? yearEndPot(extra) : 0); }

      // The taxable gain if everything in a pot were sold or taken out now.
      function exitBase(p, years) {
        if (!(p.v > 0) || p.def.kind === "yearly" || lagered(p)) return 0;
        let gain = p.v - p.cost;
        if (p.def.deemedCost) gain = Math.min(gain, p.v * (years >= 10 ? 0.6 : 0.8)); // Finland: deemed acquisition cost
        if (p.def.shield) gain -= p.shield;
        return Math.max(0, gain);
      }
      // Both pots sold in the same year: with a higher rate above a yearly limit, the limit is counted once.
      function exitTax(years) {
        const a = exitBase(main, years), b = extra ? exitBase(extra, years) : 0;
        if (extra && main.def.progressive && extra.def.progressive && main.def.rate === extra.def.rate)
          return taxProgressive(a + b, rate(main.def), upper(main.def), limit(main.def));
        return taxProgressive(a, rate(main.def), upper(main.def), limit(main.def)) + (extra ? taxProgressive(b, rate(extra.def), upper(extra.def), limit(extra.def)) : 0);
      }
      // Money taken out to pay a bill (Norway's wealth tax), from every pot in step, with its share of the cost.
      function pay(a) {
        const total = main.v + (extra ? extra.v : 0);
        if (!(a > 0) || !(total > 0)) return;
        const k = Math.max(0, 1 - a / total);
        [main, extra].forEach(p => { if (p) { p.v *= k; p.cost *= k; p.startV *= k; p.startCost *= k; } });
      }
      return {
        def, deposit, month, yearEnd, pay,
        value: () => main.v + (extra ? extra.v : 0),
        exitTax,
        get overflowPaid() { return overflowPaid; },
        get carry() { return main.carry; }
      };
    }

    // Norway's wealth tax on investments worth v (home currency) for a year, or 0. Counts only this money,
    // so other wealth (home, cash, debt) is left out.
    function taxWealth(v, R, toHome) {
      if (!(R && R.wealthRate > 0)) return 0;
      return Math.max(0, v * (Number(R.wealthShare) || 100) / 100 - toHome(Number(R.wealthFree) || 0)) * R.wealthRate / 100;
    }
