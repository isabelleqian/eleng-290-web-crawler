"""Build/sync the news corpus and shared browser JS bundles from docs/data/ inputs.

Inputs (canonical, human-auditable):
  - docs/data/news_base_crawl.json         (1,605 base crawl records)
  - docs/data/news_curation_overrides.json (human audit/curation diffs keyed by source_id)
  - docs/data/measure_tags.json            (slimmed {article_id, measures})
  - docs/data/news_to_law_crosswalk.csv    (291 legal crosswalk rows)

Generated Outputs:
  - docs/data/news_corpus_archive_all.{json,csv} (1,605 records)
  - docs/data/news_corpus_filtered.{json,csv}    (291 active records)
  - docs/data/news_to_law_crosswalk.csv          (291 synced rows, UTF-8 without BOM)
  - docs/data/news_site_bundle.js                (NEWS_ACTIVE_ROWS, NEWS_DASHBOARD_DATA, NEWS_CROSSWALK)
  - docs/data/news_archive_bundle.js             (NEWS_BACKGROUND_ROWS)

Run via:
  python -m news_importer.build_site
"""

from __future__ import annotations

from collections import Counter, defaultdict
import csv
import json
import re
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from news_importer.generate_infographics import (
    COORDINATES_MAP,
    format_location,
    load_measure_panel,
    load_outside_codebook,
)

DOCS = ROOT / "docs"
DOCS_DATA = DOCS / "data"


def _score_tier(score: int) -> str:
    if score >= 98:
        return "98-99"
    if score >= 96:
        return "96-97"
    if score >= 94:
        return "94-95"
    if score >= 92:
        return "92-93"
    if score >= 90:
        return "90-91"
    if score >= 87:
        return "87-89"
    if score >= 85:
        return "85-86"
    return "excluded"


def _load_existing_bundle_or_html(bundle_path: Path, html_path: Path, pattern: str):
    if bundle_path.is_file():
        txt = bundle_path.read_text(encoding="utf-8")
        m = re.search(pattern, txt, re.DOTALL)
        if m:
            return json.loads(m.group(1))
    txt = html_path.read_text(encoding="utf-8")
    m = re.search(pattern, txt, re.DOTALL)
    if not m:
        raise RuntimeError(f"Could not extract payload matching {pattern} from {html_path}")
    return json.loads(m.group(1))


_COORD_LOWER = {k.casefold(): v for k, v in COORDINATES_MAP.items()}
_COORD_BY_LEN = sorted(COORDINATES_MAP.items(), key=lambda kv: (-len(kv[0]), kv[0]))


def _resolve_geo(raw_loc: str) -> dict | None:
    """Match a location string against COORDINATES_MAP cleanly without street/state collisions."""
    cleaned = re.sub(r"\s+", " ", str(raw_loc or "")).strip()
    if not cleaned:
        return None
    # Strip trailing country suffix and semicolon explanatory clauses
    head = cleaned.split(";")[0].strip()
    head = re.sub(r",\s*(?:United States|U\.S\.A\.|USA|U\.S\.)$", "", head, flags=re.I).strip()

    for candidate in (cleaned, head, format_location(cleaned), format_location(head)):
        if not candidate:
            continue
        if candidate in COORDINATES_MAP:
            return COORDINATES_MAP[candidate]
        if candidate.casefold() in _COORD_LOWER:
            return _COORD_LOWER[candidate.casefold()]

    # If multi-part 'Street / Neighborhood, City, State', resolve trailing 'City, State' first
    parts = [p.strip() for p in head.split(",") if p.strip()]
    if len(parts) >= 2:
        tail_two = format_location(f"{parts[-2]}, {parts[-1]}")
        if tail_two in COORDINATES_MAP:
            return COORDINATES_MAP[tail_two]
        if tail_two.casefold() in _COORD_LOWER:
            return _COORD_LOWER[tail_two.casefold()]
        tail_one = format_location(parts[-1])
        if tail_one in COORDINATES_MAP:
            return COORDINATES_MAP[tail_one]
        if tail_one.casefold() in _COORD_LOWER:
            return _COORD_LOWER[tail_one.casefold()]

    # Word-boundary fallback preferring longest location keys (never matching 'Louisiana' inside 'Louisiana Street, ... TX')
    loc_fmt = format_location(head)
    ll = loc_fmt.casefold()
    for k, v in _COORD_BY_LEN:
        kl = k.casefold()
        if len(kl) < 4:
            continue
        if re.search(r"(?<![a-z0-9])" + re.escape(kl) + r"(?!\s+(?:st|street|ave|avenue|rd|road|blvd|dr|drive)\b)(?![a-z0-9])", ll):
            return v
    return None


