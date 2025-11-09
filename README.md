<div align="center">
  <img src="public/README_Logoimage.png" alt="Posturelyst Logo" width="400"/>
</div>

# Posturelyst

> **Tagline**: AI-powered posture health coach powered by Cloud Run
> **Repository**: posturelyst

An AI-powered health coach that analyzes your posture in real-time using your webcam, provides personalized interventions, and helps you maintain a healthy posture throughout the day—all powered by Cloud Run's autoscaling backend.Posturelyst runs everything on Cloud Run—the landing page, frontend, and backend—using the best tool for each job and moving from prototype to production in stages.
The flow is a simple three-step stack: Landing Page  → Frontend App  → Backend API 

Most of the frontend was built with Google AI Studio.
View the app in AI Studio: https://ai.studio/apps/drive/1uAEbnQnS2bYQozMyMw2vY-xQ2vsJzkYh


## 🎯 Problem & Solution

**Problem.** Remote workers and students experience neck pain, back discomfort, and fatigue from prolonged poor posture. Existing solutions require wearables or manual reminders that lack context and personalization.

**Solution.** Posturelyst uses your webcam to detect posture degradation events and triggers a **three-agent AI workflow** on Cloud Run:

1. **Cause Analyst Agent**: Analyzes root cause (e.g., neck angle, shoulder tilt) using Gemini 2.5 Flash
2. **Safety Checker Agent**: Validates intervention safety and tone appropriateness
3. **Nudge Agent**: Generates personalized delivery (audio/visual) optimized for user preferences

**Compared to existing tools:** Many posture coaches rely on wearables or proprietary sensors, which add hardware cost and friction. Posturelyst works with nothing but a webcam + Cloud Run, so it’s deployable anywhere without extra devices. It also goes beyond generic AI chat hints—users get real-time scores and audio nudges within seconds, without interrupting their workflow.

All video processing happens **in-browser** with MediaPipe Pose—no images leave your device.

**User Journey:**
1. Sign in with Google → Grant camera permission
2. App calibrates your baseline posture automatically
3. Receive real-time score + AI-generated voice/text reminders when posture degrades
4. AI proposes a personalized improvement plan.
5. Visualizes past scores and the detected root causes of posture degradation.

**User Flow**

![User Flow](public/README_UserFlow.png)


## 🏗 Architecture

**Frontend:**
- React + TypeScript SPA with MediaPipe Pose for local video analysis
- Privacy-first: All video processing happens in-browser—no images sent to servers
- **Production (Cloud Run)**: `https://posture-frontend-*.run.app` - Containerized Nginx deployment
- **Alternative (Firebase Hosting)**: CDN-accelerated static hosting at `https://XXX.web.app`

- **Backend (Cloud Run + Pub/Sub)**:
  - **API Service (`SERVICE_TARGET=api`)**: Public FastAPI endpoints ingest degradation events (`/v1/events/degradation`), publish to Pub/Sub, expose alert/feedback APIs, and talk to Firestore/Secret Manager. Autoscaling: `concurrency 80`, `min-instances 0`, `max-instances 10`.
  - **Worker Service (`SERVICE_TARGET=worker`)**: Private, authenticated FastAPI worker that only receives Pub/Sub pushes at `/v1/events/degradation/push` and runs the multi-agent workflow (Cause Analyst → Safety Checker → Nudge Agent), generates TTS, and persists alerts. Autoscaling: `concurrency 40`, `min-instances 0`, `max-instances 5`.
  - **Pub/Sub** decouples ingestion from processing (API publishes to `degradation-events`, Pub/Sub pushes to the worker with OIDC auth).
  - **Gemini 2.5 Flash / Flash Preview TTS** provide analysis + voice. Cloud Storage caches TTS audio (`sha256(text|voiceId|lang|rate|pitch|volume|version)`), and Firestore delivers alerts via realtime listeners.
- **Firestore**: User data, alerts, sessions, habits (security rules enforce user-scoped access)
- **Secret Manager**: API keys stored as secrets (accessed via `secretmanager.secretAccessor` role)

![Posturelyst Architecture](public/README_posturelyst-architecture.png)

## 📦 Tech Stack

**Frontend**: React (18+), TypeScript, Tailwind CSS, MediaPipe Pose, Firebase Auth

**Backend**: Python 3.11, FastAPI, Firebase Admin SDK

**GCP**: Cloud Run, Pub/Sub, Cloud Storage, Secret Manager, Firestore, Firebase Hosting, Cloud Logging

**AI**: Google Gemini API (gemini-2.5-flash,gemini-flash-lite-latest for analysis, gemini-2.5-flash-preview-tts for voice)

## 💡 Features

