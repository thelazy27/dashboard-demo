"""
news_updater.py  -  collects news headlines for the dashboard's News panel
--------------------------------------------------------------------------
Runs at the end of every price update (permanent_dashboard_auto_updater.py), or on its own:
    py news_updater.py

It saves headlines (title, link, time, source) and, where the source gives one, its short teaser
(at most SNIPPET_CHARS characters), never the article itself, in news.js.
news.js is git-ignored and rewritten every run. Old headlines are kept for NEWS_KEEP_DAYS.

Sources (NEWS_SOURCES below; switch one off with "newsSourcesOff" in settings.js):
  * Placera and Affärsvärlden: the public news lists they offer for search engines
    (news-sitemap.xml, allowed in their robots.txt). About two days of headlines; older ones
    are kept from earlier runs.
  * Cision: the latest Swedish press releases from listed companies (RSS). Only the newest
    few dozen at the time of the update, so it misses some on busy days.
  * Riksbanken, Federal Reserve, ECB, Finansinspektionen and SCB: their official RSS feeds.
  Not included: MFN (its robots.txt disallows its feeds for automatic readers) and Dagens
  Industri (no public feed could be checked).
  * Yahoo Finance: the latest headlines per stock, through yfinance. Mostly US companies;
    Yahoo has few Swedish headlines. Switch off with "newsYahoo": false in settings.js.

Which headlines mention your holdings, watchlists or keywords is worked out in the browser,
because your holdings are only saved there.

Afterwards news_summary.py can write a short AI summary per company (needs your own Anthropic
API key; it is skipped without one). See that file.
"""

import datetime as dt
import email.utils
import html
import json
import os
import re
import ssl
import time
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

# name (shown in the dashboard), group (the panel's source filter), kind, address.
NEWS_SOURCES = [
    ("Placera", "Market news", "sitemap", "https://www.placera.se/news-sitemap.xml"),
    ("Affärsvärlden", "Market news", "sitemap", "https://www.affarsvarlden.se/news-sitemap.xml"),
    ("Cision", "Company releases", "rss", "https://news.cision.com/se/ListItems?format=rss"),
    ("Riksbanken", "Central banks", "rss", "https://www.riksbank.se/sv/rss/pressmeddelanden/"),
    ("Federal Reserve", "Central banks", "rss", "https://www.federalreserve.gov/feeds/press_monetary.xml"),
    ("ECB", "Central banks", "rss", "https://www.ecb.europa.eu/rss/press.xml"),
    # Several addresses: the next one is tried if one fails (FI has answered 404 to some readers).
    ("Finansinspektionen", "Authorities", "rss", ["https://www.fi.se/sv/publicerat/nyheter/rss/",
                                                   "https://www.fi.se/sv/publicerat/nyheter/rss",
                                                   "https://www.fi.se/en/published/news/rss/"]),
    ("SCB", "Authorities", "rss", "https://www.scb.se/Feed/statistiknyheter/"),
]
NEWS_KEEP_DAYS = 7        # headlines older than this are dropped
NEWS_MAX_ITEMS = 1000     # and at most this many are kept
YAHOO_PER_STOCK = 5       # newest Yahoo headlines per stock
SNIPPET_CHARS = 240       # longest teaser text kept per headline (used by the AI summary)
USER_AGENT = "Mozilla/5.0 (personal dashboard news reader)"


def _iso(value: Any) -> Optional[str]:
    """Any feed time (ISO text, RSS date text or seconds since 1970) as UTC ISO text, or None."""
    try:
        if isinstance(value, (int, float)):
            t = dt.datetime.fromtimestamp(value, tz=dt.timezone.utc)
        elif re.match(r"^\s*[A-Za-z]{3},", str(value)):  # RSS: "Thu, 17 Dec 2026 15:23:20 +0100"
            t = email.utils.parsedate_to_datetime(str(value).strip())
            if t.tzinfo is None:
                t = t.replace(tzinfo=dt.timezone.utc)
        else:
            t = dt.datetime.fromisoformat(str(value).strip().replace("Z", "+00:00"))
            if t.tzinfo is None:
                t = t.replace(tzinfo=dt.timezone.utc)
        return t.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    except Exception:
        return None


def read_setting(folder: Path, key: str, default: Any) -> Any:
    """A true/false value from settings.js (the default if the file or key is missing)."""
    try:
        text = (folder / "settings.js").read_text(encoding="utf-8")
        m = re.search(r'"' + re.escape(key) + r'"\s*:\s*(true|false)', text)
        return (m.group(1) == "true") if m else default
    except Exception:
        return default


