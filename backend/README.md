# Posture Analysis Backend

Event-driven backend that powers the Posture Companion experience. The service orchestrates a multi-agent workflow on Google Cloud to detect posture degradation events, generate interventions, and deliver personalised nudges.

## Architecture

### Event Flow

```
Frontend → POST /v1/events/degradation (202 Accepted)
              ↓
          Cloud Run Service (FastAPI)
          ├─ Publishes to Pub/Sub (degradation-events)
          └─ Receives Pub/Sub push at /v1/events/degradation/push
              ↓
          Multi-Agent Workflow
            1. Cause Analyst (root-cause analysis with Gemini 2.5 Flash)
            2. Safety Checker (content safety validation)
            3. Nudge Agent (delivery optimization + TTS generation)
              ↓
          TTS Cache Check (Cloud Storage)
              ↓
          Generate/Retrieve TTS Audio
              ↓
          Create Signed URL (5-min expiry)
              ↓
          Firestore /users/{uid}/alerts/{job_id}
              ↓
          Frontend (Realtime listener) → Play Audio
```

**Key Components**:
- **Cloud Run Service**: Stateless FastAPI app (concurrency 80) exposing both HTTPS endpoints and the `/v1/events/degradation/push` handler for Pub/Sub
- **Pub/Sub**: Decouples ingestion from processing, enables retries and DLQ
- **Correlation ID**: `event_id` propagates through entire flow for tracing

### Multi-Agent Responsibilities

1. **Cause Analyst Agent** — identifies likely causes behind the degradation event.
2. **Safety Checker Agent** — validates that the intervention is safe and on-brand.
3. **Nudge Agent** — chooses the right channel, tone, and timing for the alert.

## Setup

### Prerequisites

- Python 3.11+
- Google Cloud project (e.g. `posturelyst`)
- Firebase project
- Gemini API key

### Local Development

```bash
# Create and activate virtual environment
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate

# Install dependencies (versions are pinned in requirements.txt to avoid resolver backtracking)
pip install -r requirements.txt

# Copy environment template and configure secrets
cp .env.example .env
# Edit .env with your Gemini key and project settings

# Provide Firebase Admin credentials
# Place firebase-admin-key.json under ./secrets/

# Run the development server (using uvicorn for production-ready setup)
uvicorn app.main:app --host 0.0.0.0 --port 8080 --reload
```

### API Endpoints

#### POST /v1/events/degradation
Send a degradation event. Returns HTTP 202 while the workflow runs in the background.

```json
{
  "event_id": "uuid-dedup",
  "ts": 1739552345000,
  "user_id": "firebase-uid",
  "score": {
    "now": 64,
    "drop5min": -13,
    "baselineP10": 71
  },
  "metrics_now": {
    "neckAngle": 26.4,
    "shoulderDiff": 2.1,
    "sittingMins": 72
  },
  "metrics_prev": {"neckAngle": 32.1},
  "context": {"timeOfDay": "afternoon"},
  "prefs": {"channelPref": ["notification", "audio"]}
}
```

Response

```json
{
  "accepted": true,
  "job_id": "job-abc123"
}
```

#### GET /v1/alerts/{job_id}
Fetch the generated alert payload for the given job.

#### GET /v1/alerts/recent
Return the most recent alerts for the authenticated user.

#### POST /v1/feedback
Submit user feedback about an intervention.

#### GET /v1/health
Health check endpoint for Cloud Run startup/liveness probes. Returns HTTP 200 with `{"status": "ok"}`.

## Deployment

### Cloud Run API Service

```bash
# Build and deploy via Cloud Build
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

# Authentication: Backend validates Firebase ID tokens (Authorization: Bearer <idToken>) for each request.
# Workload Identity is used for Firebase Admin SDK authentication (no JSON key needed in production).
```

### Cloud Run Worker Service (private Pub/Sub handler)

Deploy a second Cloud Run service that only exposes the Pub/Sub push endpoint. The container image is identical, but we set `SERVICE_TARGET=worker` so it boots `app.worker_main:app`.

