<!-- mcp-name: io.github.israel-data-apis/israel-company-mcp -->

# israel-company-mcp

Israeli company, partnership and nonprofit (amuta) verification by number or name, incl. violating-company and proper-management flags. Requires your own RapidAPI key (free tier available).

Thin MCP client: every tool call goes through the RapidAPI proxy with **your own** `RAPIDAPI_KEY`, so your plan quota applies. No key = no calls (fails closed). No bundled data access.

## Get a key (free tier)
https://rapidapi.com/israel-data-apis-ildata/api/israel-company-kyb1

## Run
```bash
RAPIDAPI_KEY=your_key uvx israel-company-mcp
```

MCP client config:
```json
{"mcpServers":{"israel-company-mcp":{"command":"uvx","args":["israel-company-mcp"],"env":{"RAPIDAPI_KEY":"your_key"}}}}
```

Free Hebrew tools: https://israel-data-tools.pages.dev
