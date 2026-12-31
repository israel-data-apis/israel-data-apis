#!/usr/bin/env python3
"""Israel Company KYB MCP server (stdio, JSON-RPC 2.0). Zero dependencies (stdlib only).

Thin client: every tool call is forwarded to the RapidAPI proxy with the
USER's own X-RapidAPI-Key, so RapidAPI plan quotas/billing apply. Without
RAPIDAPI_KEY, tool calls fail closed - no request is made at all.
"""
import json, os, re, sys, urllib.parse, urllib.request, urllib.error

VERSION = "0.2.0"
DEFAULT_RAPIDAPI_HOST = "israel-company-kyb1.p.rapidapi.com"
SERVER_NAME = "israel-company-api"
TOOLS = [
 {
  "name": "company_lookup",
  "path": "/v1/company",
  "description": "Israeli company (KYB) lookup by 9-digit company number (ch.p., dashes accepted): private/public type, registry status with plain-English explanation, violating-company flag (chevra mefera), incorporation date, government-company flag, last annual-report year, registered address. Periodic snapshot, not real-time; no shareholders/directors.",
  "properties": {
   "number": {
    "type": "string",
    "description": "Company number, e.g. 52-001395-4"
   }
  },
  "required": [
   "number"
  ]
 },
 {
  "name": "company_search",
  "path": "/v1/company/search",
  "description": "Search Israeli companies by Hebrew or English name in the Corporations Authority registry.",
  "properties": {
   "q": {
    "type": "string",
    "description": "Name fragment, Hebrew or English"
   },
   "limit": {
    "type": "string",
    "description": "Max results, up to 20"
   }
  },
  "required": [
   "q"
  ]
 },
 {
  "name": "validate_company_number",
  "path": "/v1/validate-company-number",
  "description": "Validate Israeli company-number format (9 digits, 51=private / 52=public prefix). No checksum exists; format only, does not verify existence.",
  "properties": {
   "number": {
    "type": "string",
    "description": "e.g. 520013954"
   }
  },
  "required": [
   "number"
  ]
 },
 {
  "name": "entity_lookup",
  "path": "/v1/entity",
  "description": "Unified Israeli entity lookup by number: routes 51/52 company, 53/54/55 partnership, 58 nonprofit (amuta).",
  "properties": {
   "number": {
    "type": "string",
    "description": "Entity number, e.g. 580000016"
   }
  },
  "required": [
   "number"
  ]
 },
 {
  "name": "association_lookup",
  "path": "/v1/association",
  "description": "Israeli nonprofit (amuta) lookup; include=proper_management adds proper-management (nihul takin) approval.",
  "properties": {
   "number": {
    "type": "string",
    "description": "Amuta number 58xxxxxxx"
   },
   "include": {
    "type": "string",
    "description": "proper_management (optional)"
   }
  },
  "required": [
   "number"
  ]
 },
 {
  "name": "partnership_lookup",
  "path": "/v1/partnership",
  "description": "Israeli partnership lookup by number (53/54/55 prefix).",
  "properties": {
   "number": {
    "type": "string",
    "description": "Partnership number"
   }
  },
  "required": [
   "number"
  ]
 },
 {
  "name": "association_search",
  "path": "/v1/association/search",
  "description": "Search Israeli nonprofits by Hebrew or English name.",
  "properties": {
   "q": {
    "type": "string",
    "description": "Name fragment"
   },
   "limit": {
    "type": "string",
    "description": "Max results, up to 20"
   }
  },
  "required": [
   "q"
  ]
 },
 {
  "name": "partnership_search",
  "path": "/v1/partnership/search",
  "description": "Search Israeli partnerships by Hebrew or English name.",
  "properties": {
   "q": {
    "type": "string",
    "description": "Name fragment"
   },
   "limit": {
    "type": "string",
    "description": "Max results, up to 20"
   }
  },
  "required": [
   "q"
  ]
 },
 {
  "name": "validate_entity_number",
  "path": "/v1/validate-entity-number",
  "description": "Validate Israeli entity-number format and type by prefix. Format only.",
  "properties": {
   "number": {
    "type": "string",
    "description": "e.g. 580000016"
   }
  },
  "required": [
   "number"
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
        return _err("RAPIDAPI_KEY is not set. Subscribe to Israel Company KYB on RapidAPI "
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
        return _err(f"Israel Company KYB error (HTTP {e.code}): {e.read().decode('utf-8','replace')}")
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
