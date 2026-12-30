# Israel Data APIs — MCP Servers

Thin-client [Model Context Protocol](https://modelcontextprotocol.io) (MCP) servers for the three Israel Data APIs on RapidAPI. Each server is a small, zero-dependency Node.js (>= 18) stdio program (`index.js`) that forwards read-only GET requests to one RapidAPI host. There is no bundled API key and no backend of our own in the loop.

## The three servers

| Selection | API | RapidAPI host | Tool |
|---|---|---|---|
| `cpi` | Israel CPI / hatzmada, business days & holidays | `israel-cpi-hatzmada-business-days-holidays.p.rapidapi.com` | `israel_cpi_get` |
| `vehicle` | Israel vehicle check | `israel-vehicle-check.p.rapidapi.com` | `israel_vehicle_get` |
| `kyb` | Israel company KYB | `israel-company-kyb1.p.rapidapi.com` | `israel_company_kyb_get` |

Run one server per API by passing the selection as an argument (or via the `ISRAEL_DATA_API` environment variable). With no selection, a single server exposes all three tools.

Each tool takes:

- `path` (string, default `"/"`) — endpoint path exactly as documented for that API on RapidAPI.
- `query` (object, default `{}`) — query-string parameters as key/value pairs.

Requests are restricted to the selected API's `*.p.rapidapi.com` host; absolute or protocol-relative URLs are rejected.

## Bring your own RapidAPI key (fail-closed)

Subscribe to the API(s) you need on RapidAPI and provide **your own** key through the `RAPIDAPI_KEY` environment variable:

- The key is read only from `RAPIDAPI_KEY`, sent only as the `X-RapidAPI-Key` header to the selected API's host, and is never logged, stored, or sent anywhere else.
- **Fail-closed:** if `RAPIDAPI_KEY` is not set, every tool call returns an error and no network request is made. There is no default or shared key.
- `initialize` and `tools/list` still work without a key, so MCP clients and registries (e.g. Glama) can introspect the server before a key is configured.

## Usage

From this folder:

```bash
RAPIDAPI_KEY=your-rapidapi-key node index.js cpi
RAPIDAPI_KEY=your-rapidapi-key node index.js vehicle
RAPIDAPI_KEY=your-rapidapi-key node index.js kyb
```

Example MCP client configuration (all three servers):

```json
{
  "mcpServers": {
    "israel-cpi": { "command": "node", "args": ["/path/to/israel-data-apis/mcp/index.js", "cpi"], "env": { "RAPIDAPI_KEY": "your-rapidapi-key" } },
    "israel-vehicle": { "command": "node", "args": ["/path/to/israel-data-apis/mcp/index.js", "vehicle"], "env": { "RAPIDAPI_KEY": "your-rapidapi-key" } },
    "israel-company-kyb": { "command": "node", "args": ["/path/to/israel-data-apis/mcp/index.js", "kyb"], "env": { "RAPIDAPI_KEY": "your-rapidapi-key" } }
  }
}
```

Or run a single combined server by omitting the argument.

## Notes

- Transport: stdio, newline-delimited JSON-RPC 2.0 (`initialize`, `ping`, `tools/list`, `tools/call`, `resources/list`, `prompts/list`).
- No dependencies; requires Node.js >= 18 (uses the built-in `fetch`).
- Tools are annotated read-only, idempotent, and non-destructive.
- API availability, quotas, and pricing are governed by your RapidAPI subscription.
