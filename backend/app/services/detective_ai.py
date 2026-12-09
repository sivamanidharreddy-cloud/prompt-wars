import json
import re
from typing import Dict, List, Optional, Tuple

import httpx
from sqlalchemy.orm import Session

from ..config import GEMINI_API_KEY, GEMINI_MODEL, OPENAI_API_KEY, OPENAI_MODEL
from ..models import ChatMessage, ItemReport, MatchRecord, VerificationSession
from ..schemas import DetectiveChatResponse


def _extract_tokens(text: str) -> set[str]:
    stop = {
        "the", "a", "an", "and", "or", "is", "are", "was", "were", "with", "in", "on", "at",
        "of", "to", "for", "from", "my", "it", "its", "has", "have", "inside", "near", "by",
        "small", "there", "that", "this", "shows", "under", "back", "front", "side",
    }
    return {w for w in re.findall(r"[a-z0-9]+", (text or "").lower()) if len(w) > 2 and w not in stop}


def generate_verification_questions(match: MatchRecord) -> List[Dict[str, str]]:
    """
    Generate verification questions grounded in private item clues WITHOUT revealing confidential answers.
    """
    found = match.found_item
    lost = match.lost_item
    clue_text = f"{found.private_verification_clue} {lost.private_verification_clue}".lower()
    category = (lost.category or found.category or "item").lower()

    questions: List[Dict[str, str]] = []

    if any(k in clue_text for k in ("wallpaper", "lock", "screen", "sticker", "engraving", "initials", "serial")):
        questions.append(
            {
                "id": "q1",
                "question": "Describe any hidden visual marker, wallpaper, sticker, or engraving that is not visible from a quick glance.",
                "hint": "Think about lockscreen imagery, inner stickers, engravings, or serial digits.",
            }
        )
    elif any(k in clue_text for k in ("pocket", "zipper", "compartment", "pouch", "inside", "key", "card", "notebook")):
        questions.append(
            {
                "id": "q1",
                "question": "List one or more specific items kept inside a pocket, compartment, or attached interior clip.",
                "hint": "Mention cards, accessories, tags, or personal items stored inside.",
            }
        )
    else:
        questions.append(
            {
                "id": "q1",
                "question": f"Describe a private identifying detail on this {category} that only the true owner would know.",
                "hint": "Avoid repeating public description words; include specific markings or hidden features.",
            }
        )

    questions.append(
        {
            "id": "q2",
            "question": "Describe any wear, scratch, dent, strap/case detail, or accessory attached to the item.",
            "hint": "Mention exact corner/side wear or protective case/strap materials.",
        }
    )

    questions.append(
        {
            "id": "q3",
            "question": "Confirm the approximate route, building area, and time window when you last had the item.",
            "hint": "This helps cross-check location and timeline consistency.",
        }
    )

    return questions


