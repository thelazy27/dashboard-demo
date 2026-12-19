"""
Permanent Market Data Auto-Updater for index.html
-------------------------------------------------
Fetches live quotes, intraday high/low, fundamentals, dividend frequency, and
1D-5Y historical returns via Yahoo Finance (yfinance), automatically adds any
NEW Swedish, US, or European stocks, ETFs, or funds you add to the ticker
dictionaries below (or manual_overrides.json), creates a timestamped backup of
your HTML file, and writes everything permanently into HTML.

Requirements:
    pip install yfinance

Usage:
    python update_dashboard.py
    python update_dashboard.py --html dashboard.html
"""

import argparse
import datetime as dt
import json
import math
import re
import os
import shutil
import subprocess
import time
import unicodedata
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple, Union

try:
    import yfinance as yf
except ImportError as exc:
    raise SystemExit(
        "Missing dependency 'yfinance'. Install it first with:\n    pip install yfinance"
    ) from exc


# =============================================================================
# 1. TICKER MAPPINGS (ADD NEW SWEDISH, US OR EUROPEAN STOCKS & ETFS — 1 LINE EACH!)
# =============================================================================
# Tip:
#   - Swedish stocks use .ST (e.g. "Nibe Industrier B": "NIBE-B.ST")
#   - US stocks need NO suffix on Yahoo Finance (use "-" instead of "." for share classes):
#       "Apple": "AAPL",
#       "Microsoft": "MSFT",
#       "NVIDIA": "NVDA",
#       "Realty Income": "O",
#       "Berkshire Hathaway B": "BRK-B",
#   - Optional metadata dict format:
#       "Apple": {"symbol": "AAPL", "sector": "Defense & Tech", "leverage": 80, "rateDiscount": True},
TickerEntry = Union[str, Dict[str, Any]]

STOCK_TICKERS: Dict[str, TickerEntry] = {
    # --- Nordic Stocks ---
    "ABB": "ABB.ST",
    "Agtira B": "AGTIRA-B.ST",
    "Alfa Laval": "ALFA.ST",
    "Apotea": "APOTEA.ST",
    "Assa Abloy B": "ASSA-B.ST",
    "AstraZeneca": "AZN.ST",
    "Atlas Copco A": "ATCO-A.ST",
    "Atlas Copco B": "ATCO-B.ST",
    "Axfood": "AXFO.ST",
    "Cibus Real Estate": "CIBUS.ST",
    "Clas Ohlson B": "CLAS-B.ST",
    "Diös Fastigheter": "DIOS.ST",
    "Epiroc A": "EPI-A.ST",
    "Epiroc B": "EPI-B.ST",
    "Industrivärden C": "INDU-C.ST",
    "Investor A": "INVE-A.ST",
    "Investor B": "INVE-B.ST",
    "Meds Apotek": "MEDS.ST",
    "SAAB B": "SAAB-B.ST",
    "Sandvik": "SAND.ST",
    "Skanska B": "SKA-B.ST",
    "SKF B": "SKF-B.ST",
    "SkiStar B": "SKIS-B.ST",
    "Tele2 B": "TEL2-B.ST",
    "Thule Group": "THULE.ST",
    "TRATON SE": "8TRA.ST",
    "Volvo A": "VOLV-A.ST",
    "Volvo B": "VOLV-B.ST",
    "Volvo Car B": "VOLCAR-B.ST",
    "Wärtsilä B": "WRT1V.HE",
    "Avanza Bank Holding": "AZA.ST",
    "Handelsbanken A": "SHB-A.ST",
    "Nordea": "NDA-SE.ST",
    "SEB A": "SEB-A.ST",
    "Swedbank A": "SWED-A.ST",
    "AI Revenue Assistant Software": {"symbol": "AIRA.ST", "sector": "Defense & Tech", "leverage": 0, "rateDiscount": False},
    "Sivers Semiconductors": {"symbol": "SIVE.ST", "sector": "Defense & Tech", "leverage": 0, "rateDiscount": False},

    # --- Extra US companies (1 line each, no suffix needed) ---
    # The largest US companies are added automatically, see US_TOP_COUNT below.
    # "Apple": "AAPL",
    # "Microsoft": "MSFT",
    # "Realty Income": "O",
}

# The largest companies on three markets are looked up at every run and remembered in a file:
# US (us_stocks.json), Nasdaq Stockholm (se_stocks.json) and other big European exchanges
# (eu_stocks.json). Companies that later fall off a list stay there, so holdings and watchlists
# keep working. A company you already follow (in STOCK_TICKERS or another list) is not added twice.
# Each list has its own block of ids, which never change. Set a count to 0 to stop adding new ones.
US_TOP_COUNT = 50       # largest companies based in the US, on NYSE and Nasdaq
US_FIRST_ID = 10001     # clear of the ETF ids, which start at 201
SE_TOP_COUNT = 50       # largest companies based in Sweden, on Nasdaq Stockholm
SE_FIRST_ID = 20001
EU_TOP_COUNT = 50       # largest companies on the European exchanges below (Sweden not included)
EU_FIRST_ID = 30001
AUTO_ID_SPAN = 10000    # each list uses ids FIRST_ID .. FIRST_ID + 9999
HAND_OVERFLOW_FIRST_ID = 40001  # stocks in STOCK_TICKERS get 101-200, then ids from here

# Yahoo region code -> (Yahoo exchange codes, countries a company may be based in to count there).
# A company listed on several exchanges is taken from its home exchange only.
AUTO_LISTS: List[Dict[str, Any]] = [
    {"label": "US", "file": "us_stocks.json", "count": US_TOP_COUNT, "first_id": US_FIRST_ID,
     "markets": {"us": (["NMS", "NYQ"], ["United States"])}},
    {"label": "Swedish", "file": "se_stocks.json", "count": SE_TOP_COUNT, "first_id": SE_FIRST_ID,
     "markets": {"se": (["STO"], ["Sweden"])}},
    {"label": "European", "file": "eu_stocks.json", "count": EU_TOP_COUNT, "first_id": EU_FIRST_ID,
     "markets": {
         "gb": (["LSE"], ["United Kingdom", "Jersey", "Guernsey", "Isle of Man"]),
         "de": (["GER"], ["Germany"]),
         "fr": (["PAR"], ["France"]),
         "nl": (["AMS"], ["Netherlands", "Luxembourg"]),
         "ch": (["EBS"], ["Switzerland"]),
         "dk": (["CPH"], ["Denmark"]),
         "it": (["MIL"], ["Italy"]),
         "es": (["MCE"], ["Spain"]),
         "fi": (["HEL"], ["Finland"]),
         "no": (["OSL"], ["Norway"]),
         "be": (["BRU"], ["Belgium"]),
     }},
]

# Tip: To add a brand-new ETF, just add:
#   "iShares Core MSCI World UCITS ETF": "EUNL.DE",
ETF_TICKERS: Dict[str, TickerEntry] = {
    "Global X Nasdaq 100 Covered Call UCITS ETF": "QYLE.DE",
    "Global X SuperDividend UCITS ETF": "UDIV.DE",
    "JPM Global Equity Premium Income UCITS ETF": "JGPI.DE",
    "JPM Nasdaq Equity Premium Income UCITS ETF": "JEQP.DE",
    "Montrose Global Monthly Dividend MSCI World UCITS ETF": "MONTDIV.ST",
    "VanEck Semiconductor UCITS ETF": "VVSM.DE",
    "Vanguard FTSE All-World High Dividend Yield UCITS ETF": "VGWD.DE",
    "Vanguard FTSE All-World UCITS ETF": "VWCE.DE",
    "XACT Bear (ETF)": "XACT-BEAR.ST",
    "XACT Norden (UCITS ETF)": "XACT-NORDEN.ST",
    "XACT Nordic High Dividend Low Volatility (UCITS ETF)": "XACTHDIV.ST",
    "XACT OMXS30 ESG (UCITS ETF)": "XACT-OMXS30.ST",
    "XACT Svenska Småbolag (UCITS ETF)": "XACT-SMABOLAG.ST",
    "XACT Sverige (UCITS ETF)": "XACT-SVERIGE.ST",
    "Xtrackers Europe Defence Technologies UCITS ETF": "XDEF.ST",

    # --- Broad index ETFs from more markets (UCITS, traded on Xetra in EUR; most Swedish brokers offer them) ---
    # The region in the name drives the Market filter on the ETFs tab and the country check on My Portfolio.
    # "fee" is the yearly fee (TER) from the fund company and wins over Yahoo's figure, which is often missing for Xetra.
    # Global
    "iShares Core MSCI World UCITS ETF": {"symbol": "EUNL.DE", "fee": 0.20},
    "iShares MSCI ACWI UCITS ETF": {"symbol": "IUSQ.DE", "fee": 0.20},
    "SPDR MSCI ACWI IMI UCITS ETF": {"symbol": "SPYI.DE", "fee": 0.17},
    "iShares MSCI World Small Cap UCITS ETF": {"symbol": "IUSN.DE", "fee": 0.35},
    "iShares Edge MSCI World Quality Factor UCITS ETF": {"symbol": "IS3Q.DE", "category": "Strategy", "fee": 0.25},
    "iShares Edge MSCI World Value Factor UCITS ETF": {"symbol": "IS3S.DE", "category": "Strategy", "fee": 0.25},
    "iShares STOXX Global Select Dividend 100 UCITS ETF": {"symbol": "ISPA.DE", "category": "Dividend", "fee": 0.46},
    "Xtrackers MSCI World Health Care UCITS ETF": {"symbol": "XDWH.DE", "category": "Health Care", "fee": 0.25},
    "Xtrackers MSCI World Information Technology UCITS ETF": {"symbol": "XDWT.DE", "category": "Technology", "fee": 0.25},
    "iShares Global Clean Energy UCITS ETF": {"symbol": "IQQH.DE", "category": "Sustainability", "fee": 0.65},
    # USA
    "iShares Core S&P 500 UCITS ETF": {"symbol": "SXR8.DE", "fee": 0.07},
    "Vanguard S&P 500 UCITS ETF": {"symbol": "VUSA.DE", "fee": 0.07},
    "iShares Nasdaq 100 UCITS ETF": {"symbol": "SXRV.DE", "fee": 0.30},
    "SPDR Russell 2000 US Small Cap UCITS ETF": {"symbol": "ZPRR.DE", "fee": 0.30},
    "SPDR S&P US Dividend Aristocrats UCITS ETF": {"symbol": "SPYD.DE", "category": "Dividend", "fee": 0.35},
    "iShares S&P 500 Information Technology Sector UCITS ETF": {"symbol": "QDVE.DE", "category": "Technology", "fee": 0.15},
    # Europe
    "iShares STOXX Europe 600 UCITS ETF": {"symbol": "EXSA.DE", "fee": 0.20},
    "iShares EURO STOXX 50 UCITS ETF": {"symbol": "EXW1.DE", "fee": 0.10},
    "iShares Core DAX UCITS ETF": {"symbol": "EXS1.DE", "fee": 0.16},
    # Asia and emerging markets
    "iShares MSCI Japan UCITS ETF": {"symbol": "SXR5.DE", "fee": 0.12},
    "iShares Core MSCI Pacific ex Japan UCITS ETF": {"symbol": "SXR1.DE", "fee": 0.20},
    "iShares Core MSCI Emerging Markets IMI UCITS ETF": {"symbol": "IS3N.DE", "fee": 0.18},
    "iShares MSCI India UCITS ETF": {"symbol": "QDV5.DE", "fee": 0.65},
    "Xtrackers MSCI China UCITS ETF": {"symbol": "XCS6.DE", "fee": 0.65},
    # Bonds and cash-like (lower risk, for the safer part of a portfolio)
    "iShares Core Euro Government Bond UCITS ETF": {"symbol": "EUNH.DE", "category": "Fixed Income", "fee": 0.07},
    "iShares Core Euro Corporate Bond UCITS ETF": {"symbol": "EUN5.DE", "category": "Fixed Income", "fee": 0.09},
    "Xtrackers Global Government Bond UCITS ETF (EUR hedged)": {"symbol": "DBZB.DE", "category": "Fixed Income", "fee": 0.20},
    "Xtrackers EUR Overnight Rate Swap UCITS ETF": {"symbol": "XEON.DE", "category": "Fixed Income", "fee": 0.10},
}