- **Real-time Posture Scoring**: 0-100 score based on neck angle, shoulder alignment, and head tilt (MediaPipe Pose landmarks)
- **AI-Powered Interventions**: Three-agent workflow orchestrated via Pub/Sub (API service publishes → worker service receives push)
  - **Cause Analyst Agent**: Identifies root cause (e.g., "prolonged neck flexion") using Gemini 2.5 Flash
  - **Safety Checker Agent**: Validates intervention safety (medical disclaimers, tone appropriateness)
  - **Nudge Agent**: Generates personalized delivery (audio/visual) based on user preferences and context
- **Voice Nudges**: Text-to-speech alerts with <400ms delivery via Cloud Storage cached audio (cache key: `sha256(text|voiceId|lang|rate|pitch|volume|version)`)
  - Nudge Agent generates TTS → uploads to GCS → creates signed URL (5-min expiry) → stores URL in Firestore alert → UI plays audio
- **Resilient error handling**: If Gemini returns a 429 quota error, the worker automatically switches to Google Cloud TTS (preset prompts cached in GCS) so alerts still ship with audio. When signed URLs expire, the frontend requests a fresh URL and gracefully falls back to toast notifications if audio cannot be played.
- **Session Tracking**: Automatic posture session management with Firestore persistence
- **Privacy-First**: All video analysis runs locally—MediaPipe in the browser, no images sent to servers
- **Progressive Web App**: Installable, works offline for core features
- **Improvement Plans**: AI-generated 7-day habit-building plans (Goal Analyst → Personalization Agent using structured output)
- **Habit Tracker**: Track daily habit completions with streak visualization

## 🧰 Quick Start

### Local Development (Frontend)

```bash
# Clone and install dependencies
git clone <repository-url>
cd posturelyst
npm install

# Copy environment template
cp .env.example .env.local

# Get Firebase configuration
# Option 1: From Firebase Console (Project Settings → General → Your apps)
# Option 2: Using Firebase CLI
firebase apps:sdkconfig web --project YOUR_PROJECT_ID

# Add your Firebase config to .env.local
# VITE_FIREBASE_API_KEY=your_key_here
# VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
# VITE_FIREBASE_PROJECT_ID=your_project_id
# VITE_FIREBASE_STORAGE_BUCKET=your_project.firebasestorage.app
# VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
# VITE_FIREBASE_APP_ID=your_app_id
# VITE_BACKEND_API_URL=http://localhost:8080

# Run development server
npm run dev
```

**Environment File Management:**
- `.env.example` - Template with placeholder values (committed to Git)
- `.env.local` - Local development config (gitignored, create from template)
- `.env.production` - Production build config (gitignored, create manually)
- **IMPORTANT**: Never commit actual credentials! All `.env.*` files except `.env.example` are in `.gitignore`

```

### Local Development (Backend)

```bash
cd backend

# Create virtual environment
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Copy environment template
cp .env.example .env

# Configure .env with your API keys
# GEMINI_API_KEY=your_gemini_api_key
# GCP_PROJECT_ID=your_project_id
# ...

# Run FastAPI server (uvicorn for production readiness)
uvicorn app.main:app --host 0.0.0.0 --port 8080 --reload
```

### Deploy Frontend

**Option 1: Cloud Run (containerized deployment)**

```bash
# IMPORTANT: Create .env.production before deployment!
# The Dockerfile copies this file during build
cp .env.example .env.production
# Edit .env.production with your Firebase config and backend URL

# Deploy using Cloud Build
gcloud builds submit --config cloudbuild.yaml --project YOUR_PROJECT_ID

# Note: .env.production is gitignored for security
# You must create it locally before each deployment
```

**Option 2: Firebase Hosting (option)**

```bash
# Create .env.production with actual Firebase credentials
# Get credentials: firebase apps:sdkconfig web --project YOUR_PROJECT_ID
cp .env.example .env.production
# Edit .env.production with your actual values

# Build production bundle (uses .env.production)
npm run build -- --mode production

# Deploy to Firebase Hosting
firebase deploy --only hosting
```

### Deploy Backend (Cloud Run)

```bash
cd backend

# Build and submit via Cloud Build
gcloud builds submit --config=cloudbuild.yaml

# Or deploy directly (API service)
gcloud run deploy posture-backend \
  --source . \
  --region asia-northeast1 \
  --allow-unauthenticated \
  --concurrency 80 \
  --memory 512Mi \
  --cpu 1 \
  --min-instances 0 \
  --max-instances 10 \
  --timeout 60s \
  --no-cpu-throttling \
  --set-secrets GEMINI_API_KEY=gemini-api-key:latest \
  --set-env-vars GCP_PROJECT_ID=your-project-id,SERVICE_TARGET=api

