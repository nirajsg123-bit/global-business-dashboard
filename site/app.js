(() => {
  "use strict";

  const SECTORS = ["Agriculture", "Industry", "Services"];
  const SECTOR_COLORS = {
    Agriculture: "#16a34a",
    Industry: "#f59e0b",
    Services: "#2563eb",
  };
  const SECTOR_CLASS = {
    Agriculture: "agr",
    Industry: "ind",
    Services: "srv",
  };

  const ICONS = {
    building:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 21V5.5L12 2l8 3.5V21"/><path d="M2.5 21h19M8.5 9h1m5 0h1m-7 4h1m5 0h1m-7 4h1m5 0h1"/></svg>',
    globe:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9S14.5 18.3 12 21M12 3C9.5 5.7 8.2 8.7 8.2 12S9.5 18.3 12 21"/></svg>',
    coins:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3Z"/><path d="M4 7v5c0 1.7 3.6 3 8 3s8-1.3 8-3V7"/><path d="M4 12v5c0 1.7 3.6 3 8 3s8-1.3 8-3v-5"/></svg>',
    briefcase:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 12h18"/></svg>',
    users:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.2"/><path d="M2.5 20c0-3.3 2.9-5.5 6.5-5.5s6.5 2.2 6.5 5.5"/><path d="M16 5.2a3.2 3.2 0 0 1 0 6.2M17.5 14.8c2.4.6 4 2.4 4 5.2"/></svg>',
  };

  const state = {
    data: null,
    countrySort: { key: "new_biz", dir: "desc" },
    countrySearch: "",
    regionFilter: "all",
    countriesBound: false,
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const nfInt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  function esc(value) {
    return String(value).replace(/[&<>"']/g, (ch) => {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function trimZero(text) {
    return text.replace(/\.0+$/, "");
  }

  function fmtInt(value) {
    return nfInt.format(Math.round(Number(value) || 0));
  }

  function fmt1(value) {
    return nf1.format(Number(value) || 0);
  }

  function fmtCompact(value) {
    const n = Number(value) || 0;
    const abs = Math.abs(n);
    if (abs >= 1e12) return trimZero((n / 1e12).toFixed(2)) + "T";
    if (abs >= 1e9) return trimZero((n / 1e9).toFixed(1)) + "B";
    if (abs >= 1e6) return trimZero((n / 1e6).toFixed(1)) + "M";
    if (abs >= 1e3) return trimZero((n / 1e3).toFixed(1)) + "K";
    return fmtInt(n);
  }

  function fmtPct(value, digits = 1) {
    const n = Number(value);
    if (value == null || !Number.isFinite(n)) return "—";
    return (n * 100).toFixed(digits).replace(/\.0+$/, "") + "%";
  }

  function sum(rows, key) {
    return rows.reduce((total, row) => total + (Number(row[key]) || 0), 0);
  }

  function avg(rows, key) {
    const values = rows.map((row) => Number(row[key])).filter((v) => Number.isFinite(v));
    if (!values.length) return null;
    return values.reduce((a, b) => a + b, 0) / values.length;
  }

  function parseDate(iso) {
    const t = Date.parse(iso);
    return Number.isFinite(t) ? t : null;
  }

  function fmtDateTimeUTC(iso) {
    const t = parseDate(iso);
    if (t == null) return "—";
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZone: "UTC",
      timeZoneName: "short",
    }).format(new Date(t));
  }

  function ageLabel(ms) {
    const safe = Math.max(0, ms);
    const mins = Math.floor(safe / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return mins + " min ago";
    const hours = Math.floor(mins / 60);
    const rem = mins % 60;
    if (hours < 24) return hours + " h" + (rem ? " " + rem + " min" : "") + " ago";
    const days = Math.floor(hours / 24);
    return days + (days === 1 ? " day" : " days") + " ago";
  }

  function nextScheduledRun(now = new Date()) {
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth();
    const day = now.getUTCDate();
    for (const dayOffset of [0, 1]) {
      for (const hour of [0, 6, 12, 18]) {
        const candidate = new Date(Date.UTC(year, month, day + dayOffset, hour, 17, 0));
        if (candidate.getTime() > now.getTime()) return candidate;
      }
    }
    return null;
  }

  function freshness() {
    const meta = (state.data && state.data.meta) || {};
    const fetched = parseDate(meta.fetchedAt);
    const limit = Number(meta.staleAfterHours) || 10;
    if (fetched == null) {
      return { known: false, stale: true, ageMs: null, hours: null, fetchedAt: meta.fetchedAt, limit };
    }
    const ageMs = Date.now() - fetched;
    const hours = ageMs / 3600000;
    return { known: true, stale: hours > limit, ageMs, hours, fetchedAt: meta.fetchedAt, limit };
  }

  function niceMax(value) {
    if (!(value > 0)) return 1;
    const exp = Math.floor(Math.log10(value));
    const f = value / Math.pow(10, exp);
    const steps = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
    const next = steps.find((s) => f <= s + 1e-9) || 10;
    return next * Math.pow(10, exp);
  }

  function fmtAxis(value) {
    if (value === 0) return "0";
    if (value >= 1e9) return trimZero((value / 1e9).toFixed(1)) + "B";
    if (value >= 1e6) return trimZero((value / 1e6).toFixed(1)) + "M";
    if (value >= 1e3) return trimZero((value / 1e3).toFixed(1)) + "K";
    return String(Math.round(value));
  }

  /* ---------- Tooltip ---------- */

  function showTip(text, x, y) {
    const tip = $("#tooltip");
    if (!tip) return;
    tip.textContent = text;
    tip.hidden = false;
    const rect = tip.getBoundingClientRect();
    let left = x + 14;
    let top = y - rect.height - 12;
    if (left + rect.width > window.innerWidth - 8) left = x - rect.width - 14;
    if (left < 8) left = 8;
    if (top < 8) top = y + 18;
    tip.style.left = left + "px";
    tip.style.top = top + "px";
  }

  function hideTip() {
    const tip = $("#tooltip");
    if (tip) tip.hidden = true;
  }

  function bindTooltip() {
    const handle = (event) => {
      const target = event.target instanceof Element ? event.target.closest("[data-tip]") : null;
      if (!target) {
        hideTip();
        return;
      }
      showTip(target.getAttribute("data-tip") || "", event.clientX, event.clientY);
    };
    document.addEventListener("pointermove", handle);
    document.addEventListener("pointerdown", handle);
    document.documentElement.addEventListener("pointerleave", hideTip);
    window.addEventListener("scroll", hideTip, { passive: true });
  }

  /* ---------- Tabs ---------- */

  function activateTab(name) {
    const tabs = $$(".tab-btn");
    const panels = $$(".tab-panel");
    tabs.forEach((btn) => {
      const on = btn.dataset.tab === name;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-selected", on ? "true" : "false");
      btn.tabIndex = on ? 0 : -1;
    });
    panels.forEach((panel) => {
      panel.hidden = panel.id !== "tab-" + name;
    });
    hideTip();
  }

  function bindTabs() {
    const tabs = $$(".tab-btn");
    tabs.forEach((btn, index) => {
      btn.addEventListener("click", () => activateTab(btn.dataset.tab));
      btn.addEventListener("keydown", (event) => {
        let next = null;
        if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
        if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
        if (event.key === "Home") next = 0;
        if (event.key === "End") next = tabs.length - 1;
        if (next != null) {
          event.preventDefault();
          tabs[next].focus();
          activateTab(tabs[next].dataset.tab);
        }
      });
    });
    const hash = (location.hash || "").replace("#", "");
    if (["overview", "trends", "countries", "about"].includes(hash)) activateTab(hash);
  }

  /* ---------- KPI cards ---------- */

  function renderKpis(data) {
    const regions = data.regions || [];
    const totalBiz = sum(regions, "new_biz");
    const totalCountries = sum(regions, "countries");
    const totalGdp = sum(regions, "gdp_tn");
    const srvGva = avg(regions, "srv_gva");
    const srvEmp = avg(regions, "srv_emp");

    const cards = [
      {
        color: "blue",
        icon: "building",
        label: "New businesses registered",
        value: fmtCompact(totalBiz),
        note: "new limited companies in each country's latest reported year",
      },
      {
        color: "teal",
        icon: "globe",
        label: "Countries covered",
        value: fmtInt(totalCountries),
        note: "every country the World Bank reports",
      },
      {
        color: "violet",
        icon: "coins",
        label: "World GDP",
        value: "$" + fmt1(totalGdp) + "T",
        note: "USD trillions, sum of all regions",
      },
      {
        color: "amber",
        icon: "briefcase",
        label: "Services share of output",
        value: fmtPct(srvGva, 1),
        note: "regional average of value added",
      },
      {
        color: "rose",
        icon: "users",
        label: "Services share of jobs",
        value: fmtPct(srvEmp, 1),
        note: "regional average of total employment",
      },
    ];

    $("#kpi-grid").innerHTML = cards
      .map(
        (card) => `<article class="kpi kpi-${card.color}">
          <div class="kpi-top"><span class="kpi-icon" aria-hidden="true">${ICONS[card.icon]}</span><span class="kpi-label">${esc(card.label)}</span></div>
          <div class="kpi-value">${esc(card.value)}</div>
          <div class="kpi-note">${esc(card.note)}</div>
        </article>`
      )
      .join("");

    const heroCountries = $("#hero-countries");
    if (heroCountries) heroCountries.textContent = fmtInt(totalCountries);
  }

  /* ---------- Charts ---------- */

  function renderBars(el, rows, labelKey, valueKey, options) {
    if (!el) return;
    const opts = options || {};
    const sorted = [...rows].sort((a, b) => (Number(b[valueKey]) || 0) - (Number(a[valueKey]) || 0));
    const max = Math.max(...sorted.map((row) => Number(row[valueKey]) || 0), 0);
    el.className = "bars bars-" + (opts.color || "blue");
    el.innerHTML = sorted
      .map((row) => {
        const value = Number(row[valueKey]) || 0;
        const width = max > 0 ? Math.max((value / max) * 100, value > 0 ? 1.2 : 0) : 0;
        const tip = opts.tip ? opts.tip(row) : row[labelKey] + ": " + value;
        const shown = opts.value ? opts.value(row) : fmtCompact(value);
        return `<div class="bar-row" data-tip="${esc(tip)}">
          <div class="bar-label">${esc(row[labelKey])}</div>
          <div class="bar-track"><div class="bar-fill" style="width:${width.toFixed(2)}%"></div></div>
          <div class="bar-value">${esc(shown)}</div>
        </div>`;
      })
      .join("");
  }

  function renderLegend(el, includeResidual = false) {
    if (!el) return;
    let html = SECTORS.map(
      (sector) =>
        `<span class="legend-item"><span class="legend-swatch" style="background:${SECTOR_COLORS[sector]}"></span>${sector}</span>`
    ).join("");
    if (includeResidual) {
      html += '<span class="legend-item"><span class="legend-swatch" style="background:#cbd5e1"></span>Net taxes &amp; residual</span>';
    }
    el.innerHTML = html;
  }

  function renderStacks(el, slices, valueKey, noun, includeResidual = false) {
    if (!el) return;
    const byRegion = new Map();
    slices.forEach((slice) => {
      if (!byRegion.has(slice.region)) byRegion.set(slice.region, []);
      byRegion.get(slice.region).push(slice);
    });
    const servicesShare = (region) => {
      const item = byRegion.get(region).find((slice) => slice.sector === "Services");
      return item ? Number(item[valueKey]) || 0 : 0;
    };
    const order = [...byRegion.keys()].sort((a, b) => servicesShare(b) - servicesShare(a));

    el.innerHTML = order
      .map((region) => {
        let used = 0;
        let segments = byRegion
          .get(region)
          .map((slice) => {
            const value = Math.max(0, Number(slice[valueKey]) || 0);
            used += value;
            const show = value >= 0.075;
            const label = show ? fmtPct(value, 0) : "";
            const tip = region + " · " + slice.sector + ": " + fmtPct(value, 1) + " of " + noun;
            return `<div class="seg seg-${SECTOR_CLASS[slice.sector] || "other"}" style="width:${(value * 100).toFixed(2)}%" data-tip="${esc(tip)}">${esc(label)}</div>`;
          })
          .join("");
        if (includeResidual) {
          const residual = Math.max(0, 1 - Math.min(used, 1));
          if (residual > 0.001) {
            const show = residual >= 0.055;
            const tip = region + " · Net taxes & residual: " + fmtPct(residual, 1) + " of " + noun;
            segments += `<div class="seg seg-other" style="width:${(residual * 100).toFixed(2)}%" data-tip="${esc(tip)}">${show ? esc(fmtPct(residual, 0)) : ""}</div>`;
          }
        }
        return `<div class="stack-row">
          <div class="stack-label">${esc(region)}</div>
          <div class="stack-bar" role="img" aria-label="${esc(region + " sector shares")}">${segments}</div>
        </div>`;
      })
      .join("");
  }

  function renderDonut(el, slices) {
    if (!el) return;
    const items = SECTORS.map((sector) => ({
      sector,
      value: avg(slices.filter((slice) => slice.sector === sector), "gva_share") || 0,
      color: SECTOR_COLORS[sector],
    }));
    const sectorTotal = sum(items, "value");
    const residual = Math.max(0, 1 - Math.min(sectorTotal, 1));
    if (residual > 0.001) items.push({ sector: "Net taxes & residual", value: residual, color: "#cbd5e1" });
    const total = sum(items, "value") || 1;
    const radius = 68;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    let arcs = "";
    items.forEach((item) => {
      const length = (item.value / total) * circumference;
      arcs += `<circle class="donut-seg" cx="100" cy="100" r="${radius}" fill="none" stroke="${item.color}" stroke-width="26" stroke-dasharray="${length.toFixed(2)} ${(circumference - length).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 100 100)" data-tip="${esc(item.sector + ": " + fmtPct(item.value, 1) + " of world output (average of regions)")}"/>`;
      offset += length;
    });
    const services = items.find((item) => item.sector === "Services") || { value: 0 };
    const aria =
      "Sector share of world output. " +
      items.map((item) => item.sector + " " + fmtPct(item.value, 1)).join(", ") +
      ".";

    el.innerHTML = `<div class="donut-layout">
      <svg class="donut-svg" viewBox="0 0 200 200" role="img" aria-label="${esc(aria)}">
        <circle cx="100" cy="100" r="${radius}" fill="none" stroke="#eef2f7" stroke-width="26"/>
        ${arcs}
        <text x="100" y="95" text-anchor="middle" class="donut-value">${esc(fmtPct(services.value, 0))}</text>
        <text x="100" y="116" text-anchor="middle" class="donut-label">Services</text>
      </svg>
      <div class="donut-legend">
        ${items
          .map(
            (item) => `<div class="donut-legend-row" data-tip="${esc(item.sector + ": " + fmtPct(item.value, 1) + " of world output")}">
              <span class="legend-swatch" style="background:${item.color}"></span>
              <span class="donut-legend-name">${item.sector}</span>
              <span class="donut-legend-val">${esc(fmtPct(item.value, 1))}</span>
            </div>`
          )
          .join("")}
      </div>
    </div>`;
  }

  function renderLineChart(el, rows) {
    if (!el) return;
    const W = 900;
    const H = 340;
    const pad = { l: 62, r: 24, t: 24, b: 44 };
    const values = rows.map((row) => Number(row.new_biz) || 0);
    const max = niceMax(Math.max(...values));
    const innerW = W - pad.l - pad.r;
    const innerH = H - pad.t - pad.b;
    const x = (index) => pad.l + (rows.length === 1 ? innerW / 2 : (index * innerW) / (rows.length - 1));
    const y = (value) => pad.t + innerH * (1 - value / max);

    let grid = "";
    for (let tick = 0; tick <= 4; tick += 1) {
      const value = (max * tick) / 4;
      const yy = y(value).toFixed(1);
      grid += `<line class="grid-line" x1="${pad.l}" y1="${yy}" x2="${W - pad.r}" y2="${yy}"/><text class="axis-label" x="${pad.l - 12}" y="${(Number(yy) + 4).toFixed(1)}" text-anchor="end">${fmtAxis(value)}</text>`;
    }

    let xLabels = "";
    rows.forEach((row, index) => {
      if (index % 2 === 0 || index === rows.length - 1) {
        xLabels += `<text class="axis-label" x="${x(index).toFixed(1)}" y="${H - pad.b + 26}" text-anchor="middle">${esc(row.year)}</text>`;
      }
    });

    const points = rows.map((row, index) => [x(index), y(Number(row.new_biz) || 0)]);
    const linePath = points.map((point, index) => `${index ? "L" : "M"}${point[0].toFixed(1)},${point[1].toFixed(1)}`).join(" ");
    const baseline = y(0).toFixed(1);
    const areaPath = `${linePath} L${points[points.length - 1][0].toFixed(1)},${baseline} L${points[0][0].toFixed(1)},${baseline} Z`;

    const dots = rows
      .map((row, index) => {
        const value = Number(row.new_biz) || 0;
        const tip = `${row.year}: ${fmtInt(value)} new businesses · ${fmtInt(row.countries)} countries reporting`;
        return `<g class="point" data-tip="${esc(tip)}"><circle cx="${points[index][0].toFixed(1)}" cy="${points[index][1].toFixed(1)}" r="15" fill="transparent"/><circle class="dot" cx="${points[index][0].toFixed(1)}" cy="${points[index][1].toFixed(1)}" r="4.5"/></g>`;
      })
      .join("");

    el.innerHTML = `<svg class="svg-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Line chart of global new business registrations by year">
      <defs><linearGradient id="areaBlue" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2563eb" stop-opacity=".22"/><stop offset="100%" stop-color="#2563eb" stop-opacity=".01"/></linearGradient></defs>
      ${grid}${xLabels}
      <path class="area-fill" d="${areaPath}"/>
      <path class="line-path" d="${linePath}"/>
      ${dots}
    </svg>`;
  }

  function renderReportingChart(el, rows) {
    if (!el) return;
    const W = 440;
    const H = 340;
    const pad = { l: 46, r: 14, t: 24, b: 44 };
    const values = rows.map((row) => Number(row.countries) || 0);
    const max = niceMax(Math.max(...values));
    const innerW = W - pad.l - pad.r;
    const innerH = H - pad.t - pad.b;
    const step = innerW / rows.length;
    const barWidth = Math.max(6, step * 0.62);
    const centerX = (index) => pad.l + step * index + step / 2;
    const y = (value) => pad.t + innerH * (1 - value / max);

    let grid = "";
    for (let tick = 0; tick <= 4; tick += 1) {
      const value = (max * tick) / 4;
      const yy = y(value).toFixed(1);
      grid += `<line class="grid-line" x1="${pad.l}" y1="${yy}" x2="${W - pad.r}" y2="${yy}"/><text class="axis-label" x="${pad.l - 10}" y="${(Number(yy) + 4).toFixed(1)}" text-anchor="end">${fmtAxis(value)}</text>`;
    }

    let xLabels = "";
    const lastIndex = rows.length - 1;
    rows.forEach((row, index) => {
      const year = Number(row.year);
      if (index === 0 || index === lastIndex || year % 3 === 0) {
        xLabels += `<text class="axis-label" x="${centerX(index).toFixed(1)}" y="${H - pad.b + 26}" text-anchor="middle">${esc(row.year)}</text>`;
      }
    });

    const bars = rows
      .map((row, index) => {
        const value = Number(row.countries) || 0;
        const top = y(value);
        const height = Math.max(0, y(0) - top);
        const tip = `${row.year}: ${fmtInt(value)} countries reporting`;
        return `<rect class="bar-teal" x="${(centerX(index) - barWidth / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${barWidth.toFixed(1)}" height="${height.toFixed(1)}" rx="3" data-tip="${esc(tip)}"/>`;
      })
      .join("");

    el.innerHTML = `<svg class="svg-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Bar chart of countries reporting new business registrations each year">
      ${grid}${xLabels}${bars}
    </svg>`;
  }

  function renderYearTable(rows) {
    const body = $("#year-rows");
    if (!body) return;
    const sorted = [...rows].sort((a, b) => String(b.year).localeCompare(String(a.year)));
    body.innerHTML = sorted
      .map(
        (row) => `<tr><td>${esc(row.year)}</td><td class="num">${fmtInt(row.new_biz)}</td><td class="num">${fmtInt(row.countries)}</td></tr>`
      )
      .join("");
  }

  /* ---------- Countries ---------- */

  function heatStyle(value) {
    if (value == null || !Number.isFinite(Number(value))) return "";
    const alpha = Math.max(0, Math.min(1, (Number(value) - 0.3) / 0.55));
    return ` style="background:rgba(13,148,136,${(0.03 + alpha * 0.22).toFixed(3)})"`;
  }

  function updateSortHeaders() {
    $$("#table-countries th.sortable").forEach((th) => {
      const active = th.dataset.sort === state.countrySort.key;
      th.classList.toggle("sorted-asc", active && state.countrySort.dir === "asc");
      th.classList.toggle("sorted-desc", active && state.countrySort.dir === "desc");
      th.setAttribute("aria-sort", active ? (state.countrySort.dir === "asc" ? "ascending" : "descending") : "none");
    });
  }

  function renderCountryRows() {
    const data = state.data;
    const all = data.countries || [];
    const query = state.countrySearch.trim().toLowerCase();
    const region = state.regionFilter;
    const rows = all.filter((row) => {
      if (region !== "all" && row.region !== region) return false;
      if (!query) return true;
      return (
        String(row.country).toLowerCase().includes(query) ||
        String(row.income).toLowerCase().includes(query) ||
        String(row.region).toLowerCase().includes(query)
      );
    });

    const dir = state.countrySort.dir === "asc" ? 1 : -1;
    const key = state.countrySort.key;
    rows.sort((a, b) => {
      const av = a[key];
      const bv = b[key];
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === "number" && typeof bv === "number") return (av - bv) * dir;
      return String(av).localeCompare(String(bv)) * dir;
    });

    const body = $("#country-rows");
    body.innerHTML =
      rows
        .map(
          (row) => `<tr>
            <td><strong>${esc(row.country)}</strong></td>
            <td>${esc(row.region)}</td>
            <td>${esc(row.income)}</td>
            <td class="num">${esc(row.year)}</td>
            <td class="num"><strong>${fmtInt(row.new_biz)}</strong></td>
            <td class="num">${row.gdp_bn == null ? "—" : fmt1(row.gdp_bn)}</td>
            <td class="num"${heatStyle(row.srv_emp)}>${row.srv_emp == null ? "—" : fmtPct(row.srv_emp, 1)}</td>
          </tr>`
        )
        .join("") || '<tr><td colspan="7" class="empty-cell">No countries match your filters.</td></tr>';

    const years = all.map((row) => Number(row.year)).filter((year) => Number.isFinite(year));
    const minYear = years.length ? Math.min(...years) : null;
    const maxYear = years.length ? Math.max(...years) : null;
    const yearText = minYear == null ? "" : minYear === maxYear ? String(minYear) : `${minYear}–${maxYear}`;
    const totalCountries = sum(data.regions || [], "countries");
    const note = $("#countries-count");
    if (note) {
      note.textContent = `Showing ${rows.length} of ${all.length} countries · latest reported year ${yearText} · ${fmtInt(totalCountries)} countries covered in total.`;
    }
  }

  function renderCountries(data) {
    const countries = data.countries || [];
    const top = [...countries].sort((a, b) => b.new_biz - a.new_biz).slice(0, 15);

    renderBars($("#chart-top-countries"), top, "country", "new_biz", {
      color: "blue",
      value: (row) => fmtCompact(row.new_biz),
      tip: (row) => `${row.country}: ${fmtInt(row.new_biz)} new businesses (latest year ${row.year})`,
    });

    const select = $("#country-region");
    if (select) {
      const regions = [...new Set(countries.map((row) => row.region))].sort((a, b) => a.localeCompare(b));
      select.innerHTML =
        '<option value="all">All regions</option>' +
        regions.map((region) => `<option value="${esc(region)}">${esc(region)}</option>`).join("");
    }

    if (!state.countriesBound) {
      state.countriesBound = true;

      $$("#table-countries th.sortable").forEach((th) => {
        th.tabIndex = 0;
        const sortBy = () => {
          const key = th.dataset.sort;
          if (state.countrySort.key === key) {
            state.countrySort.dir = state.countrySort.dir === "asc" ? "desc" : "asc";
          } else {
            state.countrySort.key = key;
            state.countrySort.dir = key === "country" || key === "region" || key === "income" ? "asc" : "desc";
          }
          updateSortHeaders();
          renderCountryRows();
        };
        th.addEventListener("click", sortBy);
        th.addEventListener("keydown", (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            sortBy();
          }
        });
      });

      const search = $("#country-search");
      if (search) {
        search.addEventListener("input", () => {
          state.countrySearch = search.value;
          renderCountryRows();
        });
      }

      if (select) {
        select.addEventListener("change", () => {
          state.regionFilter = select.value;
          renderCountryRows();
        });
      }
    }

    if (select) select.value = state.regionFilter;
    updateSortHeaders();
    renderCountryRows();
  }

  /* ---------- Trends ---------- */

  function renderTrends(data) {
    const years = data.years || [];
    const sorted = [...years].sort((a, b) => Number(a.year) - Number(b.year));
    if (!sorted.length) return;

    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    const note = $("#trend-note");
    if (note) {
      if (first.new_biz > 0) {
        const growth = Math.round((last.new_biz / first.new_biz - 1) * 100);
        note.textContent = `Registrations ${growth >= 0 ? "rose" : "fell"} ${Math.abs(growth)}% from ${fmtCompact(first.new_biz)} in ${first.year} to ${fmtCompact(last.new_biz)} in ${last.year}. Sums cover reporting countries only.`;
      } else {
        note.textContent = `Sums cover reporting countries only (${first.year}–${last.year}).`;
      }
    }
    const tag = $("#trend-years-tag");
    if (tag) tag.textContent = `${first.year}–${last.year}`;

    renderLineChart($("#chart-years"), sorted);
    renderReportingChart($("#chart-reporting"), sorted);
    renderYearTable(sorted);
  }

  /* ---------- Data and refresh tab ---------- */

  function renderDataTab(data) {
    const meta = data.meta || {};
    const report = freshness();
    const repo = meta.repo || "nirajsg123-bit/global-business-dashboard";
    const workflowFile = meta.workflowFile || "refresh.yml";
    const workflowUrl = `https://github.com/${repo}/actions/workflows/${workflowFile}`;

    const setHref = (selector, href) => {
      const el = $(selector);
      if (el) el.href = href;
    };
    setHref("#link-workflow", workflowUrl);
    setHref("#link-runs", workflowUrl);
    setHref("#link-repo", `https://github.com/${repo}`);
    setHref("#link-api", meta.sourceUrl || "https://data.worldbank.org/");

    $("#data-fetched").textContent = fmtDateTimeUTC(meta.fetchedAt);
    $("#data-age").textContent = report.known ? ageLabel(report.ageMs) : "—";
    $("#data-limit").textContent = `${report.limit} hours`;

    const next = nextScheduledRun();
    $("#data-next").textContent = next
      ? new Intl.DateTimeFormat("en-US", {
          weekday: "short",
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
          timeZone: "UTC",
          timeZoneName: "short",
        }).format(next)
      : "—";

    const latestYear = meta.latestRegistrationYear || (data.years.length ? data.years[data.years.length - 1].year : "—");
    $("#data-latest-year").textContent = String(latestYear);
    const totalCountries = sum(data.regions || [], "countries");
    const totalBiz = sum(data.regions || [], "new_biz");
    $("#data-countries").textContent = `${fmtInt(totalCountries)} countries · ${fmtInt(totalBiz)} new businesses`;

    const statusEl = $("#data-status");
    if (statusEl) {
      statusEl.classList.remove("is-fresh", "is-stale", "is-error");
      statusEl.classList.add(report.stale ? "is-stale" : "is-fresh");
      statusEl.textContent = report.known
        ? `${report.stale ? "Stale" : "Fresh"} · ${ageLabel(report.ageMs)}`
        : "Pull time missing";
    }

    const proseCountries = $("#prose-countries");
    if (proseCountries) proseCountries.textContent = fmtInt(totalCountries);

    const countryYears = (data.countries || []).map((row) => Number(row.year)).filter((year) => Number.isFinite(year));
    const proseRange = $("#prose-year-range");
    if (proseRange && countryYears.length) {
      const min = Math.min(...countryYears);
      const max = Math.max(...countryYears);
      proseRange.textContent = min === max ? String(min) : `${min}–${max}`;
    }
  }

  /* ---------- Freshness and load ---------- */

  function renderFreshness() {
    const pill = $("#freshness-pill");
    const text = $("#freshness-text");
    if (!pill || !text) return;
    const report = freshness();
    pill.classList.remove("is-fresh", "is-stale", "is-error");

    if (!report.known) {
      pill.classList.add("is-error");
      text.textContent = "Data time missing";
      return;
    }

    if (report.stale) {
      pill.classList.add("is-stale");
      text.textContent = `Needs refresh · updated ${ageLabel(report.ageMs)}`;
    } else {
      pill.classList.add("is-fresh");
      text.textContent = `Fresh · updated ${ageLabel(report.ageMs)}`;
    }

    const updated = $("#hero-updated");
    if (updated) updated.textContent = `Last pull: ${fmtDateTimeUTC(report.fetchedAt)}`;
  }

  function render(data) {
    renderFreshness();
    renderKpis(data);

    renderLegend($("#legend-gva"), true);
    renderLegend($("#legend-emp"), false);

    renderBars($("#chart-biz-region"), data.regions || [], "region", "new_biz", {
      color: "blue",
      value: (row) => fmtCompact(row.new_biz),
      tip: (row) => `${row.region}: ${fmtInt(row.new_biz)} new businesses (${row.countries} countries)`,
    });

    renderBars($("#chart-gdp-region"), data.regions || [], "region", "gdp_tn", {
      color: "teal",
      value: (row) => "$" + fmt1(row.gdp_tn) + "T",
      tip: (row) => `${row.region}: $${fmt1(row.gdp_tn)} trillion GDP`,
    });

    renderStacks($("#chart-gva-stack"), data.slices || [], "gva_share", "output", true);
    renderDonut($("#chart-gva-donut"), data.slices || []);
    renderStacks($("#chart-emp-stack"), data.slices || [], "emp_share", "jobs", false);

    renderTrends(data);
    renderCountries(data);
    renderDataTab(data);
  }

  function showError(error) {
    const banner = $("#error-banner");
    const message = $("#error-message");
    if (banner) banner.hidden = false;
    if (message) message.textContent = error && error.message ? `(${error.message})` : "";
    const pill = $("#freshness-pill");
    const text = $("#freshness-text");
    if (pill) {
      pill.classList.remove("is-fresh", "is-stale");
      pill.classList.add("is-error");
    }
    if (text) text.textContent = "Data unavailable";
    const grid = $("#kpi-grid");
    if (grid) grid.innerHTML = '<div class="loading-card">No data loaded. Use “Try again” above.</div>';
  }

  async function load() {
    const banner = $("#error-banner");
    if (banner) banner.hidden = true;
    try {
      const response = await fetch("data.json", { cache: "no-store" });
      if (!response.ok) throw new Error("HTTP " + response.status);
      const data = await response.json();
      if (!data || !Array.isArray(data.regions) || !Array.isArray(data.years)) {
        throw new Error("Unexpected data format");
      }
      state.data = data;
      render(data);
    } catch (error) {
      showError(error);
    }
  }

  function start() {
    bindTabs();
    bindTooltip();
    const retry = $("#retry-btn");
    if (retry) retry.addEventListener("click", load);
    load();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
