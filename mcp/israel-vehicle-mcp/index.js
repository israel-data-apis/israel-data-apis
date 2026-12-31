#!/usr/bin/env node
// Israel Vehicle Check API — MCP server (stdio, JSON-RPC 2.0). Zero dependencies.
// Run: node src/mcp.js   (speaks MCP over stdin/stdout, one JSON message per line)
//
// QUOTA SAFETY (do not weaken): the default/published mode is a THIN CLIENT.
// Every tool call is forwarded to the RapidAPI proxy with the USER's own
// X-RapidAPI-Key, so RapidAPI plan quotas/billing apply exactly as for HTTP
// clients. There is no bundled free access: this file does not statically
// import the API core, and the published package must ship only this client
// (see MCP.md). Without RAPIDAPI_KEY, tool calls fail closed — no request
// is made at all.
// handler directly (no key, no quota). Never set it in a published
// server.json / registry config, and never publish that configuration.
import { createInterface } from "node:readline";

export const VERSION = "0.4.0"; // keep in sync with package.json/server.json
export const DEFAULT_RAPIDAPI_HOST = "israel-vehicle-check.p.rapidapi.com"; // live listing host, verified 2026-12-30 (401 without key, placeholder host 404)


// Resolve runtime config. options (tests) override env.
// Returns { mode: "rapidapi"|"local", apiKey, host, fetchImpl }.
export function resolveConfig(options = {}, env = process.env) {
    return {
    mode: "rapidapi",
    apiKey: options.apiKey ?? env.RAPIDAPI_KEY ?? "",
    host: (options.host ?? env.RAPIDAPI_HOST ?? DEFAULT_RAPIDAPI_HOST).trim().toLowerCase(),
    fetchImpl: options.fetchImpl ?? fetch,
  };
}

const str = (description) => ({ type: "string", description });
const TOOLS = [
  { name: "vehicle_check", path: "/v1/vehicle",
    description: "Israeli vehicle check by licence plate in one call: registry status, make/model/year/color/fuel, licence validity, odometer at last test, ownership-type history (no names), open recalls, model specs, annual licence-fee estimate (licenceFeeEstimate, official fee table) and computed risk flags. No owner identity, accidents, liens or insurance data.",
    properties: { plate: str("Licence plate, 5-8 digits, dashes allowed") }, required: ["plate"] },
  { name: "vehicle_recalls", path: "/v1/vehicle/recalls",
    description: "Open safety recalls for an Israeli licence plate.",
    properties: { plate: str("Licence plate, 5-8 digits") }, required: ["plate"] },
  { name: "vehicle_specs", path: "/v1/vehicle/specs",
    description: "Model specification (WLTP) for the vehicle with this plate: engine, horsepower, emissions, safety/ADAS, fee and pollution groups.",
    properties: { plate: str("Licence plate, 5-8 digits") }, required: ["plate"] },
  { name: "model_specs", path: "/v1/model-specs",
    description: "Model specification by manufacturer/model codes (from a vehicle_check response).",
    properties: { manufacturer_code: str("Manufacturer code number"), model_code: str("Model code number"),
      year: str("Model year"), model_type: str("Model type code"), trim: str("Trim level (Hebrew)") },
    required: ["manufacturer_code", "model_code"] },
  { name: "vehicle_batch_check", path: "/v1/vehicles/batch",
    description: "Batch Israeli vehicle check for up to 10 licence plates in one call (fleet/dealer): full bundle per plate (incl. licenceFeeEstimate), per-item errors for bad/unknown plates.",
    properties: { plates: str("Comma-separated plates, 1-10, e.g. 1234567,7654321") }, required: ["plates"] },
  { name: "validate_plate", path: "/v1/validate-plate",
    description: "Validate Israeli licence-plate format (5-8 digits). Format only; does not verify the plate exists.",
    properties: { plate: str("e.g. 1234567") }, required: ["plate"] },
];

export function toolList() {
  return TOOLS.map(({ name, description, properties, required }) => ({
    name, description,
    inputSchema: { type: "object", properties, required, additionalProperties: false },
  }));
}

const toolError = (text) => ({ isError: true, content: [{ type: "text", text }] });

export async function callTool(name, args = {}, options = {}) {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) return toolError(`Unknown tool: ${name}`);
  const cfg = resolveConfig(options);
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries(args ?? {}))
    if (v !== undefined && v !== null) query.set(k, String(v));
  const qs = query.toString() ? `?${query}` : "";
  try {
    let res;
    
      if (!cfg.apiKey)
        return toolError(
          "RAPIDAPI_KEY is not set. Subscribe to Israel Vehicle Check API on RapidAPI " +
          "(free tier available) and set RAPIDAPI_KEY to your own key; " +
          "calls count against your RapidAPI plan quota.");
      // Only ever send the user's key to a RapidAPI proxy host.
      if (!/^[a-z0-9-]+\.p\.rapidapi\.com$/.test(cfg.host))
        return toolError(`Invalid RAPIDAPI_HOST "${cfg.host}": expected <api>.p.rapidapi.com. No request was sent.`);
      res = await cfg.fetchImpl(`https://${cfg.host}${tool.path}${qs}`, {
        method: "GET",
        headers: {
          "X-RapidAPI-Key": cfg.apiKey,
          "X-RapidAPI-Host": cfg.host,
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(15000),
      });
    
    const text = await res.text();
    if (res.status >= 400)
      return toolError(`Israel Vehicle Check API error (HTTP ${res.status}): ${text}`);
    return { isError: false, content: [{ type: "text", text }] };
  } catch (e) {
    return toolError(`Upstream error: ${e.message}`);
  }
}

export async function handleMessage(msg, options = {}) {
  const { id, method, params } = msg ?? {};
  const reply = (result) => (id === undefined ? null : { jsonrpc: "2.0", id, result });
  const fail = (code, message) => (id === undefined ? null : { jsonrpc: "2.0", id, error: { code, message } });
  switch (method) {
    case "initialize":
      return reply({
        protocolVersion: params?.protocolVersion ?? "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "israel-vehicle-api", version: VERSION },
      });
    case "notifications/initialized":
    case "notifications/cancelled":
      return null;
    case "ping":
      return reply({});
    case "tools/list":
      return reply({ tools: toolList() });
    case "tools/call":
      return reply(await callTool(params?.name, params?.arguments ?? {}, options));
    default:
      return fail(-32601, `Method not found: ${method}`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const cfg = resolveConfig();
  console.error(`MCP: RapidAPI mode via ${cfg.host} (user key ${cfg.apiKey ? "set" : "MISSING"})`);
  const rl = createInterface({ input: process.stdin });
  rl.on("line", async (line) => {
    if (!line.trim()) return;
    let msg;
    try { msg = JSON.parse(line); }
    catch { process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }) + "\n"); return; }
    const out = await handleMessage(msg);
    if (out) process.stdout.write(JSON.stringify(out) + "\n");
  });
}
