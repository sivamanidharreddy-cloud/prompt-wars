# LinkedIn Post Draft — ALP (AI Lost & Found Detective)

Built **ALP — AI Lost & Found Detective** (*"Lost Something? Let AI Find It."*) for the **Prompt Wars × NIAT Aurora Hackathon**!

### Problem Statement
Every day across campuses, transit hubs, and venues, lost and found items pile up in disconnected spreadsheets and physical desks—making it difficult to match items quickly and verify rightful owners without leaking confidential details.

### Our Solution
We engineered **ALP**, an intelligent AI recovery platform featuring:
- **AI Discovery Center & Image Understanding**: Identifies object category, color swatches, silhouette shape, and visual cues via Gemini Vision (with a clearly labeled deterministic CV fallback).
- **5-Signal Match Intelligence**: Scores Visual Similarity (30%), Semantic Description (25%), Distinguishing Features (15%), Geographic Proximity (15%), and Timestamp Compatibility (15%) while explicitly flagging conflicting signals.
- **Blind Detective AI Verification**: Quizzes claimants using sealed private clues without revealing confidential answers or auto-approving solely on AI confidence, followed by human review and Safe Recovery Code issuance.
- **AI Testing Laboratory**: Evaluates Precision, Recall, F1 Score, and false-positive risks against a labelled benchmark dataset.

### Technologies Used
- **Frontend**: React, Vite, Tailwind CSS, Lucide Icons
- **Backend**: Python FastAPI, SQLAlchemy, Pillow, PyJWT
- **Database**: SQLite (local) & PostgreSQL (`DATABASE_URL`)
- **Cloud & AI**: Google Cloud Run (Docker), Gemini Vision API (with labeled deterministic fallback)

#PromptWars #NIATAurora #GoogleCloudRun #FastAPI #React #ALP #AI
