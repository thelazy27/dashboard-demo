#!/usr/bin/env python3
"""
dashboard_insights.py  -  tracking, alerts, discovery and weekly digest
------------------------------------------------------------------------
Runs AFTER permanent_dashboard_auto_updater.py. It never edits your HTML file.
It reads your securities from data.json (else the HTML) and your holdings from
portfolio.json (else the HTML). Create portfolio.json with "Save holdings for digest"
in the dashboard's Current Portfolio tab. It then and writes to an `insights/` folder:

    history.csv        one row per day: value, income, fees, yield, top weight
    state.json         yesterday's prices/dividends, used to spot changes
    candidates.json    screener results (new ideas that fit your rules)
    digest_<date>.md   alerts + movers + candidates, also saved as latest_digest.md

Usage:
    python dashboard_insights.py                  # analyse the current HTML
    python dashboard_insights.py --update         # run the updater first
    python dashboard_insights.py --html my.html --notify   # push alerts via ntfy.sh
                                                    (set env NTFY_TOPIC=your-secret-topic)
    Anyone who knows an ntfy.sh topic name can read it, and the alerts name your holdings:
    use a long random topic, for example  py -c "import secrets; print(secrets.token_urlsafe(18))"

Optional portfolio.json (overrides the holdings inside the HTML):
    {"holdings": [{"uid": 116, "name": "Investor A", "qty": 25}]}
Add "usdSek" / "eurSek" only to use your own exchange rates instead of the latest ones.

No third-party packages are needed.
"""
import argparse
import csv
import datetime as dt
import json
import os
import re
import subprocess
import sys
import urllib.request
from pathlib import Path

# ----------------------------- rules you can edit -----------------------------
RULES = {
    "day_move_pct": 5.0,        # alert if a holding moves this much in one day
    "value_move_pct": 3.0,      # alert if total value moves this much since last run
    "max_weight_pct": 25.0,     # alert if one holding is larger than this
    "high_yield_pct": 8.0,      # alert if a holding yields more than this
    "div_cut_pct": 10.0,        # alert if a dividend per share falls this much
    "top_n": 5,                 # candidates per list
}
DIVIDEND_SCREEN = {"yield_min": 3.0, "yield_max": 7.0, "pe_max": 22, "roe_min": 10, "debt_max": 3.0}
GROWTH_SCREEN = {"pe_max": 35, "roe_min": 15}
CORE_FEE_MAX = 0.35
EXCLUDE_CATEGORY = re.compile(r"option|small|emerging|short|lever|technology|defense|strategy|sector", re.I)


# ------------------------------- HTML parsing --------------------------------
def parse_js_array(literal):
    splitter = re.compile(r'("(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\')')
    parts = splitter.split(literal)
    for i in range(0, len(parts), 2):
        c = parts[i]
        c = re.sub(r'([{,]\s*)([A-Za-z_$][A-Za-z0-9_$]*)\s*:', r'\1"\2":', c)
        c = re.sub(r'\b(undefined|NaN)\b', "null", c)
        c = re.sub(r",\s*([}\]])", r"\1", c)
        parts[i] = c
    return json.loads("".join(parts))


def get_array(html, name):
    m = re.search(rf"(?:var|const|let)\s+{name}\s*=\s*(\[[\s\S]*?\])\s*;", html)
    if not m:
        raise SystemExit(f"Could not find {name} in the HTML file.")
    return parse_js_array(m.group(1))


