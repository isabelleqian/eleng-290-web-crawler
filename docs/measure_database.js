"use strict";

(() => {
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));

  const state = {
    view: "summary",
    cat: "",
    tier: "",
    jurisdiction: "",
    query: "",
    page: 0,
    pageSize: 40,
    laws: [],
    measures: [],
    lawsByCode: new Map(),
    policyCounts: {},
    newsCounts: {},
  };

  function buildData(lawPayload) {
    const codebook = window.POLICY_CODEBOOK || { categories: [], codes: [] };
    const catNameByCode = new Map((codebook.categories || []).map(c => [c.code, c.name]));
    const audit = window.POLICY_AUDIT_SUMMARY || {};
    state.policyCounts = audit.codeCounts || {};

    const newsMeasures = (window.NEWS_DASHBOARD_DATA && window.NEWS_DASHBOARD_DATA.measures && window.NEWS_DASHBOARD_DATA.measures.measures) || [];
    newsMeasures.forEach(m => {
      state.newsCounts[m.code] = m.count || 0;
    });

    const allLaws = (lawPayload && Array.isArray(lawPayload.records)) ? lawPayload.records : [];
    state.laws = allLaws.filter(r => r.category_code && /^[A-F]\d+$/.test(r.category_code));
    state.lawsByCode = new Map();
    state.laws.forEach(r => {
      if (!state.lawsByCode.has(r.category_code)) state.lawsByCode.set(r.category_code, []);
      state.lawsByCode.get(r.category_code).push(r);
    });

    state.measures = (codebook.codes || []).map(c => ({
      ...c,
      categoryName: catNameByCode.get(c.category) || c.category,
      policyCount: state.policyCounts[c.code] || 0,
      newsCount: state.newsCounts[c.code] || 0,
      laws: state.lawsByCode.get(c.code) || [],
    })).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));

    // Populate jurisdiction dropdown for View 2
    const jurs = Array.from(new Set(state.laws.map(r => r.jurisdiction).filter(Boolean))).sort();
    const jurSel = document.getElementById("mdb-jurisdiction");
    jurs.forEach(j => {
      const opt = document.createElement("option");
      opt.value = j;
      opt.textContent = j;
      jurSel.appendChild(opt);
    });

    document.getElementById("mdb-total-measures").textContent = String(state.measures.length);
    document.getElementById("mdb-total-laws").textContent = state.laws.length.toLocaleString("en-US");
    document.getElementById("mdb-total-policy").textContent = String(audit.activeInScopeInstances || 260);
    document.getElementById("mdb-total-news").textContent = String((window.NEWS_DASHBOARD_DATA && window.NEWS_DASHBOARD_DATA.metadata && window.NEWS_DASHBOARD_DATA.metadata.total_sources) || 298);
  }

  function tierLabel(tier) {
    if (tier === 1) return "Tier 1: Direct Mandate";
    if (tier === 2) return "Tier 2: Indirect Control";
    return "Tier 3: Connected Framework";
  }

  function renderSummaryTable() {
    const tbody = document.getElementById("mdb-summary-tbody");
    const q = state.query.trim().toLowerCase();
    const filtered = state.measures.filter(m => {
      if (state.cat && m.category !== state.cat) return false;
      if (state.tier) {
        const hasTier = m.laws.some(l => String(l.tier) === state.tier);
        if (!hasTier) return false;
      }
      if (q) {
        const lawMatch = m.laws.some(l =>
          (l.citation || "").toLowerCase().includes(q) ||
          (l.jurisdiction || "").toLowerCase().includes(q) ||
          (l.title || "").toLowerCase().includes(q)
        );
        const textMatch = `${m.code} ${m.name} ${m.categoryName} ${m.definition}`.toLowerCase().includes(q);
        if (!textMatch && !lawMatch) return false;
      }
      return true;
    });

    document.getElementById("mdb-status").textContent =
      `Showing ${filtered.length} of ${state.measures.length} codebook measures (${state.laws.length.toLocaleString("en-US")} measure-coded U.S. laws).`;

    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="5" class="text-center py-8 text-[#5F5D58]">No measures match the active filters.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered.map(m => {
      const laws = state.tier ? m.laws.filter(l => String(l.tier) === state.tier) : m.laws;
      const t1 = laws.filter(l => l.tier === 1).length;
      const t2 = laws.filter(l => l.tier === 2).length;
      const t3 = laws.filter(l => l.tier === 3).length;

      const lawPreview = laws.slice(0, 30).map(l => `
        <li class="py-1.5 border-t border-[#E7E4DF] flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <a href="law_database.html#law-${encodeURIComponent(l.id)}" class="font-semibold underline text-[#002676]">${esc(l.citation || l.id)}</a>
            <span class="text-xs text-[#5F5D58] ml-1.5">(${esc(l.jurisdiction)}, Tier ${l.tier})</span>
            <div class="text-xs text-[#5F5D58] mt-0.5">${esc(l.title || "")}</div>
          </div>
        </li>
      `).join("");

      const lawCell = laws.length
        ? `<details class="group">
            <summary class="cursor-pointer font-semibold text-[#002676] list-none flex items-center justify-between gap-2">
              <span>${laws.length} verified ${laws.length === 1 ? "law" : "laws"}</span>
              <span class="text-xs text-[#5F5D58] underline">Expand ↓</span>
            </summary>
            <div class="text-[11px] text-[#5F5D58] mt-1">
              ${t1 ? `<span class="font-bold text-[#92400e]">Tier 1: ${t1}</span> | ` : ""}Tier 2: ${t2} | Tier 3: ${t3}
            </div>
            <ul class="mt-2 max-h-64 overflow-y-auto pr-1">${lawPreview}${laws.length > 30 ? `<li class="pt-2 text-xs text-[#5F5D58]">Showing first 30 — switch to <em>All Measure ↔ Law Records</em> for all ${laws.length}.</li>` : ""}</ul>
          </details>`
        : `<span class="inline-block text-xs font-semibold text-[#92400e] bg-[#FEF7E0] px-2.5 py-1 rounded-full">0 codified laws (Statutory Void)</span>`;

      const policyCell = m.policyCount
        ? `<a href="policy_measure_review.html?code=${encodeURIComponent(m.code)}" class="font-bold underline text-[#002676]">${m.policyCount}</a>`
        : `<span class="text-[#5F5D58]">0</span>`;

      return `
        <tr>
          <td>
            <span class="inline-block px-2.5 py-1 rounded-md bg-[#F5F3EF] border border-[#E7E4DF] font-bold text-[#002676]">${esc(m.code)}</span>
            <div class="text-[11px] text-[#5F5D58] mt-1">Cat. ${esc(m.category)}</div>
          </td>
          <td>
            <div class="font-bold text-[#141414] text-sm">${esc(m.name)}</div>
            <p class="text-xs text-[#5F5D58] mt-1 leading-relaxed">${esc(m.definition)}</p>
          </td>
          <td class="text-right font-semibold">${policyCell}</td>
          <td class="text-right font-semibold">${m.newsCount}</td>
          <td>${lawCell}</td>
        </tr>
      `;
    }).join("");
  }

  function renderFlatLawsTable() {
    const tbody = document.getElementById("mdb-laws-tbody");
    const q = state.query.trim().toLowerCase();
    const filtered = state.laws.filter(l => {
      if (state.cat && !String(l.category_code || "").startsWith(state.cat)) return false;
      if (state.tier && String(l.tier) !== state.tier) return false;
      if (state.jurisdiction && l.jurisdiction !== state.jurisdiction) return false;
      if (q) {
        const hay = `${l.category_code} ${l.category_name} ${l.jurisdiction} ${l.citation} ${l.title} ${l.summary}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const totalPages = Math.max(1, Math.ceil(filtered.length / state.pageSize));
    if (state.page >= totalPages) state.page = totalPages - 1;
    const start = state.page * state.pageSize;
    const slice = filtered.slice(start, start + state.pageSize);

    document.getElementById("mdb-status").textContent =
      `Showing ${slice.length} of ${filtered.length.toLocaleString("en-US")} measure–law records.`;
    document.getElementById("mdb-page-info").textContent =
      `Page ${state.page + 1} of ${totalPages} (${filtered.length.toLocaleString("en-US")} matching records)`;

    document.getElementById("mdb-prev").disabled = state.page <= 0;
    document.getElementById("mdb-next").disabled = state.page >= totalPages - 1;

    if (!slice.length) {
      tbody.innerHTML = `<tr><td colspan="5" class="text-center py-8 text-[#5F5D58]">No records match your filters.</td></tr>`;
      return;
    }

    tbody.innerHTML = slice.map(l => `
      <tr>
        <td>
          <span class="inline-block px-2 py-0.5 bg-[#F5F3EF] border border-[#E7E4DF] font-bold text-[#002676] rounded">${esc(l.category_code)}</span>
          <div class="text-[11px] text-[#5F5D58] mt-1">${esc(l.category_name || "")}</div>
        </td>
        <td class="font-medium">${esc(l.jurisdiction)}</td>
        <td>
          <span class="inline-block text-xs font-semibold ${l.tier === 1 ? "text-[#92400e] bg-[#FEF7E0] px-2 py-0.5 rounded-full" : "text-[#002676]"}">
            ${esc(tierLabel(l.tier))}
          </span>
        </td>
        <td>
          <a href="law_database.html#law-${encodeURIComponent(l.id)}" class="font-semibold underline text-[#002676]">${esc(l.citation || l.id)}</a>
          <div class="text-[11px] text-[#5F5D58] mt-0.5">${esc(l.instrument_type || "")}</div>
        </td>
        <td>
          <div class="font-semibold text-[#141414]">${esc(l.title || "")}</div>
          <p class="text-xs text-[#5F5D58] mt-1">${esc((l.summary || "").slice(0, 220))}${(l.summary || "").length > 220 ? "…" : ""}</p>
        </td>
      </tr>
    `).join("");
  }

  function render() {
    const isSummary = state.view === "summary";
    document.getElementById("mdb-summary-section").classList.toggle("hidden", !isSummary);
    document.getElementById("mdb-laws-section").classList.toggle("hidden", isSummary);
    document.getElementById("mdb-jurisdiction").classList.toggle("hidden", isSummary);

    document.getElementById("view-btn-summary").className = isSummary
      ? "px-4 py-2 text-xs font-semibold bg-blue-600 text-white rounded-lg"
      : "px-4 py-2 text-xs font-semibold bg-white border border-[#E7E4DF] rounded-lg";
    document.getElementById("view-btn-laws").className = !isSummary
      ? "px-4 py-2 text-xs font-semibold bg-blue-600 text-white rounded-lg"
      : "px-4 py-2 text-xs font-semibold bg-white border border-[#E7E4DF] rounded-lg";

    if (isSummary) renderSummaryTable();
    else renderFlatLawsTable();
  }

  window.setMeasureView = (mode) => {
    state.view = mode;
    state.page = 0;
    render();
  };

  function wireEvents() {
    document.querySelectorAll(".mdb-cat-pill").forEach(btn => {
      btn.addEventListener("click", () => {
        state.cat = btn.dataset.cat || "";
        state.page = 0;
        document.querySelectorAll(".mdb-cat-pill").forEach(b => {
          b.className = b === btn
            ? "mdb-cat-pill px-3 py-1 bg-blue-600 text-white font-semibold"
            : "mdb-cat-pill px-3 py-1";
        });
        render();
      });
    });

    document.getElementById("mdb-search").addEventListener("input", (e) => {
      state.query = e.target.value;
      state.page = 0;
      render();
    });
    document.getElementById("mdb-tier").addEventListener("change", (e) => {
      state.tier = e.target.value;
      state.page = 0;
      render();
    });
    document.getElementById("mdb-jurisdiction").addEventListener("change", (e) => {
      state.jurisdiction = e.target.value;
      state.page = 0;
      render();
    });
    document.getElementById("mdb-prev").addEventListener("click", () => {
      if (state.page > 0) { state.page--; render(); }
    });
    document.getElementById("mdb-next").addEventListener("click", () => {
      state.page++; render();
    });
    document.getElementById("mdb-reset").addEventListener("click", () => {
      state.cat = "";
      state.tier = "";
      state.jurisdiction = "";
      state.query = "";
      state.page = 0;
      document.getElementById("mdb-search").value = "";
      document.getElementById("mdb-tier").value = "";
      document.getElementById("mdb-jurisdiction").value = "";
      document.querySelectorAll(".mdb-cat-pill").forEach((b, idx) => {
        b.className = idx === 0
          ? "mdb-cat-pill px-3 py-1 bg-blue-600 text-white font-semibold"
          : "mdb-cat-pill px-3 py-1";
      });
      render();
    });
  }

  async function boot() {
    wireEvents();
    try {
      const res = await fetch("data/current_law_database.json?v=20261216");
      const lawData = res.ok ? await res.json() : { records: [] };
      buildData(lawData);
      const qCode = new URLSearchParams(window.location.search).get("code");
      if (qCode) {
        state.query = qCode;
        document.getElementById("mdb-search").value = qCode;
      }
      render();
    } catch (err) {
      buildData({ records: [] });
      render();
      document.getElementById("mdb-status").textContent = "Loaded 35 codebook measures (law JSON unavailable offline).";
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
