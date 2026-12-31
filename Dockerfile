# Glama / container entry point for the flagship Israel Data MCP server
# (CPI hatzmada, business days & holidays). The vehicle and company MCP
# servers live in mcp/israel-vehicle-mcp/ and mcp/israel-company-mcp/.
# Thin client: provide your own RapidAPI key via RAPIDAPI_KEY at runtime;
# tool calls fail closed without it, while initialize/tools/list work
# for introspection (e.g. Glama health checks).
FROM node:22-alpine
WORKDIR /app
COPY mcp/israel-data-mcp/package.json mcp/israel-data-mcp/index.js ./
USER node
ENTRYPOINT ["node", "index.js"]