def get_holdings(html, portfolio_json, assets, live):
    """Returns (items, usd, eur, source, names of holdings that are not in the data)."""
    live_usd, live_eur = live.get("USDSEK"), live.get("EURSEK")
    if portfolio_json.exists():
        p = json.loads(portfolio_json.read_text(encoding="utf-8-sig"))
        by_name, items, missing = {a["name"]: uid for uid, (_, a) in assets.items()}, [], []
        for h in p["holdings"]:
            # The name decides: ids of securities added in the browser can clash with the updater's
            uid = by_name.get(h["name"]) if h.get("name") else int(h["uid"])
            if uid in assets:
                items.append((uid, float(h["qty"])))
            else:
                missing.append(h.get("name") or f"id {h['uid']}")
        return (items, float(p.get("usdSek") or live_usd or 10.5), float(p.get("eurSek") or live_eur or 11.4),
                f"portfolio.json, saved {p.get('savedAt', 'at an unknown time')}", missing)
    m = re.search(r"var\s+SAVED_HOLDINGS_SNAPSHOT\s*=\s*(\{.*?\})\s*;", html)
    if m:  # an exported dashboard carries the holdings it was exported with
        p = json.loads(m.group(1))
        items, own = [(int(h["uid"]), float(h["qty"])) for h in p["items"]], p.get("fxManual") or {}
        usd = p.get("usdSek") if own.get("usdSek") else live_usd or p.get("usdSek")
        eur = p.get("eurSek") if own.get("eurSek") else live_eur or p.get("eurSek")
        return items, float(usd or 10.5), float(eur or 11.4), "the exported dashboard", [f"id {u}" for u, _ in items if u not in assets]
    m = re.search(r"let\s+holdingsState\s*=\s*\{(.*?)\};", html, re.S)
    if not m:
        raise SystemExit("Could not find holdingsState in the HTML file.")
    block = m.group(1)
    items = [(int(u), float(q)) for u, q in re.findall(r"uid:\s*(\d+)\s*,\s*qty:\s*([\d.]+)", block)]
    fx = {k: float(v) for k, v in re.findall(r"(usdSek|eurSek):\s*([\d.]+)", block)}
    return (items, live_usd or fx.get("usdSek", 10.5), live_eur or fx.get("eurSek", 11.4),
            'the list built into the HTML. If you changed holdings in the dashboard, use "Save holdings for digest" there',
            [f"id {u}" for u, _ in items if u not in assets])


# ------------------------------ valuation helpers ----------------------------
def num(v, default=None):
    try:
        f = float(v)
        return f if f == f else default
    except (TypeError, ValueError):
        return default


def currency(a, kind):
    if kind == "Fund":
        return "SEK"
    return a.get("currency") or ("USD" if a.get("country") == "US" else "EUR" if a.get("country") in ("DE", "FI") else "SEK")


def read_home_currency(folder):
    """homeCurrency from settings.js: SEK, USD, EUR, NOK or DKK (SEK if the file or value is missing)."""
    try:
        text = (folder / "settings.js").read_text(encoding="utf-8")
        m = re.search(r'"homeCurrency"\s*:\s*"([A-Za-z]{3})"', text)
        cur = m.group(1).upper() if m else "SEK"
    except OSError:
        cur = "SEK"
    return cur if cur in ("SEK", "USD", "EUR", "NOK", "DKK") else "SEK"


HOME = "SEK"  # set in main() from settings.js
LIVE_FX = {}  # SEK per unit of other currencies, e.g. {"NOK": 0.95}, set in main() from the data file
FX_FALLBACK_SEK = {"GBP": 13.5, "CHF": 12.0, "DKK": 1.5, "NOK": 0.95}


def build_positions(assets, items, usd, eur):
    out = []
    for uid, qty in items:
        if uid not in assets:
            continue
        kind, a = assets[uid]
        price = num(a.get("nav") if kind == "Fund" else a.get("price"))
        sek_per = {**FX_FALLBACK_SEK, **LIVE_FX, "USD": usd, "EUR": eur}
        fx = sek_per.get(currency(a, kind).upper(), 1.0) / sek_per.get(HOME, 1.0)  # to the home currency
        value = (price or 0) * qty * fx
        yld = num(a.get("divYield"), 0)
        if kind == "Stock" and num(a.get("divAmount"), 0) > 0:
            div = num(a["divAmount"]) * qty * fx
        elif kind in ("Stock", "ETF") and yld > 0:
            div = value * yld / 100
        else:
            div = 0
        fee = value * (num(a.get("fee"), 0) / 100) if kind in ("Fund", "ETF") else 0
        out.append({"uid": uid, "name": a["name"], "kind": kind, "value": value, "div": div, "fee": fee,
                    "d1": num(a.get("d1")), "pe": num(a.get("pe")), "yield": yld,
                    "sector": a.get("sector") or a.get("category") or "Other", "price": price})
    total = sum(p["value"] for p in out)
    for p in out:
        p["weight"] = p["value"] / total * 100 if total else 0
    return out


