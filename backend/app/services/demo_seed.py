import json
from pathlib import Path
from PIL import Image, ImageDraw

from sqlalchemy.orm import Session

from ..config import SEED_ASSETS_DIR
from ..models import ItemReport, MatchRecord, Notification, User, VerificationSession
from ..security import hash_password
from .detective_ai import generate_verification_questions
from .images import compute_image_signature
from .matching import score_pair
from .workflow import record_workflow_event


def _draw_smartphone(path: Path, variant: str) -> None:
    img = Image.new("RGB", (360, 270), (14, 21, 40) if variant == "lost" else (18, 26, 46))
    d = ImageDraw.Draw(img)
    # Desk gradient surface
    d.rectangle([0, 175, 360, 270], fill=(24, 34, 60) if variant == "lost" else (30, 40, 66))
    # Phone chassis
    d.rounded_rectangle([120, 32, 240, 238], radius=18, fill=(28, 32, 42), outline=(96, 165, 250), width=3)
    # Screen glow
    d.rounded_rectangle([128, 44, 232, 224], radius=12, fill=(17, 29, 58))
    d.ellipse([142, 74, 218, 150], fill=(34, 211, 238))
    d.ellipse([156, 88, 204, 136], fill=(99, 102, 241))
    # Camera / dynamic island bar
    d.rounded_rectangle([160, 50, 200, 58], radius=4, fill=(10, 14, 24))
    if variant == "found":
        # Subtle corner bumper cue
        d.arc([118, 30, 142, 54], 180, 270, fill=(56, 189, 248), width=3)
    img.save(path, format="PNG")


def _draw_backpack(path: Path, variant: str) -> None:
    img = Image.new("RGB", (360, 270), (12, 18, 34) if variant == "lost" else (16, 22, 38))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 188, 360, 270], fill=(22, 30, 52))
    # Handle loop
    d.arc([155, 28, 205, 65], 180, 360, fill=(30, 58, 138), width=8)
    # Main navy backpack body
    d.rounded_rectangle([105, 50, 255, 230], radius=34, fill=(26, 48, 108), outline=(59, 130, 246), width=3)
    # Front zippered pocket
    d.rounded_rectangle([124, 130, 236, 212], radius=16, fill=(20, 38, 88), outline=(96, 165, 250), width=2)
    # Silver zipper line
    d.line([126, 136, 234, 136], fill=(203, 213, 225), width=3)
    # Distinctive orange luggage tag accent
    tag_x = 228 if variant == "lost" else 224
    d.rounded_rectangle([tag_x, 96, tag_x + 18, 128], radius=4, fill=(249, 115, 22))
    img.save(path, format="PNG")


def _draw_watch(path: Path, variant: str) -> None:
    img = Image.new("RGB", (360, 270), (15, 19, 32) if variant == "lost" else (19, 24, 38))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 185, 360, 270], fill=(28, 33, 50))
    # Brown leather straps
    d.rounded_rectangle([156, 24, 204, 246], radius=8, fill=(120, 68, 38), outline=(161, 98, 60), width=2)
    # Brushed silver watch case
    d.ellipse([122, 76, 238, 192], fill=(203, 213, 225), outline=(148, 163, 184), width=4)
    # Deep navy dial
    d.ellipse([134, 88, 226, 180], fill=(15, 23, 42), outline=(56, 189, 248), width=2)
    # Hands
    d.line([180, 134, 180, 102], fill=(248, 250, 252), width=3)
    d.line([180, 134, 204, 146], fill=(34, 211, 238), width=3)
    d.ellipse([176, 130, 184, 138], fill=(168, 85, 247))
    if variant == "found":
        d.rectangle([237, 126, 245, 142], fill=(226, 232, 240))
    img.save(path, format="PNG")


