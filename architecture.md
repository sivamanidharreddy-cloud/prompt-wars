# Architecture — THE LOST & FOUND DETECTIVE

## System Overview
**THE LOST & FOUND DETECTIVE** is designed as a lightweight, single-deployable web platform optimized for **Google Cloud Run** while running seamlessly in local development.

```
┌──────────────────────────────────────────────────────────────────────┐
│                        Browser / Client UI                           │
│   React 18 + Vite + Tailwind CSS + Lucide Icons + Interactive SVG    │
│   11 Pages: Landing, Auth, Dashboard, Report Lost/Found, Matches,    │
│   Detective AI, Verification, Notifications, Profile, Admin          │
└───────────────────────────────┬──────────────────────────────────────┘
                                │ HTTPS / REST JSON + Multipart Upload
┌───────────────────────────────▼──────────────────────────────────────┐
│                       FastAPI Application                            │
│  ┌─────────────┐ ┌──────────────────┐ ┌───────────────────────────┐  │
│  │ Auth & RBAC │ │ Reports & Upload │ │ 12-Stage Workflow Engine  │  │
│  │ JWT + Scrypt│ │ Pillow Validation│ │ & Notification Dispatcher │  │
│  └─────────────┘ └──────────────────┘ └───────────────────────────┘  │
│  ┌──────────────────────────────────┐ ┌───────────────────────────┐  │
│  │     Multimodal Matching Engine   │ │    Detective AI Agent     │  │
│  │  • Visual (35%): Vision AI /     │ │  • NL Query & Search      │  │
│  │    Pillow dHash + Histogram      │ │  • Match Explainer        │  │
│  │  • Semantic (30%): AI / TF-IDF   │ │  • Blind Private-Clue     │  │
│  │  • Geo Proximity (20%): Haversine│ │    Verification Flow      │  │
│  │  • Time Proximity (15%): Decay   │ │  • Safe Recovery Guide    │  │
│  └──────────────────────────────────┘ └───────────────────────────┘  │
└───────────────────────────────┬──────────────────────────────────────┘
                                │ SQLAlchemy ORM
        ┌───────────────────────┴───────────────────────┐
        ▼                                               ▼
┌───────────────────┐                       ┌───────────────────────┐
│  SQLite (Local)   │                       │ PostgreSQL (Cloud)    │
│  lost_found.db    │                       │ via DATABASE_URL      │
└───────────────────┘                       └───────────────────────┘
```

## Database Schema
- **`users`**: `id`, `full_name`, `email` (unique), `password_hash`, `role` (`user` | `admin`), `phone`, `campus_zone`, `created_at`
- **`item_reports`**: `id`, `user_id`, `report_type` (`lost` | `found`), `item_name`, `description`, `category`, `event_date`, `event_time`, `location_name`, `latitude`, `longitude`, `distinguishing_features`, `private_verification_clue` (never exposed publicly), `image_path`, `image_signature` (JSON dHash + color histogram), `status` (`open` | `matched` | `pending_verification` | `verified` | `recovered`), `workflow_stage` (1–12), `is_demo`, `created_at`
- **`matches`**: `id`, `lost_item_id`, `found_item_id`, `visual_score`, `semantic_score`, `location_score`, `time_score`, `overall_confidence`, `analysis_mode` (`gemini_vision` | `openai_vision` | `deterministic_fallback`), `reasons_json`, `status` (`potential` | `verifying` | `awaiting_review` | `confirmed` | `rejected` | `recovered`), `workflow_stage`, `is_demo`, `created_at`
- **`verification_sessions`**: `id`, `match_id`, `claimant_user_id`, `status` (`in_progress` | `submitted_for_review` | `approved` | `rejected`), `questions_json`, `claimant_answers_json`, `ai_assessment_score`, `ai_assessment_summary`, `reviewer_notes`, `reviewed_by`, `recovery_code`, `created_at`, `updated_at`
- **`notifications`**: `id`, `user_id`, `match_id`, `title`, `message`, `category`, `is_read`, `created_at`
- **`workflow_events`**: `id`, `match_id`, `stage_number`, `stage_name`, `actor`, `details`, `created_at`

## Multimodal Matching Formula
$$\text{Confidence} = 0.35 \cdot S_{\text{visual}} + 0.30 \cdot S_{\text{semantic}} + 0.20 \cdot S_{\text{geo}} + 0.15 \cdot S_{\text{time}}$$

1. **Visual (35%)**: When `GEMINI_API_KEY` or `OPENAI_API_KEY` is configured, uses Vision-capable LLM API calls to evaluate visual object similarity. When no API key is configured, uses deterministic Pillow-based perceptual difference hash (dHash) similarity + normalized 3D RGB color histogram cosine similarity + aspect-ratio comparison, labeled `deterministic_fallback`.
2. **Semantic (30%)**: Evaluates item name, description, category, and distinguishing characteristics using live AI semantics when configured or deterministic TF-IDF + domain attribute/synonym overlap fallback.
3. **Geographic Proximity (20%)**: Haversine distance decay between GPS coordinates (with named campus/city zone geocoding fallback).
4. **Time Similarity (15%)**: Evaluates chronological proximity and lost-before-found plausibility.

## Security & Privacy Guarantees
- Private verification clues (`private_verification_clue`) are stored server-side and excluded from public/claimant DTOs.
- Detective AI formulates verification questions from the private clue without disclosing the expected answer.
- Ownership cannot be auto-approved by AI confidence alone; human/admin confirmation on the Verification Review stage is mandatory before generating a safe recovery handoff code.
- Passwords hashed with `hashlib.scrypt` + random 16-byte salt; auth tokens signed via JWT HS256.
- Uploaded images validated via Pillow image verification and restricted to 5 MB max (`PNG`, `JPEG`, `WEBP`).

## Cloud Run Deployment Strategy
- Multi-stage `Dockerfile`:
  - Stage 1 (`node:20-alpine`): builds `frontend/` into static `dist/`.
  - Stage 2 (`python:3.12-slim`): installs lightweight Python dependencies (`fastapi`, `uvicorn`, `sqlalchemy`, `pydantic`, `pillow`, `pyjwt`, `httpx`, `python-multipart`, `psycopg2-binary`), copies `backend/` and built frontend static files, and serves both API (`/api/*`) and SPA routes (`/*`) on `$PORT` (default `8080`).
- Keeps Git repository well under 10 MB by excluding `node_modules`, `.venv`, build outputs, and runtime databases.