# Deploy worker service (private, Pub/Sub push handler)
gcloud run deploy posture-backend-worker \
  --source . \
  --region asia-northeast1 \
  --no-allow-unauthenticated \
  --ingress internal-and-cloud-load-balancing \
  --concurrency 40 \
  --memory 512Mi \
  --cpu 1 \
  --min-instances 0 \
  --max-instances 5 \
  --timeout 300s \
  --no-cpu-throttling \
  --set-secrets GEMINI_API_KEY=gemini-api-key:latest \
  --set-env-vars GCP_PROJECT_ID=your-project-id,SERVICE_TARGET=worker,\
      PUBSUB_SERVICE_ACCOUNT=service-[PROJECT_NUMBER]@gcp-sa-pubsub.iam.gserviceaccount.com,\
      PUBSUB_PUSH_AUDIENCE=https://posture-backend-worker-xxxxx-an.a.run.app/v1/events/degradation/push

# Authentication: Backend verifies Firebase ID tokens (Authorization: Bearer <idToken>) for every request.
# Workload Identity is used for Firebase Admin SDK authentication (no JSON key needed).
# Grant secretmanager.secretAccessor role to the Cloud Run service account for specific secrets.

## 🔒 Configuration & Secrets

**Frontend**: See `.env.example` for required Firebase config variables (safe to expose in client-side code)

**Backend**: Store sensitive values in Google Cloud Secret Manager:
- `gemini-api-key`: Gemini API key (accessed via `--set-secrets` environment variable injection)

**Authentication Flow**:
1. Frontend: User signs in with Firebase Auth → obtains ID token
2. Frontend: Sends requests with `Authorization: Bearer <idToken>` header
3. Backend: Validates ID token via Firebase Admin SDK (using Workload Identity—no JSON key required)

**IAM Roles** (least-privilege):
- **Cloud Run Service SA** (`api-sa`): `pubsub.publisher`, `secretmanager.secretAccessor` (scoped to `gemini-api-key`), `datastore.user` (rate limiting + alerts), `storage.objectCreator`, `storage.objectViewer`, `iam.serviceAccountTokenCreator` (TTS cache + signed URLs)
- **Pub/Sub Service Agent**: `run.invoker` on the same Cloud Run service (needed for authenticated push requests)

**Environment variables (Cloud Run)**:
- `PUBSUB_SERVICE_ACCOUNT` = `service-[PROJECT_NUMBER]@gcp-sa-pubsub.iam.gserviceaccount.com`
- `PUBSUB_PUSH_AUDIENCE` = `https://posture-backend-worker-xxxxx-an.a.run.app/v1/events/degradation/push`
- `SERVICE_TARGET` = `api` (default) for front API / `worker` for private Pub/Sub service

**Pub/Sub Push Setup**:
```bash
gcloud pubsub topics create degradation-events

gcloud pubsub subscriptions create degradation-events-sub \
  --topic=degradation-events \
  --push-endpoint="https://posture-backend-worker-xxxxx-an.a.run.app/v1/events/degradation/push" \
  --push-auth-service-account=service-[PROJECT_NUMBER]@gcp-sa-pubsub.iam.gserviceaccount.com \
  --push-auth-token-audience="https://posture-backend-worker-xxxxx-an.a.run.app/v1/events/degradation/push"

gcloud run services add-iam-policy-binding posture-backend-worker \
  --region=asia-northeast1 \
  --member="serviceAccount:service-[PROJECT_NUMBER]@gcp-sa-pubsub.iam.gserviceaccount.com" \
  --role="roles/run.invoker"
```

See `backend/README.md` for detailed IAM matrix and Firestore security rules.

## 🎬 Demo

**Youtube Link**: https://youtu.be/JKeVIi7FXBU

## 🔌 API Endpoints

- `POST /v1/events/degradation` – Submit a degradation event (returns `202 Accepted` with `job_id`)
- `GET /v1/alerts/{job_id}` – Fetch a specific alert
- `GET /v1/alerts/recent` – List recent alerts for the authenticated user
- `POST /v1/feedback` – Submit user feedback on an intervention
- `GET /v1/health` – Health check for Cloud Run startup/liveness probes

See `docs/openapi.yaml` for the full OpenAPI specification.

## 📚 Documentation

- **Architecture**: `docs/architecture.md` - System design, component diagram, scaling strategy
- **Backend API**: `backend/README.md` - Endpoints, deployment, secret management, Firestore rules
- **OpenAPI Specification**: `docs/openapi.yaml` - Full API specification with schemas and examples
- **Runbook**: `docs/runbook.md` - Operational procedures, DLQ handling, incident response
- **Security**: `docs/security.md` - CORS policy, CSP headers, authentication flow
- **Firestore Rules**: `firestore.rules` - User-scoped security rules (see example below)

## 🏆 Hackathon

Posturelyst was submitted to the Google Cloud Run Hackathon 2025 as a showcase of a privacy-first, AI-assisted posture coach built entirely on Google Cloud.

## 📜 License

MIT
