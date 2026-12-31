#!/usr/bin/env python3
"""Israel Data API MCP server (stdio, JSON-RPC 2.0). Zero dependencies (stdlib only).

Thin client: every tool call is forwarded to the RapidAPI proxy with the
USER's own X-RapidAPI-Key, so RapidAPI plan quotas/billing apply. Without
RAPIDAPI_KEY, tool calls fail closed - no request is made at all.
"""
import json, os, re, sys, urllib.parse, urllib.request, urllib.error

VERSION = "0.2.3"
DEFAULT_RAPIDAPI_HOST = "israel-cpi-hatzmada-business-days-holidays.p.rapidapi.com"
SERVER_NAME = "israel-data-api"
TOOLS = [
 {
  "name": "israel_day",
  "path": "/v1/israel/day",
  "description": "Everything about an Israeli date in one call: Hebrew date, holiday/rest day, business-day status, Shabbat times, VAT rate.",
  "properties": {
   "date": {
    "type": "string",
    "description": "YYYY-MM-DD (default: today, Asia/Jerusalem)"
   },
   "city": {
    "type": "string",
    "description": "jerusalem|tel-aviv|haifa|beer-sheva|eilat"
   }
  },
  "required": []
 },
 {
  "name": "exchange_rates",
  "path": "/v1/exchange-rates",
  "description": "ILS cross-rates derived from ECB euro reference rates (not Bank of Israel sha'ar yatzig).",
  "properties": {
   "base": {
    "type": "string",
    "description": "Base currency, default ILS"
   },
   "symbols": {
    "type": "string",
    "description": "Comma-separated symbols, default USD,EUR,GBP"
   }
  },
  "required": []
 },
 {
  "name": "cpi",
  "path": "/v1/cpi",
  "description": "Israel CBS Consumer Price Index, monthly value + monthly/annual change.",
  "properties": {
   "last": {
    "type": "string",
    "description": "Number of months, 1-120, default 12"
   }
  },
  "required": []
 },
 {
  "name": "cpi_link",
  "path": "/v1/cpi/link",
  "description": "CPI indexation (hatzmada): link an amount between two index months.",
  "properties": {
   "amount": {
    "type": "string",
    "description": "Amount to link"
   },
   "from": {
    "type": "string",
    "description": "Base index month YYYY-MM"
   },
   "to": {
    "type": "string",
    "description": "Target index month YYYY-MM"
   }
  },
  "required": [
   "amount",
   "from",
   "to"
  ]
 },
 {
  "name": "holidays",
  "path": "/v1/holidays",
  "description": "Israeli holidays for a Gregorian year (Israel schedule), EN/HE names, rest-day and erev-chag/Chol HaMoed flags.",
  "properties": {
   "year": {
    "type": "string",
    "description": "Default current year"
   },
   "type": {
    "type": "string",
    "description": "religious|national|fast (optional filter)"
   }
  },
  "required": []
 },
 {
  "name": "business_days",
  "path": "/v1/business-days",
  "description": "Israeli business-day check (date) or count (from/to). Business day = Sun-Thu excl. rest days; Friday partial.",
  "properties": {
   "date": {
    "type": "string",
    "description": "YYYY-MM-DD"
   },
   "from": {
    "type": "string",
    "description": "Range start"
   },
   "to": {
    "type": "string",
    "description": "Range end (max 366 days)"
   }
  },
  "required": []
 },
 {
  "name": "business_days_add",
  "path": "/v1/business-days/add",
  "description": "Date after adding/subtracting n Israeli business days.",
  "properties": {
   "date": {
    "type": "string",
    "description": "YYYY-MM-DD"
   },
   "n": {
    "type": "integer",
    "description": "-366..366"
   }
  },
  "required": [
   "date",
   "n"
  ]
 },
 {
  "name": "hebrew_date",
  "path": "/v1/hebrew-date",
  "description": "Gregorian <-> Hebrew date conversion.",
  "properties": {
   "date": {
    "type": "string",
    "description": "Gregorian YYYY-MM-DD"
   },
   "hebrew": {
    "type": "string",
    "description": "Hebrew YYYY-MM-DD, month 1=Nisan..7=Tishrei..13=Adar II"
   }
  },
  "required": []
 },
 {
  "name": "shabbat_times",
  "path": "/v1/shabbat-times",
  "description": "Shabbat candle lighting and havdalah (Asia/Jerusalem) for a city or coordinates.",
  "properties": {
   "city": {
    "type": "string",
    "description": "jerusalem|tel-aviv|haifa|beer-sheva|eilat"
   },
   "date": {
    "type": "string",
    "description": "Friday YYYY-MM-DD; default next Friday"
   },
   "lat": {
    "type": "string",
    "description": "Custom latitude"
   },
   "lon": {
    "type": "string",
    "description": "Custom longitude"
   },
   "candleMinutes": {
    "type": "string",
    "description": "Minutes before sunset"
   },
   "havdalahMinutes": {
    "type": "string",
    "description": "Minutes after Saturday sunset"
   }
  },
  "required": []
 },
 {
  "name": "vat",
  "path": "/v1/vat",
  "description": "Standard Israeli VAT rate for a date (from 2010), optional add/extract calculation.",
  "properties": {
   "date": {
    "type": "string",
    "description": "YYYY-MM-DD"
   },
   "amount": {
    "type": "number",
    "description": "non-negative"
   },
   "mode": {
    "type": "string",
    "description": "add|extract"
   }
  },
  "required": []
 },
 {
  "name": "amount_in_words",
  "path": "/v1/amount-in-words",
  "description": "Amount in Hebrew words (shekels and agorot), for invoices.",
  "properties": {
   "amount": {
    "type": "number",
    "description": "0..999999999.99"
   }
  },
  "required": [
   "amount"
  ]
 },
 {
  "name": "validate_id",
  "path": "/v1/validate-id",
  "description": "Validate Israeli ID (teudat zehut) checksum.",
  "properties": {
   "id": {
    "type": "string",
    "description": "1-9 digits"
   }
  },
  "required": [
   "id"
  ]
 },
 {
  "name": "validate_phone",
  "path": "/v1/validate-phone",
  "description": "Validate and normalize an Israeli phone number (type + E.164).",
  "properties": {
   "phone": {
    "type": "string",
    "description": "e.g. 050-1234567 or +972501234567"
   }
  },
  "required": [
   "phone"
  ]
 },
 {
  "name": "validate_iban",
  "path": "/v1/validate-iban",
  "description": "Israeli IBAN format + mod-97 checksum, bank/branch/account split.",
  "properties": {
   "iban": {
    "type": "string",
    "description": "IL + 21 digits, spaces allowed"
   }
  },
  "required": [
   "iban"
  ]
 },
 {
  "name": "validate_postal_code",
  "path": "/v1/validate-postal-code",
  "description": "Validate Israeli postal code (mikud) format: current 7-digit vs legacy 5-digit. Format only, no locality lookup.",
  "properties": {
   "code": {
    "type": "string",
    "description": "7 digits, e.g. 4336028"
   }
  },
  "required": [
   "code"
  ]
 }
]

