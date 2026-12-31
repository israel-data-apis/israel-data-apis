"""Israel Data APIs — thin Python client (stdlib only, Python >=3.9).

Prepared for the public repo github.com/israel-data-apis (not on PyPI).
Quota safety: every call goes through RapidAPI with the CALLER's own key,
so plan quotas/billing apply. No key is bundled; without one, construction
raises before any request. Hosts verified live 2026-12-30 (401 without key).
"""
import json
import urllib.parse
import urllib.request

HOSTS = {
    "data": "israel-cpi-hatzmada-business-days-holidays.p.rapidapi.com",
    "vehicle": "israel-vehicle-check.p.rapidapi.com",
    "company": "israel-company-kyb1.p.rapidapi.com",
}


class IsraelDataApiError(Exception):
    def __init__(self, status, body):
        self.status, self.body = status, body
        self.code = (body or {}).get("error", {}).get("code")
        super().__init__((body or {}).get("error", {}).get("message")
                         or f"Israel Data API request failed ({status})")


class IsraelDataClient:
    def __init__(self, api_key, hosts=None, opener=None):
        if not api_key:
            raise ValueError("api_key is required: subscribe on RapidAPI "
                             "(free tier available) and pass your own key")
        self.api_key = api_key
        self.hosts = hosts or HOSTS
        self._opener = opener or urllib.request.urlopen

    def get(self, api, path, **params):
        host = self.hosts[api]
        if not host.endswith(".p.rapidapi.com"):
            raise ValueError(f"refusing to send API key to non-RapidAPI host: {host}")
        clean = {k: (",".join(map(str, v)) if isinstance(v, (list, tuple)) else v)
                 for k, v in params.items() if v is not None}
        qs = urllib.parse.urlencode(clean)
        req = urllib.request.Request(
            f"https://{host}{path}" + (f"?{qs}" if qs else ""),
            headers={"X-RapidAPI-Key": self.api_key, "X-RapidAPI-Host": host,
                     "Accept": "application/json"})
        try:
            with self._opener(req) as res:
                return json.loads(res.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            raise IsraelDataApiError(e.code, json.loads(e.read().decode("utf-8") or "null"))

    # Israel Data API
    def israel_day(self, **p): return self.get("data", "/v1/israel/day", **p)
    def cpi_link(self, **p): return self.get("data", "/v1/cpi/link", **p)
    def business_days(self, **p): return self.get("data", "/v1/business-days", **p)
    def holidays(self, **p): return self.get("data", "/v1/holidays", **p)
    def validate_id(self, id): return self.get("data", "/v1/validate-id", id=id)
    def cpi(self, **p): return self.get("data", "/v1/cpi", **p)
    def add_business_days(self, **p): return self.get("data", "/v1/business-days/add", **p)
    def hebrew_date(self, **p): return self.get("data", "/v1/hebrew-date", **p)
    def shabbat_times(self, **p): return self.get("data", "/v1/shabbat-times", **p)
    def exchange_rates(self, **p): return self.get("data", "/v1/exchange-rates", **p)
    def vat(self, **p): return self.get("data", "/v1/vat", **p)
    def amount_in_words(self, amount): return self.get("data", "/v1/amount-in-words", amount=amount)
    def validate_phone(self, phone): return self.get("data", "/v1/validate-phone", phone=phone)
    def validate_iban(self, iban): return self.get("data", "/v1/validate-iban", iban=iban)
    def validate_postal_code(self, code): return self.get("data", "/v1/validate-postal-code", code=code)
    # Israel Vehicle Check API (v0.4.0 live: batch + licenceFeeEstimate in bundle)
    def vehicle_check(self, plate): return self.get("vehicle", "/v1/vehicle", plate=plate)
    def vehicle_batch_check(self, plates):
        return self.get("vehicle", "/v1/vehicles/batch", plates=plates)
    def vehicle_recalls(self, plate): return self.get("vehicle", "/v1/vehicle/recalls", plate=plate)
    def vehicle_specs(self, plate): return self.get("vehicle", "/v1/vehicle/specs", plate=plate)
    def model_specs(self, **p): return self.get("vehicle", "/v1/model-specs", **p)
    def validate_plate(self, plate): return self.get("vehicle", "/v1/validate-plate", plate=plate)
    # Israel Company (KYB) API
    def company_lookup(self, number): return self.get("company", "/v1/company", number=number)
    def company_search(self, q, limit=None):
        return self.get("company", "/v1/company/search", q=q, limit=limit)
    def entity_lookup(self, number): return self.get("company", "/v1/entity", number=number)
    def association_lookup(self, number, include=None):
        return self.get("company", "/v1/association", number=number, include=include)
    def partnership_lookup(self, number):
        return self.get("company", "/v1/partnership", number=number)
    def association_search(self, q, limit=None):
        return self.get("company", "/v1/association/search", q=q, limit=limit)
    def partnership_search(self, q, limit=None):
        return self.get("company", "/v1/partnership/search", q=q, limit=limit)
    def validate_company_number(self, number):
        return self.get("company", "/v1/validate-company-number", number=number)
    def validate_entity_number(self, number):
        return self.get("company", "/v1/validate-entity-number", number=number)
