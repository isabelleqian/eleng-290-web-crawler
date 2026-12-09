"use strict";

const policyOverview = (() => {
  const data = JSON.parse(document.getElementById("policy-overview-data").textContent);
  const reviewPage = "policy_measure_review.html";

  function link(text, href, external = false) {
    const node = document.createElement("a");
    node.textContent = text;
    node.href = href;
    node.className = "text-blue-200 underline underline-offset-2 hover:text-white";
    if (external) {
      node.target = "_blank";
      node.rel = "noreferrer";
    }
    return node;
  }

  function paragraph(text, className = "") {
    const node = document.createElement("p");
    node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function forCode(code) {
    return reviewPage + "?code=" + encodeURIComponent(code);
  }

  function forPlace(placeName) {
    return reviewPage + "?place=" + encodeURIComponent(placeName);
  }

  function describeMeasures(summary) {
    const placeCount = Array.isArray(data.places) ? data.places.length : 0;
    const note = paragraph(
      `Policy Commons adds ${data.total} active dual-audited measure instances across ${placeCount} mapped U.S. jurisdictions (plus nationwide & multi-city records). News bars count matching articles.`,
      "mt-2 text-sm text-slate-300"
    );
    summary.after(note);
  }

  function measureCounts(container, measure) {
    const count = data.counts[measure.code] || 0;
    container.className = "shrink-0 text-right text-xs text-blue-300";
    const policy = count ? link(`Policy ${count}`, forCode(measure.code)) : document.createElement("span");
    if (!count) policy.textContent = "Policy 0";
    policy.classList.add("block", "mt-1");
    policy.title = `${count} dual-audited Policy measure instances`;
    policy.addEventListener("click", event => event.stopPropagation());
    const news = document.createElement("span");
    news.textContent = `News ${measure.count || 0}`;
    container.append(news, policy);
  }

  function measureDetails(container, measure) {
    const news = measure.count || 0;
    const count = data.counts[measure.code] || 0;
    const note = paragraph(`${news} matching News ${news === 1 ? "article" : "articles"} · `, "mb-3 text-sm text-slate-300");
    const label = `${count} Policy ${count === 1 ? "instance" : "instances"}`;
    note.append(count ? link(label, forCode(measure.code)) : label);
    container.append(note);
  }

  function renderLocation(place) {
    const measures = Array.isArray(place.measures) && place.measures.length
      ? place.measures
      : [{
          id: place.id,
          codes: [],
          status: "",
          year: "",
          sublocalSite: place.site || "",
          description: place.scope || "",
          docTitle: "",
          source: place.source || "",
        }];
    const count = place.count || measures.length;
    document.getElementById("loc-badge-count").textContent =
      `${count} Policy ${count === 1 ? "instance" : "instances"}`;
    const detail = document.getElementById("location-detail-content");
    const headerWrap = document.createElement("div");
    headerWrap.className = "mb-3 pb-2 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2";
    const heading = document.createElement("h4");
    heading.className = "text-sm font-semibold text-white";
    heading.textContent = place.name;
    headerWrap.append(heading, link(`Filter all ${count} in Policy Measures →`, forPlace(place.name)));

    const cardsWrap = document.createElement("div");
    cardsWrap.className = "space-y-2.5 max-h-96 overflow-y-auto pr-1";
    for (const m of measures) {
      const card = document.createElement("div");
      card.className = "rounded-lg border border-slate-800 bg-slate-950/80 p-2.5 text-xs space-y-1.5";
      const meta = document.createElement("div");
      meta.className = "flex flex-wrap items-center gap-1.5 text-[11px] text-amber-200 font-medium";
      meta.textContent = [m.id, m.year && m.year !== "Unknown" ? m.year : "", m.status ? m.status.toUpperCase() : "", (m.codes || []).join(", ")]
        .filter(Boolean)
        .join(" · ");
      card.append(meta);
      if (m.sublocalSite) {
        card.append(paragraph(`Site: ${m.sublocalSite}`, "text-[11px] text-slate-400"));
      }
      if (m.description) {
        card.append(paragraph(m.description, "text-slate-200 leading-relaxed"));
      }
      const linksRow = document.createElement("div");
      linksRow.className = "flex flex-wrap gap-3 pt-1";
      linksRow.append(link(`Inspect ${m.id}`, `${reviewPage}#${encodeURIComponent(m.id)}`));
      if (m.source) {
        linksRow.append(link("Original source ↗", m.source, true));
      }
      card.append(linksRow);
      cardsWrap.append(card);
    }

    detail.replaceChildren(headerWrap, cardsWrap);
  }

  function mountMap(project, selectLocation) {
    if (window.UNIFIED_CORPUS_MAP_ENABLED) return;
    const layer = document.getElementById("policy-measure-map-layer");
    if (!layer) return;
    layer.replaceChildren();
    for (const place of data.places || []) {
      if (place.lat == null || place.lon == null) continue;
      const showPlace = () => selectLocation({...place, articles: [], policyMeasure: place}, false);
      const {x, y} = project(place.lat, place.lon);
      const r = Math.min(11, 5.5 + Math.sqrt(place.count || 1) * 1.4);
      const pin = document.createElementNS("http://www.w3.org/2000/svg", "path");
      pin.setAttribute("d", `M ${x} ${y - r} l ${r} ${r} -${r} ${r} -${r} -${r} z`);
      pin.setAttribute("fill", "#FDB515");
      pin.setAttribute("fill-opacity", "0.9");
      pin.setAttribute("stroke", "#002676");
      pin.setAttribute("stroke-width", "1.6");
      pin.setAttribute("vector-effect", "non-scaling-stroke");
      pin.setAttribute("role", "button");
      pin.setAttribute("tabindex", "0");
      pin.setAttribute("aria-label", `Show ${place.count || 1} Policy measure(s) for ${place.name}`);
      pin.style.cursor = "pointer";
      const title = document.createElementNS("http://www.w3.org/2000/svg", "title");
      title.textContent = `${place.name} · ${place.count || 1} Policy measure instance(s)`;
      pin.append(title);
      pin.addEventListener("click", showPlace);
      pin.addEventListener("keydown", event => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        showPlace();
      });
      layer.append(pin);
    }
  }

  return {describeMeasures, measureCounts, measureDetails, mountMap, renderLocation};
})();
