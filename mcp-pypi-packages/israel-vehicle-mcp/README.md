<!-- mcp-name: io.github.israel-data-apis/israel-vehicle-mcp -->

# israel-vehicle-mcp

Israeli vehicle check by licence plate: registry status, test validity, mileage, recalls, red flags, WLTP specs, annual licence-fee estimate (אגרת רישוי) and batch checks (up to 10 plates). Requires your own RapidAPI key (free tier available).

Tools (6): `vehicle_check`, `vehicle_batch_check` (up to 10 plates, fleet/dealer), `vehicle_recalls`, `vehicle_specs`, `model_specs`, `validate_plate`.

Thin MCP client: every tool call goes through the RapidAPI proxy with **your own** `RAPIDAPI_KEY`, so your plan quota applies. No key = no calls (fails closed). No bundled data access.

## Get a key (free tier)
https://rapidapi.com/israel-data-apis-ildata/api/israel-vehicle-check

## Run
```bash
RAPIDAPI_KEY=your_key uvx israel-vehicle-mcp
```

MCP client config:
```json
{"mcpServers":{"israel-vehicle-mcp":{"command":"uvx","args":["israel-vehicle-mcp"],"env":{"RAPIDAPI_KEY":"your_key"}}}}
```

Free Hebrew tools: https://israel-data-tools.pages.dev