def _make_dashboard_article(item: dict) -> dict:
    pub_date = str(item.get("publication_date") or "")
    m = re.search(r"\b(19\d{2}|20\d{2})\b", pub_date)
    year = m.group(1) if m else "Unknown"
    sid = str(item.get("source_id") or "")
    raw_loc = str(item.get("target_location") or item.get("actual_jurisdiction") or "United States").strip()
    return {
        "title": item.get("title", ""),
        "year": year,
        "gov": item.get("governing_level", "Other") or "Other",
        "category": item.get("category", "Experimented Measures") or "Experimented Measures",
        "authority": item.get("authority_names", "") or "",
        "summary": str(item.get("factual_summary") or "")[:220],
        "location": format_location(raw_loc),
        "location_type": item.get("target_location_type", "") or "",
        "multi_city_locations": item.get("multi_city_locations", "") or "",
        "url": item.get("url", "") or "",
        "origin": item.get("origin") or ("nexis" if sid.startswith("nexis_") else "archive"),
        "source_id": sid,
        "archive_dir": item.get("archive_dir", "") or "",
        "is_relevant": 1,
    }


def _aggregate_location_buckets(pairs: list[tuple[dict, dict]]) -> list[dict]:
    """Group (geo, article_obj) pairs into dashboard location bubbles."""
    buckets: dict[str, dict] = {}
    for geo, art in pairs:
        name = str(geo["name"])
        if name not in buckets:
            buckets[name] = {
                "name": name,
                "lat": geo["lat"],
                "lon": geo["lon"],
                "total_count": 0,
                "years": defaultdict(int),
                "gov_levels": defaultdict(int),
                "categories": defaultdict(int),
                "articles": [],
            }
        b = buckets[name]
        b["total_count"] += 1
        b["years"][art["year"]] += 1
        b["gov_levels"][art["gov"]] += 1
        b["categories"][art["category"]] += 1
        b["articles"].append(art)

    out = []
    for b in buckets.values():
        b["years"] = dict(b["years"])
        b["gov_levels"] = dict(b["gov_levels"])
        b["categories"] = dict(b["categories"])
        out.append(b)
    out.sort(key=lambda x: (-x["total_count"], x["name"]))
    return out


