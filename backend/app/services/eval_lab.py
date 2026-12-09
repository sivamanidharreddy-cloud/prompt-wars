import json
from pathlib import Path
from typing import Dict, List

from sqlalchemy.orm import Session

from ..config import SEED_ASSETS_DIR
from ..models import EvalRun, ItemReport
from .images import compute_image_signature
from .matching import score_pair


def _build_benchmark_cases() -> List[Dict]:
    """Curated labelled dataset of true matches and hard negative pairs for genuine evaluation."""
    return [
        {
            "case_id": "BM-01",
            "title": "Smartphone Exact Same Zone (Positive)",
            "expected_match": True,
            "lost": dict(
                item_name="iPhone 15 Pro Midnight",
                category="Electronics",
                description="Dark titanium smartphone in clear MagSafe bumper case with cyan lockscreen.",
                distinguishing_features="Hairline scratch near USB-C port, clear case",
                event_date="2026-12-08",
                event_time="14:30",
                location_name="Central Library - 2nd Floor",
                latitude=37.7749,
                longitude=-122.4194,
                image_file="demo_lost_smartphone.png",
            ),
            "found": dict(
                item_name="Dark Titanium Smartphone Clear Case",
                category="Electronics",
                description="Found midnight titanium iPhone inside transparent case on study desk.",
                distinguishing_features="Minor scuff near bottom port, cyan orb lockscreen",
                event_date="2026-12-08",
                event_time="15:45",
                location_name="Central Library - East Wing",
                latitude=37.7751,
                longitude=-122.4191,
                image_file="demo_found_smartphone.png",
            ),
        },
        {
            "case_id": "BM-02",
            "title": "Commuter Backpack Union Match (Positive)",
            "expected_match": True,
            "lost": dict(
                item_name="Navy Tech Commuter Backpack",
                category="Bags & Luggage",
                description="Dark navy commuter backpack with silver front zipper and orange luggage tag.",
                distinguishing_features="Orange rubberized tag on strap, silver pocket zipper",
                event_date="2026-12-07",
                event_time="18:10",
                location_name="Student Union Cafeteria",
                latitude=37.7762,
                longitude=-122.4178,
                image_file="demo_lost_backpack.png",
            ),
            "found": dict(
                item_name="Dark Blue Daypack with Orange Tag",
                category="Bags & Luggage",
                description="Navy laptop backpack found in Student Union with silver zipper and orange tag.",
                distinguishing_features="Orange tag on upper right side, padded sleeve",
                event_date="2026-12-07",
                event_time="19:00",
                location_name="Student Union Atrium",
                latitude=37.7760,
                longitude=-122.4175,
                image_file="demo_found_backpack.png",
            ),
        },
        {
            "case_id": "BM-03",
            "title": "Chronograph Watch Sports Complex (Positive)",
            "expected_match": True,
            "lost": dict(
                item_name="Silver Chronograph Watch",
                category="Accessories & Watches",
                description="Brushed stainless steel wristwatch with navy dial and brown leather strap.",
                distinguishing_features="Dark navy face, brown stitched leather band",
                event_date="2026-12-06",
                event_time="11:15",
                location_name="Sports Complex Locker Corridor",
                latitude=37.7731,
                longitude=-122.4235,
                image_file="demo_lost_watch.png",
            ),
            "found": dict(
                item_name="Stainless Steel Wristwatch Brown Band",
                category="Accessories & Watches",
                description="Silver analog watch with deep blue dial and brown leather strap.",
                distinguishing_features="Brushed silver bezel, dark blue dial",
                event_date="2026-12-06",
                event_time="12:40",
                location_name="Sports Complex Entrance",
                latitude=37.7733,
                longitude=-122.4232,
                image_file="demo_found_watch.png",
            ),
        },
        {
            "case_id": "BM-04",
            "title": "Synonym Phone Query Nearby Building (Positive)",
            "expected_match": True,
            "lost": dict(
                item_name="Black Mobile Cellphone",
                category="Electronics",
                description="Midnight mobile phone in transparent shell with glowing blue screen.",
                distinguishing_features="Clear protective cover, charging port scuff",
                event_date="2026-12-08",
                event_time="13:00",
                location_name="Central Library",
                latitude=37.7749,
                longitude=-122.4194,
                image_file="demo_lost_smartphone.png",
            ),
            "found": dict(
                item_name="Dark Titanium Smartphone Clear Case",
                category="Electronics",
                description="Found midnight smartphone inside clear case near library wing.",
                distinguishing_features="Minor scuff near port, cyan lockscreen",
                event_date="2026-12-08",
                event_time="15:45",
                location_name="Central Library East",
                latitude=37.7752,
                longitude=-122.4190,
                image_file="demo_found_smartphone.png",
            ),
        },
        {
            "case_id": "BM-05",
            "title": "Hard Negative: Smartphone vs Backpack",
            "expected_match": False,
            "lost": dict(
                item_name="iPhone 15 Pro Midnight",
                category="Electronics",
                description="Dark titanium smartphone in clear bumper case.",
                distinguishing_features="USB-C scratch, cyan wallpaper",
                event_date="2026-12-08",
                event_time="14:30",
                location_name="Central Library",
                latitude=37.7749,
                longitude=-122.4194,
                image_file="demo_lost_smartphone.png",
            ),
            "found": dict(
                item_name="Dark Blue Daypack with Orange Tag",
                category="Bags & Luggage",
                description="Navy laptop backpack found in Student Union.",
                distinguishing_features="Orange rubber tag, silver zipper",
                event_date="2026-12-07",
                event_time="19:00",
                location_name="Student Union",
                latitude=37.7760,
                longitude=-122.4175,
                image_file="demo_found_backpack.png",
            ),
        },
        {
            "case_id": "BM-06",
            "title": "Hard Negative: Watch vs Smartphone",
            "expected_match": False,
            "lost": dict(
                item_name="Silver Chronograph Watch",
                category="Accessories & Watches",
                description="Stainless wristwatch with brown leather strap.",
                distinguishing_features="Navy dial, silver bezel",
                event_date="2026-12-06",
                event_time="11:15",
                location_name="Sports Complex",
                latitude=37.7731,
                longitude=-122.4235,
                image_file="demo_lost_watch.png",
            ),
            "found": dict(
                item_name="Dark Titanium Smartphone Clear Case",
                category="Electronics",
                description="Found dark smartphone in clear case at library.",
                distinguishing_features="Scuff near USB-C port",
                event_date="2026-12-08",
                event_time="15:45",
                location_name="Central Library",
                latitude=37.7751,
                longitude=-122.4191,
                image_file="demo_found_smartphone.png",
            ),
        },
        {
            "case_id": "BM-07",
            "title": "Hard Negative: Backpack vs Watch",
            "expected_match": False,
            "lost": dict(
                item_name="Navy Tech Commuter Backpack",
                category="Bags & Luggage",
                description="Navy commuter backpack with orange luggage tag.",
                distinguishing_features="Orange tag, padded laptop pocket",
                event_date="2026-12-07",
                event_time="18:10",
                location_name="Student Union",
                latitude=37.7762,
                longitude=-122.4178,
                image_file="demo_lost_backpack.png",
            ),
            "found": dict(
                item_name="Stainless Steel Wristwatch Brown Band",
                category="Accessories & Watches",
                description="Silver wristwatch with brown leather strap.",
                distinguishing_features="Deep blue dial, stitched strap",
                event_date="2026-12-06",
                event_time="12:40",
                location_name="Sports Complex",
                latitude=37.7733,
                longitude=-122.4232,
                image_file="demo_found_watch.png",
            ),
        },
        {
            "case_id": "BM-08",
            "title": "Hard Negative: Same Category, Wrong City & Timeline Reversal",
            "expected_match": False,
            "lost": dict(
                item_name="White Ceramic Android Tablet",
                category="Electronics",
                description="White 11-inch drawing tablet in neon green folio cover.",
                distinguishing_features="Green stylus loop, cracked top corner",
                event_date="2026-12-09",
                event_time="16:00",
                location_name="North Airport Terminal",
                latitude=37.6213,
                longitude=-122.3790,
                image_file="demo_lost_watch.png",
            ),
            "found": dict(
                item_name="Dark Titanium Smartphone Clear Case",
                category="Electronics",
                description="Found midnight titanium iPhone in clear case.",
                distinguishing_features="Minor scuff near port, cyan orb lockscreen",
                event_date="2026-12-01",
                event_time="09:00",
                location_name="Central Library",
                latitude=37.7751,
                longitude=-122.4191,
                image_file="demo_found_smartphone.png",
            ),
        },
        {
            "case_id": "BM-09",
            "title": "Hard Negative: Different Category & Far Distance",
            "expected_match": False,
            "lost": dict(
                item_name="Crimson Leather Passport Holder",
                category="Wallets & IDs",
                description="Red leather travel wallet holding transit card and boarding pass.",
                distinguishing_features="Gold embossed monogram MK",
                event_date="2026-12-02",
                event_time="08:30",
                location_name="South Pier Ferry Terminal",
                latitude=37.8080,
                longitude=-122.4177,
                image_file="demo_lost_backpack.png",
            ),
            "found": dict(
                item_name="Stainless Steel Wristwatch Brown Band",
                category="Accessories & Watches",
                description="Silver analog wristwatch with brown strap.",
                distinguishing_features="Brushed bezel, blue face",
                event_date="2026-12-06",
                event_time="12:40",
                location_name="Sports Complex",
                latitude=37.7733,
                longitude=-122.4232,
                image_file="demo_found_watch.png",
            ),
        },
        {
            "case_id": "BM-10",
            "title": "Hard Negative: Different Distinguishing Features & Far Zone",
            "expected_match": False,
            "lost": dict(
                item_name="Yellow Waterproof Hiking Pack",
                category="Bags & Luggage",
                description="Bright yellow roll-top camping pack with reflective daisy chain.",
                distinguishing_features="Neon yellow ripstop fabric, broken chest buckle",
                event_date="2026-12-01",
                event_time="07:00",
                location_name="Oakridge Trailhead",
                latitude=37.8651,
                longitude=-122.2585,
                image_file="demo_lost_smartphone.png",
            ),
            "found": dict(
                item_name="Dark Blue Daypack with Orange Tag",
                category="Bags & Luggage",
                description="Navy laptop backpack found in Student Union.",
                distinguishing_features="Orange side tag, silver front zipper",
                event_date="2026-12-07",
                event_time="19:00",
                location_name="Student Union Atrium",
                latitude=37.7760,
                longitude=-122.4175,
                image_file="demo_found_backpack.png",
            ),
        },
    ]