# Yahoo lists most Swedish mutual funds under codes starting with "0P" (search finance.yahoo.com
# for one distinctive word of the name, or for the ISIN). Funds without a code can be added in
# manual_overrides.json (with "assetType": "Fund") or in the dashboard's Data Sync tab.
# A fund can be a plain code, or a dict like the ones further down:
#   "category"  one of the Funds tab's categories (Global, Sweden, USA, Europe, Emerging Markets,
#               Small Cap, Fixed Income, Fixed Income / Balanced / Sector)
#   "fee"       the yearly fee in % ("Avgift" on the fund's Avanza page), "risk" its risk level 1-7.
#               Both win over older values at every run, so keep them up to date here.
#   "ifMissing" values used only while the fund has none: Sharpe ratio and Morningstar rating
#               (Yahoo has neither) and the 5-year return, until Yahoo's price history reaches 5 years.
FUND_TICKERS: Dict[str, TickerEntry] = {
    "Avanza Emerging Markets": "0P0001H4TL.ST",
    "Avanza Global": "0P0001ECQR.ST",
    "Avanza Zero": "0P00005U1J.ST",
    "Avanza Småbolag by Skoglund": "0P0001L5HQ.ST",
    "AMF Aktiefond Småbolag": "0P00000T7M.ST",
    "Carnegie All Cap A": "0P00017G25.ST",
    "Carnegie Global Quality Companies A": "0P00016MU2.ST",
    "Carnegie High Yield 3 SEK Cap P": {"symbol": "0P0001NJA6.ST", "category": "Fixed Income"},
    "Carnegie Småbolagsfond A": "0P0000V49E.ST",
    "Carnegie Spin-Off A": "0P00009P1Y.ST",
    "Carnegie Strategifond A": "0P00000I87.ST",
    "Carnegie Sverige Plus A SEK": "0P00015HAT.ST",
    "Carnegie Sverigefond A": "0P00000E0F.ST",
    "D&G Småbolag": "0P0000IWH7.ST",
    "DNB European Defence S": {"symbol": "0P0001V2PM.ST", "risk": 5},
    "DNB Global Index S": "0P0001Q6FC.ST",
    "East Capital Global EM ex-China": "0P0001XIGL.ST",
    "Handelsbanken USA Index (B1 SEK)": "0P0000XD89.ST",
    "Länsförsäkringar Europa Index": "0P0000KBNA.ST",
    "Länsförsäkringar Global Index": "0P0000YVZ3.ST",
    "Länsförsäkringar Sverige Index": "0P0000J1JM.ST",
    "Länsförsäkringar Tillväxtmarknad Aktiv A": "0P00000L43.ST",
    "Länsförsäkringar Tillväxtmarknad Index A": "0P00013668.ST",
    "SEB Sverigefond Småbolag A": "0P00000LRQ.ST",
    "Spiltan Aktiefond Investmentbolag": "0P0000ULAP.ST",
    "Storebrand Europa A SEK": "0P00000FYN.ST",
    "Swedbank Robur Access Asien A": "0P00016L22.ST",
    "Swedbank Robur Kapitalinvest": "0P00000LDS.ST",
    "Swedbank Robur Småbolagsfond Norden": "0P00000LEW.ST",
    "Swedbank Robur Småbolagsfond Sverige": "0P00000LEY.ST",

    # --- More funds for a broader comparison (added 2026-12-19). All can be bought at Avanza and
    # Nordnet. Fee, risk, Sharpe, rating and 5-year return from each fund's Avanza page that day. ---
    # Global
    "Swedbank Robur Access Global A": {"symbol": "0P00016L3S.ST", "category": "Global", "fee": 0.24, "risk": 4, "ifMissing": {"sharpe": 1.07, "rating": 4, "y5": 79.87}},
    "Swedbank Robur Access Edge Global A": {"symbol": "0P0001KOKT.ST", "category": "Global", "fee": 0.28, "risk": 4, "ifMissing": {"sharpe": 1.01, "rating": 4, "y5": 73.25}},
    "Storebrand Global All Countries A SEK": {"symbol": "0P00000LST.ST", "category": "Global", "fee": 0.32, "risk": 4, "ifMissing": {"sharpe": 1.09, "rating": 4, "y5": 72.49}},
    "Handelsbanken Global Index (A1 SEK)": {"symbol": "0P0001F3XN.ST", "category": "Global", "fee": 0.44, "risk": 4, "ifMissing": {"sharpe": 0.96, "rating": 4, "y5": 72.41}},
    "Skandia Global Exponering A": {"symbol": "0P0000ZE1H.ST", "category": "Global", "fee": 0.29, "risk": 4, "ifMissing": {"sharpe": 0.96, "rating": 4, "y5": 75.47}},
    "AMF Aktiefond Global": {"symbol": "0P00000L33.ST", "category": "Global", "fee": 0.63, "risk": 4, "ifMissing": {"sharpe": 0.88, "rating": 4, "y5": 67.05}},
    "Spiltan Globalfond Investmentbolag": {"symbol": "0P00018OKM.ST", "category": "Global", "fee": 0.54, "risk": 4, "ifMissing": {"sharpe": 0.97, "rating": 4, "y5": 82.44}},
    "Swedbank Robur Globalfond A": {"symbol": "0P00000LDD.ST", "category": "Global", "fee": 1.4, "risk": 4, "ifMissing": {"sharpe": 0.86, "rating": 5, "y5": 76.87}},
    "Storebrand Global Solutions A SEK": {"symbol": "0P0000X2A9.ST", "category": "Global", "fee": 0.78, "risk": 4, "ifMissing": {"sharpe": 0.88, "rating": 3, "y5": 54.79}},
    "Swedbank Robur Global Impact A": {"symbol": "0P0001DCGQ.ST", "category": "Global", "fee": 0.77, "risk": 4, "ifMissing": {"sharpe": 0.81, "rating": 3, "y5": 58.93}},
    # USA
    "Avanza USA": {"symbol": "0P0001IVD1.ST", "category": "USA", "fee": 0.18, "risk": 4, "ifMissing": {"sharpe": 0.9, "rating": 3, "y5": 74.01}},
    "Swedbank Robur Access USA A": {"symbol": "0P00016L23.ST", "category": "USA", "fee": 0.21, "risk": 4, "ifMissing": {"sharpe": 0.98, "rating": 4, "y5": 83.78}},
    "Länsförsäkringar USA Index": {"symbol": "0P0000K9E7.ST", "category": "USA", "fee": 0.21, "risk": 4, "ifMissing": {"sharpe": 1.0, "rating": 4, "y5": 92.0}},
    "Skandia USA": {"symbol": "0P00000LS9.ST", "category": "USA", "fee": 1.41, "risk": 4, "ifMissing": {"sharpe": 0.61, "rating": 2, "y5": 40.92}},
    # Europe
    "Avanza Europa": {"symbol": "0P0001J6WY.ST", "category": "Europe", "fee": 0.31, "risk": 4, "ifMissing": {"sharpe": 0.75, "rating": 3, "y5": 48.63}},
    "Swedbank Robur Access Europa A": {"symbol": "0P00016KIA.ST", "category": "Europe", "fee": 0.27, "risk": 4, "ifMissing": {"sharpe": 1.05, "rating": 4, "y5": 68.1}},
    # Sweden
    "Swedbank Robur Access Sverige A": {"symbol": "0P00016KI8.ST", "category": "Sweden", "fee": 0.31, "risk": 4, "ifMissing": {"sharpe": 0.99, "rating": 3, "y5": 32.12}},
    "Skandia Sverige Exponering": {"symbol": "0P0000Y7NQ.ST", "category": "Sweden", "fee": 0.31, "risk": 4, "ifMissing": {"sharpe": 0.95, "rating": 3, "y5": 29.68}},
    "Handelsbanken Sverige Index Criteria": {"symbol": "0P00001DF8.ST", "category": "Sweden", "fee": 0.73, "risk": 4, "ifMissing": {"sharpe": 0.95, "rating": 3, "y5": 29.43}},
    "AMF Aktiefond Sverige": {"symbol": "0P00000K12.ST", "category": "Sweden", "fee": 0.44, "risk": 4, "ifMissing": {"sharpe": 0.9, "rating": 2, "y5": 21.9}},
    "D&G Aktiefond": {"symbol": "0P00000F01.ST", "category": "Sweden", "fee": 1.4, "risk": 4, "ifMissing": {"sharpe": 0.59, "rating": 1, "y5": 11.88}},
    # Emerging markets
    "Swedbank Robur Access Edge Em Mkt A": {"symbol": "0P0001IQMV.ST", "category": "Emerging Markets", "fee": 0.43, "risk": 4, "ifMissing": {"sharpe": 0.96, "rating": 4, "y5": 60.1}},
    # Small companies
    "Lannebo Småbolag A": {"symbol": "0P00000F91.ST", "category": "Small Cap", "fee": 1.67, "risk": 5, "ifMissing": {"sharpe": 0.58, "rating": 3, "y5": 10.69}},
    "Handelsbanken Svenska Småbolag (A1 SEK)": {"symbol": "0P00000F8N.ST", "category": "Small Cap", "fee": 1.71, "risk": 5, "ifMissing": {"sharpe": 0.48, "rating": 1, "y5": -20.57}},
    "Handelsbanken Global Småb Index (A1 SEK)": {"symbol": "0P0001C5YO.ST", "category": "Small Cap", "fee": 0.67, "risk": 4, "ifMissing": {"sharpe": 0.76, "rating": 3, "y5": 47.71}},
    "Swedbank Robur Small Cap Global A": {"symbol": "0P00000LF6.ST", "category": "Small Cap", "fee": 1.39, "risk": 4, "ifMissing": {"sharpe": 0.48, "rating": 2, "y5": 14.56}},
    "Swedbank Robur Small Cap Europe A": {"symbol": "0P00000LEU.ST", "category": "Small Cap", "fee": 1.44, "risk": 4, "ifMissing": {"sharpe": 0.12, "rating": 2, "y5": -16.66}},
    "Swedbank Robur Small Cap USA A": {"symbol": "0P0001IFKT.ST", "category": "Small Cap", "fee": 1.48, "risk": 5, "ifMissing": {"sharpe": 0.72, "rating": 3, "y5": 65.24}},
    # Industry, theme and mixed funds
    "Swedbank Robur Technology A": {"symbol": "0P00000LCG.ST", "category": "Fixed Income / Balanced / Sector", "fee": 1.38, "risk": 5, "ifMissing": {"sharpe": 0.76, "rating": 4, "y5": 131.71}},
    "Swedbank Robur Ny Teknik A": {"symbol": "0P00000K48.ST", "category": "Fixed Income / Balanced / Sector", "fee": 1.44, "risk": 5, "ifMissing": {"sharpe": 0.33, "rating": 1, "y5": -19.97}},
    "DNB Teknologi S": {"symbol": "0P0001Q6FG.ST", "category": "Fixed Income / Balanced / Sector", "fee": 1.48, "risk": 4, "ifMissing": {"sharpe": 1.42, "rating": 5, "y5": 173.16}},
    "Handelsbanken Hälsovård (A1 SEK)": {"symbol": "0P00000F5G.ST", "category": "Fixed Income / Balanced / Sector", "fee": 1.6, "risk": 4, "ifMissing": {"sharpe": 0.42, "rating": 4, "y5": 44.1}},
    "Handelsbanken Hållbar Energi (A1 SEK)": {"symbol": "0P00014CZ3.ST", "category": "Fixed Income / Balanced / Sector", "fee": 1.75, "risk": 5, "ifMissing": {"sharpe": 0.11, "rating": 2, "y5": -20.14}},
    "Länsförsäkringar Fastighetsfond A": {"symbol": "0P00000L2Q.ST", "category": "Fixed Income / Balanced / Sector", "fee": 1.45, "risk": 5, "ifMissing": {"sharpe": 0.04, "y5": -40.83}},
    "Avanza Fastighet by Norhammar": {"symbol": "0P0001OD91.ST", "category": "Fixed Income / Balanced / Sector", "fee": 1.1, "risk": 5, "ifMissing": {"sharpe": 0.28}},
    "AMF Balansfond": {"symbol": "0P00000EXD.ST", "category": "Fixed Income / Balanced / Sector", "fee": 0.42, "risk": 3, "ifMissing": {"sharpe": 0.95, "rating": 4, "y5": 25.68}},
    # Interest funds (räntefonder), lower risk
    "Swedbank Robur Räntefond Kort A": {"symbol": "0P00000FQP.ST", "category": "Fixed Income", "fee": 0.13, "risk": 1, "ifMissing": {"sharpe": 1.13, "y5": 12.12}},
    "Handelsbanken Kortränta (A1 SEK)": {"symbol": "0P0001EWE7.ST", "category": "Fixed Income", "fee": 0.2, "risk": 1, "ifMissing": {"sharpe": 0.85, "y5": 13.5}},
    "Länsförsäkringar Kort räntefond": {"symbol": "0P00000L3H.ST", "category": "Fixed Income", "fee": 0.2, "risk": 1, "ifMissing": {"sharpe": 2.11, "y5": 13.47}},
    "Lannebo Kort Ränta A": {"symbol": "0P00000LH4.ST", "category": "Fixed Income", "fee": 0.15, "risk": 2, "ifMissing": {"sharpe": 0.54, "y5": 10.65}},
    "Simplicity Likviditet A": {"symbol": "0P00006OXA.ST", "category": "Fixed Income", "fee": 0.18, "risk": 2, "ifMissing": {"sharpe": 2.04, "y5": 16.04}},
    "Spiltan Räntefond Sverige": {"symbol": "0P00009NT9.ST", "category": "Fixed Income", "fee": 0.1, "risk": 2, "ifMissing": {"sharpe": 1.82, "rating": 5, "y5": 18.55}},
    "AMF Räntefond Lång": {"symbol": "0P00000K19.ST", "category": "Fixed Income", "fee": 0.13, "risk": 2, "ifMissing": {"sharpe": 0.34, "rating": 4, "y5": 6.68}},
    "Carnegie Corporate Bond 3 SEK Cap": {"symbol": "0P00000KJ0.ST", "category": "Fixed Income", "fee": 1.14, "risk": 2, "ifMissing": {"sharpe": 1.41, "rating": 4, "y5": 13.66}},
    "Spiltan Högräntefond": {"symbol": "0P00012F8Z.ST", "category": "Fixed Income", "fee": 0.75, "risk": 2, "ifMissing": {"sharpe": 1.57, "rating": 4, "y5": 14.83}},
}