```bash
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
  --timeout 60s \
  --no-cpu-throttling \
  --set-secrets GEMINI_API_KEY=gemini-api-key:latest \
  --set-env-vars GCP_PROJECT_ID=your-project-id,SERVICE_TARGET=worker,\
      PUBSUB_SERVICE_ACCOUNT=service-[PROJECT_NUMBER]@gcp-sa-pubsub.iam.gserviceaccount.com,\
      PUBSUB_PUSH_AUDIENCE=https://posture-backend-worker-xxxxx-an.a.run.app/v1/events/degradation/push

# Worker service only needs Pub/Sub pushes, so keep it private.
```

Update the Pub/Sub subscription to point at the private worker URL:

```bash
gcloud pubsub subscriptions update degradation-events-sub \
  --push-endpoint="https://posture-backend-worker-xxxxx-an.a.run.app/v1/events/degradation/push" \
  --push-auth-service-account=service-[PROJECT_NUMBER]@gcp-sa-pubsub.iam.gserviceaccount.com \
  --push-auth-token-audience="https://posture-backend-worker-xxxxx-an.a.run.app/v1/events/degradation/push"
```

### Pub/Sub Setup

```bash
# Create topic
gcloud pubsub topics create degradation-events

# Create push subscription with OIDC authentication (point to worker)
gcloud pubsub subscriptions create degradation-events-sub \
  --topic=degradation-events \
  --push-endpoint="https://posture-backend-worker-xxxxx-an.a.run.app/v1/events/degradation/push" \
  --push-auth-service-account=service-[PROJECT_NUMBER]@gcp-sa-pubsub.iam.gserviceaccount.com \
  --push-auth-token-audience="https://posture-backend-worker-xxxxx-an.a.run.app/v1/events/degradation/push" \
  --ack-deadline=60 \
  --max-delivery-attempts=5 \
  --dead-letter-topic=degradation-events-dlq

# Grant run.invoker to Pub/Sub service agent (worker service)
gcloud run services add-iam-policy-binding posture-backend-worker \
  --region=asia-northeast1 \
  --member="serviceAccount:service-[PROJECT_NUMBER]@gcp-sa-pubsub.iam.gserviceaccount.com" \
  --role="roles/run.invoker"

# Require authentication + limit ingress
gcloud run services update posture-backend \
  --region=asia-northeast1 \
  --no-allow-unauthenticated \
  --ingress internal-and-cloud-load-balancing
```

### Secret Manager

```bash
# Gemini API Key
printf "YOUR_GEMINI_API_KEY" | \
  gcloud secrets create gemini-api-key --data-file=-

# Note: Firebase Admin Key is NOT needed in production when using Workload Identity.
# For local development only, use GOOGLE_APPLICATION_CREDENTIALS environment variable.
```

### IAM Roles (Least Privilege)

**Cloud Run Service Account** (`api-sa`):
- `roles/pubsub.publisher` - Publish events to Pub/Sub topic
- `roles/datastore.user` - Read/write alerts, rate-limit counters
- `roles/storage.objectCreator` / `roles/storage.objectViewer` - Manage TTS cache
- `roles/iam.serviceAccountTokenCreator` - Generate signed URLs for cached audio
- `roles/secretmanager.secretAccessor` - Access Gemini API key

**Pub/Sub Service Agent** (`service-[PROJECT_NUMBER]@gcp-sa-pubsub.iam.gserviceaccount.com`):
- `roles/run.invoker` - Invoke the Cloud Run service via push subscription

**Setup commands**:
```bash
# Create service account
gcloud iam service-accounts create api-sa --display-name="Posture Backend Service"

# Grant roles to API SA
for ROLE in roles/pubsub.publisher roles/datastore.user roles/storage.objectCreator \
  roles/storage.objectViewer roles/iam.serviceAccountTokenCreator; do
  gcloud projects add-iam-policy-binding your-project-id \
    --member="serviceAccount:api-sa@your-project-id.iam.gserviceaccount.com" \
    --role="$ROLE"
done

gcloud secrets add-iam-policy-binding gemini-api-key \
  --member="serviceAccount:api-sa@your-project-id.iam.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"
```