def _make_ephemeral_report(spec: Dict, report_type: str) -> ItemReport:
    img_path = SEED_ASSETS_DIR / spec["image_file"]
    sig = compute_image_signature(img_path) if img_path.exists() else {}
    return ItemReport(
        id=0,
        user_id=0,
        report_type=report_type,
        item_name=spec["item_name"],
        description=spec["description"],
        category=spec["category"],
        event_date=spec["event_date"],
        event_time=spec["event_time"],
        location_name=spec["location_name"],
        latitude=spec["latitude"],
        longitude=spec["longitude"],
        distinguishing_features=spec["distinguishing_features"],
        image_path=f"/seed_assets/{spec['image_file']}",
        image_signature=json.dumps(sig),
    )


async def run_benchmark_evaluation(
    db: Session,
    threshold: float = 60.0,
    run_name: str = "ALP Benchmark Suite",
) -> Dict:
    cases = _build_benchmark_cases()
    tp = fp = tn = fn = 0
    detailed_results: List[Dict] = []
    fp_analysis: List[Dict] = []
    analysis_mode = "deterministic_fallback"

    for case in cases:
        lost_rep = _make_ephemeral_report(case["lost"], "lost")
        found_rep = _make_ephemeral_report(case["found"], "found")
        scored = await score_pair(lost_rep, found_rep)
        analysis_mode = scored["analysis_mode"]

        predicted_match = scored["overall_confidence"] >= threshold
        expected_match = bool(case["expected_match"])

        if expected_match and predicted_match:
            outcome = "TP"
            tp += 1
        elif not expected_match and predicted_match:
            outcome = "FP"
            fp += 1
            fp_analysis.append(
                {
                    "case_id": case["case_id"],
                    "title": case["title"],
                    "score": scored["overall_confidence"],
                    "conflicts": scored.get("conflicts", []),
                    "reason": "False positive exceeded threshold despite conflict signals.",
                }
            )
        elif not expected_match and not predicted_match:
            outcome = "TN"
            tn += 1
        else:
            outcome = "FN"
            fn += 1

        detailed_results.append(
            {
                "case_id": case["case_id"],
                "title": case["title"],
                "expected_match": expected_match,
                "predicted_match": predicted_match,
                "outcome": outcome,
                "overall_confidence": scored["overall_confidence"],
                "visual_score": scored["visual_score"],
                "semantic_score": scored["semantic_score"],
                "feature_score": scored["feature_score"],
                "location_score": scored["location_score"],
                "time_score": scored["time_score"],
                "conflicts": scored.get("conflicts", []),
                "lost_image": lost_rep.image_path,
                "found_image": found_rep.image_path,
            }
        )

    precision = round((tp / (tp + fp)) * 100.0, 1) if (tp + fp) > 0 else 0.0
    recall = round((tp / (tp + fn)) * 100.0, 1) if (tp + fn) > 0 else 0.0
    f1 = round((2 * precision * recall) / (precision + recall), 1) if (precision + recall) > 0 else 0.0

    # Near-miss analysis: surface highest-scoring negative cases even when FP == 0
    negatives_sorted = sorted(
        [r for r in detailed_results if not r["expected_match"]],
        key=lambda r: r["overall_confidence"],
        reverse=True,
    )

    record = EvalRun(
        run_name=run_name,
        threshold=threshold,
        total_cases=len(cases),
        tp=tp,
        fp=fp,
        tn=tn,
        fn=fn,
        precision=precision,
        recall=recall,
        f1_score=f1,
        analysis_mode=analysis_mode,
        results_json=json.dumps(detailed_results),
    )
    db.add(record)
    db.commit()
    db.refresh(record)

    return {
        "id": record.id,
        "run_name": record.run_name,
        "threshold": record.threshold,
        "total_cases": record.total_cases,
        "tp": tp,
        "fp": fp,
        "tn": tn,
        "fn": fn,
        "precision": precision,
        "recall": recall,
        "f1_score": f1,
        "analysis_mode": analysis_mode,
        "cases": detailed_results,
        "false_positives": fp_analysis,
        "highest_risk_negatives": negatives_sorted[:3],
        "created_at": record.created_at,
    }