# The only Yahoo fields that make sense for a fund
FUND_FIELDS = ("nav", "d1", "w1", "m1", "m3", "m6", "ytd", "y1", "y3", "y5", "y1T", "y3T", "y5T", "maxDD", "ddHigh", "vs200",
               "seasonIdx", "lowMonth", "lowRate", "seasonYears", "histStart", "histM", "histW", "updatedAt")

YAHOO_SECTOR_MAP: Dict[str, str] = {
    "Financial Services": "Banks & Financials",
    "Industrials": "Industrials & Engineering",
    "Real Estate": "Real Estate",
    "Communication Services": "Telecom & Consumer",
    "Consumer Cyclical": "Telecom & Consumer",
    "Consumer Defensive": "Telecom & Consumer",
    "Technology": "Defense & Tech",
    "Healthcare": "Healthcare & Pharmacy",
    "Basic Materials": "Industrials & Engineering",
    "Energy": "Industrials & Engineering",
    "Utilities": "Industrials & Engineering",
}


# =============================================================================
# 2. JS <-> PYTHON ARRAY EXTRACTION & INJECTION HELPERS
# =============================================================================
def parse_js_array(js_array_literal: str) -> List[Dict[str, Any]]:
    """
    Safely parses a JavaScript array of objects (with either unquoted or quoted
    property keys) into a native Python list of dicts.
    """
    string_splitter = re.compile(r'("(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\')')
    parts = string_splitter.split(js_array_literal)

    for idx in range(0, len(parts), 2):
        chunk = parts[idx]
        chunk = re.sub(r'([{,]\s*)([A-Za-z_$][A-Za-z0-9_$]*)\s*:', r'\1"\2":', chunk)
        chunk = re.sub(r'\b(undefined|NaN)\b', "null", chunk)
        chunk = re.sub(r",\s*([}\]])", r"\1", chunk)
        parts[idx] = chunk

    return json.loads("".join(parts))


def extract_dataset_from_html(html_text: str, var_name: str) -> List[Dict[str, Any]]:
    """Extracts `var <var_name> = [ ... ];` from index.html."""
    pattern = re.compile(rf"(?:var|const|let)\s+{re.escape(var_name)}\s*=\s*(\[[\s\S]*?\])\s*;")
    match = pattern.search(html_text)
    if not match:
        raise ValueError(f"Could not find dataset '{var_name}' in HTML file.")
    return parse_js_array(match.group(1))


def replace_dataset_in_html(html_text: str, var_name: str, data: List[Dict[str, Any]]) -> str:
    """Replaces `var <var_name> = [ ... ];` in index.html with formatted JSON."""
    pattern = re.compile(rf"((?:var|const|let)\s+{re.escape(var_name)}\s*=\s*)\[[\s\S]*?\](\s*;)")
    if not pattern.search(html_text):
        raise ValueError(f"Could not replace dataset '{var_name}' in HTML file.")

    serialized = json.dumps(data, ensure_ascii=False, indent=2)
    # keep long numeric arrays (price history) on one line so the HTML stays small
    serialized = re.sub(
        r"\[\s*((?:-?\d+(?:\.\d+)?|null)(?:\s*,\s*(?:-?\d+(?:\.\d+)?|null))*)\s*\]",
        lambda m: "[" + re.sub(r"\s+", "", m.group(1)) + "]",
        serialized,
    )
    return pattern.sub(lambda m: f"{m.group(1)}{serialized}{m.group(2)}", html_text, count=1)


# =============================================================================
# 3. MARKET DATA FETCHING & NEW SECURITY SCAFFOLDING
# =============================================================================
def unpack_ticker_entry(entry: TickerEntry) -> Tuple[str, Dict[str, Any]]:
    """Supports both `'AAPL'` and `{'symbol': 'AAPL', 'sector': '...'}`."""
    if isinstance(entry, str):
        return entry.strip(), {}
    return str(entry.get("symbol", "")).strip(), {k: v for k, v in entry.items() if k != "symbol"}


def infer_country_from_symbol(symbol: str) -> str:
    sym = symbol.upper()
    if sym.endswith(".ST"):
        return "SE"
    if sym.endswith(".HE"):
        return "FI"
    if sym.endswith(".OL"):
        return "NO"
    if sym.endswith(".CO"):
        return "DK"
    if sym.endswith(".DE") or sym.endswith(".F"):
        return "DE"
    for suffix, country in ((".L", "GB"), (".PA", "FR"), (".AS", "NL"), (".SW", "CH"),
                            (".MI", "IT"), (".MC", "ES"), (".BR", "BE")):
        if sym.endswith(suffix):
            return country
    return "US"


def infer_stock_sector(name: str, yahoo_sector: Optional[str]) -> str:
    low = name.lower()
    if any(k in low for k in ("investor", "industrivärden", "kinnevik", "latour", "lundberg", "bure", "svolder", "berkshire")):
        return "Investment Companies"
    if any(k in low for k in ("volvo", "traton", "scania", "polestar", "autoliv", "tesla", "ford", "general motors")):
        return "Automotive"
    if any(k in low for k in ("saab", "mildef", "invisio", "lockheed", "northrop", "raytheon", "rtx")):
        return "Defense & Tech"
    if any(k in low for k in ("realty income", "prologis", "simon property", "digital realty", "welltower")):
        return "Real Estate"
    if yahoo_sector and yahoo_sector in YAHOO_SECTOR_MAP:
        return YAHOO_SECTOR_MAP[yahoo_sector]
    return "Industrials & Engineering"


def create_default_stock(next_id: int, name: str, symbol: str, meta: Dict[str, Any]) -> Dict[str, Any]:
    country = meta.get("country") or infer_country_from_symbol(symbol)
    default_curr = {"SE": "SEK", "GB": "GBp", "CH": "CHF", "DK": "DKK", "NO": "NOK", "US": "USD"}.get(country, "EUR")
    return {
        "id": next_id,
        "name": name,
        "country": country,
        "sector": meta.get("sector") or infer_stock_sector(name, None),
        "price": None,
        "d1Change": None,
        "bid": None,
        "ask": None,
        "high": None,
        "low": None,
        "volume": None,
        "updatedAt": None,
        "divYield": float(meta.get("divYield", 0.0)),
        "divAmount": float(meta.get("divAmount", 0.0)),
        "currency": meta.get("currency") or default_curr,
        "divFreq": int(meta.get("divFreq", 4 if country == "US" else 1)),
        "roe": None,
        "volatility": None,
        "beta": None,
        "pb": None,
        "pe": None,
        "ps": None,
        "eps": None,
        "evEbit": None,
        "netDebtEbitda": None,
        "leverage": int(meta.get("leverage", 80 if country == "US" else 70)),
        "marketCap": "—",
        "marketCapSek": None,
        "rateDiscount": bool(meta.get("rateDiscount", country == "US")),
        "d1": None,
        "w1": None,
        "m1": None,
        "m3": None,
        "m6": None,
        "ytd": None,
        "y1": None,
        "y3": None,
        "y5": None,
    }


