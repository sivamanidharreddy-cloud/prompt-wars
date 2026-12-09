import io
import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

# Use an isolated test SQLite database
TEST_DB_PATH = BACKEND_DIR / "test_suite.db"
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB_PATH.as_posix()}"

from app.main import app  # noqa: E402
from app.database import Base, engine  # noqa: E402
from app.models import ItemReport  # noqa: E402
from app.security import hash_password, verify_password  # noqa: E402
from app.services.images import compute_image_signature  # noqa: E402
from app.services.matching import compute_time_similarity, haversine_km  # noqa: E402


def _make_png_bytes(color=(30, 80, 180)) -> bytes:
    img = Image.new("RGB", (120, 120), color)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


@pytest.fixture(scope="module")
def client():
    if TEST_DB_PATH.exists():
        TEST_DB_PATH.unlink()
    Base.metadata.create_all(bind=engine)
    with TestClient(app) as c:
        yield c
    engine.dispose()
    if TEST_DB_PATH.exists():
        TEST_DB_PATH.unlink()


def test_haversine_unit():
    assert haversine_km(37.7749, -122.4194, 37.7749, -122.4194) == 0.0
    dist = haversine_km(37.7749, -122.4194, 37.7762, -122.4178)
    assert 0.1 < dist < 0.3


def test_password_hashing_unit():
    hashed = hash_password("SecretPass99!")
    assert hashed.startswith("scrypt$")
    assert verify_password("SecretPass99!", hashed) is True
    assert verify_password("WrongPass!", hashed) is False


def test_time_similarity_discrepancy_unit():
    lost = ItemReport(event_date="2026-12-09", event_time="15:00")
    found_after = ItemReport(event_date="2026-12-09", event_time="16:00")
    found_days_before = ItemReport(event_date="2026-12-04", event_time="10:00")

    score_ok, gap_ok, _ = compute_time_similarity(lost, found_after)
    score_bad, _, note_bad = compute_time_similarity(lost, found_days_before)
    assert score_ok > 90.0
    assert gap_ok == 1.0
    assert score_bad < 25.0
    assert "discrepancy" in note_bad


def test_health_and_demo_seed(client: TestClient):
    res = client.get("/api/health")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "ok"
    assert data["ai_mode"] in ("deterministic_fallback", "gemini_vision", "openai_vision")

    matches_res = client.get("/api/matches?is_demo=true")
    assert matches_res.status_code == 200
    matches = matches_res.json()
    assert len(matches) >= 3
    # Verify ranked highest to lowest
    confidences = [m["overall_confidence"] for m in matches]
    assert confidences == sorted(confidences, reverse=True)
    # Verify private verification clues are NEVER leaked publicly
    for m in matches:
        assert m["lost_item"]["private_verification_clue"] is None
        assert m["found_item"]["private_verification_clue"] is None


def test_auth_register_login_and_validation(client: TestClient):
    # Unauthenticated access to protected route fails
    assert client.get("/api/auth/me").status_code == 401

    reg = client.post(
        "/api/auth/register",
        json={
            "full_name": "Test Owner",
            "email": "owner@test.edu",
            "password": "Password123!",
            "campus_zone": "Central Library",
        },
    )
    assert reg.status_code == 201
    assert reg.json()["user"]["email"] == "owner@test.edu"

    # Duplicate email rejected
    dup = client.post(
        "/api/auth/register",
        json={"full_name": "Dup", "email": "owner@test.edu", "password": "Password123!"},
    )
    assert dup.status_code == 409

    # Wrong password rejected
    bad_login = client.post(
        "/api/auth/login",
        json={"email": "owner@test.edu", "password": "WrongPassword"},
    )
    assert bad_login.status_code == 401


