import base64
import json
import math
import re
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import httpx
from sqlalchemy.orm import Session

from ..config import BASE_DIR, GEMINI_API_KEY, GEMINI_MODEL, OPENAI_API_KEY, OPENAI_MODEL
from ..models import ItemReport, MatchRecord, Notification
from .images import compare_image_signatures
from .workflow import record_workflow_event

# Reference coordinates for common campus / urban zones so text locations resolve deterministically
KNOWN_LOCATIONS: Dict[str, Tuple[float, float]] = {
    "central library": (37.7749, -122.4194),
    "library": (37.7749, -122.4194),
    "student union": (37.7762, -122.4178),
    "cafeteria": (37.7760, -122.4175),
    "science building": (37.7775, -122.4210),
    "engineering hall": (37.7782, -122.4202),
    "sports complex": (37.7731, -122.4235),
    "gym": (37.7731, -122.4235),
    "metro station": (37.7795, -122.4148),
    "transit hub": (37.7795, -122.4148),
    "parking deck": (37.7720, -122.4160),
    "auditorium": (37.7754, -122.4205),
    "security desk": (37.7751, -122.4188),
}

SYNONYM_GROUPS = [
    {"phone", "smartphone", "iphone", "android", "mobile", "cellphone", "galaxy", "pixel"},
    {"backpack", "bag", "rucksack", "knapsack", "daypack", "pack", "satchel"},
    {"watch", "smartwatch", "timepiece", "wristwatch", "chronograph", "applewatch", "garmin"},
    {"black", "obsidian", "charcoal", "dark", "matte", "midnight", "spacegray", "graphite"},
    {"silver", "metallic", "steel", "stainless", "chrome", "aluminum", "grey", "gray"},
    {"blue", "navy", "cobalt", "azure", "cyan"},
    {"wallet", "billfold", "cardholder", "purse", "pouch"},
    {"laptop", "macbook", "notebook", "ultrabook", "computer"},
    {"keys", "keychain", "keyfob", "lanyard"},
    {"case", "cover", "sleeve", "shell"},
    {"leather", "suede", "strap", "band"},
    {"cracked", "scratch", "scratched", "scuff", "dent", "chipped"},
]

SYNONYM_MAP: Dict[str, str] = {}
for idx, group in enumerate(SYNONYM_GROUPS):
    canonical = f"syn_{idx}"
    for term in group:
        SYNONYM_MAP[term] = canonical


def resolve_coordinates(location_name: str, latitude: Optional[float], longitude: Optional[float]) -> Tuple[float, float]:
    if latitude is not None and longitude is not None and not (latitude == 0.0 and longitude == 0.0):
        return float(latitude), float(longitude)
    lowered = (location_name or "").lower()
    for key, coords in KNOWN_LOCATIONS.items():
        if key in lowered:
            return coords
    return 37.7750, -122.4190


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon / 2) ** 2
    )
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return round(r * c, 3)


def _tokenize(text: str) -> List[str]:
    words = re.findall(r"[a-z0-9]+", (text or "").lower())
    stop = {"the", "a", "an", "and", "or", "with", "in", "on", "at", "near", "of", "to", "for", "is", "was", "it", "my"}
    tokens = []
    for w in words:
        if w in stop or len(w) <= 1:
            continue
        tokens.append(w)
        if w in SYNONYM_MAP:
            tokens.append(SYNONYM_MAP[w])
    return tokens


