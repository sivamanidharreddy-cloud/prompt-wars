# Implementation Plan — THE LOST & FOUND DETECTIVE

## Goal
Build a production-grade, Cloud Run-ready, AI-powered Lost & Found platform (**THE LOST & FOUND DETECTIVE**) with a premium dark glassmorphic React + Tailwind frontend, FastAPI + SQLAlchemy backend (SQLite local / PostgreSQL via `DATABASE_URL`), weighted multimodal AI matching engine, and an interactive **Detective AI** verification & recovery workflow.

## Milestones

### Phase 1: Architecture & Project Setup
- Create `implementation_plan.md`, `architecture.md`, `README.md`, `.gitignore`, and `.env.example`.
- Configure clean directory layout:
  - `backend/` — FastAPI app, SQLAlchemy models, auth/security, matching engine, Detective AI agent, demo seeder.
  - `frontend/` — React + Vite + Tailwind CSS + Lucide icons.
  - `Dockerfile` — Lightweight multi-stage build serving the Vite production bundle via FastAPI for single-service Cloud Run deployment.

### Phase 2: Backend & Security (`backend/`)
- **Database (`app/database.py`, `app/models.py`)**:
  - Support `sqlite:///./lost_found.db` locally and `postgresql://...` (auto-normalizing `postgres://`) via `DATABASE_URL`.
  - Models: `User`, `ItemReport` (`lost`/`found`), `MatchRecord`, `VerificationSession`, `VerificationMessage`, `Notification`, `WorkflowEvent`.
  - Distinguish demo records (`is_demo=True`) from real user submissions (`is_demo=False`).
- **Authentication & Security (`app/security.py`)**:
  - `hashlib.scrypt` password hashing with per-user random salt and constant-time comparison.
  - HMAC-SHA256 JWT tokens (`PyJWT`) with role-based access (`user`, `admin`).
  - Strict schema separation: private verification clues and answers are never leaked in public item or match payloads.
  - Secure image upload validation (extension, MIME/Pillow verification, max 5 MB, UUID filenames).

### Phase 3: Multimodal Matching Engine & Detective AI (`backend/app/services/`)
- **Matching Engine (`matching.py`)**:
  - Weighted scoring formula:
    - Visual Image Similarity: **35%** (Gemini/OpenAI Vision comparison when API keys exist; deterministic Pillow perceptual dHash + RGB color histogram + aspect ratio similarity fallback otherwise).
    - Semantic Description Similarity: **30%** (AI semantic analysis when configured; deterministic TF-IDF + cosine + domain synonym/attribute token overlap fallback otherwise).
    - Geographic Proximity: **20%** (Haversine distance decay + named zone matching).
    - Time Similarity: **15%** (Temporal proximity decay considering lost-before-found plausibility).
  - Explicit `analysis_mode` (`gemini_vision`, `openai_vision`, or `deterministic_fallback`) surfaced in API and UI so fallback scores are never misrepresented as live LLM predictions.
- **Detective AI & 12-Stage Agentic Workflow (`detective_ai.py`, `workflow.py`)**:
  - Conversational assistant supporting natural-language search, guided lost/found reporting, match explanation, private-clue ownership verification, and safe recovery guidance.
  - Never reveals hidden verification answers and never auto-approves ownership from AI confidence alone—requires verification + reviewer confirmation.

### Phase 4: Premium Dark SaaS Frontend (`frontend/`)
- Implement all 11 required routes/pages with responsive layouts, glassmorphic cards, interactive SVG analytics charts, and zero non-functional buttons:
  1. Landing Page (`/`)
  2. Login & Registration (`/auth`)
  3. User Dashboard (`/dashboard`)
  4. Report Lost Item (`/report-lost`)
  5. Report Found Item (`/report-found`)
  6. AI Matching Results (`/matches`)
  7. Detective AI Chat (`/detective`)
  8. Ownership Verification (`/verification`)
  9. Notifications (`/notifications`)
  10. User Profile (`/profile`)
  11. Admin Dashboard (`/admin`)

### Phase 5: Demo Data, Testing & Cloud Run Readiness
- Generate crisp realistic PNG sample assets for smartphone, backpack, and watch pairs (`is_demo=True`).
- Run automated backend API verification (`pytest` / Python integration tests), production Vite build, and live browser QA across all 11 pages and core workflows.
- Verify repo size remains well under 10 MB with `.gitignore` excluding `node_modules`, `.venv`, `dist`, caches, and local databases.
