#!/usr/bin/env python3
"""Pull World Bank Open Data and write site/data.json for the dashboard.

Free, keyless, standard library only. Run by the scheduled GitHub Actions
workflow in .github/workflows/refresh.yml, and safe to run by hand.
"""

import collections
import json
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "site" / "data.json"
BASE = "https://api.worldbank.org/v2"
REPO = "nirajsg123-bit/global-business-dashboard"
WORKFLOW_FILE = "refresh.yml"
CURRENT_YEAR = datetime.now(timezone.utc).year

SHORT_REGION = {
    "Middle East, North Africa, Afghanistan & Pakistan": "Middle East & N. Africa",
}

INDICATORS = {
    "biz_new": ("IC.BUS.NREG", f"2010:{CURRENT_YEAR}"),
    "gdp": ("NY.GDP.MKTP.CD", f"2015:{CURRENT_YEAR}"),
    "gva_agr": ("NV.AGR.TOTL.ZS", f"2015:{CURRENT_YEAR}"),
    "gva_ind": ("NV.IND.TOTL.ZS", f"2015:{CURRENT_YEAR}"),
    "gva_srv": ("NV.SRV.TOTL.ZS", f"2015:{CURRENT_YEAR}"),
    "emp_agr": ("SL.AGR.EMPL.ZS", f"2015:{CURRENT_YEAR}"),
    "emp_ind": ("SL.IND.EMPL.ZS", f"2015:{CURRENT_YEAR}"),
    "emp_srv": ("SL.SRV.EMPL.ZS", f"2015:{CURRENT_YEAR}"),
}


def get(url, tries=4):
    """GET JSON with a few retries, so one flaky response does not fail a run."""
    last_error = None
    for attempt in range(tries):
        try:
            request = urllib.request.Request(
                url,
                headers={
                    "User-Agent": "global-business-dashboard/1.0 (GitHub Actions refresh)"
                },
            )
            with urllib.request.urlopen(request, timeout=60) as response:
                return json.loads(response.read().decode("utf-8"))
        except Exception as error:  # noqa: BLE001 - retry any network/JSON error
            last_error = error
            if attempt < tries - 1:
                time.sleep(2**attempt)
    raise RuntimeError(f"World Bank request failed: {url}: {last_error}")


def fetch_countries():
    """Country metadata: name, region, income group."""
    countries = {}
    page = 1
    while True:
        payload = get(f"{BASE}/country?format=json&per_page=400&page={page}")
        for entry in payload[1]:
            region = (entry.get("region") or {}).get("value", "").strip()
            income = (entry.get("incomeLevel") or {}).get("value") or "Not classified"
            countries[entry["id"]] = {
                "name": entry["name"],
                "region": region,
                "income": income,
                "iso3": entry["id"],
            }
        pages = int(payload[0].get("pages", 1) or 1)
        if page >= pages:
            break
        page += 1
    return countries


def fetch_indicator(code, date_range, countries):
    """All (iso3, year, value) points for one indicator."""
    points = []
    page = 1
    while True:
        url = (
            f"{BASE}/country/all/indicator/{code}?format=json"
            f"&per_page=20000&date={date_range}&page={page}"
        )
        payload = get(url)
        if not isinstance(payload, list) or len(payload) < 2 or payload[1] is None:
            break
        meta, rows = payload[0], payload[1]
        for row in rows:
            value = row.get("value")
            iso = row.get("countryiso3code")
            if value is None or iso not in countries:
                continue
            points.append((iso, int(row["date"]), float(value)))
        pages = int(meta.get("pages", 1) or 1)
        if page >= pages:
            break
        page += 1
    return points


def latest(series):
    """Latest reported (year, value) per country."""
    best = {}
    for iso, year, value in series:
        if iso not in best or year > best[iso][0]:
            best[iso] = (year, value)
    return best


def weighted_average(pairs, weights):
    """GDP-weighted average, with a plain average fallback if no weights exist."""
    total_weight = sum(weights.get(iso, 0) for iso, _ in pairs)
    if total_weight > 0:
        return sum(value * weights.get(iso, 0) for iso, value in pairs) / total_weight
    values = [value for _, value in pairs]
    return sum(values) / len(values) if values else None