def create_default_etf(next_id: int, name: str, symbol: str, meta: Dict[str, Any]) -> Dict[str, Any]:
    country = meta.get("country") or ("SE" if symbol.upper().endswith(".ST") else ("DE" if symbol.upper().endswith(".DE") else "US"))
    default_curr = "SEK" if country == "SE" else ("EUR" if country == "DE" else "USD")
    return {
        "id": next_id,
        "name": name,
        "country": country,
        "category": meta.get("category") or "Equity Index",
        "group": meta.get("group") or "Equity Index & Sustainability",
        "divYield": float(meta.get("divYield", 0.0)),
        "price": None,
        "d1Change": None,
        "bid": None,
        "ask": None,
        "high": None,
        "low": None,
        "volume": None,
        "updatedAt": None,
        "currency": meta.get("currency") or default_curr,
        "direction": meta.get("direction") or "Long",
        "leverageFactor": meta.get("leverageFactor") or "1x",
        "fee": float(meta.get("fee", 0.25)),
        "spread": float(meta.get("spread", 0.05)),
        "d1": None,
        "w1": None,
        "m1": None,
        "m3": None,
        "m6": None,
        "ytd": None,
        "y1": None,
        "y3": None,
        "y5": None,
    }


def create_default_fund(next_id: int, name: str, meta: Dict[str, Any]) -> Dict[str, Any]:
    cat = meta.get("category") or "Global"
    return {
        "id": next_id,
        "name": name,
        "list": meta.get("list") or ("Small Cap Funds" if cat == "Small Cap" else "Funds"),
        "category": cat,
        "nav": meta.get("nav"),
        "fee": float(meta.get("fee", 0.40)),
        "sharpe": meta.get("sharpe"),
        "rating": meta.get("rating"),
        "risk": int(meta.get("risk", 4)),
        "d1": meta.get("d1"),
        "w1": meta.get("w1"),
        "m1": meta.get("m1"),
        "m3": meta.get("m3"),
        "m6": meta.get("m6"),
        "ytd": meta.get("ytd"),
        "y1": meta.get("y1"),
        "y3": meta.get("y3"),
        "y5": meta.get("y5"),
        "updatedAt": meta.get("updatedAt") or dt.date.today().isoformat(),
    }


def safe_round(val: Any, decimals: int = 2) -> Optional[float]:
    """Rounds valid finite floats; returns None for NaN/None/inf."""
    if val is None:
        return None
    try:
        num = float(val)
        if math.isnan(num) or math.isinf(num):
            return None
        return round(num, decimals)
    except (TypeError, ValueError):
        return None


def calc_period_return(hist, target_date: dt.date) -> Optional[float]:
    if hist is None or hist.empty or len(hist) < 2:
        return None
    latest_close = float(hist["Close"].iloc[-1])
    dates = [ts.date() for ts in hist.index]
    past_idx = None
    for i in range(len(dates) - 2, -1, -1):
        if dates[i] <= target_date:
            past_idx = i
            break
    if past_idx is None:
        return None
    base_close = float(hist["Close"].iloc[past_idx])
    if base_close <= 0:
        return None
    return round(((latest_close / base_close) - 1.0) * 100.0, 2)


def calc_ytd_return(hist) -> Optional[float]:
    if hist is None or hist.empty or len(hist) < 2:
        return None
    latest_date = hist.index[-1].date()
    prev_year_end = dt.date(latest_date.year - 1, 12, 31)
    return calc_period_return(hist, prev_year_end)


def compute_trend_fields(hist) -> Dict[str, Any]:
    """
    Entry-timing data from up to 10 years of daily closes:
      ddHigh      % below the 52-week high (0 or negative)
      vs200       % above/below the 200-day average
      seasonIdx   12 values (Jan..Dec): average % that month's price sat above/below
                  its own year's trend line. Negative = typically cheap that month.
      lowMonth    month number (1-12) with the lowest seasonIdx
      lowRate     % of years in which lowMonth was one of that year's 3 cheapest months
                  (pure chance would be 25%)
      seasonYears number of full years used
    Seasonal patterns in single stocks are often noise, so treat lowRate/seasonYears
    as the confidence level and never rely on them alone.
    """
    out: Dict[str, Any] = {}
    try:
        import numpy as np
        close = hist["Close"].dropna()
        close = close[close > 0]
        if len(close) < 30:
            return out
        last = float(close.iloc[-1])
        hi52 = float(close.tail(252).max())
        out["ddHigh"] = safe_round((last / hi52 - 1.0) * 100.0, 1)
        if len(close) >= 200:
            out["vs200"] = safe_round((last / float(close.tail(200).mean()) - 1.0) * 100.0, 1)

        monthly = close.groupby([close.index.year, close.index.month]).last()
        now = dt.date.today()
        if (now.year, now.month) in monthly.index:
            monthly = monthly.drop((now.year, now.month))
        resid_by_month: Dict[int, List[float]] = {m: [] for m in range(1, 13)}
        low3_hits: Dict[int, int] = {m: 0 for m in range(1, 13)}
        years = 0
        for year in sorted({y for y, _ in monthly.index}):
            ym = monthly[[idx for idx in monthly.index if idx[0] == year]]
            if len(ym) < 10:
                continue
            y = np.log(ym.values.astype(float))
            x = np.arange(len(y))
            slope, icpt = np.polyfit(x, y, 1)
            resid = y - (slope * x + icpt)
            months = [m for _, m in ym.index]
            years += 1
            for m, r in zip(months, resid):
                resid_by_month[m].append(float(r))
            for m in [months[i] for i in np.argsort(resid)[:3]]:
                low3_hits[m] += 1
        if years >= 5:
            idx = [round(float(np.mean(resid_by_month[m])) * 100.0, 1) if resid_by_month[m] else None for m in range(1, 13)]
            valid = [(v, i + 1) for i, v in enumerate(idx) if v is not None]
            if valid:
                low_month = min(valid)[1]
                out["seasonIdx"] = idx
                out["lowMonth"] = low_month
                out["lowRate"] = int(round(low3_hits[low_month] / years * 100))
                out["seasonYears"] = years
    except Exception:
        return out
    return out


def compute_history_fields(hist) -> Dict[str, Any]:
    """
    Compact price history for the dashboard charts:
      histStart  first month of histM, as "YYYY-MM"
      histM      month-end closes (up to ~120 values, oldest first)
      histW      roughly weekly closes for the last year (about 50 values)
    """
    out: Dict[str, Any] = {}
    try:
        close = hist["Close"].dropna()
        close = close[close > 0]
        if len(close) < 30:
            return out
        monthly = close.groupby([close.index.year, close.index.month]).last()
        first = monthly.index[0]
        out["histStart"] = f"{first[0]}-{first[1]:02d}"
        out["histM"] = [safe_round(float(v), 2) for v in monthly.values]
        out["histW"] = [safe_round(float(v), 2) for v in close.tail(252).values[::-1][::5][::-1]]
    except Exception:
        return {}
    return out


def _naive_index(idx):
    return idx.tz_localize(None) if getattr(idx, "tz", None) is not None else idx


def compute_quality_fields(hist, divs, info: Dict[str, Any], is_stock: bool, patch: Dict[str, Any]) -> Dict[str, Any]:
    """
    Quality and total-return fields:
      y1T/y3T/y5T/y10T  total return % with dividends reinvested on the ex-date
      maxDD             worst peak-to-trough fall in the last 10 years (negative %)
      payoutRatio       dividends as % of earnings (Yahoo, else dividend / EPS)
      divGrowth5y       compound yearly dividend growth over the last 5 full calendar years
      divYearsUp        consecutive full calendar years with a higher total dividend
      divCuts10y        calendar years in the last 10 where the dividend fell more than 10%
    Dividend totals by calendar year can be distorted by special dividends or a shifted
    payment date, so treat divGrowth5y / divYearsUp as a guide and check the payout history.
    """
    out: Dict[str, Any] = {}
    try:
        import numpy as np
        import pandas as pd

        close = hist["Close"].dropna()
        close = close[close > 0]
        if len(close) < 30:
            return out
        idx = _naive_index(close.index)
        closes = close.values.astype(float)

        # ---- total return index (dividends reinvested at the previous close)
        factor = np.ones(len(close))
        yearly: Dict[int, float] = {}
        if divs is not None and len(divs) > 0:
            d_idx = _naive_index(divs.index)
            for ts, amount in zip(d_idx, divs.values):
                amt = float(amount)
                if amt <= 0:
                    continue
                yearly[ts.year] = yearly.get(ts.year, 0.0) + amt
                pos = int(idx.searchsorted(ts))
                if 0 < pos < len(idx):
                    factor[pos:] *= 1.0 + amt / closes[pos - 1]
        tr = pd.DataFrame({"Close": closes * factor}, index=close.index)
        today = close.index[-1].date()
        for key, years in (("y1T", 1), ("y3T", 3), ("y5T", 5), ("y10T", 10)):
            val = calc_period_return(tr, today - dt.timedelta(days=365 * years))
            if val is not None:
                out[key] = val

        # ---- worst drawdown
        peak = np.maximum.accumulate(closes)
        out["maxDD"] = round(float((closes / peak - 1.0).min() * 100.0), 1)

        # ---- dividend track record (complete calendar years only)
        if yearly:
            full = {y: v for y, v in yearly.items() if y < today.year}
            if len(full) >= 3:
                last = max(full)
                base = full.get(last - 5)
                if base and base > 0 and full.get(last, 0) > 0:
                    out["divGrowth5y"] = round(((full[last] / base) ** (1.0 / 5.0) - 1.0) * 100.0, 1)
                up = 0
                y = last
                while y - 1 in full and full[y] >= full[y - 1] * 1.001:
                    up += 1
                    y -= 1
                out["divYearsUp"] = up
                cuts = 0
                for y in range(last - 9, last + 1):
                    if y in full and y - 1 in full and full[y] < full[y - 1] * 0.9:
                        cuts += 1
                out["divCuts10y"] = cuts

        # ---- payout ratio (stocks only)
        if is_stock:
            pr = info.get("payoutRatio")
            if pr is not None:
                pr_pct = safe_round(float(pr) * 100.0, 1)
                if pr_pct is not None and 0 <= pr_pct <= 1000:
                    out["payoutRatio"] = pr_pct
            elif patch.get("divAmount") and patch.get("eps") and float(patch["eps"]) > 0:
                fin, cur = info.get("financialCurrency"), info.get("currency")
                if fin and cur and fin == cur:
                    out["payoutRatio"] = round(float(patch["divAmount"]) / float(patch["eps"]) * 100.0, 1)
    except Exception:
        return out
    return out