def test_full_lost_found_matching_verification_and_recovery(client: TestClient):
    # Register owner & finder
    owner_login = client.post(
        "/api/auth/login",
        json={"email": "owner@test.edu", "password": "Password123!"},
    ).json()
    owner_headers = {"Authorization": f"Bearer {owner_login['access_token']}"}

    finder_reg = client.post(
        "/api/auth/register",
        json={"full_name": "Test Finder", "email": "finder@test.edu", "password": "Password123!"},
    ).json()
    finder_headers = {"Authorization": f"Bearer {finder_reg['access_token']}"}

    # Missing image upload rejected
    missing_upload = client.post(
        "/api/reports",
        headers=owner_headers,
        data={
            "report_type": "lost",
            "item_name": "Missing Photo",
            "description": "Testing compulsory image validation",
            "category": "Electronics",
            "event_date": "2026-12-09",
            "event_time": "10:00",
            "location_name": "Central Library",
        },
    )
    assert missing_upload.status_code == 400

    # Invalid image upload rejected
    bad_upload = client.post(
        "/api/reports",
        headers=owner_headers,
        data={
            "report_type": "lost",
            "item_name": "Bad File",
            "description": "Testing invalid image rejection",
            "category": "Electronics",
            "event_date": "2026-12-09",
            "event_time": "10:00",
            "location_name": "Central Library",
        },
        files={"image": ("fake.png", b"not-a-real-png", "image/png")},
    )
    assert bad_upload.status_code == 400

    # Submit valid Lost Report
    png = _make_png_bytes((20, 60, 140))
    lost_res = client.post(
        "/api/reports",
        headers=owner_headers,
        data={
            "report_type": "lost",
            "item_name": "Cobalt Blue Earbuds Case",
            "description": "Lost my cobalt blue wireless earbuds charging case near Central Library.",
            "category": "Electronics",
            "event_date": "2026-12-09",
            "event_time": "09:30",
            "location_name": "Central Library",
            "distinguishing_features": "Small silver scratch on hinge",
            "private_verification_clue": "Sticker of a Saturn planet inside the lid",
        },
        files={"image": ("earbuds_lost.png", png, "image/png")},
    )
    assert lost_res.status_code == 201
    lost_id = lost_res.json()["report"]["id"]

    # Submit matching Found Report
    found_res = client.post(
        "/api/reports",
        headers=finder_headers,
        data={
            "report_type": "found",
            "item_name": "Blue Wireless Earbuds Charging Case",
            "description": "Found cobalt blue wireless earbuds case on a Central Library desk.",
            "category": "Electronics",
            "event_date": "2026-12-09",
            "event_time": "10:15",
            "location_name": "Central Library",
            "distinguishing_features": "Scratch on metallic hinge",
            "private_verification_clue": "Saturn planet sticker inside top lid",
        },
        files={"image": ("earbuds_found.png", png, "image/png")},
    )
    assert found_res.status_code == 201
    payload = found_res.json()
    assert payload["matches_found"] >= 1
    match = payload["matches"][0]
    match_id = match["id"]
    assert match["overall_confidence"] >= 70.0

    # Finder cannot see owner's private clue on public report endpoint
    public_lost = client.get(f"/api/reports/{lost_id}", headers=finder_headers).json()
    assert public_lost["private_verification_clue"] is None

    # Owner receives notification
    notifs = client.get("/api/notifications", headers=owner_headers).json()
    assert any(n["match_id"] == match_id for n in notifs)

    # Owner starts verification -> questions must NOT reveal secret words ("saturn")
    start_ver = client.post(f"/api/verification/{match_id}/start", headers=owner_headers)
    assert start_ver.status_code == 200
    ver_data = start_ver.json()
    assert "saturn" not in str(ver_data["questions"]).lower()

    # Owner submits answers -> NEVER auto-approved!
    sub_ver = client.post(
        f"/api/verification/{match_id}/submit",
        headers=owner_headers,
        json={
            "answers": {
                "q1": "There is a Saturn planet sticker inside the charging lid.",
                "q2": "Small silver scratch near the hinge.",
                "q3": "Central Library around 9:30 AM.",
            }
        },
    )
    assert sub_ver.status_code == 200
    assert sub_ver.json()["status"] == "submitted_for_review"
    session_id = sub_ver.json()["id"]

    # Unauthorized self-approval by owner is rejected (403)
    unauth_rev = client.post(
        f"/api/verification/{session_id}/review",
        headers=owner_headers,
        json={"decision": "approve", "reviewer_notes": "Self approve attempt"},
    )
    assert unauth_rev.status_code == 403

    # Admin approves verification -> generates recovery code (Stage 11)
    admin_login = client.post(
        "/api/auth/login",
        json={"email": "admin@detective.ai", "password": "AdminDetective2026!"},
    ).json()
    admin_headers = {"Authorization": f"Bearer {admin_login['access_token']}"}

    approved = client.post(
        f"/api/verification/{session_id}/review",
        headers=admin_headers,
        json={"decision": "approve", "reviewer_notes": "Verified Saturn sticker clue."},
    )
    assert approved.status_code == 200
    assert approved.json()["status"] == "approved"
    assert approved.json()["recovery_code"].startswith("REC-")

    # Mark as recovered (Stage 12)
    recovered = client.post(f"/api/verification/{session_id}/recover", headers=owner_headers)
    assert recovered.status_code == 200

    match_after = client.get(f"/api/matches/{match_id}", headers=owner_headers).json()
    assert match_after["status"] == "recovered"
    assert match_after["workflow_stage"] == 12