async def evaluate_verification_answers(
    match: MatchRecord,
    answers: Dict[str, str],
) -> Tuple[float, str]:
    """
    Evaluate claimant answers against private verification clues.
    NEVER auto-approves ownership; always yields an advisory score for human/admin review.
    """
    found = match.found_item
    lost = match.lost_item
    reference_text = " ".join(
        [
            found.private_verification_clue or "",
            lost.private_verification_clue or "",
            found.distinguishing_features or "",
            lost.distinguishing_features or "",
            found.location_name or "",
        ]
    )
    answer_text = " ".join(str(v) for v in answers.values())

    if GEMINI_API_KEY:
        try:
            prompt = (
                "You are a neutral Lost & Found verification analyst. Compare the claimant's answers against the "
                "confidential item clues. Return JSON only: {\"score\": <0-100>, \"summary\": \"<2 concise sentences>\"}. "
                "Do NOT quote secret clues verbatim.\n"
                f"CONFIDENTIAL REFERENCE: {reference_text}\n"
                f"CLAIMANT ANSWERS: {json.dumps(answers)}"
            )
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent?key={GEMINI_API_KEY}"
            async with httpx.AsyncClient(timeout=12.0) as client:
                resp = await client.post(
                    url,
                    json={
                        "contents": [{"parts": [{"text": prompt}]}],
                        "generationConfig": {"temperature": 0.1, "responseMimeType": "application/json"},
                    },
                )
                if resp.status_code == 200:
                    parsed = json.loads(resp.json()["candidates"][0]["content"]["parts"][0]["text"])
                    return round(float(parsed["score"]), 1), str(parsed["summary"])
        except Exception:
            pass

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
                        "role": "system",
                        "content": "Return JSON {\"score\": <0-100>, \"summary\": \"...\"} comparing claimant answers to confidential clues without revealing secret details.",
                    },
                    {
                        "role": "user",
                        "content": f"CONFIDENTIAL: {reference_text}\nANSWERS: {json.dumps(answers)}",
                    },
                ],
            }
            async with httpx.AsyncClient(timeout=12.0) as client:
                resp = await client.post(url, headers=headers, json=body)
                if resp.status_code == 200:
                    parsed = json.loads(resp.json()["choices"][0]["message"]["content"])
                    return round(float(parsed["score"]), 1), str(parsed["summary"])
        except Exception:
            pass

    # Deterministic semantic token overlap fallback
    secret_tokens = _extract_tokens(found.private_verification_clue or lost.private_verification_clue)
    feature_tokens = _extract_tokens(found.distinguishing_features)
    location_tokens = _extract_tokens(found.location_name)
    ans_tokens = _extract_tokens(answer_text)

    if not ans_tokens:
        return 0.0, "Claimant submitted empty answers; manual review required."

    secret_hits = len(secret_tokens & ans_tokens)
    secret_ratio = secret_hits / max(len(secret_tokens), 1)
    feature_hits = len(feature_tokens & ans_tokens)
    feature_ratio = feature_hits / max(len(feature_tokens), 1)
    loc_hits = len(location_tokens & ans_tokens)
    loc_ratio = loc_hits / max(len(location_tokens), 1)

    raw_score = (0.60 * min(1.0, secret_ratio * 2.2)) + (0.25 * min(1.0, feature_ratio * 2.0)) + (0.15 * min(1.0, loc_ratio * 1.5))
    score = round(max(12.0, min(98.0, raw_score * 100.0)), 1)

    if score >= 70:
        summary = (
            f"Advisory verification match: {score}% conceptual alignment with confidential finder records "
            "(deterministic fallback). Awaiting mandatory human/admin confirmation."
        )
    elif score >= 45:
        summary = (
            f"Partial alignment ({score}%) with private item indicators (deterministic fallback). "
            "Reviewer should confirm edge details before approving recovery."
        )
    else:
        summary = (
            f"Low private-clue overlap ({score}%, deterministic fallback). "
            "Recommend rejecting or requesting stronger proof during review."
        )
    return score, summary


def _format_match_summary(match: MatchRecord) -> Dict:
    return {
        "match_id": match.id,
        "lost_item": match.lost_item.item_name,
        "found_item": match.found_item.item_name,
        "overall_confidence": match.overall_confidence,
        "visual_score": match.visual_score,
        "semantic_score": match.semantic_score,
        "location_score": match.location_score,
        "time_score": match.time_score,
        "status": match.status,
        "workflow_stage": match.workflow_stage,
        "analysis_mode": match.analysis_mode,
    }