_FX_CACHE: Dict[Tuple[str, str], Optional[float]] = {}


def get_fx_rate(from_cur: str, to_cur: str) -> Optional[float]:
    """Latest Yahoo rate: how many `to_cur` one `from_cur` buys. None if unavailable."""
    key = (from_cur, to_cur)
    if _FX_CACHE.get(key) is None:
        rate = None
        try:
            close = yf.Ticker(f"{from_cur}{to_cur}=X").history(period="5d")["Close"].dropna()
            if len(close) and float(close.iloc[-1]) > 0:
                rate = float(close.iloc[-1])
        except Exception:
            rate = None
        _FX_CACHE[key] = rate
    return _FX_CACHE[key]


def major_currency(cur: str) -> str:
    """'GBp' and 'GBX' (pence) -> 'GBP'. Other codes unchanged, in capitals."""
    return "GBP" if cur in ("GBp", "GBX", "GBx") else str(cur).upper()


def statement_fx(info: Dict[str, Any]) -> Optional[float]:
    """
    Yahoo divides the share price by book value and sales WITHOUT converting currency, so
    P/B and P/S are far too high for companies that trade in SEK but report in USD or EUR
    (e.g. ABB, Nordea). Divide those ratios by this rate to correct them.
    Returns 1.0 when no conversion is needed and None when the rate is unknown.
    """
    cur, fin = info.get("currency"), info.get("financialCurrency")
    if not cur or not fin or str(cur).upper() == str(fin).upper():
        return 1.0
    if str(cur) != str(cur).upper():  # quoted in a minor unit such as pence (GBp)
        return None
    return get_fx_rate(str(fin), str(cur))


def fetch_operating_profit(ticker) -> Optional[float]:
    """
    Operating profit for the last 12 months (else the last full year), in the reporting
    currency. Uses the company's reported figure first: Yahoo's own "EBIT" row is pretax
    profit plus interest, so it also contains financial gains and losses.
    Banks and investment companies have none of these rows and return None.
    """
    for attr in ("ttm_income_stmt", "income_stmt"):
        try:
            stmt = getattr(ticker, attr)
            if stmt is None or stmt.empty:
                continue
            latest = stmt[max(stmt.columns)]
        except Exception:
            continue
        for row in ("Total Operating Income As Reported", "Operating Income", "EBIT"):
            val = safe_round(latest.get(row), 0)
            if val:
                return val
    return None


def compute_ev_ebit(info: Dict[str, Any], fx: Optional[float], ebit: Optional[float]) -> Optional[float]:
    """
    (market value + debt - cash) / operating profit, all in the reporting currency.
    Yahoo's enterpriseValue is not used because it adds debt in the reporting currency to a
    market value in the trading currency. Negative means the company makes an operating loss.
    """
    cap, debt, cash = info.get("marketCap"), info.get("totalDebt"), info.get("totalCash")
    if not cap or debt is None or cash is None or not fx or not ebit:
        return None
    ev = float(cap) / fx + float(debt) - float(cash)
    return safe_round(ev / ebit, 2) if ev > 0 else None


def fill_missing_close(hist, info: Dict[str, Any]):
    """
    Before a market opens, Yahoo's newest daily row can lack its closing price (seen for US
    stocks). Takes it from the quote when that is from the same day, and drops any other day
    without a close, so the latest row always has a price.
    """
    close = safe_round(info.get("regularMarketPrice"), 4)
    stamp = info.get("regularMarketTime")
    if math.isnan(float(hist["Close"].iloc[-1])) and close and stamp:
        quote_day = dt.datetime.fromtimestamp(int(stamp), tz=hist.index.tz).date()
        if quote_day == hist.index[-1].date():
            hist = hist.copy()
            hist.iloc[-1, hist.columns.get_loc("Close")] = close
    return hist[hist["Close"].notna()]


