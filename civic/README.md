# CIVIC: AI-powered road-damage reporting

Citizens photograph road damage, the AI detects and grades it, and ward officials verify, prioritise and repair it.
Three separate portals (citizen, authority, administrator) share one FastAPI backend.

| Plan item | Implementation |
|---|---|
| Frontend | React 19 (Vite) in `frontend/` |
| UI styling | Tailwind CSS 4 |
| Backend API | FastAPI in `backend/` (JWT login, complaints, AI inference, notifications) |
| Damage detection | YOLO11s (Ultralytics), `backend/app/ai.py`, trained in `ml/` |
| Severity classification | EfficientNet-B0 (PyTorch), same pipeline, falls back to a simple area rule until trained |
| Database + geospatial | PostgreSQL + PostGIS (complaints, GPS points, ward polygons, history) |
| Maps | Leaflet + OpenStreetMap tiles (`react-leaflet`) |
| GPS | Browser Geolocation API (needs HTTPS, or localhost in development) |
| Image storage | Local folder now (`backend/uploads/`); S3-compatible cloud storage later via `STORAGE_BACKEND=s3` |
| Model development | Python + PyTorch + Ultralytics, Colab/Kaggle notebooks in `ml/notebooks/` |
| Code management | GitHub, with CI in `.github/workflows/ci.yml` |

```
civic/
├── backend/    FastAPI app, tests, requirements
├── frontend/   React + Tailwind + Leaflet app
├── ml/         dataset conversion, YOLO11s and EfficientNet-B0 training, Colab/Kaggle notebooks
└── docker-compose.yml   local PostGIS (optional)
```

## Portals and permissions

| | Citizen | Authority (ward official) | Administrator |
|---|---|---|---|
| Report damage, upload photo, GPS/map pin | yes | | |
| Track own complaints and progress | yes | | |
| Public map (anonymous pins) | yes | | |
| See complaints | own | own ward | all |
| Verify, prioritise, update repair status and notes | | own ward | all |
| Move complaint to another ward, assign an official | | | yes |
| Create and disable official accounts, statistics | | | yes |

Roles are enforced by the API on every request (a citizen calling an admin endpoint gets 403, and another user's complaint is a 404). The React route guards are only for convenience.

## Run it

**1. Database** (pick one)
- Cloud, free: create a Neon project, copy the connection string (pooling off) into `backend/.env` as `DATABASE_URL`.
- Local: `docker compose up -d db`

**2. Backend**
```bash
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
cp .env.example .env                                   # set SECRET_KEY and DATABASE_URL
python -m app.seed                                     # tables, PostGIS, 4 demo wards, admin + ward1..ward4
uvicorn app.main:app --reload                          # API docs: http://localhost:8000/docs
```
Seeded accounts: `admin`, `ward1` to `ward4`, all with the password in `SEED_PASSWORD`. **Change them before going live.** Citizens register themselves in the app.

**3. Frontend**
```bash
cd frontend
npm install
cp .env.example .env        # VITE_API_URL=http://localhost:8000
npm run dev                 # http://localhost:5173
```

**4. Real ward boundaries.** The seeded wards are four demo rectangles over Mysuru. Load your city's ward polygons (GeoJSON, WGS84):
```bash
python -m app.import_wards wards.geojson --name-key WARD_NAME --prune
```

## The AI models

Until trained weights exist, uploads still work: the API returns `Unclassified` / `Medium` and officials verify manually.
1. Open `ml/notebooks/01_train_yolo11s.ipynb` in Colab or Kaggle (GPU). It converts the RDD2022 dataset and trains YOLO11s.
2. Run `02_train_efficientnet_b0.ipynb` for severity. RDD2022 has no severity labels, so the script creates provisional ones from damage size. **Review them before training.**
3. Put `yolo11s_road.pt` and `severity_effnet_b0.pt` in `backend/models/` and `pip install -r backend/requirements-ml.txt` (needs PyTorch). The API picks them up on restart.

Citizen photos are never used for training automatically. If you later want that, add consent, blur faces and plates, and have people label the damage.

## Data and privacy
- Photos are re-encoded and stripped of EXIF metadata, stored under random names, and served only to the owner, the ward's officials and admins.
- Complaint rows hold the GPS point (PostGIS `geography`), ward, AI result, status and priority. `status_history` records every change with who and when. Accounts store bcrypt hashes only.
- The public map shows anonymous pins only.

## Tests
```bash
cd backend && pip install -r requirements-dev.txt && pytest     # needs the PostGIS database
cd frontend && npm test && npm run build
cd frontend && npm run e2e      # with the API running: drives the real API through the frontend's api.js
```

## Before going live
HTTPS (browser location needs it); strong `SECRET_KEY` and seed passwords; Alembic migrations; login rate limiting; real ward boundaries; cloud image storage (S3 code is included but untested); a retention and consent policy for photos and locations. OpenStreetMap's public tile server is for light use only, so use a tile provider for production traffic. Notifications are in-app (polled every 30 s); `backend/app/notify.py` is the place to add email or SMS.
