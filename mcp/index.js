#!/usr/bin/env node
// Israel Data APIs - thin-client MCP servers (zero dependencies, Node >= 18).
// One entry point serves three independent MCP servers, selected by CLI
// argument or the ISRAEL_DATA_API environment variable:
//   node index.js cpi      Israel CPI / hatzmada, business days & holidays
//   node index.js vehicle  Israel vehicle check
//   node index.js kyb      Israel company KYB
// With no selection, all three tools are exposed by a single server.
// Security model: bring your own RapidAPI key. The key is read only from
// RAPIDAPI_KEY, sent only to the selected API's *.p.rapidapi.com host, and
// never logged or stored. Fail-closed: without RAPIDAPI_KEY every tool call
// returns an error and no network request is made. Initialize/tools/list
// still work so MCP clients and registries such as Glama can introspect.
import readline from "node:readline";

const APIS = {
  cpi: {
    tool: "israel_cpi_get",
    title: "Israel CPI, Hatzmada, Business Days & Holidays",
    host: "israel-cpi-hatzmada-business-days-holidays.p.rapidapi.com",
    description: "Call a GET endpoint of the Israel CPI / hatzmada (indexation), business-days and holidays API on RapidAPI. Use for consumer price index values, index-linked (hatzmada) calculations, Israeli business-day checks and holiday calendars. Pass the endpoint path exactly as documented on RapidAPI and any query parameters as an object.",
  },
  vehicle: {
    tool: "israel_vehicle_get",
    title: "Israel Vehicle Check",
    host: "israel-vehicle-check.p.rapidapi.com",
    description: "Call a GET endpoint of the Israel vehicle check API on RapidAPI. Use to look up Israeli vehicle details by license plate. Pass the endpoint path exactly as documented on RapidAPI and any query parameters (such as the plate number) as an object.",
  },
  kyb: {
    tool: "israel_company_kyb_get",
    title: "Israel Company KYB",
    host: "israel-company-kyb1.p.rapidapi.com",
    description: "Call a GET endpoint of the Israel company KYB API on RapidAPI. Use to look up Israeli company / business registry details for know-your-business checks. Pass the endpoint path exactly as documented on RapidAPI and any query parameters (such as the company number) as an object.",
  },
};

const selection = (process.argv[2] || process.env.ISRAEL_DATA_API || "all").toLowerCase();
if (selection !== "all" && !APIS[selection]) {
  console.error("Unknown API selection: " + selection + " (expected cpi, vehicle, kyb, or no argument)");
  process.exit(2);
}
const active = selection === "all" ? Object.values(APIS) : [APIS[selection]];
const byTool = new Map(active.map((api) => [api.tool, api]));

function toolDefinitions() {
  return active.map((api) => ({
    name: api.tool,
    title: api.title,
    description: api.description + " Requires the user's own RAPIDAPI_KEY environment variable; fails closed without it.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string", description: "Endpoint path on " + api.host + ", starting with '/'. Must match a documented RapidAPI endpoint for this API.", default: "/" },
        query: { type: "object", description: "Query string parameters as key/value pairs (string, number, or boolean values).", additionalProperties: { type: ["string", "number", "boolean"] }, default: {} },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  }));
}

async function callApi(api, args) {
  const key = process.env.RAPIDAPI_KEY;
  if (!key) {
    return { content: [{ type: "text", text: "RAPIDAPI_KEY is not set. This is a bring-your-own-key server: subscribe to the API on RapidAPI, then set RAPIDAPI_KEY in the MCP server environment. No request was made." }], isError: true };
  }
  const path = typeof args?.path === "string" && args.path ? args.path : "/";
  if (!path.startsWith("/") || path.startsWith("//")) {
    return { content: [{ type: "text", text: "Invalid path: must be a path starting with a single '/'." }], isError: true };
  }
  const url = new URL(path, "https://" + api.host);
  if (url.hostname !== api.host) {
    return { content: [{ type: "text", text: "Invalid path: requests are restricted to " + api.host + "." }], isError: true };
  }
  const query = args?.query && typeof args.query === "object" ? args.query : {};
  for (const [name, value] of Object.entries(query)) {
    if (["string", "number", "boolean"].includes(typeof value)) url.searchParams.set(name, String(value));
  }
  let response;
  try {
    response = await fetch(url, { method: "GET", headers: { "X-RapidAPI-Key": key, "X-RapidAPI-Host": api.host, Accept: "application/json" }, signal: AbortSignal.timeout(30000) });
  } catch (error) {
    return { content: [{ type: "text", text: "Request to " + api.host + " failed: " + error.message }], isError: true };
  }
  const body = await response.text();
  return { content: [{ type: "text", text: body || "(empty response, HTTP " + response.status + ")" }], isError: !response.ok };
}

function send(message) { process.stdout.write(JSON.stringify(message) + "\n"); }

async function handle(message) {
  const { id, method, params } = message;
  if (id === undefined || id === null) return;
  try {
    if (method === "initialize") {
      send({ jsonrpc: "2.0", id, result: { protocolVersion: params?.protocolVersion || "2024-11-05", capabilities: { tools: {} }, serverInfo: { name: selection === "all" ? "israel-data-mcp" : "israel-data-mcp-" + selection, version: "0.1.0" }, instructions: "Thin-client MCP server(s) for Israel Data APIs on RapidAPI. Bring your own key via RAPIDAPI_KEY; tool calls fail closed without it." } });
    } else if (method === "ping") {
      send({ jsonrpc: "2.0", id, result: {} });
    } else if (method === "tools/list") {
      send({ jsonrpc: "2.0", id, result: { tools: toolDefinitions() } });
    } else if (method === "tools/call") {
      const api = byTool.get(params?.name);
      if (!api) { send({ jsonrpc: "2.0", id, error: { code: -32602, message: "Unknown tool: " + params?.name } }); return; }
      send({ jsonrpc: "2.0", id, result: await callApi(api, params?.arguments || {}) });
    } else if (method === "resources/list") {
      send({ jsonrpc: "2.0", id, result: { resources: [] } });
    } else if (method === "prompts/list") {
      send({ jsonrpc: "2.0", id, result: { prompts: [] } });
    } else {
      send({ jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found: " + method } });
    }
  } catch (error) {
    send({ jsonrpc: "2.0", id, error: { code: -32603, message: String(error?.message || error) } });
  }
}

const rl = readline.createInterface({ input: process.stdin, terminal: false });
rl.on("line", (line) => {
  if (!line.trim()) return;
  let message;
  try { message = JSON.parse(line); } catch { send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }); return; }
  void handle(message);
});
