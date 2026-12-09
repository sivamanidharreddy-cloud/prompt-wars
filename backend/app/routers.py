import json
import secrets
import uuid
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy.orm import Session

from .config import GEMINI_API_KEY, OPENAI_API_KEY, UPLOADS_DIR
from .database import get_db
from .models import (
    ChatMessage,
    EvalRun,
    ItemReport,
    MatchRecord,
    Notification,
    User,
    VerificationSession,
)
from .schemas import (
    AuthResponse,
    DetectiveChatRequest,
    DetectiveChatResponse,
    ItemReportPublic,
    MatchDetail,
    NotificationPublic,
    ProfileUpdate,
    UserLogin,
    UserPublic,
    UserRegister,
    VerificationPublic,
    VerificationReview,
    VerificationSubmit,
)
from .security import (
    create_access_token,
    get_current_user,
    get_optional_user,
    hash_password,
    require_admin,
    verify_password,
)
from .services.demo_seed import seed_demo_data
from .services.detective_ai import (
    evaluate_verification_answers,
    generate_verification_questions,
    handle_chat,
)
from .services.eval_lab import run_benchmark_evaluation
from .services.images import (
    _validate_and_save_bytes,
    analyze_image_understanding,
    analyze_uploaded_preview,
    save_validated_image,
)
from .services.matching import (
    compute_feature_similarity,
    compute_location_similarity,
    compute_time_similarity,
    detect_conflicts,
    resolve_coordinates,
    run_matching_for_report,
    score_pair,
)
from .services.workflow import build_workflow_timeline, record_workflow_event

router = APIRouter(prefix="/api")


def _to_user_public(user: User) -> UserPublic:
    return UserPublic(
        id=user.id,
        full_name=user.full_name,
        email=user.email,
        role=user.role,
        phone=user.phone,
        campus_zone=user.campus_zone,
        bio=user.bio,
        is_demo=user.is_demo,
        created_at=user.created_at,
    )


def _to_report_public(report: ItemReport, requester: Optional[User]) -> ItemReportPublic:
    can_view_secret = bool(
        requester and (requester.id == report.user_id or requester.role == "admin")
    )
    visual_analysis = None
    if report.image_signature:
        try:
            sig = json.loads(report.image_signature)
            visual_analysis = sig.get("visual_analysis")
        except json.JSONDecodeError:
            visual_analysis = None

    return ItemReportPublic(
        id=report.id,
        user_id=report.user_id,
        owner_name=report.owner.full_name if report.owner else "Reporter",
        report_type=report.report_type,
        item_name=report.item_name,
        description=report.description,
        category=report.category,
        event_date=report.event_date,
        event_time=report.event_time,
        location_name=report.location_name,
        latitude=report.latitude,
        longitude=report.longitude,
        distinguishing_features=report.distinguishing_features,
        has_private_clue=bool((report.private_verification_clue or "").strip()),
        image_path=report.image_path,
        visual_analysis=visual_analysis,
        status=report.status,
        workflow_stage=report.workflow_stage,
        is_demo=report.is_demo,
        created_at=report.created_at,
        private_verification_clue=report.private_verification_clue if can_view_secret else None,
    )


def _to_match_detail(db: Session, match: MatchRecord, requester: Optional[User]) -> MatchDetail:
    _, dist_km, _ = compute_location_similarity(match.lost_item, match.found_item)
    _, time_gap_hours, _ = compute_time_similarity(match.lost_item, match.found_item)
    feature_score, _ = compute_feature_similarity(match.lost_item, match.found_item)
    conflicts = detect_conflicts(match.lost_item, match.found_item, dist_km, time_gap_hours, feature_score)
    return MatchDetail(
        id=match.id,
        lost_item=_to_report_public(match.lost_item, requester),
        found_item=_to_report_public(match.found_item, requester),
        visual_score=match.visual_score,
        semantic_score=match.semantic_score,
        feature_score=feature_score,
        location_score=match.location_score,
        time_score=match.time_score,
        overall_confidence=match.overall_confidence,
        analysis_mode=match.analysis_mode,
        reasons=json.loads(match.reasons_json or "[]"),
        conflicts=conflicts,
        distance_km=dist_km,
        time_gap_hours=time_gap_hours,
        status=match.status,
        is_verified_ownership=match.status in ("confirmed", "recovered"),
        workflow_stage=match.workflow_stage,
        is_demo=match.is_demo,
        created_at=match.created_at,
        workflow_stages=build_workflow_timeline(db, match),
    )