def _build_map_payloads(active_sorted: list[dict]) -> dict:
    """Recompute primary locations, National & Platform-Wide, and Multi-City Coverage payloads."""
    year_counts: Counter[str] = Counter()
    gov_counts: Counter[str] = Counter()
    loc_type_counts: Counter[str] = Counter()
    category_counts: Counter[str] = Counter()

    primary_pairs: list[tuple[dict, dict]] = []
    nationwide_articles: list[dict] = []
    nw_years: Counter[str] = Counter()
    nw_gov: Counter[str] = Counter()
    nw_cats: Counter[str] = Counter()

    multi_articles: list[dict] = []
    mc_years: Counter[str] = Counter()
    mc_gov: Counter[str] = Counter()
    mc_cats: Counter[str] = Counter()
    mc_pairs: list[tuple[dict, dict]] = []

    for item in active_sorted:
        art = _make_dashboard_article(item)
        yr, gov, cat, lt = art["year"], art["gov"], art["category"], art["location_type"]
        year_counts[yr] += 1
        gov_counts[gov] += 1
        if lt:
            loc_type_counts[lt] += 1
        category_counts[cat] += 1

        raw_loc = str(item.get("target_location") or item.get("actual_jurisdiction") or "").strip()
        multi_raw = str(item.get("multi_city_locations") or "").strip()
        is_multi = "multi-city" in raw_loc.lower() or bool(multi_raw)

        if is_multi:
            multi_articles.append(art)
            mc_years[yr] += 1
            mc_gov[gov] += 1
            mc_cats[cat] += 1
            seen_names: set[str] = set()
            for part in re.split(r"\s*;\s*", multi_raw):
                part = part.strip()
                if not part:
                    continue
                geo = _resolve_geo(part)
                if geo and geo["name"] not in seen_names:
                    seen_names.add(str(geo["name"]))
                    mc_pairs.append((geo, art))
            continue

        is_nationwide = (
            raw_loc.lower() in ("united states", "us", "usa", "global", "")
            or lt.lower() in ("country", "federal")
        )
        geo = None if is_nationwide else _resolve_geo(raw_loc)
        if geo:
            primary_pairs.append((geo, art))
        else:
            nationwide_articles.append(art)
            nw_years[yr] += 1
            nw_gov[gov] += 1
            nw_cats[cat] += 1

    locations = _aggregate_location_buckets(primary_pairs)
    mc_locations = _aggregate_location_buckets(mc_pairs)
    all_years = sorted(y for y in year_counts if y != "Unknown")

    return {
        "all_years": all_years,
        "locations": locations,
        "nationwide": {
            "total_count": len(nationwide_articles),
            "years": dict(nw_years),
            "gov_levels": dict(nw_gov),
            "categories": dict(nw_cats),
            "articles": nationwide_articles,
        },
        "multi_city": {
            "total_count": len(multi_articles),
            "years": dict(mc_years),
            "gov_levels": dict(mc_gov),
            "categories": dict(mc_cats),
            "articles": multi_articles,
            "locations": mc_locations,
        },
        "metadata_updates": {
            "total_sources": len(active_sorted),
            "localized_sources": len(primary_pairs),
            "nationwide_sources": len(nationwide_articles),
            "multi_city_sources": len(multi_articles),
            "unique_locations": len(locations),
            "year_range": f"{all_years[0]} - {all_years[-1]}" if all_years else "",
            "year_counts": dict(year_counts),
            "gov_counts": dict(gov_counts),
            "loc_type_counts": dict(loc_type_counts),
            "category_counts": dict(category_counts),
        },
    }


