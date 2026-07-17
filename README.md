# PreTTy

Design your suitable & beautiful PPT — upload `.pptx` / `.pdf`, parse into **editable** slides, and keep fonts + color palettes as a reusable design kit.

## Quick start

```bash
# Backend
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000 --reload

# Frontend (new terminal)
cd frontend
npm install
npm run dev
```

Open http://localhost:5173

Or: `./scripts/dev.sh`

## Features

- **Pitch deck** — built-in PreTTy pitch with outline ↔ canvas sync and live text editing
- **Upload PPT/PDF** — parse into editable text blocks + layout
- **Design kit** — detected font pair (display × body) and ranked color palette
- **Export PPTX** — download your edited deck

## API

- `GET /api/health`
- `POST /api/parse` — multipart file (`.pptx` | `.pdf`)
- `POST /api/export/pptx` — JSON slides → PPTX download

Sample fixtures: `backend/fixtures/sample-pitch.pptx`, `backend/fixtures/sample.pdf`
