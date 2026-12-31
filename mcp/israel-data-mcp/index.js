#!/usr/bin/env node
// Israel Data API — MCP server (stdio, JSON-RPC 2.0). Zero dependencies.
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

export const VERSION = "0.2.3"; // keep in sync with package.json/server.json
export const DEFAULT_RAPIDAPI_HOST = "israel-cpi-hatzmada-business-days-holidays.p.rapidapi.com"; // live listing host, verified 2026-12-30 (401 without key, placeholder host 404)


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
  { name: "israel_day", path: "/v1/israel/day",
    description: "Everything about an Israeli date in one call: Hebrew date, holiday/rest day, business-day status, Shabbat times, VAT rate.",
    properties: { date: str("YYYY-MM-DD (default: today, Asia/Jerusalem)"), city: str("jerusalem|tel-aviv|haifa|beer-sheva|eilat") }, required: [] },
  { name: "exchange_rates", path: "/v1/exchange-rates",
    description: "ILS cross-rates derived from ECB euro reference rates (not Bank of Israel sha'ar yatzig).",
    properties: { base: str("Base currency, default ILS"), symbols: str("Comma-separated symbols, default USD,EUR,GBP") }, required: [] },
  { name: "cpi", path: "/v1/cpi",
    description: "Israel CBS Consumer Price Index, monthly value + monthly/annual change.",
    properties: { last: str("Number of months, 1-120, default 12") }, required: [] },
  { name: "cpi_link", path: "/v1/cpi/link",
    description: "CPI indexation (hatzmada): link an amount between two index months.",
    properties: { amount: str("Amount to link"), from: str("Base index month YYYY-MM"), to: str("Target index month YYYY-MM") },
    required: ["amount", "from", "to"] },
  { name: "holidays", path: "/v1/holidays",
    description: "Israeli holidays for a Gregorian year (Israel schedule), EN/HE names, rest-day and erev-chag/Chol HaMoed flags.",
    properties: { year: str("Default current year"), type: str("religious|national|fast (optional filter)") }, required: [] },
  { name: "business_days", path: "/v1/business-days",
    description: "Israeli business-day check (date) or count (from/to). Business day = Sun-Thu excl. rest days; Friday partial.",
    properties: { date: str("YYYY-MM-DD"), from: str("Range start"), to: str("Range end (max 366 days)") }, required: [] },
  { name: "business_days_add", path: "/v1/business-days/add",
    description: "Date after adding/subtracting n Israeli business days.",
    properties: { date: str("YYYY-MM-DD"), n: { type: "integer", description: "-366..366" } }, required: ["date", "n"] },
  { name: "hebrew_date", path: "/v1/hebrew-date",
    description: "Gregorian <-> Hebrew date conversion.",
    properties: { date: str("Gregorian YYYY-MM-DD"), hebrew: str("Hebrew YYYY-MM-DD, month 1=Nisan..7=Tishrei..13=Adar II") }, required: [] },
  { name: "shabbat_times", path: "/v1/shabbat-times",
    description: "Shabbat candle lighting and havdalah (Asia/Jerusalem) for a city or coordinates.",
    properties: { city: str("jerusalem|tel-aviv|haifa|beer-sheva|eilat"), date: str("Friday YYYY-MM-DD; default next Friday"),
      lat: str("Custom latitude"), lon: str("Custom longitude"),
      candleMinutes: str("Minutes before sunset"), havdalahMinutes: str("Minutes after Saturday sunset") }, required: [] },
  { name: "vat", path: "/v1/vat",
    description: "Standard Israeli VAT rate for a date (from 2010), optional add/extract calculation.",
    properties: { date: str("YYYY-MM-DD"), amount: { type: "number", description: "non-negative" }, mode: str("add|extract") }, required: [] },
  { name: "amount_in_words", path: "/v1/amount-in-words",
    description: "Amount in Hebrew words (shekels and agorot), for invoices.",
    properties: { amount: { type: "number", description: "0..999999999.99" } }, required: ["amount"] },
  { name: "validate_id", path: "/v1/validate-id",
    description: "Validate Israeli ID (teudat zehut) checksum.",
    properties: { id: str("1-9 digits") }, required: ["id"] },
  { name: "validate_phone", path: "/v1/validate-phone",
    description: "Validate and normalize an Israeli phone number (type + E.164).",
    properties: { phone: str("e.g. 050-1234567 or +972501234567") }, required: ["phone"] },
  { name: "validate_iban", path: "/v1/validate-iban",
    description: "Israeli IBAN format + mod-97 checksum, bank/branch/account split.",
    properties: { iban: str("IL + 21 digits, spaces allowed") }, required: ["iban"] },
  { name: "validate_postal_code", path: "/v1/validate-postal-code",
    description: "Validate Israeli postal code (mikud) format: current 7-digit vs legacy 5-digit. Format only, no locality lookup.",
    properties: { code: str("7 digits, e.g. 4336028") }, required: ["code"] },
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
          "RAPIDAPI_KEY is not set. Subscribe to Israel Data API on RapidAPI " +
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
      return toolError(`Israel Data API error (HTTP ${res.status}): ${text}`);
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
        serverInfo: { name: "israel-data-api", version: VERSION },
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