def drop_price_glitches(hist, symbol: str = ""):
    """
    Removes days where Yahoo's price is 8 times too high or low compared with the days after it,
    e.g. EUR prices mixed into a SEK series. Walks back from today's level (median of the last
    15 days). Real one-day moves are never that large, and Yahoo already adjusts for splits.
    """
    closes = [float(c) for c in hist["Close"]]
    recent = sorted(c for c in closes[-15:] if c > 0)
    if not recent:
        return hist
    ref, keep = recent[len(recent) // 2], [True] * len(closes)
    for i in range(len(closes) - 1, -1, -1):
        c = closes[i]
        if c != c or c <= 0:
            continue
        if c / ref >= 8 or ref / c >= 8:
            keep[i] = False
        else:
            ref = c
    if not all(keep):
        print(f"  Note: ignored {keep.count(False)} day(s) with impossible prices for {symbol}")
    return hist[keep]


def fetch_yahoo_patch(symbol: str, is_stock: bool, is_new: bool = False, name: str = "") -> Dict[str, Any]:
    """
    Fetches live quote, intraday high/low, fundamentals, dividend frequency, and
    1D-5Y returns for a single Yahoo Finance symbol.
    """
    ticker = yf.Ticker(symbol)
    hist = ticker.history(period="10y", auto_adjust=False)
    if hist is None or hist.empty:
        return {}
    try:
        info = ticker.info or {}
    except Exception:
        info = {}
    hist = fill_missing_close(hist, info)
    if hist.empty:
        return {}
    hist = drop_price_glitches(hist, symbol)

    patch: Dict[str, Any] = {}
    last_row = hist.iloc[-1]
    last_close = safe_round(last_row["Close"], 3 if float(last_row["Close"]) < 30 else 2)
    day_high = safe_round(last_row["High"], 3 if float(last_row["High"]) < 30 else 2)
    day_low = safe_round(last_row["Low"], 3 if float(last_row["Low"]) < 30 else 2)

    if last_close is not None:
        patch["price"] = last_close
    if day_high is not None:
        patch["high"] = day_high
    if day_low is not None:
        patch["low"] = day_low

    vol = last_row.get("Volume")
    if vol is not None and not math.isnan(float(vol)) and float(vol) > 0:
        patch["volume"] = int(float(vol))

    if len(hist) >= 2:
        prev_close = float(hist["Close"].iloc[-2])
        curr_close = float(hist["Close"].iloc[-1])
        if prev_close > 0:
            patch["d1"] = round(((curr_close / prev_close) - 1.0) * 100.0, 2)
            patch["d1Change"] = round(curr_close - prev_close, 3 if curr_close < 30 else 2)

    today = hist.index[-1].date()
    period_map = {
        "w1": today - dt.timedelta(days=7),
        "m1": today - dt.timedelta(days=30),
        "m3": today - dt.timedelta(days=91),
        "m6": today - dt.timedelta(days=182),
        "y1": today - dt.timedelta(days=365),
        "y3": today - dt.timedelta(days=365 * 3),
        "y5": today - dt.timedelta(days=365 * 5),
    }
    for field_key, target_dt in period_map.items():
        ret_val = calc_period_return(hist, target_dt)
        if ret_val is not None:
            patch[field_key] = ret_val

    ytd_val = calc_ytd_return(hist)
    if ytd_val is not None:
        patch["ytd"] = ytd_val

    if len(hist) >= 30:
        daily_rets = hist["Close"].pct_change().dropna().tail(252)
        if len(daily_rets) >= 20:
            vol_pct = float(daily_rets.std()) * math.sqrt(252) * 100.0
            rounded_vol = safe_round(vol_pct, 2)
            if rounded_vol is not None and is_stock:
                patch["volatility"] = rounded_vol

    if info.get("currency"):
        patch["currency"] = info["currency"]
        if str(info["currency"]).upper() == "USD":
            patch["country"] = "US"

    if is_new and is_stock:
        patch["sector"] = infer_stock_sector(name, info.get("sector"))

    bid = safe_round(info.get("bid"), 3 if (last_close or 100) < 30 else 2)
    ask = safe_round(info.get("ask"), 3 if (last_close or 100) < 30 else 2)
    if bid is not None and bid > 0:
        patch["bid"] = bid
    if ask is not None and ask > 0:
        patch["ask"] = ask

    try:
        paid = ticker.dividends
        paid = paid[paid.index > hist.index[-1] - dt.timedelta(days=365)] if paid is not None and len(paid) else None
    except Exception:
        paid = None  # unknown, so leave the dividend fields below as they are
    if paid is not None:
        # exDates: each ex-dividend date of the last 12 months; exAmts: the amount per share paid
        # on each (same order, in the price currency), so the dividend calendar can tell a big
        # payment from a small one.
        per_day = {}
        for ts, amount in paid.items():
            day = ts.date().isoformat()
            per_day[day] = per_day.get(day, 0.0) + float(amount or 0.0)
        patch["exDates"] = sorted(per_day)
        patch["exAmts"] = [round(per_day[d], 4) for d in patch["exDates"]]

    # Yahoo gives the yearly dividend for London shares in pounds, but their price and payouts in pence.
    pence = info.get("currency") in ("GBp", "GBX", "GBx")
    div_rate = safe_round(info.get("dividendRate"), 4)
    if div_rate is not None:
        div_rate = round(div_rate * (100 if pence else 1), 2)
    if div_rate is not None and div_rate >= 0:
        if is_stock:
            patch["divAmount"] = div_rate
        if last_close and last_close > 0:
            patch["divYield"] = round((div_rate / last_close) * 100.0, 2)
    else:
        raw_dy = safe_round(info.get("dividendYield"), 4)
        if raw_dy is not None and raw_dy >= 0:
            patch["divYield"] = round(raw_dy * 100.0 if raw_dy < 0.35 else raw_dy, 2)
        if is_stock and last_close and (paid is not None or patch.get("divYield") == 0):
            # No announced yearly dividend: use what was paid in the last 12 months, so that
            # amount and yield always describe the same dividend
            amount = float(paid.sum()) if paid is not None else 0.0
            patch["divAmount"] = round(amount, 2)
            patch["divYield"] = round(amount / last_close * 100.0, 2)
            if amount == 0:
                patch["divFreq"] = 0

    if is_stock:
        try:
            divs = ticker.dividends
            if divs is not None and not divs.empty:
                cutoff = hist.index[-1] - dt.timedelta(days=380)
                recent_divs = divs[divs.index >= cutoff]
                cnt = len(recent_divs)
                if cnt >= 11:
                    patch["divFreq"] = 12
                elif cnt >= 4:
                    patch["divFreq"] = 4
                elif cnt in (2, 3):
                    patch["divFreq"] = 2
                elif cnt == 1:
                    patch["divFreq"] = 1
            elif patch.get("divYield", 0) == 0:
                patch["divFreq"] = 0
        except Exception:
            pass

    if not is_stock and is_new:
        raw_fee = safe_round(info.get("netExpenseRatio") or info.get("annualReportExpenseRatio"), 4)
        if raw_fee is not None and raw_fee > 0:
            patch["fee"] = round(raw_fee * 100.0 if raw_fee < 0.05 else raw_fee, 2)
        if patch.get("divYield", 0) >= 2.0:
            patch["category"] = "Dividend"
            patch["group"] = "Dividend & Options"

    if is_stock:
        pe = safe_round(info.get("trailingPE"), 2)
        fx = statement_fx(info)
        pb_raw, ps_raw = safe_round(info.get("priceToBook"), 6), safe_round(info.get("priceToSalesTrailing12Months"), 6)
        pb = safe_round(pb_raw / fx, 2) if pb_raw is not None and fx else None
        ps = safe_round(ps_raw / fx, 2) if ps_raw is not None and fx else None
        if fx is None:  # blank is better than keeping a ratio in mixed currencies
            patch["pb"] = patch["ps"] = None
        eps = safe_round(info.get("trailingEps"), 2)
        beta = safe_round(info.get("beta"), 2)

        if pe is not None:
            patch["pe"] = pe
        if pb is not None:
            patch["pb"] = pb
        if ps is not None:
            patch["ps"] = ps
        if eps is not None:
            patch["eps"] = eps
        if beta is not None:
            patch["beta"] = beta

        roe_raw = info.get("returnOnEquity")
        if roe_raw is not None:
            roe_pct = safe_round(float(roe_raw) * 100.0, 2)
            if roe_pct is not None:
                patch["roe"] = roe_pct

        # Always written, so a missing figure shows as blank instead of an old number
        patch["evEbit"] = compute_ev_ebit(info, fx, fetch_operating_profit(ticker))

        tot_debt = info.get("totalDebt")
        tot_cash = info.get("totalCash")
        ebitda = info.get("ebitda")
        if tot_debt is not None and tot_cash is not None and ebitda and float(ebitda) != 0:
            nd_ebitda = safe_round((float(tot_debt) - float(tot_cash)) / float(ebitda), 2)
            if nd_ebitda is not None:
                patch["netDebtEbitda"] = nd_ebitda

        mkt_cap = info.get("marketCap")
        if mkt_cap and float(mkt_cap) > 0:
            m_millions = int(round(float(mkt_cap) / 1_000_000.0))
            curr = major_currency(info.get("currency") or "SEK")  # London prices are in pence, the market value in pounds
            patch["marketCap"] = f"{m_millions:,} M{curr}"
            rate = 1.0 if curr == "SEK" else (get_fx_rate(curr, "SEK") or {"USD": 10.5, "EUR": 11.4}.get(curr))
            if rate:
                patch["marketCapSek"] = int(round(m_millions * rate))

    try:
        all_divs = ticker.dividends
    except Exception:
        all_divs = None
    patch.update(compute_quality_fields(hist, all_divs, info, is_stock, patch))
    patch.update(compute_trend_fields(hist))
    patch.update(compute_history_fields(hist))
    patch["updatedAt"] = dt.datetime.now().strftime("%Y-%m-%d %H:%M")
    patch["_priceDate"] = today.isoformat()
    return patch


TOP_HOLDINGS_EVERY_DAYS = 7  # a fund's biggest holdings change slowly, so they are fetched once a week


def refresh_top_holdings(obj: Dict[str, Any], symbol: str) -> None:
    """Adds the fund's or ETF's ten biggest holdings, for the fund overlap check on My Portfolio:
    "top" is a list of [symbol, name, percent of the fund] and "topAt" the day it was fetched.
    Keeps the old list when Yahoo has none or the last one is less than a week old."""
    if not symbol:
        return
    today = dt.date.today()
    try:
        if (today - dt.date.fromisoformat(str(obj.get("topAt", "")))).days < TOP_HOLDINGS_EVERY_DAYS:
            return
    except ValueError:
        pass
    try:
        df = yf.Ticker(symbol).funds_data.top_holdings
    except Exception:
        return
    if df is None or getattr(df, "empty", True):
        return
    df = df.reset_index()
    top = []
    for _, row in df.iterrows():
        pct = safe_round(float(row.get("Holding Percent") or 0) * 100, 2)
        name = str(row.get("Name") or "").strip()
        if pct and pct > 0 and name:
            top.append([str(row.get("Symbol") or "").strip(), name, pct])
    if top:
        obj["top"] = top[:10]
        obj["topAt"] = today.isoformat()


# =============================================================================
# 4. OPTIONAL MANUAL OVERRIDES (FOR SWEDISH FUNDS & AVANZA LTV RULES)
# =============================================================================
def load_or_create_overrides(overrides_path: Path) -> Dict[str, Dict[str, Any]]:
    """
    Loads manual_overrides.json if present, or creates a starter template so you
    can maintain Swedish mutual funds or add brand-new mutual funds cleanly.
    """
    if not overrides_path.exists():
        starter = {
            "_comment": "Override existing securities OR add brand-new mutual funds by setting 'assetType': 'Fund'.",
            "Example Fund A SEK": {
                "assetType": "Fund",
                "category": "Global",
                "fee": 0.2,
                "nav": 100.0
            }
        }
        overrides_path.write_text(json.dumps(starter, ensure_ascii=False, indent=2), encoding="utf-8")
        return {}

    raw = json.loads(overrides_path.read_text(encoding="utf-8"))
    return {k: v for k, v in raw.items() if not k.startswith("_") and isinstance(v, dict)}


# =============================================================================
# 5. AUTOMATIC LISTS OF THE LARGEST US, SWEDISH AND EUROPEAN COMPANIES
# =============================================================================
LEGAL_ENDINGS = (r"(,?\s+(Incorporated|Inc\.?|Corporation|Corp\.?|(and |& )?Company|PBC|Holdings?|& Co\.?|"
                 r"AB \(publ\)|\(publ\)|AB|plc|PLC|p\.l\.c\.|AG|SE|S\.A\.|SA|N\.V\.|NV|ASA|A/S|Oyj|Abp|"
                 r"S\.p\.A\.|SpA|Ltd\.?|Limited|Société Européenne|Societas Europaea))$")


def short_company_name(long_name: str) -> str:
    """'The Coca-Cola Company' -> 'Coca-Cola', 'Atlas Copco AB (publ)' -> 'Atlas Copco', 'Shell plc' -> 'Shell'."""
    name = re.sub(r"^(The|AB|Aktiebolaget|Telefonaktiebolaget)\s+", "", long_name.strip())
    while True:
        shorter = re.sub(LEGAL_ENDINGS, "", name).rstrip(" ,-")
        if not shorter or shorter == name:
            return name
        name = shorter


def company_key(name: str) -> str:
    """
    Rough name for spotting the same company on two exchanges or lists:
    'Nordea Bank Abp' and 'Nordea' -> 'nordea', 'Wärtsilä Oyj Abp' and 'Wärtsilä B' -> 'wartsila'.
    """
    plain = unicodedata.normalize("NFKD", short_company_name(name)).encode("ascii", "ignore").decode().lower()
    words = re.sub(r"[^a-z0-9 ]", " ", plain).split()
    drop = {"a", "b", "c", "r", "ser", "bank", "group", "holding", "holdings"}  # share classes and filler words
    return " ".join(w for w in words if w not in drop)


def screen_market(region: str, exchanges: List[str]) -> List[Dict[str, Any]]:
    """Yahoo's list of shares on one market, largest market value first."""
    parts = [yf.EquityQuery("eq", ["region", region]),
             yf.EquityQuery("is-in", ["exchange", *exchanges]) if len(exchanges) > 1
             else yf.EquityQuery("eq", ["exchange", exchanges[0]])]
    if region == "us":
        parts.append(yf.EquityQuery("gt", ["intradaymarketcap", 10_000_000_000]))
    size = 250 if region == "us" else 100
    return yf.screen(yf.EquityQuery("and", parts), sortField="intradaymarketcap", sortAsc=False, size=size)["quotes"]


def find_top_stocks(lst: Dict[str, Any], foreign: Dict[str, str], known: set, keys: set) -> List[Tuple[str, str]]:
    """
    (symbol, company name) for the largest companies on the list's markets, biggest first.
    Keeps one share class per company (the most traded) and skips preferred shares, which
    have no market value in Yahoo's list. Market values in other currencies are compared in USD.
    A company based in another country (e.g. a US company also listed in Frankfurt) is
    skipped and remembered in `foreign`, so it is not looked up again. Symbols already followed
    (`known`) count towards the list. Other listings of companies already followed (same
    company_key, e.g. Apple in Frankfurt or AstraZeneca in London) are left out.
    """
    candidates: List[Tuple[float, str, Dict[str, Any], List[str]]] = []
    for region, (exchanges, home_countries) in lst["markets"].items():
        companies: Dict[str, Dict[str, Any]] = {}
        for q in screen_market(region, exchanges):
            name = q.get("longName") or q.get("shortName")
            if not name or not q.get("marketCap") or q.get("quoteType") != "EQUITY":
                continue
            best = companies.get(name)
            if best is None:
                companies[name] = q
            elif q["symbol"] in known or (best["symbol"] not in known and
                    (q.get("averageDailyVolume3Month") or 0) > (best.get("averageDailyVolume3Month") or 0)):
                companies[name] = q
        for name, q in companies.items():
            cur = major_currency(q.get("currency") or "USD")
            rate = 1.0 if cur == "USD" or len(lst["markets"]) == 1 else get_fx_rate(cur, "USD")
            if rate:
                candidates.append((float(q["marketCap"]) * rate, name, q, home_countries))
    candidates.sort(key=lambda c: c[0], reverse=True)
    found: List[Tuple[str, str]] = []
    for _cap, name, q, home_countries in candidates:
        if len(found) >= lst["count"]:
            break
        symbol = q["symbol"]
        if symbol in foreign or (symbol not in known and company_key(name) in keys):
            continue
        if symbol not in known:
            try:
                country = (yf.Ticker(symbol).info or {}).get("country")
            except Exception:
                country = None
            if not country:
                continue  # unknown today: try again at the next run
            if country not in home_countries:
                foreign[symbol] = country
                continue
        found.append((symbol, name))
    return found


def save_auto_list(path: Path, rows: List[Dict[str, Any]], foreign: Dict[str, str]) -> None:
    body = ('{\n"stocks": [\n' + ",\n".join(json.dumps(r, ensure_ascii=False) for r in rows)
            + '\n],\n"foreign": ' + json.dumps(foreign, ensure_ascii=False) + "\n}\n")
    tmp = path.with_suffix(".json.tmp")
    tmp.write_text(body, encoding="utf-8", newline="\n")
    os.replace(tmp, path)


def load_auto_lists(folder: Path, stocks: List[Dict[str, Any]], other_ids: set) -> Tuple[List[Dict[str, Any]], List[str]]:
    """
    Returns the saved companies of every list in AUTO_LISTS ({id, symbol, name}) plus any new
    ones in today's top lists, and the labels of the lists that could not be looked up today.
    Ids and names are saved and never change, because holdings and watchlists point to them.
    """
    saved = {}
    for lst in AUTO_LISTS:
        path = folder / lst["file"]
        data: Dict[str, Any] = {"stocks": [], "foreign": {}}
        if path.exists():
            data = json.loads(path.read_text(encoding="utf-8"))  # a damaged file must stop the run, not renumber
        saved[lst["file"]] = data
    all_rows = [r for d in saved.values() for r in d["stocks"]]
    # Shared by all lists, so the same company is never added twice.
    known = {r["symbol"] for r in all_rows} | {unpack_ticker_entry(e)[0] for e in STOCK_TICKERS.values()}
    names = {n.lower() for n in STOCK_TICKERS} | {r["name"].lower() for r in all_rows} | {s["name"].lower() for s in stocks}
    keys = {company_key(n) for n in names} - {""}
    used = {r["id"] for r in all_rows} | {s["id"] for s in stocks} | other_ids
    by_hand_names, listed = {n.lower() for n in STOCK_TICKERS}, {r["id"] for r in all_rows}
    failed: List[str] = []
    for lst in AUTO_LISTS:
        data = saved[lst["file"]]
        rows, foreign = data["stocks"], data["foreign"]
        if lst["count"] <= 0:
            continue
        first, last = lst["first_id"], lst["first_id"] + AUTO_ID_SPAN - 1
        before = json.dumps(data)
        try:
            top = find_top_stocks(lst, foreign, known, keys)
        except Exception as err:
            print(f"Warning: could not look up the largest {lst['label']} companies ({err}). Using the saved list.")
            failed.append(lst["label"])
            continue
        next_id = max([first - 1, *(i for i in used if first <= i <= last)]) + 1
        # Companies of this list that are in the data but not in its file. Happens when Git put back an older
        # file: they get their old id and name again instead of being added a second time.
        lost = {s["name"].lower(): s for s in stocks
                if first <= s["id"] <= last and s["id"] not in listed and s["name"].lower() not in by_hand_names}
        for symbol, long_name in top:
            if symbol in known:
                continue
            name = short_company_name(long_name)
            old = lost.pop(name.lower(), None) or lost.pop(f"{name} ({symbol})".lower(), None)
            if old:
                rows.append({"id": old["id"], "symbol": symbol, "name": old["name"]})
                known.add(symbol)
                listed.add(old["id"])
                print(f"Back in the {lst['label']} list: {old['name']} ({symbol})")
                continue
            if company_key(name) in keys:
                continue  # already followed under another symbol, e.g. its Stockholm listing
            if name.lower() in names:
                name = f"{name} ({symbol})"
            while next_id in used:
                next_id += 1
            if next_id > last:
                print(f"Warning: the {lst['label']} list has no free ids left.")
                break
            rows.append({"id": next_id, "symbol": symbol, "name": name})
            known.add(symbol)
            names.add(name.lower())
            keys.add(company_key(name))
            used.add(next_id)
            listed.add(next_id)
            next_id += 1
            print(f"New {lst['label']} company: {name} ({symbol})")
        if json.dumps(data) != before:
            save_auto_list(folder / lst["file"], rows, foreign)
    return [r for d in saved.values() for r in d["stocks"]], failed


def differs_from_github(path: Path) -> bool:
    """True if the file has changes that are not pushed. False if they match or Git cannot tell."""
    git = shutil.which("git") or r"C:\Program Files\Git\cmd\git.exe"
    try:
        # A file that GitHub does not have yet counts as different once it has companies in it.
        if subprocess.run([git, "cat-file", "-e", f"origin/main:{path.name}"], cwd=path.parent, capture_output=True,
                          timeout=30, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0)).returncode != 0:
            return path.exists() and bool(json.loads(path.read_text(encoding="utf-8")).get("stocks"))
        # Compares with the last known state of GitHub, without going online. 1 = different.
        return subprocess.run([git, "diff", "--quiet", "origin/main", "--", path.name], cwd=path.parent, capture_output=True,
                              timeout=30, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0)).returncode == 1
    except (OSError, subprocess.SubprocessError):
        return False