# ---------------------------------- alerts -----------------------------------
def make_alerts(pos, assets, prev_state, prev_total, total):
    al = []
    for p in pos:
        if p["price"] is None:
            al.append(f"NO PRICE: {p['name']} has no price, so it is missing from your totals.")
        if p["d1"] is not None and abs(p["d1"]) >= RULES["day_move_pct"]:
            al.append(f"BIG MOVE: {p['name']} {p['d1']:+.1f}% today ({p['weight']:.1f}% of portfolio).")
        if p["weight"] > RULES["max_weight_pct"]:
            al.append(f"CONCENTRATION: {p['name']} is {p['weight']:.1f}% of your portfolio (limit {RULES['max_weight_pct']:.0f}%).")
        if p["yield"] > RULES["high_yield_pct"] and p["kind"] != "Fund":
            al.append(f"HIGH YIELD: {p['name']} yields {p['yield']:.1f}%. Check the dividend is covered.")
        if p["kind"] == "Stock" and p["pe"] is not None and p["pe"] <= 0:
            al.append(f"LOSS-MAKING: {p['name']} has negative earnings (P/E {p['pe']:.1f}).")
    old = prev_state.get("assets", {})
    for uid, (kind, a) in assets.items():
        o = old.get(str(uid))
        if not o:
            continue
        held = any(p["uid"] == uid for p in pos)
        was, now = num(o.get("divAmount"), 0), num(a.get("divAmount"), 0)
        if was and now and (now - was) / was * 100 <= -RULES["div_cut_pct"]:
            al.append(f"DIVIDEND CUT: {a['name']} {was:g} -> {now:g} per share{' (you hold it)' if held else ''}.")
        elif was and now and (now - was) / was * 100 >= RULES["div_cut_pct"] and held:
            al.append(f"DIVIDEND RAISE: {a['name']} {was:g} -> {now:g} per share.")
    if prev_total and total:
        ch = (total / prev_total - 1) * 100
        if abs(ch) >= RULES["value_move_pct"]:
            al.append(f"PORTFOLIO: total value {ch:+.1f}% since last run ({prev_total:,.0f} -> {total:,.0f} {HOME}).")
    return al


