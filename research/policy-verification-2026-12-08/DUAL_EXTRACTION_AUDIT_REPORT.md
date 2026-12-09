# Policy Measure Dual-Extraction Audit (Codex vs. Antigravity) & Geocoding Standardization

**Date:** 2026-12-08  
**Corpus Audited:** All **317** routing-app-relevant Policy Commons candidate documents (`policy_screening.json` `candidate == true`).

## 1. Executive Summary

To validate Codex's prior exploratory measure extraction (`205` candidate instances across `174` primary documents from a `249`-document reviewed subset), **16 parallel Antigravity extractor agents** independently evaluated **all 317 candidate documents** from blind primary-evidence dossiers (completely stripped of Codex's measure outputs, codes, statuses, and locations).

| Metric | Count / Rate | Notes |
| --- | --- | --- |
| Total candidate Policy documents audited | **317** | `249` previously reviewed by Codex + **`68` initial `INCLUDE` candidates never previously extracted by Codex** |
| Matched documents where both extracted measures | **188** | Out of `249` Codex-reviewed documents |
| **Parent Category (`A–F`) overlap on matched docs** | **95.2% (`178 / 187`)** | High mechanism-family convergence between independent extractors |
| **Subcategory (`A1–F7`) overlap on matched docs** | **92.0% (`172 / 187`)** | High granular codebook convergence |
| Codex baseline instances Dual-Verified (`verified_match`) | **175** | Both extractors independently identified the measure & aligned on mechanism |
| Codex baseline instances refined (`code_or_grain_refined`) | **8** | Valid measures where secondary codes or multi-measure splitting were enriched |
| Codex false positives flagged (`flagged_exclusion_review`) | **22** | Off-scope transit/hospital/indoor apps, Brazil cases, web links, or unendorsed citizen comments |
| **Newly extracted measures (`antigravity_newly_extracted`)** | **77** | Extracted from the **68 previously unextracted `INCLUDE` documents** + 6 missed `INCLUDE` docs (18 Santa Rosa flyers consolidated to 1) |
| **Active in-scope Policy measure instances** | **260** | Spanning **220** source documents across **98** standardized U.S. jurisdictions + `18` national + `2` multi-city |

## 2. Key Corrections Produced by the Blind Audit & Geocoding Pass

1. **Eliminated 159 Fragmented Location Strings & Fixed News Substring Geocoder Bugs**:
   - Standardized all multi-variant city labels (e.g., all **5 Berkeley spellings**—`'Berkeley, California, United States'`, `'Berkeley, CA'`, `'Berkeley, California'`, `'Berkeley and Alameda County, CA'`, and `'San Pablo Avenue corridor, Berkeley, CA'`—now unify cleanly under **`Berkeley, CA`**, preserving corridor/neighborhood detail in `sublocalSite` and cross-jurisdiction links in `multiCityLocations`).
   - Caught and corrected Codex's state hallucination on `PC_TRIAL_50_10` (`PC 26076581`): Codex recorded **`Belgrade, ME`** (Maine) for a **State of Montana** (`commerce.mt.gov`) destination plan covering **`Belgrade, MT`**.
   - Verified and resolved all **9 placeholder/blank jurisdictions** from primary texts (`'University-town test site'` → `Blacksburg, VA`; `'Study area; verify jurisdiction'` → `Milton, MA`; `'Jurisdiction to verify from cover'` → `Newport Beach, CA`; `'County jurisdiction to verify'` → `Fairfax County, VA`; `'Plan area; jurisdiction to verify'` → `Hayward, CA`; `'United States; individual routes to verify'` → `Vermont`; blank `PC 10442489` → `Portland, OR`; `'I-684/I-84 corridor'` → `New York`).
   - Fixed substring collision bugs in `news_importer/build_site.py:_resolve_geo` (which previously mis-mapped `'East Louisiana Street, McKinney, TX'` to `'Louisiana (State)'` and `'Washington, DC'` to `'Washington (State)'`) and expanded `COORDINATES_MAP` with 80+ municipal and county coordinates.
2. **Caught 23 Off-Scope / Non-Measure False Positives in Codex's Baseline**:
   - Hospital indoor wayfinding app privacy notice (`PC 18485525`), bus user guide hyperlink (`PC 52961574`), generic public transit trip planners & academic assistive pedestrian/indoor R&D prototypes (`PC 11696599`, `PC 11687734`, `PC 11706480`, `PC 11714032`, `PC 11683978`, `PC 11698337`, `PC 59361408`, `PC 37251881`, `PC 53719659`), non-U.S. Rio de Janeiro Waze primer (`PC 11722769`), commercial garage advertising RFP (`PC 3476004`), and unendorsed individual public survey/zoning comments (`PC 25347889`, `PC 10442489`, `PC 10149951`, `PC 10651523`, `PC 4730003`, `PC 56159037`, `PC 53312441`).
3. **Recovered 77 Concrete Measures from the 68 Unextracted `INCLUDE` Candidates & Missed Docs**:
   - Including **Berkeley, CA** (`PC 16886881` TIC San Pablo motion, `PC 20959101` Upper Marin Ave safety referral), **Hayward, CA** (`PC 10555157` Program C-17), **Boston, MA** (`PC 24057081` Centre St road diet), **Somerville, MA** (`PC 45147533` GLX bridge closure app coordination), **Los Angeles County, CA** (`PC 30491691` Waze pilot), **Tampa, FL** (`PC 13242392` Vision Zero Action 2c), **Pittsburgh, PA** (`PC 32885472`), **Washington, DC** (`PC 24032678` DDOT Connecticut Ave NW), **Citrus Heights, CA** (`PC 10024725` StreetLight diversion study), **Troy, MI** (HAAS Alert), **Illinois** (Move Over Waze integration), **Western New York** (connected work zones), and **U.S. DOE** (eco-routing partnership).