def next_free_stock_id(stocks: List[Dict[str, Any]], reserved: set) -> int:
    """Next id for a stock added by hand: 101-200 first (201+ are ETFs), then from HAND_OVERFLOW_FIRST_ID."""
    low = max((s["id"] for s in stocks if s["id"] <= 200), default=100) + 1
    if low <= 200:
        return low
    taken = {*reserved, *(s["id"] for s in stocks)}
    new_id = max([HAND_OVERFLOW_FIRST_ID - 1, *(i for i in taken if HAND_OVERFLOW_FIRST_ID <= i < 900001)]) + 1
    while new_id in taken:
        new_id += 1
    return new_id


def lock_updater(folder: Path):
    """Stops two updates (Refresh button and scheduled task) from writing the files at once."""
    handle = open(folder / "updater.lock", "a+")
    try:
        import msvcrt
        handle.seek(0)
        msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
    except ImportError:
        pass  # not Windows
    except OSError:
        raise SystemExit("Another update is already running. Try again in a few minutes.")
    return handle  # released when the program ends


# =============================================================================
# 6. BACKUP & MAIN EXECUTION PIPELINE
# =============================================================================
def saved_in_git(path: Path) -> bool:
    """True if the last commit holds exactly this version of the file, so no copy is needed."""
    git = shutil.which("git") or r"C:\Program Files\Git\cmd\git.exe"
    try:
        # A file that GitHub does not have yet counts as different once it has companies in it.
        if subprocess.run([git, "cat-file", "-e", f"origin/main:{path.name}"], cwd=path.parent, capture_output=True,
                          timeout=30, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0)).returncode != 0:
            return path.exists() and bool(json.loads(path.read_text(encoding="utf-8")).get("stocks"))
        for args in (["ls-files", "--error-unmatch"], ["diff", "--quiet", "HEAD"]):
            if subprocess.run([git, *args, "--", path.name], cwd=path.parent, capture_output=True, timeout=30).returncode != 0:
                return False
        return True
    except (OSError, subprocess.SubprocessError):
        return False


def create_backup(html_path: Path, backup_dir: Path, keep_last: int = 10) -> Optional[Path]:
    """Copies the file to backups/, unless Git already has this version."""
    if saved_in_git(html_path):
        return None
    backup_dir.mkdir(parents=True, exist_ok=True)
    ts = dt.datetime.now().strftime("%Y-%m-%d_%H%M%S")
    backup_file = backup_dir / f"{html_path.stem}_{ts}{html_path.suffix}"
    shutil.copy2(html_path, backup_file)

    existing = sorted(backup_dir.glob(f"{html_path.stem}_*{html_path.suffix}"))
    for old_file in existing[:-keep_last]:
        old_file.unlink(missing_ok=True)

    return backup_file


def live_fx_rates(rows: List[Dict[str, Any]]) -> Dict[str, float]:
    """SEK per unit for USD, EUR, NOK, DKK (home currencies the dashboard can show) and every other currency
    a stock or ETF trades in, e.g. {"USDSEK": 10.5}."""
    homes = ["USD", "EUR", "NOK", "DKK"]
    currencies = [*homes, *sorted({major_currency(r.get("currency") or "SEK") for r in rows} - {"SEK", *homes})]
    rates = {f"{c}SEK": get_fx_rate(c, "SEK") for c in currencies}
    return {pair: round(rate, 4) for pair, rate in rates.items() if rate}


def write_data_files(folder: Path, stocks, funds, etfs, meta: Dict[str, Any]) -> Tuple[Path, Path]:
    """Writes data.json (for Python tools) and data.js (loaded by the dashboard, works from file://)."""
    now = dt.datetime.now()
    payload = {
        "schema": 2,
        "generatedAt": now.strftime("%Y-%m-%d %H:%M"),
        "generatedAtMs": int(time.time() * 1000),
        "meta": meta,
        "stocks": stocks,
        "funds": funds,
        "etfs": etfs,
    }
    text = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    json_path, js_path = folder / "data.json", folder / "data.js"
    if json_path.exists():
        shutil.copy2(json_path, folder / "data.prev.json")
    for path, body in ((json_path, text), (js_path, "window.DASHBOARD_DATA = " + text + ";\n")):
        tmp = path.with_suffix(path.suffix + ".tmp")
        tmp.write_text(body, encoding="utf-8")
        os.replace(tmp, path)
    return json_path, js_path


def load_data_json(path: Path):
    try:
        d = json.loads(path.read_text(encoding="utf-8"))
        if all(isinstance(d.get(k), list) for k in ("stocks", "funds", "etfs")):
            return d["stocks"], d["funds"], d["etfs"]
    except Exception as err:
        print(f"Warning: could not read {path.name} ({err}); falling back to the HTML snapshot.")
    return None


