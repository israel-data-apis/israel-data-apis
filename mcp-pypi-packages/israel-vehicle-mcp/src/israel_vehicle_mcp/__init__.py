#!/usr/bin/env python3
"""Israel Vehicle Check MCP server (stdio, JSON-RPC 2.0). Zero dependencies (stdlib only).

Thin client: every tool call is forwarded to the RapidAPI proxy with the
USER's own X-RapidAPI-Key, so RapidAPI plan quotas/billing apply. Without
RAPIDAPI_KEY, tool calls fail closed - no request is made at all.
"""
import json, os, re, sys, urllib.parse, urllib.request, urllib.error

VERSION = "0.4.0"
DEFAULT_RAPIDAPI_HOST = "israel-vehicle-check.p.rapidapi.com"
SERVER_NAME = "israel-vehicle-api"
TOOLS = [
 {
  "name": "vehicle_check",
  "path": "/v1/vehicle",
  "description": "Israeli vehicle check by licence plate in one call: registry status, make/model/year/color/fuel, licence validity, odometer at last test, ownership-type history (no names), open recalls, model specs, annual licence-fee estimate (licenceFeeEstimate, official fee table) and computed risk flags. No owner identity, accidents, liens or insurance data.",
  "properties": {
   "plate": {
    "type": "string",
    "description": "Licence plate, 5-8 digits, dashes allowed"
   }
  },
  "required": [
   "plate"
  ]
 },
 {
  "name": "vehicle_recalls",
  "path": "/v1/vehicle/recalls",
  "description": "Open safety recalls for an Israeli licence plate.",
  "properties": {
   "plate": {
    "type": "string",
    "description": "Licence plate, 5-8 digits"
   }
  },
  "required": [
   "plate"
  ]
 },
 {
  "name": "vehicle_specs",
  "path": "/v1/vehicle/specs",
  "description": "Model specification (WLTP) for the vehicle with this plate: engine, horsepower, emissions, safety/ADAS, fee and pollution groups.",
  "properties": {
   "plate": {
    "type": "string",
    "description": "Licence plate, 5-8 digits"
   }
  },
  "required": [
   "plate"
  ]
 },
 {
  "name": "model_specs",
  "path": "/v1/model-specs",
  "description": "Model specification by manufacturer/model codes (from a vehicle_check response).",
  "properties": {
   "manufacturer_code": {
    "type": "string",
    "description": "Manufacturer code number"
   },
   "model_code": {
    "type": "string",
    "description": "Model code number"
   },
   "year": {
    "type": "string",
    "description": "Model year"
   },
   "model_type": {
    "type": "string",
    "description": "Model type code"
   },
   "trim": {
    "type": "string",
    "description": "Trim level (Hebrew)"
   }
  },
  "required": [
   "manufacturer_code",
   "model_code"
  ]
 },
 {
  "name": "vehicle_batch_check",
  "path": "/v1/vehicles/batch",
  "description": "Batch Israeli vehicle check for up to 10 licence plates in one call (fleet/dealer): full bundle per plate (incl. licenceFeeEstimate), per-item errors for bad/unknown plates.",
  "properties": {
   "plates": {
    "type": "string",
    "description": "Comma-separated plates, 1-10, e.g. 1234567,7654321"
   }
  },
  "required": [
   "plates"
  ]
 },
 {
  "name": "validate_plate",
  "path": "/v1/validate-plate",
  "description": "Validate Israeli licence-plate format (5-8 digits). Format only; does not verify the plate exists.",
  "properties": {
   "plate": {
    "type": "string",
    "description": "e.g. 1234567"
   }
  },
  "required": [
   "plate"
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
        return _err("RAPIDAPI_KEY is not set. Subscribe to Israel Vehicle Check on RapidAPI "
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
        return _err(f"Israel Vehicle Check error (HTTP {e.code}): {e.read().decode('utf-8','replace')}")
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
