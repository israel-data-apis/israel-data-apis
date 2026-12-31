// Israel Data APIs — thin JavaScript client (zero dependencies, Node >=18 / browsers).
// Prepared for the public repo github.com/israel-data-apis (not on npm).
// Quota safety: every call goes through RapidAPI with the CALLER's own key,
// so plan quotas/billing apply. No key is bundled; without one, calls throw
// before any request is made. Hosts verified live 2026-12-30 (401 without key).
export const HOSTS = {
  data: "israel-cpi-hatzmada-business-days-holidays.p.rapidapi.com",
  vehicle: "israel-vehicle-check.p.rapidapi.com",
  company: "israel-company-kyb1.p.rapidapi.com",
};
export class IsraelDataApiError extends Error {
  constructor(status, body) {
    super(body?.error?.message || `Israel Data API request failed (${status})`);
    this.status = status; this.code = body?.error?.code || null; this.body = body;
  }
}
export function createClient({ apiKey, fetchImpl = fetch, hosts = HOSTS } = {}) {
  if (!apiKey) throw new Error(
    "apiKey is required: subscribe on RapidAPI (free tier available) and pass your own X-RapidAPI-Key");
  async function get(api, path, params = {}) {
    const host = hosts[api];
    if (!host || !host.endsWith(".p.rapidapi.com"))
      throw new Error(`refusing to send API key to non-RapidAPI host: ${host}`);
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params))
      if (v !== undefined && v !== null) qs.set(k, Array.isArray(v) ? v.join(",") : String(v));
    const res = await fetchImpl(`https://${host}${path}${qs.size ? "?" + qs : ""}`,
      { headers: { "X-RapidAPI-Key": apiKey, "X-RapidAPI-Host": host, Accept: "application/json" } });
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new IsraelDataApiError(res.status, body);
    return body;
  }
  return {
    // Israel Data API (CPI / business days / holidays)
    israelDay: (params) => get("data", "/v1/israel/day", params),
    cpi: (params) => get("data", "/v1/cpi", params),
    cpiLink: (params) => get("data", "/v1/cpi/link", params),
    businessDays: (params) => get("data", "/v1/business-days", params),
    addBusinessDays: (params) => get("data", "/v1/business-days/add", params),
    holidays: (params) => get("data", "/v1/holidays", params),
    hebrewDate: (params) => get("data", "/v1/hebrew-date", params),
    shabbatTimes: (params) => get("data", "/v1/shabbat-times", params),
    exchangeRates: (params) => get("data", "/v1/exchange-rates", params),
    vat: (params) => get("data", "/v1/vat", params),
    validateId: (id) => get("data", "/v1/validate-id", { id }),
    validatePhone: (phone) => get("data", "/v1/validate-phone", { phone }),
    validateIban: (iban) => get("data", "/v1/validate-iban", { iban }),
    validatePostalCode: (code) => get("data", "/v1/validate-postal-code", { code }),
    amountInWords: (amount) => get("data", "/v1/amount-in-words", { amount }),
    // Israel Vehicle Check API (v0.4.0 live: batch + licenceFeeEstimate in bundle)
    vehicleCheck: (plate) => get("vehicle", "/v1/vehicle", { plate }),
    vehicleBatchCheck: (plates) => get("vehicle", "/v1/vehicles/batch", { plates }),
    vehicleRecalls: (plate) => get("vehicle", "/v1/vehicle/recalls", { plate }),
    vehicleSpecs: (plate) => get("vehicle", "/v1/vehicle/specs", { plate }),
    modelSpecs: (params) => get("vehicle", "/v1/model-specs", params),
    validatePlate: (plate) => get("vehicle", "/v1/validate-plate", { plate }),
    // Israel Company (KYB) API
    companyLookup: (number) => get("company", "/v1/company", { number }),
    companySearch: (q, limit) => get("company", "/v1/company/search", { q, limit }),
    entityLookup: (number) => get("company", "/v1/entity", { number }),
    associationLookup: (number, include) => get("company", "/v1/association", { number, include }),
    associationSearch: (q, limit) => get("company", "/v1/association/search", { q, limit }),
    partnershipLookup: (number) => get("company", "/v1/partnership", { number }),
    partnershipSearch: (q, limit) => get("company", "/v1/partnership/search", { q, limit }),
    validateCompanyNumber: (number) => get("company", "/v1/validate-company-number", { number }),
    validateEntityNumber: (number) => get("company", "/v1/validate-entity-number", { number }),
    // Escape hatch for any documented endpoint
    get,
  };
}