def _to_verification_public(ver: VerificationSession) -> VerificationPublic:
    return VerificationPublic(
        id=ver.id,
        match_id=ver.match_id,
        claimant_user_id=ver.claimant_user_id,
        claimant_name=ver.claimant.full_name if ver.claimant else "Claimant",
        status=ver.status,
        questions=json.loads(ver.questions_json or "[]"),
        claimant_answers=json.loads(ver.claimant_answers_json or "{}"),
        ai_assessment_score=ver.ai_assessment_score,
        ai_assessment_summary=ver.ai_assessment_summary,
        reviewer_notes=ver.reviewer_notes,
        recovery_code=ver.recovery_code,
        recovery_location=ver.recovery_location,
        created_at=ver.created_at,
        updated_at=ver.updated_at,
    )


@router.get("/health")
def health_check():
    ai_mode = "gemini_vision" if GEMINI_API_KEY else ("openai_vision" if OPENAI_API_KEY else "deterministic_fallback")
    return {
        "status": "ok",
        "brand": "ALP — AI Lost & Found Detective",
        "ai_mode": ai_mode,
        "live_ai_configured": bool(GEMINI_API_KEY or OPENAI_API_KEY),
    }


@router.post("/auth/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(payload: UserRegister, db: Session = Depends(get_db)):
    existing = db.query(User).filter(User.email == payload.email).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists.")

    user = User(
        full_name=payload.full_name.strip(),
        email=payload.email,
        password_hash=hash_password(payload.password),
        role="user",
        phone=payload.phone.strip(),
        campus_zone=payload.campus_zone.strip() or "Main Campus",
        is_demo=False,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    db.add(
        Notification(
            user_id=user.id,
            category="system",
            title="Welcome to ALP — AI Lost & Found Detective",
            message="Your account is active. Report a lost or found item or chat with Detective AI to begin.",
        )
    )
    db.commit()

    return AuthResponse(access_token=create_access_token(user), user=_to_user_public(user))


@router.post("/auth/login", response_model=AuthResponse)
def login(payload: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password.")
    return AuthResponse(access_token=create_access_token(user), user=_to_user_public(user))


@router.get("/auth/me", response_model=UserPublic)
def get_me(current_user: User = Depends(get_current_user)):
    return _to_user_public(current_user)


@router.put("/auth/me", response_model=UserPublic)
def update_me(
    payload: ProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()
    if payload.phone is not None:
        current_user.phone = payload.phone.strip()
    if payload.campus_zone is not None:
        current_user.campus_zone = payload.campus_zone.strip()
    if payload.bio is not None:
        current_user.bio = payload.bio.strip()
    db.commit()
    db.refresh(current_user)
    return _to_user_public(current_user)


@router.post("/demo/reset")
async def reset_demo(_: User = Depends(require_admin), db: Session = Depends(get_db)):
    await seed_demo_data(db, force=True)
    return {"status": "demo_reseeded"}


@router.get("/reports", response_model=List[ItemReportPublic])
def list_reports(
    report_type: Optional[str] = Query(default=None, pattern="^(lost|found)$"),
    category: Optional[str] = None,
    status_filter: Optional[str] = Query(default=None, alias="status"),
    is_demo: Optional[bool] = None,
    mine_only: bool = False,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    q = db.query(ItemReport)
    if report_type:
        q = q.filter(ItemReport.report_type == report_type)
    if category and category.lower() != "all":
        q = q.filter(ItemReport.category == category)
    if status_filter and status_filter.lower() != "all":
        q = q.filter(ItemReport.status == status_filter)
    if is_demo is not None:
        q = q.filter(ItemReport.is_demo == is_demo)
    if mine_only:
        if not current_user:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sign in to view your reports.")
        q = q.filter(ItemReport.user_id == current_user.id)

    reports = q.order_by(ItemReport.created_at.desc()).all()
    return [_to_report_public(r, current_user) for r in reports]


@router.post("/reports/analyze-image")
async def analyze_report_image(
    image: UploadFile = File(...),
    _: User = Depends(get_current_user),
):
    visual = await analyze_uploaded_preview(image)
    return {"visual_analysis": visual}


@router.post("/reports", status_code=status.HTTP_201_CREATED)
async def create_report(
    report_type: str = Form(...),
    item_name: str = Form(...),
    description: str = Form(...),
    category: str = Form(...),
    event_date: str = Form(...),
    event_time: str = Form(...),
    location_name: str = Form(...),
    latitude: Optional[float] = Form(default=None),
    longitude: Optional[float] = Form(default=None),
    distinguishing_features: str = Form(default=""),
    private_verification_clue: str = Form(default=""),
    image: Optional[UploadFile] = File(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    clean_type = report_type.strip().lower()
    if clean_type not in ("lost", "found"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="report_type must be 'lost' or 'found'.")
    if len(item_name.strip()) < 2 or len(description.strip()) < 5:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Provide a valid item name and description.")

    if not image or not image.filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Item photo is required for visual AI matching (35% weight).",
        )
    image_path, image_signature = await save_validated_image(image)

    lat, lon = resolve_coordinates(location_name, latitude, longitude)
    report = ItemReport(
        user_id=current_user.id,
        report_type=clean_type,
        item_name=item_name.strip(),
        description=description.strip(),
        category=category.strip(),
        event_date=event_date.strip(),
        event_time=event_time.strip(),
        location_name=location_name.strip(),
        latitude=lat,
        longitude=lon,
        distinguishing_features=distinguishing_features.strip(),
        private_verification_clue=private_verification_clue.strip(),
        image_path=image_path,
        image_signature=image_signature,
        status="open",
        workflow_stage=1 if clean_type == "lost" else 2,
        is_demo=False,
    )
    db.add(report)
    db.commit()
    db.refresh(report)

    matches = await run_matching_for_report(db, report)
    db.refresh(report)

    return {
        "report": _to_report_public(report, current_user),
        "matches_found": len(matches),
        "matches": [_to_match_detail(db, m, current_user) for m in matches],
    }


@router.get("/reports/{report_id}", response_model=ItemReportPublic)
def get_report(
    report_id: int,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    report = db.query(ItemReport).filter(ItemReport.id == report_id).first()
    if not report:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Item report not found.")
    return _to_report_public(report, current_user)


@router.get("/matches", response_model=List[MatchDetail])
def list_matches(
    is_demo: Optional[bool] = None,
    status_filter: Optional[str] = Query(default=None, alias="status"),
    mine_only: bool = False,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    q = db.query(MatchRecord)
    if is_demo is not None:
        q = q.filter(MatchRecord.is_demo == is_demo)
    if status_filter and status_filter.lower() != "all":
        q = q.filter(MatchRecord.status == status_filter)

    matches = q.order_by(MatchRecord.overall_confidence.desc()).all()
    if mine_only:
        if not current_user:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sign in to view your matches.")
        matches = [
            m
            for m in matches
            if m.lost_item.user_id == current_user.id or m.found_item.user_id == current_user.id
        ]

    return [_to_match_detail(db, m, current_user) for m in matches]


@router.get("/matches/{match_id}", response_model=MatchDetail)
def get_match(
    match_id: int,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    match = db.query(MatchRecord).filter(MatchRecord.id == match_id).first()
    if not match:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Match not found.")
    return _to_match_detail(db, match, current_user)


@router.post("/matches/recompute")
async def recompute_matches(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    open_lost = (
        db.query(ItemReport)
        .filter(ItemReport.report_type == "lost", ItemReport.status.notin_(["recovered", "closed"]))
        .all()
    )
    total_touched = 0
    for lost in open_lost:
        res = await run_matching_for_report(db, lost)
        total_touched += len(res)
    return {"status": "recomputed", "matches_evaluated": total_touched}


@router.get("/verification", response_model=List[VerificationPublic])
def list_verifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(VerificationSession).order_by(VerificationSession.updated_at.desc()).all()
    if current_user.role == "admin":
        return [_to_verification_public(v) for v in q]
    filtered = [
        v
        for v in q
        if v.claimant_user_id == current_user.id
        or v.match.lost_item.user_id == current_user.id
        or v.match.found_item.user_id == current_user.id
    ]
    return [_to_verification_public(v) for v in filtered]


@router.post("/verification/{match_id}/start", response_model=VerificationPublic)
def start_verification(
    match_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    match = db.query(MatchRecord).filter(MatchRecord.id == match_id).first()
    if not match:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Match not found.")

    existing = (
        db.query(VerificationSession)
        .filter(
            VerificationSession.match_id == match_id,
            VerificationSession.claimant_user_id == current_user.id,
        )
        .first()
    )
    if existing:
        return _to_verification_public(existing)

    questions = generate_verification_questions(match)
    ver = VerificationSession(
        match_id=match_id,
        claimant_user_id=current_user.id,
        status="in_progress",
        questions_json=json.dumps(questions),
        claimant_answers_json="{}",
    )
    db.add(ver)
    if match.workflow_stage < 9:
        match.workflow_stage = 9
        match.status = "verifying"
        match.lost_item.status = "pending_verification"
        match.lost_item.workflow_stage = 9
        match.found_item.status = "pending_verification"
        match.found_item.workflow_stage = 9
        record_workflow_event(
            db,
            match.id,
            9,
            "Detective AI",
            f"Confidential verification questions issued to {current_user.full_name}.",
        )
    db.commit()
    db.refresh(ver)
    return _to_verification_public(ver)


@router.post("/verification/{match_id}/submit", response_model=VerificationPublic)
async def submit_verification(
    match_id: int,
    payload: VerificationSubmit,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    match = db.query(MatchRecord).filter(MatchRecord.id == match_id).first()
    if not match:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Match not found.")

    ver = (
        db.query(VerificationSession)
        .filter(
            VerificationSession.match_id == match_id,
            VerificationSession.claimant_user_id == current_user.id,
        )
        .first()
    )
    if not ver:
        questions = generate_verification_questions(match)
        ver = VerificationSession(
            match_id=match_id,
            claimant_user_id=current_user.id,
            questions_json=json.dumps(questions),
        )
        db.add(ver)
        db.flush()

    score, summary = await evaluate_verification_answers(match, payload.answers)
    ver.claimant_answers_json = json.dumps(payload.answers)
    ver.ai_assessment_score = score
    ver.ai_assessment_summary = summary
    # CRITICAL RULE: Never auto-approve ownership based on AI confidence alone!
    ver.status = "submitted_for_review"

    match.status = "awaiting_review"
    match.workflow_stage = 10
    match.lost_item.status = "pending_verification"
    match.lost_item.workflow_stage = 10
    match.found_item.status = "pending_verification"
    match.found_item.workflow_stage = 10

    record_workflow_event(
        db,
        match.id,
        10,
        current_user.full_name,
        f"Verification submitted (advisory AI alignment: {score}%). Pending human/admin review.",
    )

    # Notify admins and the finder
    admins = db.query(User).filter(User.role == "admin").all()
    notified_ids = set()
    for admin in admins:
        notified_ids.add(admin.id)
        db.add(
            Notification(
                user_id=admin.id,
                match_id=match.id,
                category="verification",
                title=f"Verification Review Needed: Match #{match.id}",
                message=f"{current_user.full_name} submitted proof for {match.lost_item.item_name} (advisory score {score}%).",
            )
        )
    if match.found_item.user_id not in notified_ids and match.found_item.user_id != current_user.id:
        db.add(
            Notification(
                user_id=match.found_item.user_id,
                match_id=match.id,
                category="verification",
                title=f"Claimant Verification Submitted for {match.found_item.item_name}",
                message="A claimant answered Detective AI's verification check. Review is in progress.",
            )
        )

    db.commit()
    db.refresh(ver)
    return _to_verification_public(ver)


@router.post("/verification/{session_id}/review", response_model=VerificationPublic)
def review_verification(
    session_id: int,
    payload: VerificationReview,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ver = db.query(VerificationSession).filter(VerificationSession.id == session_id).first()
    if not ver:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Verification session not found.")

    match = ver.match
    is_finder = match.found_item.user_id == current_user.id and ver.claimant_user_id != current_user.id
    if current_user.role != "admin" and not is_finder:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only an administrator or the independent finder can approve/reject ownership.",
        )

    ver.reviewed_by = current_user.id
    ver.reviewer_notes = payload.reviewer_notes.strip()
    ver.recovery_location = payload.recovery_location.strip() or "Central Security Desk - Building A"

    if payload.decision == "approve":
        ver.status = "approved"
        ver.recovery_code = f"REC-{secrets.token_hex(3).upper()}"
        match.status = "confirmed"
        match.workflow_stage = 11
        match.lost_item.status = "verified"
        match.lost_item.workflow_stage = 11
        match.found_item.status = "verified"
        match.found_item.workflow_stage = 11

        record_workflow_event(
            db,
            match.id,
            11,
            current_user.full_name,
            f"Ownership confirmed. Safe recovery code {ver.recovery_code} issued at {ver.recovery_location}.",
        )
        db.add(
            Notification(
                user_id=ver.claimant_user_id,
                match_id=match.id,
                category="recovery",
                title=f"Ownership Approved! Recovery Code: {ver.recovery_code}",
                message=(
                    f"Present code {ver.recovery_code} at {ver.recovery_location} to safely retrieve "
                    f"{match.lost_item.item_name}."
                ),
            )
        )
    else:
        ver.status = "rejected"
        match.status = "rejected"
        record_workflow_event(
            db,
            match.id,
            10,
            current_user.full_name,
            f"Verification rejected: {ver.reviewer_notes or 'Insufficient proof of ownership.'}",
        )
        db.add(
            Notification(
                user_id=ver.claimant_user_id,
                match_id=match.id,
                category="verification",
                title=f"Verification Declined for Match #{match.id}",
                message=ver.reviewer_notes or "Claim could not be verified with the provided details.",
            )
        )

    db.commit()
    db.refresh(ver)
    return _to_verification_public(ver)


@router.post("/verification/{session_id}/recover", response_model=VerificationPublic)
def mark_recovered(
    session_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ver = db.query(VerificationSession).filter(VerificationSession.id == session_id).first()
    if not ver:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Verification session not found.")

    match = ver.match
    allowed = (
        current_user.role == "admin"
        or ver.claimant_user_id == current_user.id
        or match.found_item.user_id == current_user.id
    )
    if not allowed:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to close this recovery.")
    if ver.status != "approved":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Ownership must be reviewed and approved before marking as recovered.",
        )

    match.status = "recovered"
    match.workflow_stage = 12
    match.lost_item.status = "recovered"
    match.lost_item.workflow_stage = 12
    match.found_item.status = "recovered"
    match.found_item.workflow_stage = 12

    record_workflow_event(
        db,
        match.id,
        12,
        current_user.full_name,
        f"Item safely handed over using code {ver.recovery_code} and marked RECOVERED.",
    )

    for uid in {ver.claimant_user_id, match.found_item.user_id}:
        db.add(
            Notification(
                user_id=uid,
                match_id=match.id,
                category="recovery",
                title=f"Case Closed: {match.lost_item.item_name} Recovered!",
                message=f"Handoff verified with code {ver.recovery_code}. Thank you for using THE LOST & FOUND DETECTIVE.",
            )
        )

    db.commit()
    db.refresh(ver)
    return _to_verification_public(ver)


@router.get("/notifications", response_model=List[NotificationPublic])
def list_notifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc())
        .all()
    )
    return [
        NotificationPublic(
            id=n.id,
            match_id=n.match_id,
            title=n.title,
            message=n.message,
            category=n.category,
            is_read=n.is_read,
            created_at=n.created_at,
        )
        for n in items
    ]


@router.post("/notifications/{notif_id}/read")
def mark_notification_read(
    notif_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    notif = (
        db.query(Notification)
        .filter(Notification.id == notif_id, Notification.user_id == current_user.id)
        .first()
    )
    if not notif:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found.")
    notif.is_read = True
    db.commit()
    return {"status": "read"}


@router.post("/notifications/read-all")
def mark_all_notifications_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(Notification).filter(Notification.user_id == current_user.id, Notification.is_read == False).update(
        {"is_read": True}
    )
    db.commit()
    return {"status": "all_read"}


@router.get("/detective/history")
def get_chat_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    msgs = (
        db.query(ChatMessage)
        .filter(ChatMessage.user_id == current_user.id)
        .order_by(ChatMessage.created_at.asc())
        .limit(60)
        .all()
    )
    return [
        {"id": m.id, "role": m.role, "content": m.content, "created_at": m.created_at}
        for m in msgs
    ]


@router.post("/detective/chat", response_model=DetectiveChatResponse)
async def detective_chat(
    payload: DetectiveChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await handle_chat(db, current_user.id, payload.message, payload.match_id)


@router.delete("/detective/history")
def clear_chat_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(ChatMessage).filter(ChatMessage.user_id == current_user.id).delete()
    db.commit()
    return {"status": "cleared"}


@router.get("/analytics/dashboard")
def dashboard_analytics(
    is_demo: Optional[bool] = None,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    rep_q = db.query(ItemReport)
    match_q = db.query(MatchRecord)
    if is_demo is not None:
        rep_q = rep_q.filter(ItemReport.is_demo == is_demo)
        match_q = match_q.filter(MatchRecord.is_demo == is_demo)

    reports = rep_q.order_by(ItemReport.created_at.desc()).all()
    matches = match_q.order_by(MatchRecord.overall_confidence.desc()).all()

    total_lost = sum(1 for r in reports if r.report_type == "lost")
    total_found = sum(1 for r in reports if r.report_type == "found")
    potential_matches = sum(1 for m in matches if m.status in ("potential", "verifying"))
    pending_verification = sum(1 for m in matches if m.status in ("verifying", "awaiting_review"))
    recovered_items = sum(1 for m in matches if m.status == "recovered")

    category_counts: Dict[str, Dict[str, int]] = {}
    for r in reports:
        bucket = category_counts.setdefault(r.category, {"lost": 0, "found": 0, "total": 0})
        bucket[r.report_type] += 1
        bucket["total"] += 1

    categories = [
        {"category": k, **v}
        for k, v in sorted(category_counts.items(), key=lambda item: item[1]["total"], reverse=True)
    ]

    confidence_buckets = [
        {"range": "90-100%", "count": sum(1 for m in matches if m.overall_confidence >= 90)},
        {"range": "75-89%", "count": sum(1 for m in matches if 75 <= m.overall_confidence < 90)},
        {"range": "60-74%", "count": sum(1 for m in matches if 60 <= m.overall_confidence < 75)},
        {"range": "<60%", "count": sum(1 for m in matches if m.overall_confidence < 60)},
    ]

    unread_notifications = 0
    if current_user:
        unread_notifications = (
            db.query(Notification)
            .filter(Notification.user_id == current_user.id, Notification.is_read == False)
            .count()
        )

    return {
        "metrics": {
            "total_lost": total_lost,
            "total_found": total_found,
            "potential_matches": potential_matches,
            "pending_verification": pending_verification,
            "recovered_items": recovered_items,
            "unread_notifications": unread_notifications,
        },
        "categories": categories,
        "confidence_distribution": confidence_buckets,
        "recent_reports": [_to_report_public(r, current_user) for r in reports[:6]],
        "top_matches": [_to_match_detail(db, m, current_user) for m in matches[:5]],
        "demo_report_count": sum(1 for r in reports if r.is_demo),
        "live_report_count": sum(1 for r in reports if not r.is_demo),
    }


@router.get("/admin/overview")
def admin_overview(
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    users = db.query(User).order_by(User.created_at.desc()).all()
    verifications = db.query(VerificationSession).order_by(VerificationSession.updated_at.desc()).all()
    matches = db.query(MatchRecord).order_by(MatchRecord.created_at.desc()).all()

    return {
        "users": [_to_user_public(u) for u in users],
        "verifications": [_to_verification_public(v) for v in verifications],
        "matches": [_to_match_detail(db, m, _) for m in matches],
    }


@router.post("/discovery/search")
async def ai_discovery_search(
    description: str = Form(...),
    category: str = Form(default="Electronics"),
    event_date: str = Form(default="2026-12-09"),
    location_name: str = Form(default="Central Library"),
    distinguishing_features: str = Form(default=""),
    item_name: str = Form(default=""),
    image: Optional[UploadFile] = File(default=None),
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    sig = {}
    visual_analysis = None
    tmp_path = None
    try:
        if image and image.filename:
            ext = "." + image.filename.rsplit(".", 1)[-1].lower() if "." in image.filename else ".png"
            raw_bytes = await image.read()
            tmp_path = UPLOADS_DIR / f"tmp_disc_{uuid.uuid4().hex}{ext}"
            _validate_and_save_bytes(image.filename, raw_bytes, tmp_path)
            sig = await analyze_image_understanding(tmp_path)
            visual_analysis = sig.get("visual_analysis")

        lat, lon = resolve_coordinates(location_name, None, None)
        query_report = ItemReport(
            id=0,
            user_id=current_user.id if current_user else 0,
            report_type="lost",
            item_name=item_name.strip() or f"{category} Query",
            description=description.strip(),
            category=category.strip(),
            event_date=event_date.strip(),
            event_time="12:00",
            location_name=location_name.strip(),
            latitude=lat,
            longitude=lon,
            distinguishing_features=distinguishing_features.strip(),
            image_path="",
            image_signature=json.dumps(sig),
        )

        found_items = (
            db.query(ItemReport)
            .filter(ItemReport.report_type == "found", ItemReport.status.notin_(["recovered", "closed"]))
            .all()
        )
        ranked = []
        for found in found_items:
            scored = await score_pair(query_report, found)
            recs = [
                "File an official Lost Item report to lock in automated alerts"
                if scored["overall_confidence"] < 65
                else "Potential similarity match found — submit Lost Report & start Detective AI Verification",
            ]
            if scored.get("conflicts"):
                recs.append("Review flagged conflict(s) carefully before claiming ownership")

            ranked.append(
                {
                    "found_item": _to_report_public(found, current_user),
                    "similarity_score": scored["overall_confidence"],
                    "visual_score": scored["visual_score"],
                    "semantic_score": scored["semantic_score"],
                    "feature_score": scored["feature_score"],
                    "location_score": scored["location_score"],
                    "time_score": scored["time_score"],
                    "analysis_mode": scored["analysis_mode"],
                    "explanations": scored["reasons"],
                    "conflicts": scored["conflicts"],
                    "distance_km": scored["distance_km"],
                    "time_gap_hours": scored["time_gap_hours"],
                    "is_verified_ownership": False,
                    "recommended_actions": recs,
                }
            )
    finally:
        if tmp_path:
            tmp_path.unlink(missing_ok=True)

    ranked.sort(key=lambda r: r["similarity_score"], reverse=True)
    return {
        "processing_steps": [
            {"step": "Query & Image Validation", "status": "completed"},
            {"step": "Visual Object Understanding", "status": "completed" if visual_analysis else "skipped"},
            {"step": "5-Signal Similarity & Conflict Scan", "status": "completed"},
            {"step": "Candidate Ranking (Unverified Similarity)", "status": "completed"},
        ],
        "identified_characteristics": visual_analysis,
        "total_candidates_scanned": len(ranked),
        "candidates": ranked[:6],
    }


@router.post("/ai-lab/evaluate")
async def run_ai_lab_benchmark(
    threshold: float = Query(default=60.0, ge=10.0, le=95.0),
    db: Session = Depends(get_db),
):
    return await run_benchmark_evaluation(db, threshold=threshold)


@router.get("/ai-lab/history")
def get_ai_lab_history(db: Session = Depends(get_db)):
    runs = db.query(EvalRun).order_by(EvalRun.created_at.desc()).limit(20).all()
    return [
        {
            "id": r.id,
            "run_name": r.run_name,
            "threshold": r.threshold,
            "total_cases": r.total_cases,
            "tp": r.tp,
            "fp": r.fp,
            "tn": r.tn,
            "fn": r.fn,
            "precision": r.precision,
            "recall": r.recall,
            "f1_score": r.f1_score,
            "analysis_mode": r.analysis_mode,
            "created_at": r.created_at,
        }
        for r in runs
    ]


@router.post("/ai-lab/compare-custom")
async def compare_custom_lab_pair(
    lost_description: str = Form(...),
    lost_category: str = Form(default="Electronics"),
    lost_location: str = Form(default="Central Library"),
    lost_features: str = Form(default=""),
    found_description: str = Form(...),
    found_category: str = Form(default="Electronics"),
    found_location: str = Form(default="Central Library"),
    found_features: str = Form(default=""),
    expected_match: bool = Form(default=True),
    threshold: float = Form(default=60.0),
    lost_image: Optional[UploadFile] = File(default=None),
    found_image: Optional[UploadFile] = File(default=None),
):
    tmp_files = []
    try:
        sig_l, sig_f = {}, {}
        if lost_image and lost_image.filename:
            ext = "." + lost_image.filename.rsplit(".", 1)[-1].lower() if "." in lost_image.filename else ".png"
            p = UPLOADS_DIR / f"tmp_lab_l_{uuid.uuid4().hex}{ext}"
            _validate_and_save_bytes(lost_image.filename, await lost_image.read(), p)
            tmp_files.append(p)
            sig_l = await analyze_image_understanding(p)
        if found_image and found_image.filename:
            ext = "." + found_image.filename.rsplit(".", 1)[-1].lower() if "." in found_image.filename else ".png"
            p = UPLOADS_DIR / f"tmp_lab_f_{uuid.uuid4().hex}{ext}"
            _validate_and_save_bytes(found_image.filename, await found_image.read(), p)
            tmp_files.append(p)
            sig_f = await analyze_image_understanding(p)

        lat_l, lon_l = resolve_coordinates(lost_location, None, None)
        lat_f, lon_f = resolve_coordinates(found_location, None, None)
        rep_l = ItemReport(
            id=0,
            user_id=0,
            report_type="lost",
            item_name=f"Test Lost ({lost_category})",
            description=lost_description,
            category=lost_category,
            event_date="2026-12-09",
            event_time="10:00",
            location_name=lost_location,
            latitude=lat_l,
            longitude=lon_l,
            distinguishing_features=lost_features,
            image_signature=json.dumps(sig_l),
        )
        rep_f = ItemReport(
            id=0,
            user_id=0,
            report_type="found",
            item_name=f"Test Found ({found_category})",
            description=found_description,
            category=found_category,
            event_date="2026-12-09",
            event_time="11:30",
            location_name=found_location,
            latitude=lat_f,
            longitude=lon_f,
            distinguishing_features=found_features,
            image_signature=json.dumps(sig_f),
        )
        scored = await score_pair(rep_l, rep_f)
        predicted = scored["overall_confidence"] >= threshold
        return {
            "expected_match": expected_match,
            "predicted_match": predicted,
            "correct": predicted == expected_match,
            "threshold": threshold,
            "lost_visual": sig_l.get("visual_analysis"),
            "found_visual": sig_f.get("visual_analysis"),
            **scored,
        }
    finally:
        for f in tmp_files:
            f.unlink(missing_ok=True)