def _err(text):
    return {"isError": True, "content": [{"type": "text", "text": text}]}

def call_tool(name, args=None):
    args = args or {}
    tool = next((t for t in TOOLS if t["name"] == name), None)
    if tool is None:
        return _err(f"Unknown tool: {name}")
    api_key = os.environ.get("RAPIDAPI_KEY", "").strip()
    host = os.environ.get("RAPIDAPI_HOST", DEFAULT_RAPIDAPI_HOST).strip().lower()
    if not api_key:
        return _err("RAPIDAPI_KEY is not set. Subscribe to Israel Data API on RapidAPI "
                    "(free tier available) and set RAPIDAPI_KEY to your own key; "
                    "calls count against your RapidAPI plan quota.")
    if not re.fullmatch(r"[a-z0-9-]+\.p\.rapidapi\.com", host):
        return _err(f'Invalid RAPIDAPI_HOST "{host}": expected <api>.p.rapidapi.com. No request was sent.')
    qs = urllib.parse.urlencode({k: str(v) for k, v in args.items() if v is not None})
    url = f"https://{host}{tool['path']}" + (f"?{qs}" if qs else "")
    req = urllib.request.Request(url, headers={
        "X-RapidAPI-Key": api_key, "X-RapidAPI-Host": host, "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=15) as res:
            text = res.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return _err(f"Israel Data API error (HTTP {e.code}): {e.read().decode('utf-8','replace')}")
    except Exception as e:
        return _err(f"Upstream error: {e}")
    return {"isError": False, "content": [{"type": "text", "text": text}]}

def handle(msg):
    mid, method, params = msg.get("id"), msg.get("method"), msg.get("params") or {}
    def reply(result):
        return None if mid is None else {"jsonrpc": "2.0", "id": mid, "result": result}
    if method == "initialize":
        return reply({"protocolVersion": params.get("protocolVersion", "2024-11-05"),
                      "capabilities": {"tools": {}},
                      "serverInfo": {"name": SERVER_NAME, "version": VERSION}})
    if method in ("notifications/initialized", "notifications/cancelled"):
        return None
    if method == "ping":
        return reply({})
    if method == "tools/list":
        return reply({"tools": [{"name": t["name"], "description": t["description"],
            "inputSchema": {"type": "object", "properties": t["properties"],
                            "required": t["required"], "additionalProperties": False}}
            for t in TOOLS]})
    if method == "tools/call":
        return reply(call_tool(params.get("name"), params.get("arguments") or {}))
    return None if mid is None else {"jsonrpc": "2.0", "id": mid,
        "error": {"code": -32601, "message": f"Method not found: {method}"}}

def main():
    host = os.environ.get("RAPIDAPI_HOST", DEFAULT_RAPIDAPI_HOST)
    key = "set" if os.environ.get("RAPIDAPI_KEY") else "MISSING"
    print(f"MCP: RapidAPI mode via {host} (user key {key})", file=sys.stderr)
    for line in sys.stdin:
        if not line.strip():
            continue
        try:
            msg = json.loads(line)
        except Exception:
            print(json.dumps({"jsonrpc": "2.0", "id": None,
                "error": {"code": -32700, "message": "Parse error"}}), flush=True)
            continue
        out = handle(msg)
        if out is not None:
            print(json.dumps(out), flush=True)

if __name__ == "__main__":
    main()
