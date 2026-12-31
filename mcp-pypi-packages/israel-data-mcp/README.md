<!-- mcp-name: io.github.israel-data-apis/israel-data-mcp -->

# israel-data-mcp

Israel CPI indexation (hatzmada), business days, holidays, VAT, Hebrew date, Shabbat times and validation for AI agents. Requires your own RapidAPI key (free tier available).

Thin MCP client: every tool call goes through the RapidAPI proxy with **your own** `RAPIDAPI_KEY`, so your plan quota applies. No key = no calls (fails closed). No bundled data access.

## Get a key (free tier)
https://rapidapi.com/israel-data-apis-ildata/api/israel-cpi-hatzmada-business-days-holidays

## Run
```bash
RAPIDAPI_KEY=your_key uvx israel-data-mcp
```

MCP client config:
```json
{"mcpServers":{"israel-data-mcp":{"command":"uvx","args":["israel-data-mcp"],"env":{"RAPIDAPI_KEY":"your_key"}}}}
```

Free Hebrew tools: https://israel-data-tools.pages.dev