def compute_semantic_similarity(lost: ItemReport, found: ItemReport) -> Tuple[float, str]:
    text_lost = f"{lost.item_name} {lost.category} {lost.description} {lost.distinguishing_features}"
    text_found = f"{found.item_name} {found.category} {found.description} {found.distinguishing_features}"

    tok_a = _tokenize(text_lost)
    tok_b = _tokenize(text_found)

    if not tok_a or not tok_b:
        return 25.0, "Insufficient text tokens for deep semantic comparison."

    freq_a: Dict[str, float] = {}
    freq_b: Dict[str, float] = {}
    for t in tok_a:
        freq_a[t] = freq_a.get(t, 0.0) + 1.0
    for t in tok_b:
        freq_b[t] = freq_b.get(t, 0.0) + 1.0

    # TF-IDF-style down-weighting of synonym buckets vs exact keywords
    all_terms = set(freq_a) | set(freq_b)
    dot = 0.0
    norm_a = 0.0
    norm_b = 0.0
    shared_readable: List[str] = []
    for term in all_terms:
        weight = 0.8 if term.startswith("syn_") else 1.25
        va = freq_a.get(term, 0.0) * weight
        vb = freq_b.get(term, 0.0) * weight
        dot += va * vb
        norm_a += va * va
        norm_b += vb * vb
        if va > 0 and vb > 0 and not term.startswith("syn_"):
            shared_readable.append(term)

    cosine = dot / (math.sqrt(norm_a) * math.sqrt(norm_b)) if norm_a and norm_b else 0.0

    cat_a = (lost.category or "").strip().lower()
    cat_b = (found.category or "").strip().lower()
    category_bonus = 0.22 if cat_a == cat_b else -0.18

    raw = max(0.0, min(1.0, (cosine * 0.85) + category_bonus))
    score = round(raw * 100.0, 1)

    if shared_readable:
        top_terms = ", ".join(sorted(set(shared_readable))[:5])
        reason = f"Semantic attribute overlap on [{top_terms}] with category '{lost.category}' alignment."
    else:
        reason = f"Category '{lost.category}' vs '{found.category}' semantic token similarity ({score}%)."
    return score, reason


def compute_location_similarity(lost: ItemReport, found: ItemReport) -> Tuple[float, float, str]:
    dist_km = haversine_km(lost.latitude, lost.longitude, found.latitude, found.longitude)
    # Exponential decay: 0 km -> 100, 0.5 km -> ~88, 1.5 km -> ~69, 5 km -> ~29
    score = 100.0 * math.exp(-0.25 * dist_km)

    loc_a_tokens = set(re.findall(r"[a-z0-9]+", lost.location_name.lower())) - {"building", "near", "hall", "the"}
    loc_b_tokens = set(re.findall(r"[a-z0-9]+", found.location_name.lower())) - {"building", "near", "hall", "the"}
    if loc_a_tokens & loc_b_tokens:
        score = min(100.0, score + 10.0)

    score = round(max(0.0, min(100.0, score)), 1)
    if dist_km < 0.3:
        desc = f"Locations are right next to each other ({int(dist_km * 1000)} m apart: '{lost.location_name}' vs '{found.location_name}')."
    else:
        desc = f"Geographic separation is {dist_km:.2f} km ('{lost.location_name}' vs '{found.location_name}')."
    return score, dist_km, desc


def _parse_event_dt(date_str: str, time_str: str) -> Optional[datetime]:
    for fmt in ("%Y-%m-%d %H:%M", "%Y-%m-%d %H:%M:%S"):
        try:
            return datetime.strptime(f"{date_str.strip()} {time_str.strip()}", fmt)
        except ValueError:
            continue
    try:
        return datetime.strptime(date_str.strip(), "%Y-%m-%d")
    except ValueError:
        return None


def compute_time_similarity(lost: ItemReport, found: ItemReport) -> Tuple[float, float, str]:
    dt_lost = _parse_event_dt(lost.event_date, lost.event_time)
    dt_found = _parse_event_dt(found.event_date, found.event_time)
    if not dt_lost or not dt_found:
        return 55.0, 0.0, "Timestamp could not be parsed precisely; baseline temporal score applied."

    delta_hours = (dt_found - dt_lost).total_seconds() / 3600.0
    abs_hours = abs(delta_hours)

    if delta_hours < -6.0:
        # Found well before reported lost -> suspicious unless date mistake
        score = max(10.0, 50.0 * math.exp(-0.04 * abs_hours))
        note = f"Found timestamp is {abs_hours:.1f}h earlier than reported lost time (timeline discrepancy)."
    else:
        score = 100.0 * math.exp(-0.015 * abs_hours)
        if abs_hours < 24:
            note = f"Found within {abs_hours:.1f} hours of the lost report (strong chronological match)."
        else:
            note = f"Time gap between lost and found reports is {abs_hours / 24.0:.1f} days."

    return round(max(0.0, min(100.0, score)), 1), round(abs_hours, 1), note