# -------------------------------- screener -----------------------------------
def screen(assets, held_ids, held_sectors, prev_names):
    cands = {"dividend_stocks": [], "growth_stocks": [], "core_funds_etfs": []}

    def add(key, kind, a, score, reason, sector):
        gap = sector not in held_sectors
        cands[key].append({"id": a["id"], "name": a["name"], "type": kind, "score": round(score + (1.0 if gap else 0), 2),
                           "yield": num(a.get("divYield")), "pe": num(a.get("pe")), "roe": num(a.get("roe")),
                           "fee": num(a.get("fee")), "sector": sector, "fills_gap": gap, "reason": reason,
                           "new": a["name"] not in prev_names})

    d, g = DIVIDEND_SCREEN, GROWTH_SCREEN
    for uid, (kind, a) in assets.items():
        if uid in held_ids:
            continue
        sector = a.get("sector") or a.get("category") or "Other"
        pe, roe, y = num(a.get("pe")), num(a.get("roe")), num(a.get("divYield"), 0)
        debt = num(a.get("netDebtEbitda"))
        if kind == "Stock":
            if pe and roe is not None and 0 < pe <= d["pe_max"] and d["yield_min"] <= y <= d["yield_max"] and roe >= d["roe_min"] and debt is not None and debt < d["debt_max"]:
                add("dividend_stocks", kind, a, y + roe / 5 - pe / 8, f"yield {y:.1f}%, P/E {pe:.0f}, ROE {roe:.0f}%, debt {debt:.1f}x", sector)
            elif pe and roe is not None and 0 < pe <= g["pe_max"] and roe >= g["roe_min"] and y < d["yield_min"]:
                add("growth_stocks", kind, a, roe / 5 + (num(a.get("y3"), 0) / 10) - pe / 10, f"P/E {pe:.0f}, ROE {roe:.0f}%, 3Y return {num(a.get('y3'), 0):.0f}%", sector)
        else:
            fee = num(a.get("fee"))
            if fee is not None and fee <= CORE_FEE_MAX and a.get("direction") != "Short" and not EXCLUDE_CATEGORY.search(a.get("category") or ""):
                perf = num(a.get("sharpe")) if kind == "Fund" and num(a.get("sharpe")) is not None else num(a.get("y5"), 0) / 20
                add("core_funds_etfs", kind, a, perf - fee, f"fee {fee:.2f}%, {a.get('category')}", a.get("category") or "Other")
    for k in cands:
        cands[k] = sorted(cands[k], key=lambda c: -c["score"])[:RULES["top_n"]]
    return cands


# ----------------------------------- digest ----------------------------------
def write_digest(path, today, pos, total, income, fees, alerts, cands, history, source):
    L = [f"# Portfolio digest {today}", "",
         f"**Value** {total:,.0f} {HOME} | **Income** {income:,.0f} {HOME}/yr ({income / total * 100 if total else 0:.2f}%) | "
         f"**Fees** {fees:,.0f} {HOME}/yr | **Holdings** {len(pos)}", "", f"_Holdings from {source}._", ""]
    if len(history) >= 2:
        first = history[0]
        L.append(f"Since {first['date']}: value {(total / float(first['total_sek']) - 1) * 100:+.1f}%.\n")
    L += ["## Alerts", ""] + ([f"- {a}" for a in alerts] or ["- Nothing needs attention."]) + ["", "## Biggest movers today", ""]
    for p in sorted([p for p in pos if p["d1"] is not None], key=lambda x: -abs(x["d1"]))[:3]:
        L.append(f"- {p['name']}: {p['d1']:+.1f}%")
    L += ["", "## New ideas (from your screener rules)", ""]
    titles = {"dividend_stocks": "Dividend stocks", "growth_stocks": "Growth stocks", "core_funds_etfs": "Low-cost core funds and ETFs"}
    for k, rows in cands.items():
        L.append(f"**{titles[k]}**")
        L += [f"- {r['name']} ({r['reason']}){' - fills a gap in ' + r['sector'] if r['fills_gap'] else ''}{' - NEW' if r['new'] else ''}" for r in rows] or ["- none match right now"]
        L.append("")
    L.append("_Screens use your dashboard data and fixed rules. They are ideas to research, not advice._")
    text = "\n".join(L)
    path.write_text(text, encoding="utf-8")
    return text