async def handle_chat(
    db: Session,
    user_id: int,
    message: str,
    match_id: Optional[int] = None,
) -> DetectiveChatResponse:
    text = message.strip()
    lower = text.lower()

    db.add(ChatMessage(user_id=user_id, role="user", content=text))
    db.flush()

    referenced_matches: List[Dict] = []
    suggested_actions: List[Dict] = []
    intent = "general_guidance"

    # Extract explicit match id if user typed e.g. "match #2" or "match 2"
    match_num_hit = re.search(r"match\s*#?\s*(\d+)", lower)
    target_match_id = match_id or (int(match_num_hit.group(1)) if match_num_hit else None)

    if target_match_id:
        match = db.query(MatchRecord).filter(MatchRecord.id == target_match_id).first()
        if match:
            intent = "explain_match"
            reasons = json.loads(match.reasons_json or "[]")
            referenced_matches.append(_format_match_summary(match))
            suggested_actions = [
                {"label": "Inspect Match Breakdown", "route": f"/matches?focus={match.id}"},
                {"label": "Start Ownership Verification", "route": f"/verification?matchId={match.id}"},
            ]
            reply = (
                f"**Case #{match.id} Analysis ({match.overall_confidence}% Confidence)**\n"
                f"Comparing **{match.lost_item.item_name}** (Lost at {match.lost_item.location_name}) with "
                f"**{match.found_item.item_name}** (Found at {match.found_item.location_name}):\n"
                f"- Visual Image Similarity (35%): **{match.visual_score}%**\n"
                f"- Semantic Description (30%): **{match.semantic_score}%**\n"
                f"- Geographic Proximity (20%): **{match.location_score}%**\n"
                f"- Time Similarity (15%): **{match.time_score}%**\n\n"
                f"**Key Evidence:** " + " ".join(reasons[:3]) + "\n\n"
                "_Confidentiality Guardrail: Private verification clues remain sealed until you pass Detective AI Verification and human review._"
            )
            db.add(ChatMessage(user_id=user_id, role="assistant", content=reply))
            db.commit()
            return DetectiveChatResponse(
                reply=reply,
                intent=intent,
                analysis_mode=match.analysis_mode,
                suggested_actions=suggested_actions,
                referenced_matches=referenced_matches,
            )

    # Check if user wants to report a lost or found item
    if any(k in lower for k in ("report lost", "lost my", "i lost", "missing my", "submit lost")):
        from urllib.parse import urlencode

        intent = "report_lost"
        inferred_cat = "Other"
        if any(w in lower for w in ("phone", "iphone", "android", "laptop", "earbuds", "ipad")):
            inferred_cat = "Electronics"
        elif any(w in lower for w in ("backpack", "bag", "daypack", "satchel")):
            inferred_cat = "Bags & Luggage"
        elif any(w in lower for w in ("watch", "smartwatch")):
            inferred_cat = "Accessories & Watches"
        elif any(w in lower for w in ("wallet", "card", "id", "passport")):
            inferred_cat = "Wallets & IDs"
        elif "key" in lower:
            inferred_cat = "Keys"

        loc_hint = "Central Library"
        for z in ("student union", "cafeteria", "sports complex", "metro station", "science building", "central library"):
            if z in lower:
                loc_hint = z.title()
                break

        qs = urlencode({"category": inferred_cat, "location": loc_hint, "desc": text})
        suggested_actions = [
            {"label": "Open Pre-Filled Lost Form", "route": f"/report-lost?{qs}"},
            {"label": "Scan in AI Discovery", "route": "/discovery"},
        ]
        reply = (
            f"I can help you file a **Lost Item Report** right away (detected category: **{inferred_cat}**, zone: **{loc_hint}**).\n"
            "Click **Open Pre-Filled Lost Form** below to auto-populate your report, attach a photo, and add one "
            "**confidential verification clue** that I will keep sealed during ownership checks."
        )
    elif any(k in lower for k in ("report found", "i found", "found a", "found an", "turn in")):
        intent = "report_found"
        suggested_actions = [{"label": "Open Report Found Form", "route": "/report-found"}]
        reply = (
            "Thank you for logging a **Found Item**! Click below to upload a photo, location, and time. "
            "Include one **confidential detail** (such as an item inside a pocket or a hidden serial mark) so I can quiz claimants without exposing the answer."
        )
    elif any(k in lower for k in ("verify", "verification", "claim", "ownership", "recover", "recovery")):
        intent = "verification_guidance"
        active_matches = (
            db.query(MatchRecord)
            .order_by(MatchRecord.overall_confidence.desc())
            .limit(3)
            .all()
        )
        referenced_matches = [_format_match_summary(m) for m in active_matches]
        suggested_actions = [
            {"label": "Go to Verification Center", "route": "/verification"},
            {"label": "View AI Matches", "route": "/matches"},
        ]
        reply = (
            "**Ownership Verification & Safe Recovery Protocol:**\n"
            "1. Select a potential match and launch **Detective AI Verification** (Stage 9).\n"
            "2. Answer 3 targeted questions derived from sealed finder/owner details.\n"
            "3. I score your answers **without ever revealing confidential clues** and **never auto-approve** ownership on AI score alone.\n"
            "4. An administrator/reviewer inspects your responses (Stage 10) and issues a **Safe Recovery Code** (Stage 11) before the case is marked recovered (Stage 12)."
        )
    elif any(k in lower for k in ("search", "find", "show", "any", "match", "explain", "phone", "watch", "backpack", "bag", "laptop", "wallet", "keys")):
        intent = "search_items"
        query_tokens = _extract_tokens(text)
        found_items = (
            db.query(ItemReport)
            .filter(ItemReport.report_type == "found", ItemReport.status != "closed")
            .order_by(ItemReport.created_at.desc())
            .all()
        )
        scored: List[Tuple[int, ItemReport]] = []
        for item in found_items:
            item_tokens = _extract_tokens(f"{item.item_name} {item.category} {item.description} {item.location_name}")
            overlap = len(query_tokens & item_tokens)
            if overlap > 0 or not query_tokens:
                scored.append((overlap, item))
        scored.sort(key=lambda pair: pair[0], reverse=True)
        top_found = [item for _, item in scored[:3]]

        top_matches = (
            db.query(MatchRecord)
            .order_by(MatchRecord.overall_confidence.desc())
            .limit(3)
            .all()
        )
        referenced_matches = [_format_match_summary(m) for m in top_matches]
        suggested_actions = [
            {"label": "Explore AI Matches", "route": "/matches"},
            {"label": "File a Lost Report", "route": "/report-lost"},
        ]
        if top_found:
            lines = [
                f"- **{it.item_name}** ({it.category}) — Found near *{it.location_name}* on {it.event_date} [{it.status.upper()}]"
                + (" *(DEMO)*" if it.is_demo else "")
                for it in top_found
            ]
            reply = (
                f"I searched our active found inventory and located **{len(top_found)}** relevant report(s):\n"
                + "\n".join(lines)
                + "\n\nWould you like me to explain the confidence score on any of the top matches below?"
            )
        else:
            reply = (
                "No found items currently match those exact keywords. I recommend filing a **Lost Item Report** "
                "so the Multimodal Matching Engine monitors incoming found submissions automatically."
            )
    else:
        # Optional live LLM response grounded in current system state, with strict privacy rule
        top_matches = (
            db.query(MatchRecord)
            .order_by(MatchRecord.overall_confidence.desc())
            .limit(3)
            .all()
        )
        referenced_matches = [_format_match_summary(m) for m in top_matches]
        suggested_actions = [
            {"label": "Report Lost Item", "route": "/report-lost"},
            {"label": "View AI Matches", "route": "/matches"},
            {"label": "Verification Desk", "route": "/verification"},
        ]
        reply = (
            "Hello! I'm **Detective AI**, your forensic recovery assistant. Here is what I can do right now:\n"
            "- **Search Found Inventory**: e.g., *\"Search for a lost black smartphone near the library\"*\n"
            "- **Explain Match Confidence**: e.g., *\"Explain match #1\"*\n"
            "- **Guide Reporting & Verification**: e.g., *\"Help me report a lost backpack\"* or *\"How do I verify ownership?\"*"
        )

    mode = "deterministic_fallback"
    if (GEMINI_API_KEY or OPENAI_API_KEY) and intent == "general_guidance":
        try:
            system_msg = (
                "You are Detective AI for ALP — AI Lost & Found Detective. Be concise, helpful, and never reveal "
                "confidential verification answers. Never state you can auto-approve ownership."
            )
            if GEMINI_API_KEY:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent?key={GEMINI_API_KEY}"
                async with httpx.AsyncClient(timeout=10.0) as client:
                    resp = await client.post(
                        url,
                        json={"contents": [{"parts": [{"text": f"{system_msg}\nUser: {text}"}]}]},
                    )
                    if resp.status_code == 200:
                        reply = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                        mode = "gemini_vision"
            elif OPENAI_API_KEY:
                async with httpx.AsyncClient(timeout=10.0) as client:
                    resp = await client.post(
                        "https://api.openai.com/v1/chat/completions",
                        headers={"Authorization": f"Bearer {OPENAI_API_KEY}"},
                        json={
                            "model": OPENAI_MODEL,
                            "messages": [
                                {"role": "system", "content": system_msg},
                                {"role": "user", "content": text},
                            ],
                        },
                    )
                    if resp.status_code == 200:
                        reply = resp.json()["choices"][0]["message"]["content"]
                        mode = "openai_vision"
        except Exception:
            pass

    db.add(ChatMessage(user_id=user_id, role="assistant", content=reply))
    db.commit()

    return DetectiveChatResponse(
        reply=reply,
        intent=intent,
        analysis_mode=mode,
        suggested_actions=suggested_actions,
        referenced_matches=referenced_matches,
    )