### Firestore Security Rules

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;

      match /alerts/{jobId} {
        allow read, write: if request.auth != null && request.auth.uid == userId;
      }

      match /feedback/{jobId} {
        allow read, write: if request.auth != null && request.auth.uid == userId;
      }

      match /stats_daily/{date} {
        allow read: if request.auth != null && request.auth.uid == userId;
        allow write: if false;
      }
    }
  }
}
```

## Environment Variables

| Variable | Description | Required | Default |
|----------|-------------|----------|---------|
| `GCP_PROJECT_ID` | Google Cloud project ID | ✓ | `posturelyst` |
| `GEMINI_API_KEY` | Gemini API key (auto-loaded from Secret Manager in production) | ✓ | – |
| `FIREBASE_CREDENTIALS_PATH` | Path to Firebase Admin SDK credentials (**local dev only**) | Local only | – |
| `GOOGLE_APPLICATION_CREDENTIALS` | Path to service account JSON (**local dev only**) | Local only | – |
| `ENVIRONMENT` | `development` or `production` | – | `development` |
| `LOG_LEVEL` | `INFO`, `DEBUG`, or `ERROR` | – | `INFO` |
| `PUBSUB_PUSH_AUDIENCE` | Cloud Run push endpoint URL (`https://.../v1/events/degradation/push`) | ✓ | – |
| `PUBSUB_SERVICE_ACCOUNT` | `service-[PROJECT_NUMBER]@gcp-sa-pubsub.iam.gserviceaccount.com` | ✓ | – |
| `PUBSUB_TOPIC_DEGRADATION` | Pub/Sub topic name | – | `degradation-events` |
| `ALLOWED_ORIGINS` | CORS origins (comma-separated) | – | See `app/config.py` |
| `GCP_REGION` | Google Cloud region | – | `asia-northeast1` |
| `GCS_BUCKET_TTS` | Cloud Storage bucket for TTS cache | – | `posturelyst-tts-cache` |

**Production Note**: In Cloud Run, `GEMINI_API_KEY` is injected via `--set-secrets` flag. Firebase authentication uses Workload Identity (no credentials file needed).

## Knowledge Base

### Intervention Playbook (16 recipes)
- **Stretches**: chin tuck, shoulder roll, doorway chest stretch, upper-back opener
- **Exercises**: wall angels, cat-cow, scapular squeeze
- **Ergonomics**: monitor height, chair height, lumbar support
- **Habits**: 20-20-20 rule, stand up every hour

### TTS Presets (20 phrases)
Frequently used voice prompts are pre-generated and cached in GCS for <400 ms delivery.

## KPIs

- **ΔScore (20m)**: Score delta 20 minutes after the intervention (primary KPI)
- **Acceptance**: Open/engagement rate
- **Fatigue**: Dismissal rate (high fatigue reduces frequency automatically)
- **Voice Lift**: Effectiveness of voice vs toast notifications
- **Churn**: 7-day / 30-day retention

## Troubleshooting

### Firebase authentication errors (local development)
```bash
# Set path to service account key for local development
export GOOGLE_APPLICATION_CREDENTIALS=/path/to/firebase-admin-key.json

# Or use gcloud CLI authentication
gcloud auth application-default login
```

**Production**: Workload Identity is automatically configured; no credentials file needed.

### TTS generation failed
- Fallback to preset audio in `app/knowledge/presets.py`
- Alert document contains `"fallback": true` flag
- Check Cloud Logging for TTS API errors

### Rate limiting
- **Implementation**: Firestore atomic increment on `users/{uid}/rate_limit/{hour}` document
- **TTL**: 1-hour window auto-deleted via `expireAt` timestamp field
- **Violation**: Returns HTTP 429 with `Retry-After` header
- **Default**: 100 requests per user per hour (configurable in `app/config.py`)

### Pub/Sub push endpoint not receiving messages
```bash
# Check subscription status
gcloud pubsub subscriptions describe degradation-events-sub

# View unacknowledged messages
gcloud pubsub subscriptions describe degradation-events-sub \
  --format="value(numUnacknowledgedMessages)"

# Check service logs
gcloud logging read \
  'resource.type="cloud_run_revision" AND resource.labels.service_name="posture-backend"' \
  --limit 50

# Verify OIDC authentication
gcloud run services get-iam-policy-binding posture-backend --region asia-northeast1
```

### Cloud Run cold starts
- Set `--min-instances=1` if push latency must stay low (adds ~$10/month baseline cost)

## License

MIT