def main() -> None:
    parser = argparse.ArgumentParser(description="Permanently update index.html with live market data.")
    parser.add_argument("--html", default="", help="Path to dashboard HTML file (auto-detects if omitted)")
    parser.add_argument("--overrides", default="manual_overrides.json", help="Path to manual overrides JSON")
    parser.add_argument("--no-news", action="store_true", help="skip the news headlines (news.js)")
    parser.add_argument("--no-embed", action="store_true",
                        help="Do not rewrite the built-in snapshot (js/data-fallback.js); only write data.json and data.js")
    parser.add_argument("--from-html", action="store_true",
                        help="Start from the data embedded in the HTML even if data.json exists")
    args = parser.parse_args()

    if args.html:
        html_path = Path(args.html).resolve()
    else:
        candidates = [
            Path("dashboard.html"),
            Path("index.html"),
            Path("stock_fund_etf_analysis_dashboard_82_securities.html"),  # the old name
            *sorted(Path(".").glob("analysis_dashboard_*.html"), reverse=True),
        ]
        html_path = next((p.resolve() for p in candidates if p.exists()), Path("index.html").resolve())

    if not html_path.exists():
        raise SystemExit(f"Error: Could not find '{html_path}'. Run this script in the same folder as your dashboard HTML file.")

    lock = lock_updater(html_path.parent)  # noqa: F841  (kept open until the program ends)
    overrides_path = html_path.parent / args.overrides
    overrides = load_or_create_overrides(overrides_path)

    # The built-in snapshot lives in js/data-fallback.js; an exported single-file dashboard carries its own.
    snapshot_path = html_path
    original_html = html_path.read_text(encoding="utf-8")
    fallback_path = html_path.parent / "js" / "data-fallback.js"
    if 'src="js/data-fallback.js"' in original_html and fallback_path.exists():
        snapshot_path = fallback_path
        original_html = fallback_path.read_text(encoding="utf-8")
    loaded =None if args.from_html else load_data_json(html_path.parent / "data.json")
    if loaded:
        stocks, funds, etfs = loaded
        print("Starting from data.json (use --from-html to start from the HTML snapshot instead).")
    else:
        stocks = extract_dataset_from_html(original_html, "STOCKS_DATA")
        funds = extract_dataset_from_html(original_html, "FUNDS_DATA")
        etfs = extract_dataset_from_html(original_html, "ETFS_DATA")

    stocks_by_name = {s["name"].lower(): s for s in stocks}
    funds_by_name = {f["name"].lower(): f for f in funds}
    etfs_by_name = {e["name"].lower(): e for e in etfs}

    next_fund_id = max((f["id"] for f in funds), default=0) + 1
    next_etf_id = max((e["id"] for e in etfs), default=200) + 1

    updated_count = 0
    added_count = 0
    refreshed = set()  # names that received fresh Yahoo data in this run
    failures: List[Dict[str, str]] = []

    auto_stocks, lookups_failed = load_auto_lists(html_path.parent, stocks, {r["id"] for r in funds + etfs})
    us_ids = {r["name"]: r["id"] for r in auto_stocks}
    stock_tickers = {**STOCK_TICKERS, **{r["name"]: r["symbol"] for r in auto_stocks}}

    print(f"Scanning {len(stock_tickers)} stocks, {len(funds)} funds, and {len(ETF_TICKERS)} ETFs...")
    print(f"Refreshing {len(stock_tickers) + len(ETF_TICKERS) + len(FUND_TICKERS)} securities from Yahoo\n")

    # 1. Process all entries in STOCK_TICKERS and the automatic lists (us/se/eu_stocks.json) (updates existing + auto-adds new!)
    for name, entry in stock_tickers.items():
        symbol, meta = unpack_ticker_entry(entry)
        if not symbol:
            continue
        existing = stocks_by_name.get(name.lower())
        is_new = existing is None
        if is_new:
            new_id = us_ids.get(name) or next_free_stock_id(stocks, set(us_ids.values()))
            stock_obj = create_default_stock(new_id, name, symbol, meta)
        else:
            stock_obj = existing

        try:
            patch = fetch_yahoo_patch(symbol, is_stock=True, is_new=is_new, name=name)
            if not patch:
                failures.append({"name": name, "kind": "Stock", "error": "no price history returned"})
            patch.pop("_priceDate", None)
            if patch:
                stock_obj.update(patch)
                refreshed.add(name)
            if infer_country_from_symbol(symbol) == "US":
                stock_obj["country"] = "US"
                if "currency" not in meta and not patch.get("currency"):
                    stock_obj["currency"] = "USD"
            stock_obj.update(meta)
            if name in overrides:
                stock_obj.update({k: v for k, v in overrides[name].items() if k != "assetType"})

            if is_new:
                stocks.append(stock_obj)
                stocks_by_name[name.lower()] = stock_obj
                added_count += 1
                print(f"  [NEW Stock] {name:<24} ({symbol:<11}) -> Added ({stock_obj.get('price')} {stock_obj.get('currency')})")
            elif patch:
                updated_count += 1
                print(f"  [Stock]     {name:<24} ({symbol:<11}) -> {stock_obj.get('price')} {stock_obj.get('currency')} | Yield {stock_obj.get('divYield')}%")
        except Exception as err:
            failures.append({"name": name, "kind": "Stock", "error": str(err)[:200]})
            print(f"  [Stock]     {name:<24} ({symbol:<11}) -> Skipped ({err})")

    # 2. Process all entries in ETF_TICKERS (updates existing + auto-adds new!)
    for name, entry in ETF_TICKERS.items():
        symbol, meta = unpack_ticker_entry(entry)
        if not symbol:
            continue
        existing = etfs_by_name.get(name.lower())
        is_new = existing is None
        etf_obj = existing if existing is not None else create_default_etf(next_etf_id, name, symbol, meta)

        try:
            patch = fetch_yahoo_patch(symbol, is_stock=False, is_new=is_new, name=name)
            if not patch:
                failures.append({"name": name, "kind": "ETF", "error": "no price history returned"})
            patch.pop("_priceDate", None)
            if patch:
                etf_obj.update(patch)
                refreshed.add(name)
            etf_obj.update(meta)
            refresh_top_holdings(etf_obj, symbol)
            if name in overrides:
                etf_obj.update({k: v for k, v in overrides[name].items() if k != "assetType"})

            if is_new:
                etfs.append(etf_obj)
                etfs_by_name[name.lower()] = etf_obj
                next_etf_id += 1
                added_count += 1
                print(f"  [NEW ETF]   {name[:24]:<24} ({symbol:<18}) -> Added ({etf_obj.get('price')} {etf_obj.get('currency')})")
            elif patch:
                updated_count += 1
                print(f"  [ETF]       {name[:24]:<24} ({symbol:<18}) -> {etf_obj.get('price')} {etf_obj.get('currency')} | 1Y {etf_obj.get('y1')}%")
        except Exception as err:
            failures.append({"name": name, "kind": "ETF", "error": str(err)[:200]})
            print(f"  [ETF]       {name[:24]:<24} ({symbol:<18}) -> Skipped ({err})")

    # 3. Process FUND_TICKERS + any new/updated funds in manual_overrides.json
    for name, entry in FUND_TICKERS.items():
        symbol, meta = unpack_ticker_entry(entry)
        if_missing = meta.pop("ifMissing", None) or {}
        existing = funds_by_name.get(name.lower())
        is_new = existing is None
        fund_obj = existing if existing is not None else create_default_fund(next_fund_id, name, meta)
        try:
            patch = fetch_yahoo_patch(symbol, is_stock=False, is_new=is_new, name=name) if symbol else {}
            if symbol and not patch:
                failures.append({"name": name, "kind": "Fund", "error": "no price history returned"})
            if patch:
                patch["nav"] = patch.get("price")
                patch["updatedAt"] = patch["_priceDate"]  # funds are priced once a day, often a day or two late
                patch = {k: patch[k] for k in FUND_FIELDS if patch.get(k) is not None}
                refreshed.add(name)
            fund_obj.update(patch)
            fund_obj.update(meta)
            for key, value in if_missing.items():
                if fund_obj.get(key) is None:
                    fund_obj[key] = value
            refresh_top_holdings(fund_obj, symbol)
            if is_new:
                funds.append(fund_obj)
                funds_by_name[name.lower()] = fund_obj
                next_fund_id += 1
                added_count += 1
                print(f"  [NEW Fund]  {name[:24]:<24} -> Added")
            elif patch:
                updated_count += 1
                print(f"  [Fund]      {name[:24]:<24} ({symbol:<18}) -> {fund_obj.get('nav')} SEK | 1Y {fund_obj.get('y1')}%")
        except Exception as err:
            failures.append({"name": name, "kind": "Fund", "error": str(err)[:200]})
            print(f"  [Fund]      {name[:24]:<24} -> Skipped ({err})")

    for name, ov_patch in overrides.items():
        low = name.lower()
        clean_patch = {k: v for k, v in ov_patch.items() if k not in ("assetType", "symbol")}
        if low in funds_by_name:
            funds_by_name[low].update(clean_patch)
            updated_count += 1
            print(f"  [Fund]      {name[:24]:<24} -> Applied manual_overrides.json")
        elif ov_patch.get("assetType") == "Fund":
            new_fund = create_default_fund(next_fund_id, name, clean_patch)
            funds.append(new_fund)
            funds_by_name[low] = new_fund
            next_fund_id += 1
            added_count += 1
            print(f"  [NEW Fund]  {name[:24]:<24} -> Added from manual_overrides.json")
        elif ov_patch.get("symbol") and low not in stocks_by_name and low not in etfs_by_name:
            sym = str(ov_patch["symbol"]).strip()
            new_stock = create_default_stock(next_free_stock_id(stocks, set(us_ids.values())), name, sym, clean_patch)
            try:
                patch = fetch_yahoo_patch(sym, is_stock=True, is_new=True, name=name)
                patch.pop("_priceDate", None)
                if patch:
                    new_stock.update(patch)
                    refreshed.add(name)
            except Exception:
                pass
            new_stock.update(clean_patch)
            stocks.append(new_stock)
            stocks_by_name[low] = new_stock
            added_count += 1
            print(f"  [NEW Stock] {name:<24} ({sym:<11}) -> Added from manual_overrides.json")

    if not refreshed:  # offline: keep the existing files instead of stamping old prices as new
        print("\nNo securities were updated or added. Check your internet connection or ticker symbols.")
        return

    # What you own is saved in your browser only, never in the data files.
    for row in stocks + funds + etfs:
        row.pop("holding", None)

    meta = {
        "updated": updated_count,
        "added": added_count,
        "failures": failures,
        "fx": live_fx_rates(stocks + etfs),
        "notRefreshed": [r["name"] for rows in (stocks, funds, etfs) for r in rows if r["name"] not in refreshed],
        # shown as reminders on the Overview (the us* keys are kept for pages saved before the other lists)
        "autoListsUnsaved": [lst["file"] for lst in AUTO_LISTS if differs_from_github(html_path.parent / lst["file"])],
        "autoListsFailed": lookups_failed,
        "usListUnsaved": differs_from_github(html_path.parent / "us_stocks.json"),
        "usLookupFailed": "US" in lookups_failed,
        "counts": {"stocks": len(stocks), "funds": len(funds), "etfs": len(etfs)},
    }
    json_path, js_path = write_data_files(html_path.parent, stocks, funds, etfs, meta)
    print(f"\nWrote {json_path.name} and {js_path.name} ({len(stocks)} stocks, {len(funds)} funds, {len(etfs)} ETFs).")
    if not args.no_news:
        try:  # news is extra: a problem here never stops the price update
            from news_updater import update_news
            symbols = {k.lower(): unpack_ticker_entry(e)[0] for k, e in stock_tickers.items()}
            print(update_news(html_path.parent, [(int(r["id"]), r["name"], symbols[r["name"].lower()])
                                                 for r in stocks if symbols.get(r["name"].lower())]))
        except Exception as err:
            print(f"Warning: could not update the news ({err}).")

    backup_file = None
    if args.no_embed:
        print(f"--no-embed: '{snapshot_path.name}' was left untouched.")
    else:
        backup_file = create_backup(snapshot_path, html_path.parent / "backups")
        updated_html = replace_dataset_in_html(original_html, "STOCKS_DATA", stocks)
        updated_html = replace_dataset_in_html(updated_html, "FUNDS_DATA", funds)
        updated_html = replace_dataset_in_html(updated_html, "ETFS_DATA", etfs)
        snapshot_path.write_text(updated_html, encoding="utf-8")
    try:
        from build_export_source import build
        build(html_path)
    except Exception as err:  # only the Export button depends on this
        print(f"Warning: could not refresh js/export-source.js ({err}).")
    if failures:
        print(f"\n{len(failures)} security(ies) could not be refreshed:")
        for f_ in failures[:20]:
            print(f"  - {f_['kind']}: {f_['name']} ({f_['error']})")

    target = "data.json / data.js" if args.no_embed else f"'{snapshot_path.name}' (and data.json / data.js)"
    print(f"\nDone! Updated {updated_count} and added {added_count} securities in {target}.")
    if backup_file:
        print(f"Backup saved to: {backup_file}")
    elif not args.no_embed:
        print(f"No backup copy needed: Git has the previous '{snapshot_path.name}'.")
    print("Note: the dashboard ignores older browser-saved edits whenever data.js is newer. Re-save in Data Sync if you want to keep manual edits.")


if __name__ == "__main__":
    main()