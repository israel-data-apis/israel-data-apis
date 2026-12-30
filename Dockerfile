# Glama / container entry point for the Israel Data APIs MCP server.
# The server itself lives in mcp/ (see mcp/README.md). It is a thin client:
# provide your own RapidAPI key via RAPIDAPI_KEY; tool calls fail closed
# without it, while initialize/tools/list work for introspection.
FROM node:20-alpine
WORKDIR /app
COPY mcp/package.json mcp/index.js ./
CMD ["node", "index.js"]
