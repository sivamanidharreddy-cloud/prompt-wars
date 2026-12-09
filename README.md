# ALP — AI Lost & Found Detective
> *Lost Something? Let AI Find It.*

An intelligent AI-powered Lost & Found platform featuring 5-signal multimodal matching (Visual 30% + Semantic 25% + Distinguishing Features 15% + Geo 15% + Time 15%), an **AI Discovery Center**, an **AI Testing Laboratory** (Precision/Recall/F1/False-Positive Analysis), an interactive **Detective AI** verification agent, and a 12-stage auditable recovery workflow built for **Google Cloud Run**.

## Features Implemented
- **14 Complete Interactive Pages**: Landing, Login/Registration, Intelligent User Dashboard, AI Discovery Center, Report Lost Item, Report Found Item, Detailed AI Matching Results, Detective AI Assistant, Ownership Verification, Recovery Tracking, Notifications Center, AI Testing Laboratory, User Profile, and Admin Dashboard.
- **Multimodal Matching Engine**:
  - **Visual Image Similarity (35%)**: Vision-capable AI (`GEMINI_API_KEY` / `OPENAI_API_KEY`) with clearly labeled deterministic perceptual hash + color histogram fallback.
  - **Semantic Description Similarity (30%)**: AI semantic analysis or deterministic TF-IDF + domain attribute overlap.
  - **Geographic Proximity (20%)**: Haversine distance & zone comparison.
  - **Time Similarity (15%)**: Chronological proximity & lost-before-found plausibility.
- **Detective AI Agent**: Natural-language search, guided reporting, match explanations, private-clue ownership questioning (never revealing confidential answers), and human-in-the-loop recovery confirmation.
- **12-Stage Agentic Workflow**: Tracks every case from Lost/Found Report through AI Analysis, Notification, Detective AI Verification, Admin/Owner Review, Safe Recovery Handoff, and Final Recovery.
- **Demo Mode**: Pre-seeded realistic lost & found pairs (Smartphone, Backpack, Watch) with generated images and clear `DEMO DATA` badges separated from live user reports.

## Tech Stack
- **Frontend**: React 18, Vite, Tailwind CSS, Lucide React, custom interactive SVG charts
- **Backend**: Python FastAPI, SQLAlchemy, Pydantic v2, Pillow, PyJWT, HTTPX
- **Database**: SQLite (local default) / PostgreSQL (via `DATABASE_URL`)
- **Deployment**: Docker + Google Cloud Run

## Local Setup & Run

### 1. Backend
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. The Vite dev server proxies `/api` and `/uploads` requests to `http://localhost:8000`.

### Optional AI Configuration
Copy `.env.example` to `.env` and set either `GEMINI_API_KEY` or `OPENAI_API_KEY` to enable live Vision + LLM reasoning. Without API keys, the platform runs in clearly labeled `deterministic_fallback` mode so all matching, verification, and chat workflows function offline.

## Google Cloud Run Deployment (Ready)
```bash
gcloud run deploy lost-and-found-detective \
  --source . \
  --region us-central1 \
  --allow-unauthenticated
```
Set `DATABASE_URL`, `JWT_SECRET`, and optional `GEMINI_API_KEY` as Cloud Run environment variables.