def build():
    print("Fetching country metadata ...")
    countries = fetch_countries()
    print(f"  {len(countries)} entries")

    raw = {}
    for key, (code, date_range) in INDICATORS.items():
        raw[key] = fetch_indicator(code, date_range, countries)
        latest_year = max((year for _, year, _ in raw[key]), default=0)
        print(f"  {key:8s} {code}: {len(raw[key]):5d} points, latest year {latest_year}")

    biz = latest(raw["biz_new"])
    gdp = latest(raw["gdp"])
    gva_agr = latest(raw["gva_agr"])
    gva_ind = latest(raw["gva_ind"])
    gva_srv = latest(raw["gva_srv"])
    emp_agr = latest(raw["emp_agr"])
    emp_ind = latest(raw["emp_ind"])
    emp_srv = latest(raw["emp_srv"])

    regions = collections.defaultdict(dict)
    for iso, info in countries.items():
        raw_region = info["region"]
        if raw_region in ("Aggregates", ""):
            continue
        region = SHORT_REGION.get(raw_region, raw_region)
        regions[region][iso] = info

    region_rows = []
    slice_rows = []
    for region, members in sorted(regions.items()):
        isos = list(members)
        gdp_weights = {iso: gdp[iso][1] for iso in isos if iso in gdp}
        new_biz = sum(biz[iso][1] for iso in isos if iso in biz)
        gdp_total = sum(gdp_weights.values())
        if new_biz == 0 and gdp_total == 0:
            continue

        def share(series):
            pairs = [(iso, series[iso][1]) for iso in isos if iso in series]
            return weighted_average(pairs, gdp_weights)

        a_gva, i_gva, s_gva = share(gva_agr), share(gva_ind), share(gva_srv)
        a_emp, i_emp, s_emp = share(emp_agr), share(emp_ind), share(emp_srv)

        region_rows.append(
            {
                "region": region,
                "new_biz": round(new_biz),
                "gdp_tn": round(gdp_total / 1e12, 2),
                "agr_gva": round(a_gva / 100, 4),
                "ind_gva": round(i_gva / 100, 4),
                "srv_gva": round(s_gva / 100, 4),
                "agr_emp": round(a_emp / 100, 4),
                "srv_emp": round(s_emp / 100, 4),
                "countries": sum(1 for iso in isos if iso in biz),
            }
        )
        for sector, gva_share, emp_share in (
            ("Agriculture", a_gva, a_emp),
            ("Industry", i_gva, i_emp),
            ("Services", s_gva, s_emp),
        ):
            slice_rows.append(
                {
                    "region": region,
                    "sector": sector,
                    "gva_share": round(gva_share / 100, 4),
                    "emp_share": round(emp_share / 100, 4),
                }
            )

    yearly = collections.defaultdict(lambda: [0.0, 0])
    for _iso, year, value in raw["biz_new"]:
        if 2010 <= year <= CURRENT_YEAR:
            yearly[year][0] += value
            yearly[year][1] += 1
    year_rows = [
        {"year": str(year), "new_biz": round(total), "countries": count}
        for year, (total, count) in sorted(yearly.items())
        if count >= 100
    ]

    eligible = [
        iso for iso in biz if countries[iso]["region"] not in ("Aggregates", "")
    ]
    top = sorted(eligible, key=lambda iso: (-biz[iso][1], countries[iso]["name"]))[:36]
    country_rows = []
    for iso in top:
        info = countries[iso]
        raw_region = info["region"]
        year, value = biz[iso]
        country_rows.append(
            {
                "country": info["name"],
                "region": SHORT_REGION.get(raw_region, raw_region),
                "income": info["income"],
                "year": str(year),
                "new_biz": round(value),
                "gdp_bn": round(gdp[iso][1] / 1e9, 1) if iso in gdp else None,
                "srv_emp": round(emp_srv[iso][1] / 100, 3) if iso in emp_srv else None,
            }
        )

    total_biz = sum(row["new_biz"] for row in region_rows)
    total_countries = sum(row["countries"] for row in region_rows)
    latest_registration_year = max((year for _, year, _ in raw["biz_new"]), default=0)

    if len(region_rows) < 7 or total_countries < 150:
        raise SystemExit(
            f"Validation failed: {len(region_rows)} regions, {total_countries} countries"
        )
    if len(year_rows) < 10 or len(country_rows) < 30:
        raise SystemExit(
            f"Validation failed: {len(year_rows)} years, {len(country_rows)} countries"
        )

    payload = {
        "meta": {
            "title": "Global Business Dashboard",
            "fetchedAt": datetime.now(timezone.utc)
            .replace(microsecond=0)
            .isoformat()
            .replace("+00:00", "Z"),
            "staleAfterHours": 10,
            "refreshHours": 6,
            "source": "World Bank Open Data API",
            "sourceUrl": "https://data.worldbank.org/",
            "apiUrl": "https://api.worldbank.org/v2",
            "license": "CC BY 4.0",
            "repo": REPO,
            "workflowFile": WORKFLOW_FILE,
            "latestRegistrationYear": latest_registration_year,
            "totalNewBusinesses": total_biz,
            "countriesCovered": total_countries,
        },
        "regions": region_rows,
        "slices": slice_rows,
        "years": year_rows,
        "countries": country_rows,
    }

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(
        f"Wrote {OUT.relative_to(ROOT)}: {len(region_rows)} regions, "
        f"{len(slice_rows)} sector slices, {len(year_rows)} years, "
        f"{len(country_rows)} top countries; "
        f"{total_countries} countries, {total_biz:,} new businesses, "
        f"pulled {payload['meta']['fetchedAt']}"
    )


if __name__ == "__main__":
    build()