def test_detective_ai_chat_and_analytics(client: TestClient):
    login = client.post(
        "/api/auth/login",
        json={"email": "alex.mercer@campus.edu", "password": "Detective2026!"},
    ).json()
    headers = {"Authorization": f"Bearer {login['access_token']}"}

    chat = client.post(
        "/api/detective/chat",
        headers=headers,
        json={"message": "Explain match #1"},
    )
    assert chat.status_code == 200
    assert "Confidence" in chat.json()["reply"]

    report_help = client.post(
        "/api/detective/chat",
        headers=headers,
        json={"message": "I lost my blue backpack near the student union"},
    )
    assert report_help.status_code == 200
    assert any("/report-lost?" in a["route"] for a in report_help.json()["suggested_actions"])

    analytics = client.get("/api/analytics/dashboard", headers=headers)
    assert analytics.status_code == 200
    assert analytics.json()["metrics"]["total_lost"] >= 3

    # Non-admin cannot reset demo data
    assert client.post("/api/demo/reset").status_code == 401
    assert client.post("/api/demo/reset", headers=headers).status_code == 403


def test_advanced_image_understanding_unit_and_endpoint(client: TestClient, tmp_path: Path):
    # Create a synthetic image with a deep navy center and bright orange accent patch
    from PIL import ImageDraw

    img = Image.new("RGB", (180, 220), (15, 20, 32))
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle([35, 25, 145, 195], radius=18, fill=(24, 52, 128), outline=(200, 210, 230), width=3)
    draw.rectangle([120, 75, 148, 125], fill=(249, 115, 22))
    sample_path = tmp_path / "navy_pack.png"
    img.save(sample_path, format="PNG")

    sig = compute_image_signature(sample_path)
    va = sig["visual_analysis"]
    assert va["object_category"] == "Bags & Luggage"
    assert any("Navy" in c["name"] or "Blue" in c["name"] for c in va["colors"])
    assert any("Orange" in c["name"] for c in va["colors"])
    assert va["shape"]
    assert len(va["visual_characteristics"]) >= 2
    assert "Not visually confirmed" in va["brand_or_model"]

    # Integration test on /api/reports/analyze-image
    login = client.post(
        "/api/auth/login",
        json={"email": "alex.mercer@campus.edu", "password": "Detective2026!"},
    ).json()
    headers = {"Authorization": f"Bearer {login['access_token']}"}

    buf = io.BytesIO()
    img.save(buf, format="PNG")
    res = client.post(
        "/api/reports/analyze-image",
        headers=headers,
        files={"image": ("navy_pack.png", buf.getvalue(), "image/png")},
    )
    assert res.status_code == 200
    body = res.json()["visual_analysis"]
    assert body["object_category"] == "Bags & Luggage"
    assert body["analysis_source"] in ("deterministic_cv_fallback", "gemini_vision", "openai_vision")

    # Invalid image rejected by analyze-image
    bad = client.post(
        "/api/reports/analyze-image",
        headers=headers,
        files={"image": ("bad.png", b"corrupt-bytes", "image/png")},
    )
    assert bad.status_code == 400


def test_discovery_center_and_ai_testing_lab(client: TestClient):
    # AI Discovery Center search with photo & text
    png = _make_png_bytes((24, 52, 128))
    disc = client.post(
        "/api/discovery/search",
        data={
            "item_name": "Navy Commuter Backpack",
            "description": "Dark navy laptop backpack with orange luggage tag and silver zipper",
            "category": "Bags & Luggage",
            "event_date": "2026-12-07",
            "location_name": "Student Union",
            "distinguishing_features": "Orange tag, silver front zipper",
        },
        files={"image": ("disc_pack.png", png, "image/png")},
    )
    assert disc.status_code == 200
    d_body = disc.json()
    assert d_body["total_candidates_scanned"] >= 1
    assert d_body["identified_characteristics"] is not None
    assert d_body["candidates"][0]["is_verified_ownership"] is False

    # AI Testing Lab Benchmark evaluation + DB history persistence
    eval_res = client.post("/api/ai-lab/evaluate?threshold=60")
    assert eval_res.status_code == 200
    ev = eval_res.json()
    assert ev["total_cases"] == 10
    assert ev["precision"] >= 75.0
    assert ev["recall"] >= 75.0
    assert ev["f1_score"] >= 75.0

    hist_res = client.get("/api/ai-lab/history")
    assert hist_res.status_code == 200
    assert len(hist_res.json()) >= 1

    # Custom pair comparison
    cmp_res = client.post(
        "/api/ai-lab/compare-custom",
        data={
            "lost_description": "Black smartphone in clear case",
            "lost_category": "Electronics",
            "lost_location": "Central Library",
            "found_description": "Navy backpack with orange tag",
            "found_category": "Bags & Luggage",
            "found_location": "Sports Complex",
            "expected_match": "false",
            "threshold": "60",
        },
    )
    assert cmp_res.status_code == 200
    cmp_body = cmp_res.json()
    assert cmp_body["predicted_match"] is False
    assert cmp_body["correct"] is True
    assert len(cmp_body["conflicts"]) >= 1