def compute_feature_similarity(lost: ItemReport, found: ItemReport) -> Tuple[float, str]:
    """Compare distinguishing characteristics specifically (scratches, tags, straps, serial cues)."""
    f_lost = _tokenize(lost.distinguishing_features)
    f_found = _tokenize(found.distinguishing_features)
    if not f_lost or not f_found:
        return 40.0, "One or both reports omit distinguishing feature notes; neutral feature prior applied."

    set_a, set_b = set(f_lost), set(f_found)
    overlap = set_a & set_b
    jaccard = len(overlap) / max(len(set_a | set_b), 1)
    # Boost for concrete non-synonym feature hits
    concrete_hits = sorted(t for t in overlap if not t.startswith("syn_"))
    score = round(min(100.0, (jaccard * 145.0) + (len(concrete_hits) * 6.0)), 1)
    if concrete_hits:
        return score, f"Distinguishing feature alignment on [{', '.join(concrete_hits[:4])}]."
    return score, f"Distinguishing characteristics similarity evaluated at {score}%."


def detect_conflicts(
    lost: ItemReport,
    found: ItemReport,
    dist_km: float,
    time_gap_hours: float,
    feature_score: float,
) -> List[str]:
    """Identify explicit conflicting signals so similar-looking objects are never blindly treated as confirmed matches."""
    conflicts: List[str] = []
    if (lost.category or "").strip().lower() != (found.category or "").strip().lower():
        conflicts.append(f"Category mismatch: Lost '{lost.category}' vs Found '{found.category}'.")

    dt_lost = _parse_event_dt(lost.event_date, lost.event_time)
    dt_found = _parse_event_dt(found.event_date, found.event_time)
    if dt_lost and dt_found and ((dt_found - dt_lost).total_seconds() / 3600.0) < -6.0:
        conflicts.append(
            f"Chronological conflict: Found timestamp predates lost timestamp by {time_gap_hours:.1f} hours."
        )

    if dist_km > 2.0:
        conflicts.append(f"Geographic separation conflict: {dist_km:.2f} km apart.")

    try:
        va = json.loads(lost.image_signature or "{}").get("visual_analysis", {})
        vb = json.loads(found.image_signature or "{}").get("visual_analysis", {})
        ca = va.get("primary_color")
        cb = vb.get("primary_color")
        if ca and cb and ca != cb:
            colors_a = {c.get("name") for c in va.get("colors", []) if isinstance(c, dict)}
            colors_b = {c.get("name") for c in vb.get("colors", []) if isinstance(c, dict)}
            if not (colors_a & colors_b):
                conflicts.append(f"Visual color conflict: '{ca}' vs '{cb}'.")
    except Exception:
        pass

    if feature_score < 25.0 and (lost.distinguishing_features or "").strip() and (found.distinguishing_features or "").strip():
        conflicts.append("Distinguishing markings differ significantly between reports.")

    return conflicts


def _resolve_disk_image_path(image_path: str) -> Optional[Path]:
    if not image_path:
        return None
    rel = image_path.lstrip("/")
    candidate = BASE_DIR / rel
    return candidate if candidate.exists() and candidate.is_file() else None


