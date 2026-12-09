"use strict";

(() => {
  const ROWS = window.POLICY_MEASURE_ROWS || [];
  const SUMMARY = window.POLICY_AUDIT_SUMMARY || {};
  const CODEBOOK = window.POLICY_CODEBOOK || {categories: [], codes: []};
  const codeMap = new Map((CODEBOOK.codes || []).map(c => [c.code, c]));

  const STORAGE_KEY = "eleng290_policy_human_overrides_v1";
  let localDecisions = {};
  try {
    localDecisions = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") || {};
  } catch (_) {
    localDecisions = {};
  }

  const body = document.getElementById("rows");
  const countEl = document.getElementById("review-count");
  const summaryEl = document.getElementById("review-summary");
  const queryInput = document.getElementById("query");
  const codeSelect = document.getElementById("code-filter");
  const yearSelect = document.getElementById("year-filter");
  const placeSelect = document.getElementById("place-filter");
  const codeDefEl = document.getElementById("code-definition");
  const yearBarsEl = document.getElementById("year-bars");
  const yearLabelsEl = document.getElementById("year-labels");
  const yearChartAllBtn = document.getElementById("year-chart-all-btn");
  const resetBtn = document.getElementById("reset-filters");
  const exportBtn = document.getElementById("export-overrides-btn");

  const auditPills = document.querySelectorAll("#audit-pills .audit-pill");
  const catPills = document.querySelectorAll("#cat-pills .cat-pill");
  const statusPills = document.querySelectorAll("#status-pills .status-pill");
  const govPills = document.querySelectorAll("#gov-pills .gov-pill");

  let activeAudit = "__active__";
  let activeCat = "";
  let activeCode = "";
  let activeStatus = "";
  let activeGov = "";
  let activePlace = "";
  let activeYear = "";

  if (summaryEl && SUMMARY.activeInScopeInstances) {
    summaryEl.textContent =
      `${SUMMARY.activeInScopeInstances} Active In-Scope Measures · ${SUMMARY.activeSourceDocuments} Policy Documents · ` +
      `${SUMMARY.uniqueCanonicalLocations} Geocoded U.S. Places (${SUMMARY.codebookCategoryOverlapPctOnMatched}% Category / ${SUMMARY.codebookSubcategoryOverlapPctOnMatched}% Subclass Dual-Audit Convergence)`;
  }

  // Update audit pill labels with exact live counts
  const tierCounts = new Map();
  let activeTotal = 0;
  ROWS.forEach(r => {
    if (r.inActiveScope) activeTotal += 1;
    tierCounts.set(r.dualTier, (tierCounts.get(r.dualTier) || 0) + 1);
  });
  const auditLabels = {
    __active__: `Active In-Scope (${activeTotal})`,
    verified_match: `Dual-Verified (${tierCounts.get("verified_match") || 0})`,
    code_or_grain_refined: `Code / Grain Refined (${tierCounts.get("code_or_grain_refined") || 0})`,
    antigravity_newly_extracted: `Newly Extracted (${tierCounts.get("antigravity_newly_extracted") || 0})`,
    flagged_exclusion_review: `Flagged Off-Scope (${tierCounts.get("flagged_exclusion_review") || 0})`,
    __all__: `All Cataloged (${ROWS.length})`,
  };
  auditPills.forEach(p => {
    const k = p.dataset.audit;
    if (auditLabels[k]) p.textContent = auditLabels[k];
  });

  function govBadgeClass(gVal) {
    const g = String(gVal || "");
    if (g.includes("Company")) return "bg-emerald-950/80 text-emerald-300 border border-emerald-800/50";
    if (g.includes("City")) return "bg-blue-950/80 text-blue-300 border border-blue-800/50";
    if (g.includes("State")) return "bg-amber-950/80 text-amber-300 border border-amber-800/50";
    if (g.includes("Federal")) return "bg-indigo-950/80 text-indigo-300 border border-indigo-800/50";
    if (g.includes("County")) return "bg-rose-950/80 text-rose-300 border border-rose-800/50";
    if (g.includes("Regional")) return "bg-cyan-950/80 text-cyan-300 border border-cyan-800/50";
    if (g.includes("Non-Government")) return "bg-purple-950/80 text-purple-300 border border-purple-800/50";
    return "bg-slate-800 text-slate-300 border border-slate-700";
  }

  function statusBadgeClass(st) {
    if (st === "implemented") return "bg-emerald-950/80 text-emerald-300 border border-emerald-800/60";
    if (st === "piloted") return "bg-cyan-950/80 text-cyan-300 border border-cyan-800/60";
    if (st === "proposed") return "bg-amber-950/80 text-amber-300 border border-amber-800/60";
    if (st === "discontinued_or_invalidated") return "bg-rose-950/80 text-rose-300 border border-rose-800/60";
    return "bg-slate-800 text-slate-300 border border-slate-700";
  }

  function auditBadgeInfo(tier) {
    if (tier === "verified_match") {
      return ["Dual-Verified", "bg-emerald-950/90 text-emerald-300 border-emerald-700/60"];
    }
    if (tier === "code_or_grain_refined") {
      return ["Code / Grain Refined", "bg-amber-950/90 text-amber-300 border-amber-700/60"];
    }
    if (tier === "antigravity_newly_extracted") {
      return ["Newly Extracted (AG)", "bg-blue-950/90 text-blue-300 border-blue-700/60"];
    }
    return ["Flagged Off-Scope", "bg-rose-950/90 text-rose-300 border-rose-700/60"];
  }

  function matchesGov(rowGov, filterGov) {
    if (!filterGov) return true;
    const g = String(rowGov || "").toLowerCase();
    const f = filterGov.toLowerCase();
    if (f === "city") return g.includes("city");
    if (f === "state") return g.includes("state");
    if (f === "county") return g.includes("county");
    if (f === "company") return g.includes("company");
    return g.includes(f);
  }

  function matchesPlace(row, place) {
    if (!place) return true;
    if (row.canonicalLocation === place) return true;
    if (row.multiCityLocations) {
      return row.multiCityLocations.split(";").map(s => s.trim()).includes(place);
    }
    return false;
  }

  function scopePool() {
    return ROWS.filter(r => {
      if (activeAudit === "__active__") return r.inActiveScope;
      if (activeAudit === "__all__") return true;
      return r.dualTier === activeAudit;
    });
  }

  function populateDropdowns() {
    const pool = scopePool();

    // Codebook Subclass dropdown
    const prevCode = activeCode;
    codeSelect.replaceChildren(new Option("All Subclasses (A1–F7)", ""));
    const cCounts = new Map();
    pool.forEach(r => r.codes.forEach(c => cCounts.set(c, (cCounts.get(c) || 0) + 1)));
    Array.from(cCounts.keys()).sort().forEach(c => {
      if (activeCat && (!codeMap.get(c) || codeMap.get(c).category !== activeCat)) return;
      const opt = new Option(`${c} · ${(codeMap.get(c)?.name || c)} (${cCounts.get(c)})`, c);
      if (c === prevCode) opt.selected = true;
      codeSelect.appendChild(opt);
    });

    // Standardized Place dropdown (Berkeley appears strictly once as 'Berkeley, CA'!)
    const prevPlace = activePlace;
    placeSelect.replaceChildren(new Option("All Places", ""));
    const pCounts = new Map();
    pool.forEach(r => {
      const places = new Set([r.canonicalLocation]);
      if (r.multiCityLocations) {
        r.multiCityLocations.split(";").map(s => s.trim()).filter(Boolean).forEach(p => places.add(p));
      }
      places.forEach(p => {
        if (p) pCounts.set(p, (pCounts.get(p) || 0) + 1);
      });
    });
    Array.from(pCounts.keys()).sort((a, b) => a.localeCompare(b)).forEach(p => {
      const opt = new Option(`${p} (${pCounts.get(p)})`, p);
      if (p === prevPlace) opt.selected = true;
      placeSelect.appendChild(opt);
    });

    // Year dropdown
    const prevYear = activeYear;
    yearSelect.replaceChildren(new Option("All Years", ""));
    const yCounts = new Map();
    pool.forEach(r => {
      if (r.year && r.year !== "Unknown") yCounts.set(r.year, (yCounts.get(r.year) || 0) + 1);
    });
    Array.from(yCounts.keys()).sort((a, b) => b.localeCompare(a)).forEach(yr => {
      const opt = new Option(`${yr} (${yCounts.get(yr)})`, yr);
      if (yr === prevYear) opt.selected = true;
      yearSelect.appendChild(opt);
    });
  }

  function updatePillsUI() {
    auditPills.forEach(p => {
      p.className = p.dataset.audit === activeAudit
        ? "audit-pill px-2.5 py-1 rounded font-medium bg-blue-600 text-white shadow-sm transition"
        : "audit-pill px-2.5 py-1 rounded font-medium text-slate-400 hover:text-white border border-slate-800 hover:bg-slate-800 transition";
    });
    catPills.forEach(p => {
      p.className = (p.dataset.cat || "") === activeCat
        ? "cat-pill px-2.5 py-1 rounded font-medium bg-blue-600 text-white shadow-sm transition"
        : "cat-pill px-2.5 py-1 rounded font-medium text-slate-400 hover:text-white border border-slate-800 hover:bg-slate-800 transition";
    });
    statusPills.forEach(p => {
      p.className = (p.dataset.status || "") === activeStatus
        ? "status-pill px-2.5 py-1 rounded font-medium bg-blue-600 text-white"
        : "status-pill px-2.5 py-1 rounded font-medium text-slate-400 hover:text-white";
    });
    govPills.forEach(p => {
      p.className = (p.dataset.gov || "") === activeGov
        ? "gov-pill px-2.5 py-1 rounded font-medium bg-blue-600 text-white"
        : "gov-pill px-2.5 py-1 rounded font-medium text-slate-400 hover:text-white";
    });

    if (activeCode && codeMap.has(activeCode)) {
      const def = codeMap.get(activeCode);
      codeDefEl.hidden = false;
      codeDefEl.textContent = `${def.code} · ${def.name}: ${def.definition}`;
    } else {
      codeDefEl.hidden = true;
      codeDefEl.textContent = "";
    }
  }

  function renderYearChart(baseList) {
    const allYearsSet = new Set();
    scopePool().forEach(r => {
      if (r.year && r.year !== "Unknown") allYearsSet.add(r.year);
    });
    const allYears = Array.from(allYearsSet).sort();
    const counts = new Map();
    baseList.forEach(r => {
      if (r.year && r.year !== "Unknown") counts.set(r.year, (counts.get(r.year) || 0) + 1);
    });
    const maxCnt = Math.max(1, ...allYears.map(y => counts.get(y) || 0));
    if (yearChartAllBtn) yearChartAllBtn.classList.toggle("hidden", !activeYear);

    yearBarsEl.replaceChildren();
    yearLabelsEl.replaceChildren();

    allYears.forEach((yr, idx) => {
      const cnt = counts.get(yr) || 0;
      const isSelected = activeYear === yr;
      const barHeightPx = cnt > 0 ? Math.max(4, Math.round((76 * cnt) / maxCnt)) : 0;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.title = `${yr}: ${cnt} ${cnt === 1 ? "measure" : "measures"}`;
      btn.setAttribute("aria-pressed", String(isSelected));
      btn.className = "flex-1 h-full flex flex-col justify-end items-center rounded-t cursor-pointer focus:outline-none hover:bg-slate-800/60 px-0.5";
      btn.addEventListener("click", () => {
        activeYear = isSelected ? "" : yr;
        yearSelect.value = activeYear;
        applyFilter();
      });

      const countSpan = document.createElement("span");
      countSpan.textContent = cnt > 0 ? String(cnt) : "";
      countSpan.className = "text-[10px] leading-none mb-1 tabular-nums";
      countSpan.style.color = isSelected ? "var(--blue)" : "var(--ink)";
      if (isSelected) countSpan.style.fontWeight = "700";

      const bar = document.createElement("div");
      bar.setAttribute("aria-hidden", "true");
      bar.style.height = `${barHeightPx}px`;
      bar.className = "w-full rounded-t";
      bar.style.backgroundColor = isSelected ? "var(--gold)" : "var(--blue)";
      if (isSelected) bar.style.boxShadow = "0 0 0 1.5px var(--blue)";

      btn.append(countSpan, bar);
      yearBarsEl.appendChild(btn);

      const lbl = document.createElement("div");
      lbl.className = "flex-1 text-center truncate tabular-nums";
      lbl.style.color = isSelected ? "var(--blue)" : "var(--ink)";
      if (isSelected) lbl.style.fontWeight = "700";
      lbl.textContent = (idx % 2 === 0 || idx === allYears.length - 1 || isSelected) ? ("'" + yr.slice(2)) : "";
      yearLabelsEl.appendChild(lbl);
    });
  }

  function renderTable(list) {
    body.replaceChildren();
    if (!list.length) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 6;
      td.className = "p-6 text-center text-slate-400";
      td.textContent = "No policy measure instances match the active filters.";
      tr.appendChild(td);
      body.appendChild(tr);
      return;
    }

    const frag = document.createDocumentFragment();
    list.forEach(row => {
      const tr = document.createElement("tr");
      tr.id = row.id;
      tr.className = "border-t border-slate-800/80 align-top hover:bg-slate-900/70 transition target:bg-blue-950/40" +
        (!row.inActiveScope ? " opacity-75" : "");

      // Column 1: Measure Instance & Source Document
      const c1 = document.createElement("td");
      c1.className = "py-3 px-3.5 align-top space-y-1.5";
      const idLine = document.createElement("div");
      idLine.className = "flex flex-wrap items-center gap-2";
      const idLink = document.createElement("a");
      idLink.href = "#" + row.id;
      idLink.className = "font-mono text-[11px] font-bold text-blue-300 hover:underline";
      idLink.textContent = row.id;
      idLine.appendChild(idLink);

      const placeBtn = document.createElement("button");
      placeBtn.type = "button";
      placeBtn.className = "px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-medium text-slate-200 border border-slate-700 transition";
      placeBtn.textContent = row.canonicalLocation;
      placeBtn.title = "Filter by standardized place";
      placeBtn.addEventListener("click", () => {
        activePlace = row.canonicalLocation;
        placeSelect.value = activePlace;
        applyFilter();
      });
      idLine.appendChild(placeBtn);

      if (row.year && row.year !== "Unknown") {
        const yrSpan = document.createElement("span");
        yrSpan.className = "text-[11px] text-slate-400 tabular-nums";
        yrSpan.textContent = row.year;
        idLine.appendChild(yrSpan);
      }
      c1.appendChild(idLine);

      if (row.sublocalSite) {
        const subP = document.createElement("p");
        subP.className = "text-[11px] text-amber-200/90";
        subP.textContent = "Corridor / Site: " + row.sublocalSite;
        c1.appendChild(subP);
      }

      const descP = document.createElement("p");
      descP.className = "text-xs text-white leading-relaxed font-medium";
      descP.textContent = row.description;
      c1.appendChild(descP);

      const srcMeta = document.createElement("div");
      srcMeta.className = "text-[11px] text-slate-400 pt-0.5";
      srcMeta.textContent = `${row.docTitle} · ${row.publisher || "Policy Commons"} (PC ${row.docId})`;
      c1.appendChild(srcMeta);

      const linksDiv = document.createElement("div");
      linksDiv.className = "flex flex-wrap items-center gap-3 text-[11px] pt-0.5";
      if (row.originalUrl) {
        const aOrig = document.createElement("a");
        aOrig.href = row.originalUrl;
        aOrig.target = "_blank";
        aOrig.rel = "noreferrer";
        aOrig.className = "text-blue-300 hover:text-white underline";
        aOrig.textContent = "Original Document ↗";
        linksDiv.appendChild(aOrig);
      }
      if (row.pdf) {
        const aPdf = document.createElement("a");
        aPdf.href = row.pdf;
        aPdf.target = "_blank";
        aPdf.rel = "noreferrer";
        aPdf.className = "text-emerald-300 hover:text-white underline";
        aPdf.textContent = "Saved PDF ↗";
        linksDiv.appendChild(aPdf);
      }
      const aDb = document.createElement("a");
      aDb.href = (row.inActiveScope ? "policy_database.html" : "policy_database_archive.html") + "#doc-pc-" + row.docId;
      aDb.className = "text-slate-300 hover:text-white underline";
      aDb.textContent = `Doc PC ${row.docId} →`;
      linksDiv.appendChild(aDb);
      c1.appendChild(linksDiv);

      if ((row.quotes && row.quotes.length) || (row.locators && row.locators.length)) {
        const det = document.createElement("details");
        det.className = "pt-1 text-[11px]";
        const sum = document.createElement("summary");
        sum.className = "cursor-pointer text-blue-200 hover:text-white";
        sum.textContent = "Source locator & verbatim passage";
        det.appendChild(sum);
        const box = document.createElement("div");
        box.className = "mt-1.5 rounded border border-slate-800 bg-slate-900/90 p-2 space-y-1 text-slate-300";
        if (row.locators && row.locators.length) {
          const lp = document.createElement("p");
          lp.className = "text-slate-400";
          lp.textContent = "Locator: " + row.locators.join(" | ");
          box.appendChild(lp);
        }
        (row.quotes || []).forEach(q => {
          const bq = document.createElement("blockquote");
          bq.className = "border-l-2 border-blue-500 pl-2 italic text-slate-200";
          bq.textContent = `“${q}”`;
          box.appendChild(bq);
        });
        det.appendChild(box);
        c1.appendChild(det);
      }

      // Column 2: Codex x Antigravity Dual Audit + Human Decision
      const c2 = document.createElement("td");
      c2.className = "py-3 px-3.5 align-top space-y-1.5";
      const [bLabel, bCls] = auditBadgeInfo(row.dualTier);
      const badge = document.createElement("button");
      badge.type = "button";
      badge.className = `inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold border shadow-sm ${bCls}`;
      badge.textContent = bLabel;
      badge.addEventListener("click", () => {
        activeAudit = row.dualTier;
        populateDropdowns();
        applyFilter();
      });
      c2.appendChild(badge);

      const noteP = document.createElement("p");
      noteP.className = "text-xs text-slate-200 leading-relaxed";
      noteP.textContent = row.dualNote;
      c2.appendChild(noteP);

      if (row.overrideNote) {
        const ovP = document.createElement("p");
        ovP.className = "text-[11px] text-emerald-300/90";
        ovP.textContent = "Geo/Audit Fix: " + row.overrideNote;
        c2.appendChild(ovP);
      }
      if (row.duplicateClusterId) {
        const dupP = document.createElement("p");
        dupP.className = "text-[11px] text-amber-300";
        dupP.textContent = "Duplicate Cluster: " + row.duplicateClusterId;
        c2.appendChild(dupP);
      }

      // Interactive Human Review selector persisted in localStorage
      const revWrap = document.createElement("div");
      revWrap.className = "pt-1 flex items-center gap-2 text-[11px]";
      const revLbl = document.createElement("span");
      revLbl.className = "text-slate-400";
      revLbl.textContent = "Human review:";
      const revSel = document.createElement("select");
      revSel.className = "bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-[11px] text-slate-200";
      const savedDec = localDecisions[row.id]?.reviewStatus || row.reviewStatus || "pending";
      [
        ["pending", "Pending"],
        ["approved", "Approved ✓"],
        ["needs_edit", "Needs Edit"],
        ["excluded", "Exclude ✕"],
      ].forEach(([val, txt]) => {
        const o = new Option(txt, val);
        if (val === savedDec) o.selected = true;
        revSel.appendChild(o);
      });
      revSel.addEventListener("change", () => {
        localDecisions[row.id] = {
          ...(localDecisions[row.id] || {}),
          reviewStatus: revSel.value,
          updatedAt: new Date().toISOString(),
        };
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(localDecisions));
        } catch (_) {}
      });
      revWrap.append(revLbl, revSel);
      c2.appendChild(revWrap);

      // Column 3: Codebook Subclasses
      const c3 = document.createElement("td");
      c3.className = "py-3 px-3.5 align-top";
      const codeWrap = document.createElement("div");
      codeWrap.className = "flex flex-wrap gap-1.5";
      row.codes.forEach(code => {
        const info = codeMap.get(code);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "px-2 py-0.5 rounded border border-blue-800/70 bg-blue-950/60 text-blue-200 hover:bg-blue-900 text-[11px] font-semibold transition";
        btn.textContent = code;
        btn.title = info ? `${code} · ${info.name}: ${info.definition}` : code;
        btn.addEventListener("click", () => {
          activeCode = activeCode === code ? "" : code;
          codeSelect.value = activeCode;
          applyFilter();
        });
        codeWrap.appendChild(btn);
      });
      c3.appendChild(codeWrap);
      if (row.codes[0] && codeMap.has(row.codes[0])) {
        const cName = document.createElement("p");
        cName.className = "text-[11px] text-slate-400 mt-1 leading-snug";
        cName.textContent = row.codes.map(c => codeMap.get(c)?.name || c).join("; ");
        c3.appendChild(cName);
      }

      // Column 4: Lifecycle Status
      const c4 = document.createElement("td");
      c4.className = "py-3 px-3.5 align-top space-y-1";
      const stBadge = document.createElement("span");
      stBadge.className = `inline-block px-2 py-0.5 rounded text-[11px] font-semibold capitalize ${statusBadgeClass(row.lifecycleStatus)}`;
      stBadge.textContent = row.lifecycleStatus.replaceAll("_", " ");
      c4.appendChild(stBadge);
      if (row.statusDetail && row.statusDetail.toLowerCase() !== row.lifecycleStatus.toLowerCase()) {
        const stDet = document.createElement("p");
        stDet.className = "text-[11px] text-slate-400 leading-snug";
        stDet.textContent = row.statusDetail;
        c4.appendChild(stDet);
      }

      // Column 5: Governing Level & Actors
      const c5 = document.createElement("td");
      c5.className = "py-3 px-3.5 align-top space-y-1.5";
      const gBadge = document.createElement("span");
      gBadge.className = `inline-block px-2 py-0.5 rounded text-[11px] font-medium ${govBadgeClass(row.governingLevel)}`;
      gBadge.textContent = String(row.governingLevel || "").replace("Government: ", "");
      c5.appendChild(gBadge);
      if (row.actors && row.actors.length) {
        const actP = document.createElement("p");
        actP.className = "text-[11px] text-slate-400 leading-snug";
        actP.textContent = row.actors.join(", ");
        c5.appendChild(actP);
      }

      // Column 6: Law Crosswalk
      const c6 = document.createElement("td");
      c6.className = "py-3 px-3.5 align-top text-center space-y-1.5";
      if (row.crosswalkId) {
        const cwLink = document.createElement("a");
        cwLink.href = `policy_crosswalk.html#doc-${encodeURIComponent(row.crosswalkId)}`;
        cwLink.target = "_blank";
        cwLink.rel = "noreferrer";
        const relCls = row.crosswalkRelationship === "Directly Tied"
          ? "border-emerald-700/70 text-emerald-300 bg-emerald-950/60 hover:bg-emerald-900/70"
          : row.crosswalkRelationship === "Potentially Associated"
            ? "border-blue-700/70 text-blue-300 bg-blue-950/60 hover:bg-blue-900/70"
            : "border-amber-700/70 text-amber-300 bg-amber-950/60 hover:bg-amber-900/70";
        cwLink.className = `inline-block px-2 py-0.5 rounded text-[11px] font-mono font-bold border transition ${relCls}`;
        cwLink.textContent = `${row.crosswalkId} · ${row.crosswalkInstrumentId}`;
        cwLink.title = `${row.crosswalkRelationship}: ${row.crosswalkInstrumentName || ""}`;
        c6.appendChild(cwLink);

        const relSub = document.createElement("div");
        relSub.className = "text-[10px] text-slate-400 leading-tight";
        relSub.textContent = row.crosswalkRelationship === "Potentially Associated" ? "Associated" : row.crosswalkRelationship;
        c6.appendChild(relSub);

        if (row.crosswalkLawDbId) {
          const lawLink = document.createElement("a");
          lawLink.href = `law_database.html#law-${encodeURIComponent(row.crosswalkLawDbId)}`;
          lawLink.target = "_blank";
          lawLink.rel = "noreferrer";
          lawLink.className = "inline-block text-[10px] font-mono text-blue-300 hover:underline";
          lawLink.textContent = `Law ${row.crosswalkLawDbId} ↗`;
          c6.appendChild(lawLink);
        }
      } else {
        const dash = document.createElement("span");
        dash.className = "text-slate-600 font-mono";
        dash.textContent = "—";
        c6.appendChild(dash);
      }

      tr.append(c1, c2, c3, c4, c5, c6);
      frag.appendChild(tr);
    });
    body.appendChild(frag);
  }

  function syncUrl() {
    const p = new URLSearchParams();
    if (activeAudit !== "__active__") p.set("audit", activeAudit);
    if (activeCat) p.set("category", activeCat);
    if (activeCode) p.set("code", activeCode);
    if (activeStatus) p.set("status", activeStatus);
    if (activeGov) p.set("gov", activeGov);
    if (activePlace) p.set("place", activePlace);
    if (activeYear) p.set("year", activeYear);
    if (queryInput.value.trim()) p.set("q", queryInput.value.trim());
    const qs = p.toString();
    history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + location.hash);
  }

  function applyFilter(updateHistory = true) {
    const pool = scopePool();
    const needle = queryInput.value.trim().toLowerCase();
    const baseList = pool.filter(r => {
      if (activeCat && !r.categories.includes(activeCat)) return false;
      if (activeCode && !r.codes.includes(activeCode)) return false;
      if (activeStatus && r.lifecycleStatus !== activeStatus) return false;
      if (activeGov && !matchesGov(r.governingLevel, activeGov)) return false;
      if (activePlace && !matchesPlace(r, activePlace)) return false;
      if (needle) {
        const hay = [
          r.id, r.docId, "pc " + r.docId, r.description, r.docTitle, r.publisher,
          r.canonicalLocation, r.rawLocation, r.sublocalSite, r.multiCityLocations,
          r.dualNote, r.crosswalkId, r.crosswalkInstrumentId, r.crosswalkLawDbId,
          r.crosswalkInstrumentName, r.crosswalkRelationship,
          ...(r.codes || []), ...(r.actors || []), ...(r.quotes || []),
        ].join(" ").toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });

    const list = activeYear ? baseList.filter(r => r.year === activeYear) : baseList;
    countEl.textContent = `Showing ${list.length} of ${pool.length} measure instances`;
    renderTable(list);
    renderYearChart(baseList);
    updatePillsUI();
    if (updateHistory) syncUrl();
  }

  function revealHash() {
    const id = decodeURIComponent(location.hash || "").replace(/^#/, "");
    if (!id) return;
    let el = document.getElementById(id);
    if (!el && ROWS.some(r => r.id === id)) {
      activeAudit = "__all__";
      activeCat = "";
      activeCode = "";
      activeStatus = "";
      activeGov = "";
      activePlace = "";
      activeYear = "";
      queryInput.value = "";
      populateDropdowns();
      applyFilter(false);
      el = document.getElementById(id);
    }
    if (el) {
      el.scrollIntoView({block: "center", behavior: "smooth"});
    }
  }

  function parseInitialParams() {
    const p = new URLSearchParams(location.search);
    if (p.has("audit")) activeAudit = p.get("audit");
    if (p.has("category")) activeCat = p.get("category");
    if (p.has("code")) activeCode = p.get("code");
    if (p.has("status")) activeStatus = p.get("status");
    if (p.has("gov")) activeGov = p.get("gov");
    if (p.has("place")) activePlace = p.get("place");
    if (p.has("year")) activeYear = p.get("year");
    if (p.has("q")) queryInput.value = p.get("q");
  }

  auditPills.forEach(p => p.addEventListener("click", () => {
    activeAudit = p.dataset.audit;
    populateDropdowns();
    applyFilter();
  }));
  catPills.forEach(p => p.addEventListener("click", () => {
    activeCat = p.dataset.cat || "";
    if (activeCode && codeMap.get(activeCode)?.category !== activeCat && activeCat) {
      activeCode = "";
    }
    populateDropdowns();
    applyFilter();
  }));
  statusPills.forEach(p => p.addEventListener("click", () => {
    activeStatus = p.dataset.status || "";
    applyFilter();
  }));
  govPills.forEach(p => p.addEventListener("click", () => {
    activeGov = p.dataset.gov || "";
    applyFilter();
  }));
  codeSelect.addEventListener("change", () => {
    activeCode = codeSelect.value;
    applyFilter();
  });
  placeSelect.addEventListener("change", () => {
    activePlace = placeSelect.value;
    applyFilter();
  });
  yearSelect.addEventListener("change", () => {
    activeYear = yearSelect.value;
    applyFilter();
  });
  if (yearChartAllBtn) {
    yearChartAllBtn.addEventListener("click", () => {
      activeYear = "";
      yearSelect.value = "";
      applyFilter();
    });
  }
  queryInput.addEventListener("input", () => applyFilter());

  resetBtn.addEventListener("click", () => {
    activeAudit = "__active__";
    activeCat = "";
    activeCode = "";
    activeStatus = "";
    activeGov = "";
    activePlace = "";
    activeYear = "";
    queryInput.value = "";
    populateDropdowns();
    applyFilter();
  });

  if (exportBtn) {
    exportBtn.addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(localDecisions, null, 2) + "\n"], {type: "application/json"});
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "policy_measure_overrides_human.json";
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  window.addEventListener("hashchange", revealHash);

  parseInitialParams();
  populateDropdowns();
  applyFilter(false);
  revealHash();
})();