def read_list_setting(folder: Path, key: str) -> List[str]:
    """A list of texts from settings.js, such as "newsSourcesOff": ["Cision"] (empty if missing)."""
    try:
        text = (folder / "settings.js").read_text(encoding="utf-8")
        m = re.search(r'"' + re.escape(key) + r'"\s*:\s*\[(.*?)\]', text, re.S)
        return re.findall(r'"([^"]*)"', m.group(1)) if m else []
    except Exception:
        return []


HEADERS = {"User-Agent": USER_AGENT, "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
           "Accept-Language": "sv-SE,sv;q=0.9,en;q=0.8"}


def _ssl_contexts():
    """The normal check of the site's certificate first. If that fails, the same check again with the
    computer's own certificate store (the optional "truststore" package: py -m pip install truststore),
    which can find certificates some sites leave out, then with the "certifi" list. Never without a check."""
    yield None
    try:
        import truststore
        yield truststore.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    except Exception:
        pass
    try:
        import certifi
        yield ssl.create_default_context(cafile=certifi.where())
    except Exception:
        pass


def _get_xml(url: str):
    last: Optional[Exception] = None
    for ctx in _ssl_contexts():
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=20, context=ctx) as resp:
                return ET.fromstring(resp.read())
        except Exception as err:
            last = err
            if not isinstance(getattr(err, "reason", err), ssl.SSLError):
                raise  # only certificate problems are worth another try
    if isinstance(getattr(last, "reason", last), ssl.SSLCertVerificationError):
        raise RuntimeError("the site's certificate could not be checked; installing truststore usually fixes it: "
                           "py -m pip install truststore") from last
    raise last


def _snippet(text: Any) -> str:
    """A source's teaser as plain text: tags removed, at most SNIPPET_CHARS characters."""
    t = html.unescape(re.sub(r"<[^>]*>", " ", str(text or "")))
    t = re.sub(r"\s+", " ", t).strip()
    return t if len(t) <= SNIPPET_CHARS else t[:SNIPPET_CHARS - 1].rsplit(" ", 1)[0] + "…"


