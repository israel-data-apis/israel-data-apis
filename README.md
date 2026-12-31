# Israel Data APIs

APIs for the Israeli market, built on official open data — the data layer generic APIs don't cover.

| API | What it does | RapidAPI |
|---|---|---|
| **Israel CPI Hatzmada, Business Days & Holidays** | CBS CPI + indexation (hatzmada) matching the CBS calculator, Israeli business days/holidays incl. minor fasts, VAT by date, Hebrew date, Shabbat times, ID/phone/IBAN validation | [Listing](https://rapidapi.com/israel-data-apis-ildata/api/israel-cpi-hatzmada-business-days-holidays) |
| **Israel Vehicle Check** | Licence-plate lookup: registry status, test validity, mileage, open recalls, red flags, WLTP specs, batch up to 10 plates, annual licence-fee estimate (agarat rishuy) | [Listing](https://rapidapi.com/israel-data-apis-ildata/api/israel-vehicle-check) |
| **Israel Company KYB** | Companies, partnerships and nonprofits (amutot) by number or name; violating-company and proper-management flags | [Listing](https://rapidapi.com/israel-data-apis-ildata/api/israel-company-kyb1) |

Free tier on every API (1,000 calls/month). Free Hebrew tools: https://israel-data-tools.pages.dev
Postman: https://www.postman.com/israel-data-apis/israel-data-apis/overview

Sources are stated openly in each listing (CBS, ECB, Ministry of Transport and Corporations Authority via data.gov.il, with attribution). Not an official State service.

## Quickstart
Subscribe free on RapidAPI, then:
```bash
curl -H "X-RapidAPI-Key: $RAPIDAPI_KEY" \
  "https://israel-cpi-hatzmada-business-days-holidays.p.rapidapi.com/v1/israel/day"
```
See `examples/` for curl / JavaScript / Python, `sdk/` for zero-dependency
JavaScript + Python clients covering all 30 endpoints, and `mcp/` for MCP
servers (thin clients using your own key, quota-safe via the RapidAPI proxy).

## MCP servers

Typed, read-only tools per API — `mcp/israel-data-mcp/` (15 tools),
`mcp/israel-vehicle-mcp/` (6 tools, incl. batch), `mcp/israel-company-mcp/`
(9 tools). Each needs your own RapidAPI key in `RAPIDAPI_KEY` and fails
closed without it. The root `Dockerfile` runs the flagship data MCP server
(for Glama/container use); run the others from their folders.

## Docs

- English guides: [Israel business days API](https://israel-data-tools.pages.dev/israel-business-days-api) ·
  [Israel company verification (KYB) API](https://israel-data-tools.pages.dev/israel-company-verification-api)
- OpenAPI specs: [data](https://israel-data-tools.pages.dev/openapi/israel-data-api.json) ·
  [vehicle](https://israel-data-tools.pages.dev/openapi/israel-vehicle-check.json) ·
  [company](https://israel-data-tools.pages.dev/openapi/israel-company-kyb.json)