async def _try_live_vision_ai(
    lost: ItemReport,
    found: ItemReport,
) -> Optional[Tuple[float, float, List[str], str]]:
    """
    Use Gemini or OpenAI Vision APIs when configured.
    Returns (visual_score, semantic_score, reasons, analysis_mode) or None to trigger fallback.
    """
    lost_img = _resolve_disk_image_path(lost.image_path)
    found_img = _resolve_disk_image_path(found.image_path)
    if not lost_img or not found_img:
        return None

    prompt = (
        "You are a forensic Lost & Found matching assistant. Compare these two item reports and their images.\n"
        f"LOST ITEM: {lost.item_name} | Category: {lost.category} | Description: {lost.description} | Features: {lost.distinguishing_features}\n"
        f"FOUND ITEM: {found.item_name} | Category: {found.category} | Description: {found.description} | Features: {found.distinguishing_features}\n"
        "Respond strictly as compact JSON with keys: "
        '{"visual_score": <0-100>, "semantic_score": <0-100>, "reasons": [<2-3 short factual strings>]}.'
    )

    lost_b64 = base64.b64encode(lost_img.read_bytes()).decode()
    found_b64 = base64.b64encode(found_img.read_bytes()).decode()

    if GEMINI_API_KEY:
        try:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent?key={GEMINI_API_KEY}"
            body = {
                "contents": [
                    {
                        "parts": [
                            {"text": prompt},
                            {"inline_data": {"mime_type": "image/png", "data": lost_b64}},
                            {"inline_data": {"mime_type": "image/png", "data": found_b64}},
                        ]
                    }
                ],
                "generationConfig": {"temperature": 0.1, "responseMimeType": "application/json"},
            }
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(url, json=body)
                if resp.status_code == 200:
                    data = resp.json()
                    raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
                    parsed = json.loads(raw_text)
                    return (
                        round(float(parsed["visual_score"]), 1),
                        round(float(parsed["semantic_score"]), 1),
                        [str(r) for r in parsed.get("reasons", [])][:4],
                        "gemini_vision",
                    )
        except Exception:
            return None

    if OPENAI_API_KEY:
        try:
            url = "https://api.openai.com/v1/chat/completions"
            headers = {"Authorization": f"Bearer {OPENAI_API_KEY}"}
            body = {
                "model": OPENAI_MODEL,
                "temperature": 0.1,
                "response_format": {"type": "json_object"},
                "messages": [
                    {
                        "role": "user",
                        "content": [
                            {"type": "text", "text": prompt},
                            {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{lost_b64}"}},
                            {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{found_b64}"}},
                        ],
                    }
                ],
            }
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(url, headers=headers, json=body)
                if resp.status_code == 200:
                    raw_text = resp.json()["choices"][0]["message"]["content"]
                    parsed = json.loads(raw_text)
                    return (
                        round(float(parsed["visual_score"]), 1),
                        round(float(parsed["semantic_score"]), 1),
                        [str(r) for r in parsed.get("reasons", [])][:4],
                        "openai_vision",
                    )
        except Exception:
            return None

    return None


async def score_pair(lost: ItemReport, found: ItemReport) -> Dict:
    """Evaluate a lost/found pair using 30% visual, 25% semantic, 15% distinguishing features, 15% geo, 15% time."""
    location_score, dist_km, loc_reason = compute_location_similarity(lost, found)
    time_score, time_gap_hours, time_reason = compute_time_similarity(lost, found)
    det_semantic_score, det_semantic_reason = compute_semantic_similarity(lost, found)
    feature_score, feature_reason = compute_feature_similarity(lost, found)

    # Efficiency guard: only invoke external Vision AI when category/semantic pre-signals are plausible
    same_category = (lost.category or "").strip().lower() == (found.category or "").strip().lower()
    live = None
    if same_category or det_semantic_score >= 35.0:
        live = await _try_live_vision_ai(lost, found)

    if live:
        visual_score, semantic_score, ai_reasons, analysis_mode = live
    else:
        try:
            sig_lost = json.loads(lost.image_signature or "{}")
            sig_found = json.loads(found.image_signature or "{}")
        except json.JSONDecodeError:
            sig_lost, sig_found = {}, {}

        visual_score, visual_reason = compare_image_signatures(sig_lost, sig_found)
        semantic_score = det_semantic_score
        ai_reasons = [visual_reason, det_semantic_reason]
        analysis_mode = "deterministic_fallback"

    overall = round(
        (0.30 * visual_score)
        + (0.25 * semantic_score)
        + (0.15 * feature_score)
        + (0.15 * location_score)
        + (0.15 * time_score),
        1,
    )

    conflicts = detect_conflicts(lost, found, dist_km, time_gap_hours, feature_score)
    # Apply gentle confidence penalty when hard category/timeline conflicts exist
    if conflicts:
        overall = round(max(0.0, overall - min(18.0, len(conflicts) * 4.5)), 1)

    reasons = list(ai_reasons) + [feature_reason, loc_reason, time_reason]
    if analysis_mode == "deterministic_fallback":
        reasons.append("Similarity computed via deterministic CV + TF-IDF fallback (not a verified ownership guarantee).")

    return {
        "visual_score": visual_score,
        "semantic_score": semantic_score,
        "feature_score": feature_score,
        "location_score": location_score,
        "time_score": time_score,
        "overall_confidence": overall,
        "analysis_mode": analysis_mode,
        "reasons": reasons,
        "conflicts": conflicts,
        "distance_km": dist_km,
        "time_gap_hours": time_gap_hours,
    }


async def run_matching_for_report(db: Session, report: ItemReport) -> List[MatchRecord]:
    """Compare a newly submitted report against all open opposite-type reports and persist top matches."""
    opposite_type = "found" if report.report_type == "lost" else "lost"
    candidates = (
        db.query(ItemReport)
        .filter(
            ItemReport.report_type == opposite_type,
            ItemReport.status.notin_(["recovered", "closed"]),
            ItemReport.id != report.id,
        )
        .all()
    )

    created_or_updated: List[MatchRecord] = []
    for candidate in candidates:
        lost_item = report if report.report_type == "lost" else candidate
        found_item = candidate if report.report_type == "lost" else report

        # Skip pairing demo items with live user items unless user explicitly re-runs global matching
        if lost_item.is_demo != found_item.is_demo:
            continue

        result = await score_pair(lost_item, found_item)
        if result["overall_confidence"] < 38.0:
            continue

        existing = (
            db.query(MatchRecord)
            .filter(MatchRecord.lost_item_id == lost_item.id, MatchRecord.found_item_id == found_item.id)
            .first()
        )
        if existing:
            existing.visual_score = result["visual_score"]
            existing.semantic_score = result["semantic_score"]
            existing.location_score = result["location_score"]
            existing.time_score = result["time_score"]
            existing.overall_confidence = result["overall_confidence"]
            existing.analysis_mode = result["analysis_mode"]
            existing.reasons_json = json.dumps(result["reasons"])
            created_or_updated.append(existing)
            continue

        match = MatchRecord(
            lost_item_id=lost_item.id,
            found_item_id=found_item.id,
            visual_score=result["visual_score"],
            semantic_score=result["semantic_score"],
            location_score=result["location_score"],
            time_score=result["time_score"],
            overall_confidence=result["overall_confidence"],
            analysis_mode=result["analysis_mode"],
            reasons_json=json.dumps(result["reasons"]),
            status="potential",
            workflow_stage=8,
            is_demo=(lost_item.is_demo and found_item.is_demo),
        )
        db.add(match)
        db.flush()

        # Record Stages 1-8 in the auditable 12-stage agentic workflow
        record_workflow_event(db, match.id, 1, lost_item.owner.full_name, f"Lost report logged: {lost_item.item_name}")
        record_workflow_event(db, match.id, 2, found_item.owner.full_name, f"Found report logged: {found_item.item_name}")
        record_workflow_event(
            db,
            match.id,
            3,
            "Matching Engine",
            f"Visual similarity evaluated at {result['visual_score']}% ({result['analysis_mode']}).",
        )
        record_workflow_event(
            db,
            match.id,
            4,
            "Matching Engine",
            f"Semantic description similarity evaluated at {result['semantic_score']}%.",
        )
        record_workflow_event(
            db,
            match.id,
            5,
            "Matching Engine",
            f"Geo score {result['location_score']}% ({result['distance_km']} km), Time score {result['time_score']}%.",
        )
        record_workflow_event(
            db,
            match.id,
            6,
            "Matching Engine",
            f"Weighted confidence calculated: {result['overall_confidence']}%.",
        )
        record_workflow_event(
            db,
            match.id,
            7,
            "Detective AI",
            f"Potential match #{match.id} flagged for owner verification.",
        )
        record_workflow_event(
            db,
            match.id,
            8,
            "Notification Service",
            "Alerts dispatched to both reporting parties.",
        )

        # Update report statuses
        if lost_item.status == "open":
            lost_item.status = "matched"
            lost_item.workflow_stage = 8
        if found_item.status == "open":
            found_item.status = "matched"
            found_item.workflow_stage = 8

        # Notify both lost owner and finder
        db.add(
            Notification(
                user_id=lost_item.user_id,
                match_id=match.id,
                category="match",
                title=f"Potential match found for {lost_item.item_name} ({result['overall_confidence']}%)",
                message=(
                    f"Detective AI detected a {result['overall_confidence']}% confidence match with a found item "
                    f"near {found_item.location_name}. Complete ownership verification to proceed."
                ),
            )
        )
        if found_item.user_id != lost_item.user_id:
            db.add(
                Notification(
                    user_id=found_item.user_id,
                    match_id=match.id,
                    category="match",
                    title=f"Lost report matched to your found {found_item.item_name}",
                    message=(
                        f"A matching lost item report ({result['overall_confidence']}% confidence) has been linked. "
                        "Ownership verification is pending."
                    ),
                )
            )

        created_or_updated.append(match)

    db.commit()
    return created_or_updated