def notify(alerts):
    topic = os.environ.get("NTFY_TOPIC")
    if not topic or not alerts:
        return
    req = urllib.request.Request(f"https://ntfy.sh/{topic}", data="\n".join(alerts[:15]).encode("utf-8"),
                                 headers={"Title": "Portfolio alerts"})
    urllib.request.urlopen(req, timeout=15)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--html", default="")
    ap.add_argument("--update", action="store_true", help="run permanent_dashboard_auto_updater.py first")
    ap.add_argument("--notify", action="store_true", help="send alerts to ntfy.sh (needs NTFY_TOPIC)")
    a = ap.parse_args()
    html_path = Path(a.html) if a.html else next((p for p in [Path("dashboard.html"), Path("index.html"), Path("stock_fund_etf_analysis_dashboard_82_securities.html")] if p.exists()), None)
    if not html_path or not html_path.exists():
        raise SystemExit("Could not find the dashboard HTML. Use --html.")
    html_path = html_path.resolve()
    global HOME
    HOME = read_home_currency(html_path.parent)
    if a.update:
        updater = html_path.parent / "permanent_dashboard_auto_updater.py"
        subprocess.run([sys.executable, str(updater), "--html", str(html_path)], check=True)

    html = html_path.read_text(encoding="utf-8")
    for part in ("js/state.js", "js/data-fallback.js"):  # default holdings and built-in data snapshot
        if f'src="{part}"' in html:
            html += "\n" + (html_path.parent / part).read_text(encoding="utf-8")
    assets = {}
    data_json = html_path.parent / "data.json"
    external = None
    if data_json.exists():
        try:
            external = json.loads(data_json.read_text(encoding="utf-8"))
        except Exception as err:
            print(f"Warning: could not read data.json ({err}); using the data embedded in the HTML.")
    for kind, var, key in (("Stock", "STOCKS_DATA", "stocks"), ("Fund", "FUNDS_DATA", "funds"), ("ETF", "ETFS_DATA", "etfs")):
        rows = external[key] if external and isinstance(external.get(key), list) else get_array(html, var)
        for obj in rows:
            assets[int(obj["id"])] = (kind, obj)
    live = ((external or {}).get("meta") or {}).get("fx") or {}
    LIVE_FX.update({k[:3]: float(v) for k, v in live.items() if k.endswith("SEK") and v})
    items, usd, eur, source, missing = get_holdings(html, html_path.parent / "portfolio.json", assets, live)
    pos = build_positions(assets, items, usd, eur)
    total = sum(p["value"] for p in pos)
    income, fees = sum(p["div"] for p in pos), sum(p["fee"] for p in pos)

    out = html_path.parent / "insights"
    out.mkdir(exist_ok=True)
    today = dt.date.today().isoformat()
    state_f, hist_f, cand_f = out / "state.json", out / "history.csv", out / "candidates.json"
    prev = json.loads(state_f.read_text(encoding="utf-8")) if state_f.exists() else {}
    prev_cands = json.loads(cand_f.read_text(encoding="utf-8")) if cand_f.exists() else {}
    prev_names = {r["name"] for rows in prev_cands.values() for r in rows}

    alerts = make_alerts(pos, assets, prev, prev.get("total"), total)
    alerts += [f"NOT INCLUDED: {name} is in your holdings but not in data.json, so it is missing from the totals." for name in missing]
    held_ids = {p["uid"] for p in pos}
    cands = screen(assets, held_ids, {p["sector"] for p in pos}, prev_names)

    rows = list(csv.DictReader(hist_f.open(encoding="utf-8"))) if hist_f.exists() else []
    rows = [r for r in rows if r["date"] != today]
    rows.append({"date": today, "total_sek": f"{total:.0f}", "income_sek": f"{income:.0f}", "fees_sek": f"{fees:.0f}",
                 "yield_pct": f"{income / total * 100 if total else 0:.2f}", "holdings": len(pos),
                 "top_weight_pct": f"{max((p['weight'] for p in pos), default=0):.1f}"})
    with hist_f.open("w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)

    cand_f.write_text(json.dumps(cands, indent=2, ensure_ascii=False), encoding="utf-8")
    state_f.write_text(json.dumps({"date": today, "total": total, "assets": {
        str(u): {"name": x["name"], "price": x.get("price") or x.get("nav"), "divAmount": x.get("divAmount"), "divYield": x.get("divYield")}
        for u, (k, x) in assets.items()}}, ensure_ascii=False), encoding="utf-8")
    text = write_digest(out / f"digest_{today}.md", today, pos, total, income, fees, alerts, cands, rows, source)
    (out / "latest_digest.md").write_text(text, encoding="utf-8")
    print(text)
    if a.notify:
        notify(alerts)


if __name__ == "__main__":
    main()