def main() -> None:
    base_path = DOCS_DATA / "news_base_crawl.json"
    overrides_path = DOCS_DATA / "news_curation_overrides.json"
    archive_json_path = DOCS_DATA / "news_corpus_archive_all.json"
    archive_csv_path = DOCS_DATA / "news_corpus_archive_all.csv"
    filtered_json_path = DOCS_DATA / "news_corpus_filtered.json"
    filtered_csv_path = DOCS_DATA / "news_corpus_filtered.csv"
    measure_tags_path = DOCS_DATA / "measure_tags.json"
    crosswalk_csv_path = DOCS_DATA / "news_to_law_crosswalk.csv"
    site_bundle_path = DOCS_DATA / "news_site_bundle.js"
    archive_bundle_path = DOCS_DATA / "news_archive_bundle.js"

    # 1. Materialize canonical 1,605 archive = news_base_crawl + news_curation_overrides
    base_records = json.loads(base_path.read_text(encoding="utf-8"))
    overrides = json.loads(overrides_path.read_text(encoding="utf-8"))

    archive: list[dict] = []
    for rec in base_records:
        merged = dict(rec)
        sid = merged["source_id"]
        if sid in overrides:
            merged.update(overrides[sid])
        rel_flag = int(merged.get("is_project_relevant", merged.get("is_relevant", 0)) or 0)
        merged["is_project_relevant"] = rel_flag
        merged["is_relevant"] = rel_flag
        archive.append(merged)

    active = [item for item in archive if item["is_relevant"] == 1]
    assert len(archive) == 1605, f"Expected 1605 archive records, got {len(archive)}"
    assert len(active) > 0, "Expected at least 1 active record"
    active_by_id = {x["source_id"]: x for x in active}

    # 2. Load & sync news_to_law_crosswalk.csv (291 rows, UTF-8 without BOM)
    with crosswalk_csv_path.open("r", encoding="utf-8-sig", newline="") as f:
        cw_reader = csv.DictReader(f)
        cw_fields = list(cw_reader.fieldnames or [])
        cw_rows = list(cw_reader)

    cw_by_id = {r["source_id"]: r for r in cw_rows}
    assert set(active_by_id) == set(cw_by_id), "Active 291 source_ids do not match crosswalk.csv!"

    for r in cw_rows:
        src = active_by_id[r["source_id"]]
        r["headline"] = src.get("title", r.get("headline", ""))
        r["article_title"] = src.get("title", r.get("article_title", ""))
        r["date"] = src.get("publication_date", r.get("date", ""))
        pub_year = str(src.get("publication_date") or "")[:4]
        if pub_year.isdigit():
            r["publication_year"] = pub_year
        r["url"] = src.get("url", r.get("url", ""))
        r["news_jurisdiction"] = src.get("target_location") or src.get("actual_jurisdiction") or r.get("news_jurisdiction", "")
        if not (r.get("factual_summary") or "").strip() or "Crawl4AI Error" in (r.get("factual_summary") or ""):
            r["factual_summary"] = src.get("factual_summary", "")

    with crosswalk_csv_path.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=cw_fields)
        writer.writeheader()
        writer.writerows(cw_rows)

    # 3. Write archive_all.{json,csv} and filtered.{json,csv}
    archive_json_path.write_text(json.dumps(archive, indent=2, ensure_ascii=False), encoding="utf-8")

    old_filtered = json.loads(filtered_json_path.read_text(encoding="utf-8"))
    old_filt_by_id = {x["source_id"]: x for x in old_filtered}
    active_sorted = sorted(
        active,
        key=lambda item: (str(item.get("publication_date") or ""), str(item.get("source_id") or "")),
        reverse=True,
    )
    new_filtered = []
    for item in active_sorted:
        rec = dict(old_filt_by_id.get(item["source_id"], {}))
        for k, v in item.items():
            if k != "is_relevant" or k in rec:
                rec[k] = v
        new_filtered.append(rec)
    filtered_json_path.write_text(json.dumps(new_filtered, indent=2, ensure_ascii=False), encoding="utf-8")

    for csv_path, records in [(archive_csv_path, archive), (filtered_csv_path, new_filtered)]:
        with csv_path.open("r", encoding="utf-8-sig", newline="") as f:
            headers = list(csv.DictReader(f).fieldnames or [])
        with csv_path.open("w", encoding="utf-8", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=headers)
            writer.writeheader()
            for rec in records:
                row = {}
                for col in headers:
                    val = rec.get(col, "")
                    if isinstance(val, (list, dict)):
                        val = json.dumps(val, ensure_ascii=False)
                    row[col] = val
                writer.writerow(row)

    # 4. Join slimmed measure_tags.json + active metadata for index.html DATA
    allowed_ids = set(active_by_id)
    new_measures = load_measure_panel(measure_tags_path, allowed_ids=allowed_ids, article_lookup=active_by_id)
    new_outside = load_outside_codebook(measure_tags_path, allowed_ids=allowed_ids, article_lookup=active_by_id)

    dashboard_data = _load_existing_bundle_or_html(
        site_bundle_path,
        DOCS / "index.html",
        r"(?:window\.NEWS_DASHBOARD_DATA|let DATA)\s*=\s*(\{.*?\});",
    )
    dashboard_data["measures"] = new_measures
    dashboard_data["outside"] = new_outside
    map_payloads = _build_map_payloads(active_sorted)
    dashboard_data["all_years"] = map_payloads["all_years"]
    dashboard_data["locations"] = map_payloads["locations"]
    dashboard_data["nationwide"] = map_payloads["nationwide"]
    dashboard_data["multi_city"] = map_payloads["multi_city"]
    dashboard_data.setdefault("metadata", {}).update(map_payloads["metadata_updates"])
    old_db_by_id = {
        (r.get("source_id") or r.get("id")): r
        for r in (dashboard_data.get("database") or [])
        if (r.get("source_id") or r.get("id"))
    }
    new_db_rows = []
    for item in active_sorted:
        sid = item["source_id"]
        db_row = dict(old_db_by_id.get(sid, {}))
        score = int(item.get("relevance_score") or db_row.get("relevance_score") or 85)
        loc = format_location(item.get("target_location") or item.get("actual_jurisdiction") or db_row.get("location", ""))
        cw = cw_by_id.get(sid, {})
        db_row["id"] = sid
        db_row["source_id"] = sid
        db_row["title"] = item.get("title", db_row.get("title", ""))
        db_row["publisher"] = item.get("publisher", db_row.get("publisher", ""))
        db_row["publication_date"] = item.get("publication_date", db_row.get("publication_date", ""))
        db_row["location"] = loc
        db_row["url"] = item.get("url", db_row.get("url", ""))
        db_row["governing_level"] = item.get("governing_level", db_row.get("governing_level", ""))
        db_row["category"] = item.get("category", db_row.get("category", ""))
        db_row["topic_category"] = item.get("topic_category", db_row.get("topic_category", "Unclassified"))
        db_row["factual_summary"] = item.get("factual_summary", db_row.get("factual_summary", ""))
        db_row["summary"] = item.get("factual_summary", db_row.get("summary", ""))
        db_row["multi_city_locations"] = item.get("multi_city_locations", "")
        db_row["relevance_score"] = score
        db_row["score_tier"] = _score_tier(score)
        db_row["crosswalk_id"] = cw.get("instrument_id", db_row.get("crosswalk_id", ""))
        db_row["crosswalk_name"] = cw.get("instrument_name", db_row.get("crosswalk_name", ""))
        new_db_rows.append(db_row)
    dashboard_data["database"] = new_db_rows

    # 5. Build shared UI rows (291 active + 1,314 background)
    existing_archive_rows = _load_existing_bundle_or_html(
        archive_bundle_path,
        DOCS / "news_database_archive.html",
        r"(?:window\.NEWS_BACKGROUND_ROWS|const ROWS)\s*=\s*(\[.*?\]);",
    )
    # If loaded from archive HTML (all 1,605), split; if loaded from archive bundle (1,314), also load active rows
    if len(existing_archive_rows) == 1605:
        row_template_by_id = {r["id"]: r for r in existing_archive_rows}
    else:
        existing_active_rows = _load_existing_bundle_or_html(
            site_bundle_path,
            DOCS / "news_database.html",
            r"(?:window\.NEWS_ACTIVE_ROWS|const ROWS)\s*=\s*(\[.*?\]);",
        )
        row_template_by_id = {r["id"]: r for r in existing_active_rows + existing_archive_rows}

    active_rows: list[dict] = []
    background_rows: list[dict] = []
    # Keep active_rows and background_rows strictly publication_date descending
    for item in active_sorted:
        sid = item["source_id"]
        row = dict(row_template_by_id.get(sid, {}))
        row["id"] = sid
        row["title"] = item.get("title", row.get("title", ""))
        row["publisher"] = item.get("publisher", row.get("publisher", ""))
        row["date"] = item.get("publication_date", row.get("date", ""))
        row["location"] = item.get("target_location") or item.get("actual_jurisdiction") or row.get("location", "")
        row["multi_city_locations"] = item.get("multi_city_locations", "")
        row["url"] = item.get("url", row.get("url", ""))
        row["governing_level"] = item.get("governing_level", row.get("governing_level", ""))
        row["summary"] = item.get("factual_summary", row.get("summary", ""))
        row["topic_category"] = item.get("topic_category", row.get("topic_category", "Unclassified"))
        row["is_relevant"] = 1
        row["tier"] = item.get("relevance_tier", row.get("tier", ""))
        row["exclusion_reason"] = item.get("exclusion_reason", row.get("exclusion_reason", ""))
        row["relevance_score"] = item.get("relevance_score", row.get("relevance_score", 85))
        row["score_tier"] = _score_tier(int(row["relevance_score"] or 85))
        if sid in cw_by_id:
            row["crosswalk_id"] = cw_by_id[sid].get("instrument_id", row.get("crosswalk_id", ""))
            row["crosswalk_name"] = cw_by_id[sid].get("instrument_name", row.get("crosswalk_name", ""))
        active_rows.append(row)

    bg_sorted = sorted(
        [item for item in archive if item["is_relevant"] != 1],
        key=lambda item: str(item.get("publication_date") or ""),
        reverse=True,
    )
    for item in bg_sorted:
        sid = item["source_id"]
        row = dict(row_template_by_id.get(sid, {}))
        row["id"] = sid
        row["title"] = item.get("title", row.get("title", ""))
        row["publisher"] = item.get("publisher", row.get("publisher", ""))
        row["date"] = item.get("publication_date", row.get("date", ""))
        row["location"] = item.get("target_location") or item.get("actual_jurisdiction") or row.get("location", "")
        row["multi_city_locations"] = item.get("multi_city_locations", "")
        row["url"] = item.get("url", row.get("url", ""))
        row["governing_level"] = item.get("governing_level", row.get("governing_level", ""))
        row["summary"] = item.get("factual_summary", row.get("summary", ""))
        row["topic_category"] = item.get("topic_category", row.get("topic_category", "Unclassified"))
        row["is_relevant"] = 0
        row["tier"] = item.get("relevance_tier", row.get("tier", ""))
        row["exclusion_reason"] = item.get("exclusion_reason", row.get("exclusion_reason", ""))
        row["relevance_score"] = item.get("relevance_score", row.get("relevance_score", 15))
        row["score_tier"] = "excluded"
        background_rows.append(row)

    assert len(active_rows) + len(background_rows) == 1605

    # 6. Emit the two browser JS bundles
    site_bundle_js = (
        "// Auto-generated by `python -m news_importer.build_site` — do not edit by hand.\n"
        f"window.NEWS_ACTIVE_ROWS = {json.dumps(active_rows, ensure_ascii=False)};\n"
        f"window.NEWS_DASHBOARD_DATA = {json.dumps(dashboard_data, ensure_ascii=False)};\n"
        f"window.NEWS_CROSSWALK = {json.dumps(cw_rows, ensure_ascii=False)};\n"
    )
    archive_bundle_js = (
        "// Auto-generated by `python -m news_importer.build_site` — do not edit by hand.\n"
        f"window.NEWS_BACKGROUND_ROWS = {json.dumps(background_rows, ensure_ascii=False)};\n"
    )
    site_bundle_path.write_text(site_bundle_js, encoding="utf-8")
    archive_bundle_path.write_text(archive_bundle_js, encoding="utf-8")

    # 7. Sync local data/news.sqlite if present
    sqlite_path = ROOT / "data" / "news.sqlite"
    sqlite_updated = 0
    if sqlite_path.is_file():
        conn = sqlite3.connect(sqlite_path)
        try:
            existing_cols = {r[1] for r in conn.execute("PRAGMA table_info(crawled_documents)").fetchall()}
            if "multi_city_locations" not in existing_cols:
                conn.execute("ALTER TABLE crawled_documents ADD COLUMN multi_city_locations TEXT")
            with conn:
                for item in archive:
                    sid = item["source_id"]
                    cw = cw_by_id.get(sid, {})
                    loc = item.get("target_location") or item.get("actual_jurisdiction") or ""
                    measures_val = item.get("measures", "")
                    if isinstance(measures_val, list):
                        measures_val = ", ".join(str(m) for m in measures_val)
                    cur = conn.execute(
                        """
                        UPDATE crawled_documents
                           SET title = ?,
                               publisher = ?,
                               publication_date = ?,
                               location = ?,
                               url = ?,
                               measure_codes = ?,
                               governing_level = ?,
                               category = ?,
                               target_location_type = ?,
                               factual_summary = ?,
                               is_project_relevant = ?,
                               relevance_tier = ?,
                               exclusion_reason = ?,
                               relevance_score = ?,
                               relevance_rationale = ?,
                               topic_category = ?,
                               crosswalk_instrument_id = ?,
                               crosswalk_instrument_name = ?,
                               multi_city_locations = ?
                         WHERE id = ?
                        """,
                        (
                            item.get("title", ""),
                            item.get("publisher", ""),
                            item.get("publication_date", ""),
                            loc,
                            item.get("url", ""),
                            measures_val,
                            item.get("governing_level", ""),
                            item.get("category", ""),
                            item.get("target_location_type", ""),
                            item.get("factual_summary", ""),
                            int(item["is_relevant"]),
                            item.get("relevance_tier", ""),
                            item.get("exclusion_reason", ""),
                            int(item.get("relevance_score") or 15),
                            item.get("relevance_rationale", ""),
                            item.get("topic_category", "Unclassified"),
                            cw.get("instrument_id", "") if item["is_relevant"] == 1 else "",
                            cw.get("instrument_name", "") if item["is_relevant"] == 1 else "",
                            item.get("multi_city_locations", ""),
                            sid,
                        ),
                    )
                    sqlite_updated += cur.rowcount
        finally:
            conn.close()

    print(
        f"Built site bundles + data exports: {len(active_rows)} active, {len(background_rows)} background, "
        f"{new_measures['labeled_count']} matched measures, {new_outside['unlabeled_count']} outside codebook"
        + (f", {sqlite_updated} SQLite rows synced." if sqlite_updated else ".")
    )


if __name__ == "__main__":
    main()