def _local(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


def _web_link(link: Any) -> bool:
    """Only http(s) links are kept, so a feed cannot slip in a javascript: or file: link."""
    return isinstance(link, str) and re.match(r"https?://", link, re.I) is not None


def fetch_sitemap(url: str) -> List[Dict[str, Any]]:
    """A Google News sitemap: <url><loc> with <news:title> and <news:publication_date>."""
    items = []
    for node in _get_xml(url):
        if _local(node.tag) != "url":
            continue
        vals = {_local(e.tag): (e.text or "").strip() for e in node.iter()}
        if _web_link(vals.get("loc")) and vals.get("title") and _iso(vals.get("publication_date")):
            items.append({"title": vals["title"], "url": vals["loc"], "time": _iso(vals["publication_date"])})
    return items


def fetch_rss(url: str) -> List[Dict[str, Any]]:
    """An RSS 2.0 or Atom feed: title, link and date of each entry."""
    items = []
    for node in _get_xml(url).iter():
        if _local(node.tag) not in ("item", "entry"):
            continue
        vals: Dict[str, str] = {}
        for e in node:
            name = _local(e.tag)
            if name == "link" and e.get("href"):  # Atom
                vals.setdefault("link", e.get("href"))
            elif name not in vals:
                vals[name] = (e.text or "").strip()
        title = re.sub(r"\s+", " ", vals.get("title", "")).strip()
        link = vals.get("link", "")
        when = _iso(vals.get("pubDate") or vals.get("published") or vals.get("updated") or vals.get("date") or "")
        if title and _web_link(link) and when:
            it = {"title": title, "url": link, "time": when}
            snip = _snippet(vals.get("description") or vals.get("summary") or "")
            if snip and snip.lower() != title.lower():
                it["snip"] = snip
            items.append(it)
    return items


def _yahoo_item(raw: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """One yfinance news entry (new or old format) as a headline, or None."""
    c = raw.get("content") if isinstance(raw.get("content"), dict) else raw
    title = c.get("title")
    link = ((c.get("canonicalUrl") or {}).get("url") or (c.get("clickThroughUrl") or {}).get("url")
            or c.get("link"))
    when = _iso(c.get("pubDate") or c.get("displayTime") or c.get("providerPublishTime"))
    prov = c.get("provider")
    source = (prov.get("displayName") if isinstance(prov, dict) else None) or c.get("publisher") or "Yahoo Finance"
    if not (title and _web_link(link) and when):
        return None
    it = {"title": str(title).strip(), "url": str(link), "time": when, "source": "Yahoo: " + str(source)}
    snip = _snippet(c.get("summary") or c.get("description") or "")
    if snip and snip.lower() != it["title"].lower():
        it["snip"] = snip
    return it


def fetch_yahoo(stocks: List[Tuple[int, str, str]]) -> Tuple[List[Dict[str, Any]], int]:
    """Headlines per stock. stocks = [(id, name, symbol)]. Returns (items, number of failed lookups)."""
    import yfinance as yf
    items, failed = [], 0
    for sid, name, symbol in stocks:
        try:
            t = yf.Ticker(symbol)
            raw = t.get_news(count=YAHOO_PER_STOCK) if hasattr(t, "get_news") else t.news
            for r in (raw or [])[:YAHOO_PER_STOCK]:
                it = _yahoo_item(r) if isinstance(r, dict) else None
                if it:
                    it["ids"] = [sid]
                    items.append(it)
        except Exception:
            failed += 1
        time.sleep(0.2)  # be gentle with Yahoo
    return items, failed


def load_previous(path: Path) -> List[Dict[str, Any]]:
    try:
        text = path.read_text(encoding="utf-8")
        return json.loads(text[text.index("{"):text.rindex("}") + 1]).get("items", [])
    except Exception:
        return []


def merge(old: List[Dict[str, Any]], new: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Joins old and new headlines: one per link, the stock ids of both kept."""
    cutoff = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=NEWS_KEEP_DAYS)).strftime("%Y-%m-%dT%H:%M:%SZ")
    by_url: Dict[str, Dict[str, Any]] = {}
    for it in old + new:
        if not isinstance(it, dict) or not _web_link(it.get("url")) or str(it.get("time", "")) < cutoff:
            continue
        prev = by_url.get(it["url"])
        if prev:
            ids = sorted(set(prev.get("ids", [])) | set(it.get("ids", [])))
            it = {**prev, **it}
            if ids:
                it["ids"] = ids
        by_url[it["url"]] = it
    return sorted(by_url.values(), key=lambda x: x["time"], reverse=True)[:NEWS_MAX_ITEMS]


def update_news(folder: Path, stocks: List[Tuple[int, str, str]]) -> str:
    """Fetches all sources and writes news.js. Returns a one-line summary. Never raises."""
    path = folder / "news.js"
    new, notes = [], []
    off = {x.strip().lower() for x in read_list_setting(folder, "newsSourcesOff")}
    for name, group, kind, urls in NEWS_SOURCES:
        if name.lower() in off:
            continue
        try:
            got, errors = None, []
            for url in ([urls] if isinstance(urls, str) else urls):
                try:
                    got = fetch_sitemap(url) if kind == "sitemap" else fetch_rss(url)
                    break
                except Exception as err:
                    errors.append(err)
            if got is None:
                raise errors[-1]
            for it in got:
                it.update(source=name, group=group)
            new += got
            notes.append(f"{len(got)} from {name}")
        except Exception as err:
            notes.append(f"{name} failed ({str(err)[:80]})")
    if read_setting(folder, "newsYahoo", True) and stocks:
        try:
            y, failed = fetch_yahoo(stocks)
            new += y
            for it in y:
                it["group"] = "Yahoo Finance"
            notes.append(f"{len(y)} from Yahoo" + (f", no answer for {failed} stocks" if failed else ""))
        except Exception as err:
            notes.append(f"Yahoo failed ({err})")
    items = merge(load_previous(path), new)
    payload = {"generatedAt": dt.datetime.now().strftime("%Y-%m-%d %H:%M"), "generatedAtMs": int(time.time() * 1000),
               "sources": notes, "items": items}
    tmp = path.with_suffix(".js.tmp")
    tmp.write_text("window.DASHBOARD_NEWS = " + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ";\n",
                   encoding="utf-8")
    os.replace(tmp, path)
    line = f"News: {', '.join(notes)}; {len(items)} headlines kept in {path.name}."
    try:  # the AI summary is extra: it never stops the news update
        from news_summary import update_summary
        line += "\n" + update_summary(folder, items)
    except Exception as err:
        line += f"\nAI news summary skipped ({str(err)[:120]})."
    return line


def stocks_from_data(folder: Path) -> List[Tuple[int, str, str]]:
    """(id, name, symbol) for every stock, for running this file on its own."""
    from permanent_dashboard_auto_updater import AUTO_LISTS, STOCK_TICKERS, unpack_ticker_entry
    tickers = {name: unpack_ticker_entry(e)[0] for name, e in STOCK_TICKERS.items()}
    for lst in AUTO_LISTS:
        try:
            saved = json.loads((folder / lst["file"]).read_text(encoding="utf-8"))
            tickers.update({r["name"]: r["symbol"] for r in saved.get("stocks", []) if r.get("symbol")})
        except Exception:
            pass
    try:
        rows = json.loads((folder / "data.json").read_text(encoding="utf-8"))["stocks"]
    except Exception:
        return []
    return [(int(r["id"]), r["name"], tickers[r["name"]]) for r in rows if tickers.get(r.get("name"))]


if __name__ == "__main__":
    here = Path(__file__).resolve().parent
    print(update_news(here, stocks_from_data(here)))
