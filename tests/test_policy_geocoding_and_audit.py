import json
import re
import unittest
from pathlib import Path

from news_importer.build_site import _resolve_geo
from scripts.build_policy_law_crosswalk import VALID_THEMES, resolve_allowed_jurisdictions
from scripts.build_policy_site_bundle import normalize_policy_location
from tests.test_site_navigation import SiteNavigationTests


ROOT = Path(__file__).resolve().parents[1]


class PolicyGeocodingAndAuditTests(unittest.TestCase):
    def test_resolve_geo_avoids_street_and_dc_collisions(self):
        mckinney = _resolve_geo("East Louisiana Street, McKinney, TX")
        self.assertIsNotNone(mckinney)
        self.assertEqual(mckinney["name"], "McKinney, TX")

        dc = _resolve_geo("Washington, DC")
        self.assertIsNotNone(dc)
        self.assertEqual(dc["name"], "Washington, DC")

        bellevue = _resolve_geo("Woodridge, Bellevue, Washington, United States")
        self.assertIsNotNone(bellevue)
        self.assertEqual(bellevue["name"], "Bellevue, WA")

    def test_all_berkeley_variants_unify_to_single_canonical_place(self):
        variants = [
            "Berkeley, California, United States",
            "Berkeley, CA",
            "Berkeley, California",
            "Berkeley and Alameda County, CA",
            "San Pablo Avenue corridor, Berkeley, CA",
        ]
        for raw in variants:
            with self.subTest(raw=raw):
                norm = normalize_policy_location(raw, "City of Berkeley, California")
                self.assertEqual(norm["canonical_location"], "Berkeley, CA")
                self.assertAlmostEqual(norm["lat"], 37.8715, places=2)
                self.assertAlmostEqual(norm["lon"], -122.2730, places=2)

    def test_policy_measure_review_completeness_and_zero_missing_coords(self):
        pmr = json.loads((ROOT / "docs/data/policy_measure_review.json").read_text(encoding="utf-8"))
        instances = pmr["instances"]
        self.assertGreaterEqual(len(instances), 280)

        by_id = {x["id"]: x for x in instances}
        # Verified primary-text overrides
        self.assertEqual(by_id["PC_TRIAL_50_10"]["canonicalLocation"], "Belgrade, MT")
        self.assertEqual(by_id["PC_TRIAL_50_04"]["canonicalLocation"], "Blacksburg, VA")
        self.assertEqual(by_id["PC_TRIAL_50_11"]["canonicalLocation"], "Milton, MA")
        self.assertEqual(by_id["PC_TRIAL_50_21"]["canonicalLocation"], "Newport Beach, CA")
        self.assertEqual(by_id["PC_TRIAL_50_23"]["canonicalLocation"], "Fairfax County, VA")
        self.assertEqual(by_id["PC_TRIAL_50_30"]["canonicalLocation"], "Hayward, CA")
        self.assertEqual(by_id["PC_CAND_20261201_96"]["canonicalLocation"], "Portland, OR")

        # Zero fragmented Berkeley labels or unverified placeholder strings
        berkeley_keys = {x["canonicalLocation"] for x in instances if "berk" in x["canonicalLocation"].lower()}
        self.assertEqual(berkeley_keys, {"Berkeley, CA"})

        for inst in instances:
            loc = inst["canonicalLocation"]
            self.assertTrue(loc, f"Blank canonicalLocation on {inst['id']}")
            self.assertNotIn("verify", loc.lower(), f"Unresolved placeholder on {inst['id']}: {loc}")
            if loc not in ("United States", "United States (Multi-City)"):
                self.assertIsNotNone(inst["lat"], f"Missing lat for {inst['id']} ({loc})")
                self.assertIsNotNone(inst["lon"], f"Missing lon for {inst['id']} ({loc})")

    def test_blind_dual_extraction_covers_all_317_candidates(self):
        blind = json.loads(
            (ROOT / "research/policy-verification-2026-12-08/antigravity_blind_extractions.json").read_text(
                encoding="utf-8"
            )
        )
        screening = json.loads((ROOT / "docs/data/policy_screening.json").read_text(encoding="utf-8"))
        cand_ids = {str(r["id"]) for r in screening if r["candidate"]}
        blind_ids = {str(d["document_id"]) for d in blind["documents"]}
        self.assertEqual(len(cand_ids), 317)
        self.assertEqual(blind_ids, cand_ids)

    def test_policy_bundle_and_overview_sync(self):
        bundle_txt = (ROOT / "docs/data/policy_site_bundle.js").read_text(encoding="utf-8")
        self.assertIn("window.POLICY_MEASURE_ROWS =", bundle_txt)
        self.assertIn("window.POLICY_AUDIT_SUMMARY =", bundle_txt)
        self.assertIn("window.POLICY_DASHBOARD_DATA =", bundle_txt)

        m_dash = re.search(r"window\.POLICY_DASHBOARD_DATA = (\{.*?\});\n", bundle_txt)
        self.assertIsNotNone(m_dash)
        dash = json.loads(m_dash.group(1))
        meta = dash["metadata"]
        self.assertEqual(meta["total_sources"], 260)
        self.assertEqual(meta["unique_locations"], 98)
        self.assertEqual(meta["nationwide_sources"], 18)
        self.assertEqual(
            meta["localized_sources"] + meta["nationwide_sources"] + meta["multi_city_sources"],
            meta["total_sources"],
        )

        index_html = (ROOT / "docs/index.html").read_text(encoding="utf-8")
        self.assertIn("data/policy_site_bundle.js", index_html)
        self.assertIn("setCorpusMode('all')", index_html)
        self.assertIn("setCorpusMode('news')", index_html)
        self.assertIn("setCorpusMode('policy')", index_html)
        self.assertIn('id="legend-shape-news"', index_html)
        self.assertIn('id="legend-shape-policy"', index_html)

        m = re.search(r'<script type="application/json" id="policy-overview-data">(.*?)</script>', index_html)
        self.assertIsNotNone(m)
        ov = json.loads(m.group(1))
        self.assertGreaterEqual(ov["total"], 250)
        self.assertGreaterEqual(len(ov["places"]), 95)

        nav_helper = SiteNavigationTests()
        nav_helper.assert_navigation(index_html, "index.html")
        review_html = (ROOT / "docs/policy_measure_review.html").read_text(encoding="utf-8")
        nav_helper.assert_navigation(review_html, "policy_database.html")

    def test_policy_law_crosswalk_geofencing_and_ui_sync(self):
        import csv

        cl = json.loads((ROOT / "docs/data/current_law_database.json").read_text(encoding="utf-8"))
        law_by_id = {r["id"]: r for r in cl["records"]}

        cw_json = json.loads((ROOT / "docs/data/policy_to_law_crosswalk.json").read_text(encoding="utf-8"))
        records = cw_json["records"]
        summary = cw_json["summary"]
        self.assertEqual(len(records), 260)
        self.assertEqual(
            summary["directly_tied"] + summary["potentially_associated"] + summary["unaddressed_gaps"],
            260,
        )

        with (ROOT / "docs/data/policy_to_law_crosswalk.csv").open(encoding="utf-8", newline="") as f:
            csv_rows = list(csv.DictReader(f))
        self.assertEqual(len(csv_rows), 260)

        bundle_txt = (ROOT / "docs/data/policy_site_bundle.js").read_text(encoding="utf-8")
        self.assertIn("window.POLICY_CROSSWALK =", bundle_txt)
        self.assertIn("window.POLICY_CROSSWALK_SUMMARY =", bundle_txt)

        m_rows = re.search(r"window\.POLICY_MEASURE_ROWS = (\[.*\]);\s*$", bundle_txt, re.M)
        self.assertIsNotNone(m_rows)
        measure_rows = json.loads(m_rows.group(1))
        active_by_id = {r["id"]: r for r in measure_rows if r["inActiveScope"]}
        self.assertEqual(len(active_by_id), 260)

        for r in records:
            mid = r["measure_id"]
            self.assertIn(mid, active_by_id)
            mrow = active_by_id[mid]
            self.assertEqual(mrow["crosswalkId"], r["policy_id"])
            allowed = resolve_allowed_jurisdictions(mrow["canonicalLocation"], mrow.get("multiCityLocations", ""))

            if r["legal_relationship"] in ("Directly Tied", "Potentially Associated"):
                self.assertIn(r["law_db_id"], law_by_id)
                self.assertIn(law_by_id[r["law_db_id"]]["jurisdiction"], allowed)
                self.assertNotEqual(law_by_id[r["law_db_id"]]["category_code"], "EXCL")
                self.assertEqual(r["legal_gap_theme"], "N/A (Covered by Statutory/Judicial Instrument)")
            else:
                self.assertIn(r["legal_gap_theme"], VALID_THEMES)
                self.assertEqual(r["governance_layer"], "Legal Void (Unregulated Phenomenon)")

            if r["context_law_db_id"]:
                self.assertIn(r["context_law_db_id"], law_by_id)
                self.assertIn(law_by_id[r["context_law_db_id"]]["jurisdiction"], allowed)
            for sid in r["secondary_law_db_ids"]:
                self.assertIn(sid, law_by_id)
                self.assertIn(law_by_id[sid]["jurisdiction"], allowed)

        nav_helper = SiteNavigationTests()
        cw_html = (ROOT / "docs/crosswalk.html").read_text(encoding="utf-8")
        pol_cw_html = (ROOT / "docs/policy_crosswalk.html").read_text(encoding="utf-8")
        nav_helper.assert_navigation(cw_html, "crosswalk.html")
        nav_helper.assert_navigation(pol_cw_html, "crosswalk.html")
        self.assertIn("crosswalk_app.js", cw_html)
        self.assertIn("crosswalk_app.js", pol_cw_html)

        review_html = (ROOT / "docs/policy_measure_review.html").read_text(encoding="utf-8")
        self.assertIn("Law Crosswalk", review_html)
        self.assertIn("policy_crosswalk.html", review_html)