def ensure_seed_assets() -> dict[str, Path]:
    assets = {
        "lost_phone": SEED_ASSETS_DIR / "demo_lost_smartphone.png",
        "found_phone": SEED_ASSETS_DIR / "demo_found_smartphone.png",
        "lost_backpack": SEED_ASSETS_DIR / "demo_lost_backpack.png",
        "found_backpack": SEED_ASSETS_DIR / "demo_found_backpack.png",
        "lost_watch": SEED_ASSETS_DIR / "demo_lost_watch.png",
        "found_watch": SEED_ASSETS_DIR / "demo_found_watch.png",
    }
    if not assets["lost_phone"].exists():
        _draw_smartphone(assets["lost_phone"], "lost")
    if not assets["found_phone"].exists():
        _draw_smartphone(assets["found_phone"], "found")
    if not assets["lost_backpack"].exists():
        _draw_backpack(assets["lost_backpack"], "lost")
    if not assets["found_backpack"].exists():
        _draw_backpack(assets["found_backpack"], "found")
    if not assets["lost_watch"].exists():
        _draw_watch(assets["lost_watch"], "lost")
    if not assets["found_watch"].exists():
        _draw_watch(assets["found_watch"], "found")
    return assets


async def seed_demo_data(db: Session, force: bool = False) -> None:
    """Populate realistic demo users, 3 lost/found pairs, matches, verification queue, and notifications."""
    assets = ensure_seed_assets()

    if not force and db.query(User).filter(User.is_demo == True).count() > 0:
        # Backfill visual_analysis into existing demo signatures if missing
        demo_reports = db.query(ItemReport).filter(ItemReport.is_demo == True).all()
        updated = False
        for rep in demo_reports:
            try:
                sig = json.loads(rep.image_signature or "{}")
            except json.JSONDecodeError:
                sig = {}
            if "visual_analysis" not in sig and rep.image_path:
                img_file = SEED_ASSETS_DIR / Path(rep.image_path).name
                if img_file.exists():
                    rep.image_signature = json.dumps(compute_image_signature(img_file))
                    updated = True
        if updated:
            db.commit()
        return

    if force:
        db.query(VerificationSession).delete()
        db.query(Notification).delete()
        db.query(MatchRecord).delete()
        db.query(ItemReport).filter(ItemReport.is_demo == True).delete()
        db.query(User).filter(User.is_demo == True).delete()
        db.commit()

    demo_user = User(
        full_name="Alex Mercer",
        email="alex.mercer@campus.edu",
        password_hash=hash_password("Detective2026!"),
        role="user",
        phone="+1-555-0142",
        campus_zone="Central Library",
        bio="Graduate Robotics Student (Demo Account)",
        is_demo=True,
    )
    demo_finder = User(
        full_name="Maya Lin",
        email="maya.lin@campus.edu",
        password_hash=hash_password("Detective2026!"),
        role="user",
        phone="+1-555-0188",
        campus_zone="Student Union",
        bio="Campus Security Volunteer (Demo Finder)",
        is_demo=True,
    )
    demo_admin = User(
        full_name="Chief Inspector Vance",
        email="admin@detective.ai",
        password_hash=hash_password("AdminDetective2026!"),
        role="admin",
        phone="+1-555-0100",
        campus_zone="Security Desk",
        bio="Lost & Found Operations Reviewer (Demo Admin)",
        is_demo=True,
    )
    db.add_all([demo_user, demo_finder, demo_admin])
    db.flush()

    specs = [
        # Pair 1: Smartphone (High confidence match, awaiting user verification)
        dict(
            user_id=demo_user.id,
            report_type="lost",
            item_name="iPhone 15 Pro (Midnight Titanium)",
            description="Lost my dark titanium iPhone 15 Pro in a slim clear MagSafe bumper case with cyan lockscreen wallpaper.",
            category="Electronics",
            event_date="2026-12-08",
            event_time="14:30",
            location_name="Central Library - 2nd Floor Study Lounge",
            latitude=37.7749,
            longitude=-122.4194,
            distinguishing_features="Hairline scratch near USB-C port, clear MagSafe case, cyan orb lockscreen.",
            private_verification_clue="Lockscreen wallpaper shows a golden retriever puppy named Pixel; tiny star sticker inside SIM card tray.",
            image_key="lost_phone",
            status="matched",
            workflow_stage=8,
        ),
        dict(
            user_id=demo_finder.id,
            report_type="found",
            item_name="Dark Titanium Smartphone in Clear Case",
            description="Found a midnight black iPhone smartphone inside a transparent MagSafe case on a library study desk.",
            category="Electronics",
            event_date="2026-12-08",
            event_time="15:45",
            location_name="Central Library - East Reading Wing",
            latitude=37.7751,
            longitude=-122.4191,
            distinguishing_features="Minor scuff near bottom charging port, glowing blue/cyan orb lockscreen.",
            private_verification_clue="Golden retriever puppy wallpaper on lockscreen and small star sticker visible inside SIM tray.",
            image_key="found_phone",
            status="matched",
            workflow_stage=8,
        ),
        # Pair 2: Backpack (Already submitted for admin review - Stage 10!)
        dict(
            user_id=demo_user.id,
            report_type="lost",
            item_name="Navy Tech Commuter Backpack",
            description="Lost dark navy water-resistant commuter backpack with silver front zipper and bright orange luggage tag.",
            category="Bags & Luggage",
            event_date="2026-12-07",
            event_time="18:10",
            location_name="Student Union Cafeteria",
            latitude=37.7762,
            longitude=-122.4178,
            distinguishing_features="Orange rubberized tag on right strap, silver front pocket zipper.",
            private_verification_clue="Inside front zipper pocket there is a red aluminum carabiner and a silver fountain pen.",
            image_key="lost_backpack",
            status="pending_verification",
            workflow_stage=10,
        ),
        dict(
            user_id=demo_finder.id,
            report_type="found",
            item_name="Dark Blue Laptop Daypack with Orange Tag",
            description="Found a navy laptop backpack left near Student Union seating with a silver zipper and orange side tag.",
            category="Bags & Luggage",
            event_date="2026-12-07",
            event_time="19:00",
            location_name="Student Union Atrium",
            latitude=37.7760,
            longitude=-122.4175,
            distinguishing_features="Orange tag attached on upper right side, padded laptop sleeve.",
            private_verification_clue="Front pocket holds a red aluminum carabiner and a silver fountain pen.",
            image_key="found_backpack",
            status="pending_verification",
            workflow_stage=10,
        ),
        # Pair 3: Watch (Potential match ready to explore)
        dict(
            user_id=demo_user.id,
            report_type="lost",
            item_name="Silver Chronograph Watch (Brown Leather Strap)",
            description="Misplaced brushed stainless steel wristwatch with dark navy dial and brown leather band after gym.",
            category="Accessories & Watches",
            event_date="2026-12-06",
            event_time="11:15",
            location_name="Sports Complex Locker Corridor",
            latitude=37.7731,
            longitude=-122.4235,
            distinguishing_features="Dark navy face, cyan second hand, brown stitched leather strap.",
            private_verification_clue="Case back engraving reads 'AM-2024' with serial ending 8842.",
            image_key="lost_watch",
            status="matched",
            workflow_stage=8,
        ),
        dict(
            user_id=demo_finder.id,
            report_type="found",
            item_name="Stainless Steel Wristwatch with Brown Band",
            description="Turned in a silver analog wristwatch with deep blue face and brown leather strap near sports complex bench.",
            category="Accessories & Watches",
            event_date="2026-12-06",
            event_time="12:40",
            location_name="Sports Complex Main Entrance",
            latitude=37.7733,
            longitude=-122.4232,
            distinguishing_features="Brushed silver bezel, dark blue dial, purple center pin.",
            private_verification_clue="Rear engraving says AM-2024 and serial ends in 8842.",
            image_key="found_watch",
            status="matched",
            workflow_stage=8,
        ),
    ]

    reports: list[ItemReport] = []
    for sp in specs:
        asset_path = assets[sp.pop("image_key")]
        sig = compute_image_signature(asset_path)
        rep = ItemReport(
            **sp,
            image_path=f"/seed_assets/{asset_path.name}",
            image_signature=json.dumps(sig),
            is_demo=True,
        )
        db.add(rep)
        reports.append(rep)

    db.flush()

    pairs = [
        (reports[0], reports[1], "potential", 8),
        (reports[2], reports[3], "awaiting_review", 10),
        (reports[4], reports[5], "potential", 8),
    ]

    created_matches: list[MatchRecord] = []
    for lost_item, found_item, m_status, stage in pairs:
        scored = await score_pair(lost_item, found_item)
        match = MatchRecord(
            lost_item_id=lost_item.id,
            found_item_id=found_item.id,
            visual_score=scored["visual_score"],
            semantic_score=scored["semantic_score"],
            location_score=scored["location_score"],
            time_score=scored["time_score"],
            overall_confidence=scored["overall_confidence"],
            analysis_mode=scored["analysis_mode"],
            reasons_json=json.dumps(scored["reasons"]),
            status=m_status,
            workflow_stage=stage,
            is_demo=True,
        )
        db.add(match)
        db.flush()
        created_matches.append(match)

        record_workflow_event(db, match.id, 1, lost_item.owner.full_name, f"Demo lost report submitted: {lost_item.item_name}")
        record_workflow_event(db, match.id, 2, found_item.owner.full_name, f"Demo found report submitted: {found_item.item_name}")
        record_workflow_event(db, match.id, 3, "Matching Engine", f"Visual similarity scored {scored['visual_score']}%.")
        record_workflow_event(db, match.id, 4, "Matching Engine", f"Semantic similarity scored {scored['semantic_score']}%.")
        record_workflow_event(db, match.id, 5, "Matching Engine", f"Geo {scored['location_score']}% / Time {scored['time_score']}%.")
        record_workflow_event(db, match.id, 6, "Matching Engine", f"Overall confidence: {scored['overall_confidence']}%.")
        record_workflow_event(db, match.id, 7, "Detective AI", f"Potential match #{match.id} identified.")
        record_workflow_event(db, match.id, 8, "Notification Service", "Demo match notifications created.")

        if stage >= 10:
            record_workflow_event(db, match.id, 9, "Detective AI", "Claimant completed confidential verification prompts.")
            record_workflow_event(db, match.id, 10, "Review Queue", "Awaiting Chief Inspector Vance confirmation.")

    # Pre-seed a pending verification review for Pair 2 (Backpack) so Admin Dashboard & Verification work out of the box
    backpack_match = created_matches[1]
    qs = generate_verification_questions(backpack_match)
    ver = VerificationSession(
        match_id=backpack_match.id,
        claimant_user_id=demo_user.id,
        status="submitted_for_review",
        questions_json=json.dumps(qs),
        claimant_answers_json=json.dumps(
            {
                "q1": "Inside the front zippered pocket I kept a red aluminum carabiner and a silver fountain pen.",
                "q2": "It has a bright orange rubber tag clipped on the right side and a silver front zipper.",
                "q3": "I left it near the Student Union cafeteria tables around 6:10 PM on Dec 7.",
            }
        ),
        ai_assessment_score=89.5,
        ai_assessment_summary=(
            "Advisory verification match: 89.5% alignment with sealed finder details (deterministic fallback). "
            "Human reviewer confirmation required before releasing recovery code."
        ),
    )
    db.add(ver)

    db.add_all(
        [
            Notification(
                user_id=demo_user.id,
                match_id=created_matches[0].id,
                category="match",
                title=f"[DEMO] Match Found: {reports[0].item_name} ({created_matches[0].overall_confidence}%)",
                message="Detective AI paired your lost smartphone with a found report at Central Library. Complete verification to recover.",
                is_read=False,
            ),
            Notification(
                user_id=demo_user.id,
                match_id=created_matches[1].id,
                category="verification",
                title="[DEMO] Backpack Verification Awaiting Admin Review",
                message="Your verification responses for Navy Tech Commuter Backpack are queued at Stage 10 (Review & Confirmation).",
                is_read=False,
            ),
            Notification(
                user_id=demo_admin.id,
                match_id=created_matches[1].id,
                category="verification",
                title="[DEMO] Ownership Review Required: Match #2",
                message="Alex Mercer submitted ownership proof for Navy Tech Commuter Backpack (89.5% advisory score).",
                is_read=False,
            ),
        ]
    )

    db.commit()
