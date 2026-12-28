# Global Business Dashboard

A self-updating dashboard of business registrations, GDP and sector structure
for 182 countries, using free World Bank Open Data.

**Live site:** https://nirajsg123-bit.github.io/global-business-dashboard/

## How the automatic refresh works

- `scripts/build_data.py` pulls eight World Bank indicators (no API key), takes
  each country's latest reported year, and writes `site/data.json`.
- `.github/workflows/refresh.yml` runs the pull **every 6 hours** (00:17, 06:17,
  12:17 and 18:17 UTC). It commits the new `site/data.json` and deploys `site/`
  to GitHub Pages. It also runs on every push to `main` and can be started by
  hand from the Actions tab.
- The page shows how old the data is and marks it stale after **10 hours**.
- Everything runs on the free tier: GitHub Actions is free for public
  repositories, GitHub Pages is free for public repositories, and the World
  Bank API is free and keyless.

World Bank figures are annual. Most runs return the same numbers and only
update the pull time; values change when a country publishes a new year.

## Run locally

```bash
python scripts/build_data.py
python -m http.server --directory site 8000
```

Then open http://localhost:8000.

## Data notes

- Source: World Bank Open Data API (CC BY 4.0),
  <https://api.worldbank.org/v2>.
- New businesses = newly registered limited liability corporations (or the
  local equivalent) per calendar year (`IC.BUS.NREG`). This is not every shop
  or sole trader.
- Sectors are three broad groups: agriculture, industry and services. Regional
  shares are weighted by GDP; each country uses its latest reported year.
- Value added by the three sectors can add up to less than 100% of GDP. The
  charts show the grey remainder as net taxes and residual.
- `site/data.json` keeps the top 36 countries by new business registrations;
  region totals and world figures cover all reporting countries.
