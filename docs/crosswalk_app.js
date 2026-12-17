"use strict";

(() => {
  // Exact verified mapping from legacy News crosswalk instrument_ids to current_law_database.json IDs
  const NEWS_LEGACY_TO_LAW_DB = {
    "CA-AB2015": "CA-0001",
    "CA-35701": "CA-0002",
    "CA-01": "CA-0011",
    "CA-04": "CA-0006",
    "CA-09": "CA-0023",
    "CA-CVC21101": "CA-0011",
    "LA-CF14-1741": "CA-0011",
    "CA-0045": "CA-0045",
    "DC-0010": "DC-0010",
    "CT-HB5071": "SB-0008",
    "CT-HB6709": "SB-0011",
    "MA-HD4949": "SB-0069",
    "MA-01": "SP-0939",
    "IL-01": "SP-0611",
    "NJ-01": "SP-1537",
    "WA-03": "SP-2540",
    "FED-01": "FP-0099",
    "FED-10": "FP-0301",
  };

  function normalizeTier(rawLayer, rel) {
    const s = String(rawLayer || "");
    if (rel === "Unaddressed Gap" || s.includes("Void") || s.includes("Unregulated")) {
      return { key: "void", label: "Legal Void", full: "Legal Void (Unregulated Phenomenon)" };
    }
    if (s.includes("Tier 1") || s.includes("Layer 1")) {
      return { key: "tier1", label: "Tier 1: Direct Mandates", full: "Tier 1: Direct Mandates" };
    }
    if (s.includes("Tier 3")) {
      return { key: "tier3", label: "Tier 3: Connected Frameworks", full: "Tier 3: Connected Legal Frameworks" };
    }
    // Note: in the unified Three-Tier Law DB framework, both legacy Layer 2 (route-linked bans)
    // and legacy Layer 3 (indirect road/traffic controls) belong to Tier 2: Indirect Traffic Controls.
    return { key: "tier2", label: "Tier 2: Indirect Traffic Controls", full: "Tier 2: Indirect Traffic Controls" };
  }

  function prepareNewsRow(r) {
    const nid = r.news_id || r["\ufeffnews_id"] || "";
    const rawInst = String(r.instrument_id || "").trim();
    const mappedLawId = NEWS_LEGACY_TO_LAW_DB[rawInst] || (/^(CA|DC|TN|NJ|FP|FB|SP|SB)-\d{4}$/.test(rawInst) ? rawInst : "");
    const tierInfo = normalizeTier(r.governance_layer, r.legal_relationship);
    return {
      ...r,
      corpus: "news",
      record_id: nid,
      display_id: nid,
      law_db_id: r.legal_relationship !== "Unaddressed Gap" ? mappedLawId : "",
      context_law_db_id: r.legal_relationship === "Unaddressed Gap" ? mappedLawId : "",
      secondary_law_db_ids: [],
      tier_key: tierInfo.key,
      tier_badge_label: tierInfo.label,
      jurisdiction_display: r.news_jurisdiction || r.source_and_jurisdiction || "",
      codes: r.category_code && r.category_code !== "None" ? [r.category_code] : [],
    };
  }

  function preparePolicyRow(r) {
    const pid = r.policy_id || r.record_id || "";
    const tierInfo = normalizeTier(r.governance_layer, r.legal_relationship);
    return {
      ...r,
      corpus: "policy",
      record_id: pid,
      display_id: pid,
      tier_key: tierInfo.key,
      tier_badge_label: tierInfo.label,
      jurisdiction_display: r.policy_jurisdiction || r.source_and_jurisdiction || "",
      codes: Array.isArray(r.codes) ? r.codes : (r.category_code ? [r.category_code] : []),
      secondary_law_db_ids: Array.isArray(r.secondary_law_db_ids) ? r.secondary_law_db_ids : [],
    };
  }

  const NEWS_ROWS = (window.NEWS_CROSSWALK || []).map(prepareNewsRow);
  const POLICY_ROWS = (window.POLICY_CROSSWALK || []).map(preparePolicyRow);
  const ALL_ROWS = [...POLICY_ROWS, ...NEWS_ROWS];

  const GAP_THEMES_META = [
    {
      prefix: "Theme 2:",
      shortTag: "Theme 2: Voluntary Agreements",
      title: "Voluntary Pacts vs. Enforceable Control",
      barrier: "Cities share data with routing apps or request residential exclusions, but platforms keep full control over routing algorithms.",
    },
    {
      prefix: "Theme 5:",
      shortTag: "Theme 5: Tort Liability & CDA § 230",
      title: "Liability Shield Under CDA § 230",
      barrier: "When detours send drivers onto hazardous grades or evacuation zones, Section 230 and tort law often shield platforms from liability.",
    },
    {
      prefix: "Theme 1:",
      shortTag: "Theme 1: Police Alerts & Speech",
      title: "First Amendment & Police Alerts",
      barrier: "Courts generally treat crowdsourced speed-trap and checkpoint pins as protected speech about public road activity.",
    },
    {
      prefix: "Theme 4:",
      shortTag: "Theme 4: Local Bans & Preemption",
      title: "Local Closures vs. State Preemption",
      barrier: "State vehicle codes routinely bar towns from closing public streets to outside commuters without explicit legislative authority.",
    },
    {
      prefix: "Theme 6:",
      shortTag: "Theme 6: Freight GPS & FAAAA",
      title: "Heavy Trucks on Local Streets",
      barrier: "Consumer navigation apps rarely enforce local weight or clearance bans, and federal law limits state rules on commercial routing.",
    },
    {
      prefix: "Theme 3:",
      shortTag: "Theme 3: Telemetry Spoofing",
      title: "Fake Traffic & Signal Manipulation",
      barrier: "Traffic statutes rarely address fake congestion reports or multi-phone spoofing designed to divert app traffic.",
    },
  ];

  const CA_GAPS_META = [
    {
      id: "ca-gap-1",
      title: "AB 2015 Study Scope vs. Enforcement",
      desc: "Cal. Sts. & Hy. Code § 155.8 (CA-0001) funds a Caltrans study of navigation apps without granting rulemaking power to enforce route exclusions.",
      matchFn: r => /ab\s*2015|155\.8|study|bicycle boulevard|bike|san pablo|actc/i.test(`${r.headline} ${r.doc_title || ""} ${r.key_takeaway_and_relevance} ${r.instrument_name}`),
    },
    {
      id: "ca-gap-2",
      title: "State Preemption of Selective Street Closures",
      desc: "Under Cal. Veh. Code § 21101.6 (CA-0024) and Rumford v. Berkeley, cities cannot bar non-resident drivers from public streets.",
      matchFn: r => r.legal_gap_theme.includes("Theme 4:") || /21101|rumford|cut-through|side street|silver lake|fremont|mission|diverter|slow street/i.test(`${r.headline} ${r.key_takeaway_and_relevance} ${r.controlling_case_law}`),
    },
    {
      id: "ca-gap-3",
      title: "Non-Binding Platform Agreements",
      desc: "California cities rely on voluntary Waze for Cities feeds and support tickets because no state law compels algorithm changes.",
      matchFn: r => r.legal_gap_theme.includes("Theme 2:"),
    },
    {
      id: "ca-gap-4",
      title: "Commercial Trucks in Consumer Apps",
      desc: "Local truck bans under Cal. Veh. Code §§ 35701 and 35712 (CA-0002, CA-0030) do not require consumer apps to filter out freight routes.",
      matchFn: r => r.legal_gap_theme.includes("Theme 6:") || /truck|35701|commercial|freight/i.test(`${r.headline} ${r.key_takeaway_and_relevance}`),
    },
    {
      id: "ca-gap-5",
      title: "Steep Grades, Fire Detours & Speech Limits",
      desc: "Wildfire evacuation detours, steep hill crashes, and police-alert disputes hit tort-duty voids, CDA § 230, and First Amendment protections.",
      matchFn: r => r.legal_gap_theme.includes("Theme 5:") || r.legal_gap_theme.includes("Theme 1:") || /baxter|evacuation|fire|genasys|lapd|police/i.test(`${r.headline} ${r.key_takeaway_and_relevance}`),
    },
  ];

  function escapeHTML(str) {
    if (!str) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  const defaultFromBody = document.body.dataset.defaultCorpus || "all";
  let activeCorpus = (() => {
    const q = new URLSearchParams(window.location.search).get("corpus");
    if (q === "news" || q === "policy" || q === "all") return q;
    return defaultFromBody;
  })();

  let activeTab = "";
  let activeTheme = "";
  let activeTier = "";
  let searchQuery = "";

  function activeDataset() {
    if (activeCorpus === "policy") return POLICY_ROWS;
    if (activeCorpus === "news") return NEWS_ROWS;
    return ALL_ROWS;
  }

  function unitWords() {
    if (activeCorpus === "policy") return { sing: "Policy measure", plur: "Policy measures", short: "Measures" };
    if (activeCorpus === "news") return { sing: "News incident", plur: "News incidents", short: "News" };
    return { sing: "record", plur: "News & Policy records", short: "Records" };
  }

  function renderCiteChip(r) {
    const isPol = r.corpus === "policy";
    const idTag = isPol ? `${r.display_id}` : `${r.display_id}`;
    const badgeCls = isPol
      ? "bg-[#FEF6DC] text-[#7A5400] border-[#F3D785]"
      : "bg-[#EEF3FA] text-[#002676] border-[#C9D7EE]";
    const title = isPol ? r.headline : (r.headline || r.article_title || "Untitled");
    const subMeta = isPol
      ? `${r.jurisdiction_display}${r.date ? ", " + r.date : ""} (${r.measure_id})`
      : `${r.source_and_jurisdiction || ""}${r.date ? ", " + r.date : ""}`;
    return `
      <div class="flex items-start gap-2 text-xs bg-[#FAF9F6] p-2.5 rounded-lg border border-[#E7E4DF] hover:border-[#002676] transition">
        <span class="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold border shrink-0 ${badgeCls}">${escapeHTML(idTag)}</span>
        <div class="min-w-0 flex-1">
          <a href="${escapeHTML(r.url || "#")}" target="_blank" rel="noopener noreferrer" class="font-medium text-[#111318] hover:text-[#002676] transition line-clamp-1 underline underline-offset-2 decoration-[#D5D1C8]">
            ${escapeHTML(title)}
          </a>
          <div class="text-[11px] text-[#5C6470] flex flex-wrap items-center gap-2 mt-0.5">
            <span>${escapeHTML(subMeta)}</span>
            <button type="button" data-highlight-id="${escapeHTML(r.display_id)}" class="js-highlight-btn text-[#002676] hover:underline font-semibold">
              Locate in table
            </button>
          </div>
        </div>
      </div>
    `;
  }

  function renderGapThemesSection(rows) {
    const grid = document.getElementById("gap-themes-grid");
    if (!grid) return;
    const gapRows = rows.filter(r => r.legal_relationship === "Unaddressed Gap");
    const gapTotal = gapRows.length;
    const uw = unitWords();

    const subEl = document.getElementById("gap-section-subtitle");
    if (subEl) {
      subEl.innerHTML = `<strong>${gapTotal} unaddressed ${escapeHTML(uw.plur)}</strong> grouped by recurring statutory barrier.`;
    }
    const btnAllGap = document.getElementById("gap-view-all-btn");
    if (btnAllGap) {
      btnAllGap.textContent = `Filter All ${gapTotal} Gaps`;
    }

    grid.innerHTML = GAP_THEMES_META.map(tm => {
      const matched = gapRows.filter(r => String(r.legal_gap_theme || "").startsWith(tm.prefix));
      const pct = gapTotal > 0 ? ((matched.length / gapTotal) * 100).toFixed(1) : "0.0";
      let picks = matched.slice(0, 2);
      if (activeCorpus === "all" && matched.length > 2) {
        const pOne = matched.find(r => r.corpus === "policy");
        const nOne = matched.find(r => r.corpus === "news");
        picks = [pOne, nOne].filter(Boolean);
        if (picks.length < 2) picks = matched.slice(0, 2);
      }
      const citesHtml = picks.length
        ? picks.map(renderCiteChip).join("")
        : `<div class="text-xs text-[#5C6470] italic py-1">No matching records in this view.</div>`;

      return `
        <div class="bg-white border border-[#E7E4DF] rounded-xl p-4 flex flex-col justify-between shadow-sm hover:border-[#002676] transition">
          <div>
            <div class="flex items-start justify-between gap-2">
              <span class="text-sm font-bold text-[#111318] leading-snug">${escapeHTML(tm.title)}</span>
              <span class="text-xs font-mono font-bold text-[#002676] bg-[#EEF3FA] px-2 py-0.5 rounded shrink-0">${matched.length} (${pct}%)</span>
            </div>
            <div class="w-full bg-[#EFECE5] h-1.5 rounded-full mt-2.5 overflow-hidden">
              <div class="bg-[#FDB515] h-full rounded-full" style="width: ${Math.min(100, parseFloat(pct))}%"></div>
            </div>
            <p class="text-xs text-[#3A414B] mt-3 leading-relaxed">${escapeHTML(tm.barrier)}</p>
            <div class="mt-3 pt-2.5 border-t border-[#E7E4DF]">
              <div class="text-[11px] font-bold text-[#5C6470] uppercase tracking-wider mb-1.5">Example Citations</div>
              <div class="space-y-1.5">${citesHtml}</div>
            </div>
          </div>
          <div class="mt-3.5 pt-2.5 border-t border-[#E7E4DF] flex items-center justify-between">
            <span class="text-[11px] text-[#5C6470] font-medium">${escapeHTML(tm.shortTag)}</span>
            <button type="button" data-theme-prefix="${escapeHTML(tm.prefix)}" class="js-theme-btn text-xs font-semibold text-[#002676] hover:underline">
              Filter (${matched.length}) &rarr;
            </button>
          </div>
        </div>
      `;
    }).join("");
  }

  function renderCaliforniaSection(rows) {
    const caRows = rows.filter(r => String(r.is_california || "").toLowerCase() === "true");
    const uw = unitWords();
    const caSub = document.getElementById("ca-section-subtitle");
    if (caSub) {
      const caTied = caRows.filter(r => r.legal_relationship === "Directly Tied").length;
      const caAssoc = caRows.filter(r => r.legal_relationship === "Potentially Associated").length;
      const caGap = caRows.filter(r => r.legal_relationship === "Unaddressed Gap").length;
      caSub.innerHTML = `<strong>${caRows.length} California ${escapeHTML(uw.plur)}</strong>: ${caTied} Directly Tied, ${caAssoc} Associated, and ${caGap} Unaddressed Gaps (measured against <a class="underline text-[#002676]" href="law_database.html#law-CA-0001">CA-0001: AB 2015</a>).`;
    }
    const caBtn = document.getElementById("ca-view-all-btn");
    if (caBtn) {
      caBtn.textContent = `Filter All ${caRows.length} California ${uw.short}`;
    }

    const caList = document.getElementById("ca-gaps-list");
    if (!caList) return;
    const caGapPool = caRows.filter(r => r.legal_relationship === "Unaddressed Gap");

    caList.innerHTML = CA_GAPS_META.map(g => {
      let matched = caGapPool.filter(g.matchFn);
      if (!matched.length) matched = caRows.filter(g.matchFn);
      let picks = matched.slice(0, 1);
      return `
        <li class="bg-white p-3.5 rounded-xl border border-[#E7E4DF]">
          <div class="font-bold text-[#002676] text-xs mb-1">${escapeHTML(g.title)}</div>
          <p class="text-xs text-[#3A414B] leading-relaxed">${escapeHTML(g.desc)}</p>
          ${picks.length ? `<div class="mt-2.5">${picks.map(renderCiteChip).join("")}</div>` : ""}
        </li>
      `;
    }).join("");
  }

  function renderLawDbChip(lawId, labelPrefix = "") {
    if (!lawId) return "";
    return `<a href="law_database.html#law-${encodeURIComponent(lawId)}" target="_blank" rel="noopener noreferrer" title="Open ${escapeHTML(lawId)} in Law Database" class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-mono font-bold bg-[#EEF3FA] hover:bg-[#002676] text-[#002676] hover:text-white border border-[#C9D7EE] transition">${escapeHTML(labelPrefix + lawId)} ↗</a>`;
  }

  function renderTable() {
    const tbody = document.getElementById("cross-tbody");
    if (!tbody) return;
    const rows = activeDataset();

    const filtered = rows.filter(r => {
      const isCa = String(r.is_california || "").toLowerCase() === "true";
      if (activeTab === "California") {
        if (!isCa) return false;
      } else if (activeTab && r.legal_relationship !== activeTab) {
        return false;
      }
      if (activeTier && r.tier_key !== activeTier) {
        return false;
      }
      if (activeTheme && !String(r.legal_gap_theme || "").includes(activeTheme)) {
        return false;
      }
      if (searchQuery) {
        const blob = [
          r.display_id, r.measure_id, r.doc_id, r.source_id, r.headline, r.doc_title,
          r.article_title, r.source_and_jurisdiction, r.jurisdiction_display, r.sublocal_site,
          r.instrument_id, r.law_db_id, r.context_law_db_id, ...(r.secondary_law_db_ids || []),
          r.instrument_name, r.matched_statute_or_ordinance, r.enabling_authority,
          r.controlling_case_law, r.factual_summary, r.key_takeaway_and_relevance,
          r.relevance_to_ca_ab2015, r.legal_gap_theme, ...(r.codes || []),
        ].join(" ").toLowerCase();
        if (!blob.includes(searchQuery)) return false;
      }
      return true;
    });

    const countEl = document.getElementById("cross-count");
    if (countEl) {
      const uw = unitWords();
      countEl.textContent = `Showing ${filtered.length} of ${rows.length} synthesized ${uw.plur}`;
    }

    tbody.innerHTML = "";
    if (!filtered.length) {
      const tr = document.createElement("tr");
      tr.innerHTML = `<td colspan="5" class="py-8 px-4 text-center text-slate-400">No crosswalk records match the active filters.</td>`;
      tbody.appendChild(tr);
      return;
    }

    const frag = document.createDocumentFragment();
    filtered.forEach(r => {
      const isPol = r.corpus === "policy";
      const tr = document.createElement("tr");
      tr.className = "hover:bg-[#FAF9F6] transition border-b border-[#EFECE5]";
      tr.id = "doc-" + r.display_id;
      tr.dataset.recordId = r.display_id;
      tr.dataset.sourceId = r.source_id || "";
      if (r.measure_id) tr.dataset.measureId = r.measure_id;
      if (r.doc_id) tr.dataset.docId = "pc-" + r.doc_id;

      let relBadge = "";
      if (r.legal_relationship === "Directly Tied") {
        relBadge = `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] inline-flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full bg-[#059669]"></span>Directly Tied</span>`;
      } else if (r.legal_relationship === "Potentially Associated") {
        relBadge = `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#EEF3FA] border border-[#C9D7EE] text-[#002676] inline-flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full bg-[#002676]"></span>Associated</span>`;
      } else {
        relBadge = `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#FEF6DC] border border-[#F3D785] text-[#7A5400] inline-flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full bg-[#D97706]"></span>Legal Gap</span>`;
      }

      let tierBadge = "";
      if (r.tier_key === "tier1") {
        tierBadge = `<span class="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#F3E8FF] text-[#6B21A8] border border-[#E9D5FF]">Tier 1: Direct Mandate</span>`;
      } else if (r.tier_key === "tier2") {
        tierBadge = `<span class="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#EEF3FA] text-[#002676] border border-[#C9D7EE]">Tier 2: Traffic Control</span>`;
      } else if (r.tier_key === "tier3") {
        tierBadge = `<span class="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]">Tier 3: Framework</span>`;
      } else {
        tierBadge = `<span class="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#FEF6DC] text-[#7A5400] border border-[#F3D785]">Legal Void</span>`;
      }

      let primaryInstBadge = "";
      if (r.law_db_id) {
        primaryInstBadge = renderLawDbChip(r.law_db_id);
      } else if (r.instrument_id === "MOU-WAZE-CC") {
        primaryInstBadge = `<span class="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#FEF6DC] text-[#7A5400] border border-[#F3D785]">Voluntary Pact</span>`;
      } else if (r.legal_relationship === "Unaddressed Gap" || !r.instrument_id || r.instrument_id.includes("None")) {
        primaryInstBadge = `<span class="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#FEF6DC] text-[#7A5400] border border-[#F3D785]">No Statute</span>`;
      } else {
        primaryInstBadge = `<span class="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#F3F1EC] text-[#3A414B] border border-[#E7E4DF]">${escapeHTML(r.instrument_id)}</span>`;
      }

      const contextChips = [];
      if (r.context_law_db_id && r.context_law_db_id !== r.law_db_id) {
        contextChips.push(renderLawDbChip(r.context_law_db_id, r.legal_relationship === "Unaddressed Gap" ? "Baseline: " : "Also: "));
      }
      (r.secondary_law_db_ids || []).forEach(sid => {
        if (sid && sid !== r.law_db_id && sid !== r.context_law_db_id) {
          contextChips.push(renderLawDbChip(sid));
        }
      });

      const isCaRow = String(r.is_california || "").toLowerCase() === "true";
      const caTag = isCaRow ? `<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#EEF3FA] text-[#002676] border border-[#C9D7EE]">California</span>` : "";

      const corpusPill = isPol
        ? `<span class="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#FEF6DC] text-[#7A5400] border border-[#F3D785]">Policy: ${escapeHTML(r.display_id)}</span>`
        : `<span class="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#EEF3FA] text-[#002676] border border-[#C9D7EE]">News: ${escapeHTML(r.display_id)}</span>`;

      const dbBacklink = isPol
        ? `<a href="policy_measure_review.html#${encodeURIComponent(r.measure_id)}" class="text-[11px] font-mono text-[#002676] hover:underline">${escapeHTML(r.measure_id)} →</a>`
        : `<a href="news_database.html#doc-${encodeURIComponent(String(r.source_id || "").replace(/[^A-Za-z0-9]+/g, "-"))}" class="text-[11px] font-mono text-[#002676] hover:underline">News DB →</a>`;

      const sublocalHtml = (isPol && r.sublocal_site)
        ? `<div class="text-[11px] text-[#7A5400] mt-0.5">Site: ${escapeHTML(r.sublocal_site)}</div>`
        : "";
      const docSourceHtml = (isPol && r.doc_title)
        ? `<div class="text-[11px] text-[#5C6470] mt-1">Source: <span class="text-[#111318]">${escapeHTML(r.doc_title)}</span> (PC ${escapeHTML(r.doc_id)})</div>`
        : "";
      const statusChip = (isPol && r.lifecycle_status)
        ? `<span class="px-1.5 py-0.5 rounded text-[10px] uppercase font-semibold bg-[#F3F1EC] text-[#3A414B] border border-[#E7E4DF]">${escapeHTML(r.lifecycle_status.replaceAll("_", " "))}</span>`
        : "";

      const codeChips = (r.codes && r.codes.length)
        ? r.codes.map(c => isPol
            ? `<a href="policy_measure_review.html?code=${encodeURIComponent(c)}" class="px-1.5 py-0.5 rounded font-mono text-[10px] font-bold bg-[#EEF3FA] text-[#002676] border border-[#C9D7EE] hover:border-[#002676]">${escapeHTML(c)}</a>`
            : `<span class="px-1.5 py-0.5 rounded font-mono text-[10px] font-bold bg-[#F3F1EC] text-[#3A414B] border border-[#E7E4DF]">${escapeHTML(c)}</span>`
          ).join(" ")
        : `<span class="text-[10px] text-[#5C6470] font-mono">—</span>`;

      const vs = r.verification_status || "";
      const verBadge = vs.includes("Verified")
        ? `<span class="text-[11px] text-[#065F46] flex items-center gap-1 whitespace-normal"><span class="w-1.5 h-1.5 rounded-full bg-[#059669] shrink-0"></span><span>${escapeHTML(vs)}</span></span>`
        : `<span class="text-[11px] text-[#5C6470] flex items-center gap-1 whitespace-normal"><span class="w-1.5 h-1.5 rounded-full bg-[#9CA3AF] shrink-0"></span><span>${escapeHTML(vs)}</span></span>`;

      tr.innerHTML = `
        <td class="py-3.5 px-3.5 align-top">
          <div class="flex flex-wrap items-center gap-1.5 mb-1">
            ${corpusPill}
            ${statusChip}
            ${dbBacklink}
          </div>
          <div class="font-semibold text-[#111318] text-xs leading-snug">
            <a href="${escapeHTML(r.url || "#")}" target="_blank" rel="noopener noreferrer" class="hover:text-[#002676] transition underline underline-offset-2 decoration-[#D5D1C8]">
              ${escapeHTML(r.headline || r.article_title || "Untitled Record")}
            </a>
          </div>
          ${sublocalHtml}
          ${docSourceHtml}
          <div class="text-[11px] text-[#5C6470] mt-1 flex flex-wrap items-center gap-2">
            <span class="font-medium text-[#3A414B]">${escapeHTML(r.source_and_jurisdiction || r.jurisdiction_display)}</span>
            ${r.date ? `<span>(${escapeHTML(r.date)})</span>` : ""}
          </div>
        </td>
        <td class="py-3.5 px-3.5 align-top whitespace-nowrap">
          <div class="space-y-1.5">
            ${relBadge}
            <div>${caTag}</div>
          </div>
        </td>
        <td class="py-3.5 px-3.5 align-top">
          <div class="space-y-1.5">
            <div class="flex items-center gap-1.5 flex-wrap">
              ${primaryInstBadge}
              ${tierBadge}
            </div>
            <div class="font-medium text-[#111318] text-[11px] leading-tight">
              ${escapeHTML(r.instrument_name || r.matched_statute_or_ordinance || "Unaddressed Legal Gap")}
            </div>
            ${r.matched_statute_or_ordinance && r.matched_statute_or_ordinance !== r.instrument_name ? `<div class="text-[11px] text-[#5C6470]"><strong>Citation:</strong> ${escapeHTML(r.matched_statute_or_ordinance)}</div>` : ""}
            ${r.enabling_authority ? `<div class="text-[11px] text-[#5C6470]"><strong>Authority:</strong> ${escapeHTML(r.enabling_authority)}</div>` : ""}
            ${contextChips.length ? `<div class="flex flex-wrap items-center gap-1 pt-0.5"><span class="text-[11px] text-[#5C6470]">Law DB:</span>${contextChips.join("")}</div>` : ""}
            ${r.controlling_case_law && r.controlling_case_law !== "N/A" ? `<div class="text-[11px] text-[#5C6470] font-mono"><strong>Case:</strong> ${escapeHTML(r.controlling_case_law)}</div>` : ""}
          </div>
        </td>
        <td class="py-3.5 px-3.5 align-top">
          <div class="space-y-2 text-xs text-[#3A414B] leading-relaxed">
            <p><strong class="text-[#111318]">${isPol ? "Measure:" : "Incident:"}</strong> ${escapeHTML(r.factual_summary || r.headline || "")}</p>
            <p><strong class="${r.legal_relationship === "Unaddressed Gap" ? "text-[#92400E]" : "text-[#002676]"}">${r.legal_relationship === "Unaddressed Gap" ? "Legal Barrier:" : "Legal Basis:"}</strong> ${escapeHTML(r.key_takeaway_and_relevance || r.legal_feasibility_assessment || "")}</p>
            ${r.legal_gap_theme && !r.legal_gap_theme.startsWith("N/A") ? `
              <div class="text-[11px] text-[#7A5400] bg-[#FEF6DC] px-2 py-1 rounded border border-[#F3D785] inline-block">
                <strong>Theme:</strong> ${escapeHTML(r.legal_gap_theme)}
              </div>
            ` : ""}
          </div>
        </td>
        <td class="py-3.5 px-3.5 align-top max-w-[175px]">
          <div class="space-y-1.5">
            ${verBadge}
            <div class="flex flex-wrap items-center gap-1 pt-0.5">
              ${codeChips}
            </div>
          </div>
        </td>
      `;
      frag.appendChild(tr);
    });
    tbody.appendChild(frag);
  }

  function refreshHeaderAndKpis() {
    const rows = activeDataset();
    const total = rows.length;
    const tied = rows.filter(r => r.legal_relationship === "Directly Tied").length;
    const assoc = rows.filter(r => r.legal_relationship === "Potentially Associated").length;
    const gaps = rows.filter(r => r.legal_relationship === "Unaddressed Gap").length;
    const ca = rows.filter(r => String(r.is_california || "").toLowerCase() === "true").length;
    const distinctLawIds = new Set();
    rows.forEach(r => {
      if (r.law_db_id) distinctLawIds.add(r.law_db_id);
      if (r.context_law_db_id) distinctLawIds.add(r.context_law_db_id);
      (r.secondary_law_db_ids || []).forEach(s => { if (s) distinctLawIds.add(s); });
    });

    const lblAll = document.getElementById("cw-lbl-all");
    const lblNews = document.getElementById("cw-lbl-news");
    const lblPol = document.getElementById("cw-lbl-policy");
    if (lblAll) lblAll.textContent = `All Records (${ALL_ROWS.length})`;
    if (lblNews) lblNews.textContent = `News (${NEWS_ROWS.length})`;
    if (lblPol) lblPol.textContent = `Policy Measures (${POLICY_ROWS.length})`;

    ["all", "news", "policy"].forEach(m => {
      const btn = document.getElementById("cw-btn-" + m);
      if (!btn) return;
      btn.className = m === activeCorpus
        ? "px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#002676] text-white transition flex items-center gap-1.5"
        : "px-3.5 py-1.5 rounded-full text-xs font-semibold bg-white border border-[#E7E4DF] text-[#3A414B] hover:border-[#002676] transition flex items-center gap-1.5";
    });

    const pageTitleEl = document.getElementById("cw-page-heading");
    const pageDescEl = document.getElementById("cw-page-subtitle");
    const kpiTotalTitle = document.getElementById("kpi-total-title");
    const csvBar = document.getElementById("cw-download-links");

    if (activeCorpus === "policy") {
      if (pageTitleEl) pageTitleEl.textContent = "Policy to Law Crosswalk";
      if (pageDescEl) {
        pageDescEl.innerHTML = `${total} documented policy measures: ${tied} Directly Tied, ${assoc} Associated, and ${gaps} Unaddressed Gaps.`;
      }
      if (kpiTotalTitle) kpiTotalTitle.textContent = "Policy Measures";
      if (csvBar) csvBar.innerHTML = `<a class="text-[#002676] underline font-medium" href="data/policy_to_law_crosswalk.csv">Policy Crosswalk CSV (260)</a> | <a class="text-[#002676] underline" href="data/policy_to_law_crosswalk.json">JSON</a> | <a class="text-[#002676] underline" href="policy_measure_review.html">Measure Review</a>`;
    } else if (activeCorpus === "news") {
      if (pageTitleEl) pageTitleEl.textContent = "News to Law Crosswalk";
      if (pageDescEl) {
        pageDescEl.innerHTML = `${total} verified news incidents: ${tied} Directly Tied, ${assoc} Associated, and ${gaps} Unaddressed Gaps.`;
      }
      if (kpiTotalTitle) kpiTotalTitle.textContent = "News Incidents";
      if (csvBar) csvBar.innerHTML = `<a class="text-[#002676] underline font-medium" href="data/news_to_law_crosswalk.csv">News Crosswalk CSV (298)</a> | <a class="text-[#002676] underline" href="news_database.html">News Database</a>`;
    } else {
      if (pageTitleEl) pageTitleEl.textContent = "Measure ↔ Law Crosswalk";
      if (pageDescEl) {
        pageDescEl.innerHTML = `Compares ${POLICY_ROWS.length} policy measures and ${NEWS_ROWS.length} news incidents (${total} total) against U.S. law: ${tied} Directly Tied, ${assoc} Associated, and ${gaps} Unaddressed Gaps.`;
      }
      if (kpiTotalTitle) kpiTotalTitle.textContent = "Total Records";
      if (csvBar) csvBar.innerHTML = `<a class="text-[#002676] underline font-medium" href="data/policy_to_law_crosswalk.csv">Policy CSV (260)</a> | <a class="text-[#002676] underline font-medium" href="data/news_to_law_crosswalk.csv">News CSV (298)</a>`;
    }

    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = String(v); };
    setTxt("kpi-total-val", total);
    setTxt("kpi-tied-val", tied);
    setTxt("kpi-assoc-val", assoc);
    setTxt("kpi-gap-val", gaps);
    setTxt("kpi-ca-val", ca);
    setTxt("kpi-lawdb-val", distinctLawIds.size);

    const uw = unitWords();
    setTxt("tab-all", `All ${uw.short} (${total})`);
    const tabTied = document.getElementById("tab-tied-lbl");
    const tabAssoc = document.getElementById("tab-assoc-lbl");
    const tabGap = document.getElementById("tab-gap-lbl");
    const tabCa = document.getElementById("tab-ca-lbl");
    if (tabTied) tabTied.textContent = `Directly Tied (${tied})`;
    if (tabAssoc) tabAssoc.textContent = `Associated (${assoc})`;
    if (tabGap) tabGap.textContent = `Unaddressed Gaps (${gaps})`;
    if (tabCa) tabCa.textContent = `California (${ca})`;

    renderGapThemesSection(rows);
    renderCaliforniaSection(rows);
  }

  function updateRelTabStyles() {
    document.querySelectorAll(".rel-tab").forEach(btn => {
      const t = btn.dataset.relTab || "";
      btn.className = t === activeTab
        ? "rel-tab px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#002676] text-white transition flex items-center gap-1.5"
        : "rel-tab px-3.5 py-1.5 rounded-full text-xs font-semibold bg-white border border-[#E7E4DF] text-[#3A414B] hover:border-[#002676] transition flex items-center gap-1.5";
    });
  }

  function switchFilterTab(tabName, shouldScroll = false) {
    activeTab = tabName;
    updateRelTabStyles();
    renderTable();
    if (shouldScroll) {
      const target = document.getElementById("table-filter-section");
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function filterByTheme(themePrefix) {
    activeTheme = themePrefix;
    const bar = document.getElementById("theme-filter-bar");
    const label = document.getElementById("theme-filter-label");
    if (bar && label) {
      bar.classList.remove("hidden");
      bar.classList.add("flex");
      label.textContent = `Active Gap Theme Filter: "${themePrefix}"`;
    }
    switchFilterTab("Unaddressed Gap", true);
  }

  function clearThemeFilter() {
    activeTheme = "";
    const bar = document.getElementById("theme-filter-bar");
    if (bar) {
      bar.classList.add("hidden");
      bar.classList.remove("flex");
    }
    renderTable();
  }

  function setCorpusMode(mode, updateUrl = true) {
    activeCorpus = mode;
    if (updateUrl) {
      const u = new URL(window.location.href);
      u.searchParams.set("corpus", mode);
      history.replaceState(null, "", u.pathname + u.search + u.hash);
    }
    refreshHeaderAndKpis();
    updateRelTabStyles();
    renderTable();
  }

  function highlightRecord(queryOrId) {
    const clean = String(queryOrId || "").replace(/^#?doc-/, "").trim();
    if (!clean) return;

    // Ensure activeCorpus includes the target record
    const inPol = POLICY_ROWS.find(
      r => r.display_id === clean || r.measure_id === clean || ("pc-" + r.doc_id) === clean
    );
    const inNews = NEWS_ROWS.find(
      r => r.display_id === clean || r.source_id === clean ||
           String(r.source_id || "").replace(/[^A-Za-z0-9]+/g, "-") === clean.replace(/[^A-Za-z0-9]+/g, "-")
    );

    if (inPol && activeCorpus === "news") {
      setCorpusMode("policy", false);
    } else if (inNews && activeCorpus === "policy") {
      setCorpusMode("news", false);
    }

    const targetRow = inPol || inNews;
    activeTab = "";
    activeTier = "";
    const tierSel = document.getElementById("tier-filter");
    if (tierSel) tierSel.value = "";
    clearThemeFilter();
    updateRelTabStyles();

    const targetDisplayId = targetRow ? targetRow.display_id : clean;
    searchQuery = targetDisplayId.toLowerCase();
    const searchBox = document.getElementById("cross-search");
    if (searchBox) searchBox.value = targetDisplayId;
    renderTable();

    requestAnimationFrame(() => {
      document.querySelectorAll("#cross-tbody tr.marked").forEach(el => el.classList.remove("marked"));
      const rowEl = document.getElementById("doc-" + targetDisplayId);
      if (rowEl) {
        rowEl.classList.add("marked");
        rowEl.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });
  }

  // Expose handlers for inline buttons
  window.setCrosswalkCorpus = setCorpusMode;
  window.switchFilterTab = switchFilterTab;
  window.filterByTheme = filterByTheme;
  window.clearThemeFilter = clearThemeFilter;
  window.highlightRecord = highlightRecord;

  // Delegated click listener for dynamically rendered citation & theme buttons
  document.addEventListener("click", (e) => {
    const hBtn = e.target.closest(".js-highlight-btn");
    if (hBtn) {
      highlightRecord(hBtn.dataset.highlightId);
      return;
    }
    const tBtn = e.target.closest(".js-theme-btn");
    if (tBtn) {
      filterByTheme(tBtn.dataset.themePrefix);
    }
  });

  const searchInput = document.getElementById("cross-search");
  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      searchQuery = (e.target.value || "").trim().toLowerCase();
      renderTable();
    });
  }

  const tierSelect = document.getElementById("tier-filter");
  if (tierSelect) {
    tierSelect.addEventListener("change", () => {
      activeTier = tierSelect.value;
      renderTable();
    });
  }

  const resetBtn = document.getElementById("cross-reset-btn");
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      activeTab = "";
      activeTier = "";
      activeTheme = "";
      searchQuery = "";
      if (searchInput) searchInput.value = "";
      if (tierSelect) tierSelect.value = "";
      clearThemeFilter();
      updateRelTabStyles();
      renderTable();
    });
  }

  const SECTION_HASHES = new Set(["law-news-gaps", "gap-themes", "ca-deep-dive", "table-filter-section"]);
  function handleLocationHash() {
    if (!window.location.hash) return;
    const h = decodeURIComponent(window.location.hash.slice(1));
    if (SECTION_HASHES.has(h)) {
      const el = document.getElementById(h);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    highlightRecord(h);
  }

  window.addEventListener("hashchange", handleLocationHash);

  refreshHeaderAndKpis();
  updateRelTabStyles();
  renderTable();
  handleLocationHash();
})();
