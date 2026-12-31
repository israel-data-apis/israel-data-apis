#!/usr/bin/env node
// Israel Company KYB API — MCP server (stdio, JSON-RPC 2.0). Zero dependencies.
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

export const VERSION = "0.2.0"; // keep in sync with package.json/server.json
export const DEFAULT_RAPIDAPI_HOST = "israel-company-kyb1.p.rapidapi.com"; // live listing host, verified 2026-12-30 (401 without key, placeholder host 404)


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
  { name: "company_lookup", path: "/v1/company",
    description: "Israeli company (KYB) lookup by 9-digit company number (ch.p., dashes accepted): private/public type, registry status with plain-English explanation, violating-company flag (chevra mefera), incorporation date, government-company flag, last annual-report year, registered address. Periodic snapshot, not real-time; no shareholders/directors.",
    properties: { number: str("Company number, e.g. 52-001395-4") }, required: ["number"] },
  { name: "company_search", path: "/v1/company/search",
    description: "Search Israeli companies by Hebrew or English name in the Corporations Authority registry.",
    properties: { q: str("Name fragment, Hebrew or English"), limit: str("Max results, up to 20") }, required: ["q"] },
  { name: "validate_company_number", path: "/v1/validate-company-number",
    description: "Validate Israeli company-number format (9 digits, 51=private / 52=public prefix). No checksum exists; format only, does not verify existence.",
    properties: { number: str("e.g. 520013954") }, required: ["number"] },
  { name: "entity_lookup", path: "/v1/entity",
    description: "Unified Israeli entity lookup by number: routes 51/52 company, 53/54/55 partnership, 58 nonprofit (amuta).",
    properties: { number: str("Entity number, e.g. 580000016") }, required: ["number"] },
  { name: "association_lookup", path: "/v1/association",
    description: "Israeli nonprofit (amuta) lookup; include=proper_management adds proper-management (nihul takin) approval.",
    properties: { number: str("Amuta number 58xxxxxxx"), include: str("proper_management (optional)") }, required: ["number"] },
  { name: "partnership_lookup", path: "/v1/partnership",
    description: "Israeli partnership lookup by number (53/54/55 prefix).",
    properties: { number: str("Partnership number") }, required: ["number"] },
  { name: "association_search", path: "/v1/association/search",
    description: "Search Israeli nonprofits by Hebrew or English name.",
    properties: { q: str("Name fragment"), limit: str("Max results, up to 20") }, required: ["q"] },
  { name: "partnership_search", path: "/v1/partnership/search",
    description: "Search Israeli partnerships by Hebrew or English name.",
    properties: { q: str("Name fragment"), limit: str("Max results, up to 20") }, required: ["q"] },
  { name: "validate_entity_number", path: "/v1/validate-entity-number",
    description: "Validate Israeli entity-number format and type by prefix. Format only.",
    properties: { number: str("e.g. 580000016") }, required: ["number"] },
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
          "RAPIDAPI_KEY is not set. Subscribe to Israel Company KYB API on RapidAPI " +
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
      return toolError(`Israel Company KYB API error (HTTP ${res.status}): ${text}`);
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
        serverInfo: { name: "israel-company-api", version: VERSION },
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