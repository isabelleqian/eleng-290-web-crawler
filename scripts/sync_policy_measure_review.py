"""Sync Policy Commons candidates to the dedicated review page and JSON."""

import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
DATA_TAG = '<script type="application/json" id="policy-measure-data">'


def sync_policy_measure_review(site):
    data = site / "data"
    review_path = data / "policy_measure_review.json"
    review = json.loads(review_path.read_text(encoding="utf-8"))
    documents = {
        row["id"]: row
        for row in json.loads((data / "policy_screening.json").read_text(encoding="utf-8"))
    }
    candidates = json.loads(
        (ROOT / "scripts/policy_preview/policy_measure_candidates.json").read_text(encoding="utf-8")
    )
    candidate_ids = {row["measure_instance_id"] for row in candidates}
    if len(candidate_ids) != len(candidates):
        raise ValueError("Duplicate policy measure candidate ID")
    instances = [row for row in review["instances"] if row["id"] not in candidate_ids]
    known_codes = {row["code"] for row in review["codes"]}
    for row in candidates:
        document = documents[row["document_id"]]
        if not set(row["codes"]) <= known_codes:
            raise ValueError(f"Unknown Codebook code for {row['measure_instance_id']}")
        trial = {
            "id": row["measure_instance_id"],
            "description": row["description"],
            "status": row["status"],
            "location": row["location"] or "",
            "actors": row["actors"],
            "time": row["time"],
            "codes": row["codes"],
            "questions": [row["missing_information"]],
            "evidence": [{"locator": row["evidence"]["locator"]}] + [
                {
                    "locator": (
                        f"PC {source['document_id']} · {source['locator']}"
                        if source.get("document_id") else source["locator"]
                    ),
                    "source_url": source["source_url"],
                }
                for source in row["evidence"].get("related", [])
            ],
        }
        instances.append({
            "id": trial["id"],
            "reviewStatus": "pending",
            "codes": sorted(trial["codes"]),
            "sources": [{
                "id": document["id"],
                "title": document["title"],
                "publisher": document["publisher"],
                "candidate": document["candidate"],
                "pdf": document["pdf"],
                "original": row["evidence"]["source_url"],
                "trial": trial,
            }],
        })
    review["instances"] = instances
    page = site / "policy_measure_review.html"
    before, after = page.read_text(encoding="utf-8").split(DATA_TAG, 1)
    _, tail = after.split("</script>", 1)
    payload = json.dumps(review, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    review_path.write_text(json.dumps(review, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    page.write_text(before + DATA_TAG + payload + "</script>" + tail, encoding="utf-8")


if __name__ == "__main__":
    sync_policy_measure_review(ROOT / "docs")
