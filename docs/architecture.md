# Architecture

## Goals / Non-Goals

### Goals
- **Reliability**: High availability with Cloud Run autoscaling and managed infrastructure
- **Low Latency**: <200ms API response, <5s background AI processing
- **Privacy-First**: All video processing client-side (MediaPipe in browser)
- **Autoscale**: Handle burst traffic during peak hours (degradation events)
- **Least Privilege**: IAM roles scoped to minimal required permissions
- **Simple Operations**: Managed services (Cloud Run, Firestore, Pub/Sub) with minimal ops overhead

### Non-Goals (for MVP)
- Multi-region HA (single region: asia-northeast1)
- Real-time video streaming to backend (privacy violation)
- Custom ML model training (using MediaPipe Pose + Gemini API)
- Native mobile apps (PWA first)

---

## System Diagram

```mermaid
flowchart TB
    subgraph Browser["User Browser"]
        UI[React UI]
        MP[MediaPipe Pose]
        DD[Degradation Detector]
    end

    subgraph GCP["Google Cloud Platform"]
        subgraph Frontend["Cloud Run Frontend"]
            FH[Static Assets<br/>React SPA (Nginx)]
        end

        subgraph Backend["Cloud Run Services"]
            API[API Service<br/>FastAPI HTTPS endpoints]
            WORKER[Worker Service<br/>Pub/Sub push handler]
        end

        subgraph AsyncProcessing["Background Processing"]
            PS[Pub/Sub Topic<br/>degradation-events]
            CA[Cause Analyst Agent]
            SC[Safety Checker Agent]
            NA[Nudge Agent]
        end

        subgraph Storage["Data Layer"]
            FS[(Firestore<br/>Users, Alerts, Sessions)]
            GCS[Cloud Storage<br/>TTS Cache]
            SM[Secret Manager<br/>API Keys]
        end

        subgraph AI["AI Services"]
            GEMINI[Gemini API<br/>2.5-flash]
            TTS[Gemini TTS<br/>2.5-flash-preview-tts]
        end
    end

    subgraph Auth["Authentication"]
        FA[Firebase Auth<br/>Google Sign-In]
    end

    UI -->|Camera Stream| MP
    MP -->|Pose Landmarks| DD
    DD -->|Score Drop Detected| API
    UI -->|HTTPS| FH
    UI -->|Auth| FA
    API -->|Publish Event| PS
    PS -->|Push to Worker| WORKER
    WORKER -->|Trigger Agents| CA
    CA -->|Analysis| GEMINI
    CA --> SC
    SC --> NA
    NA -->|Generate TTS| TTS
    NA -->|Store Alert| FS
    FS -->|Realtime Listener| UI
    GCS -->|Serve Cached Audio| UI
    SM -->|Get Secrets| API
    SM -->|Get Secrets| CA
```

---

## Components

### Frontend (Cloud Run service)

**Technology**: React 19, TypeScript, Vite, Tailwind CSS, MediaPipe Pose, Nginx (container)

**Responsibilities**:
- Client-side video capture and posture analysis (MediaPipe Pose)
- Real-time score calculation (neck angle, shoulder tilt, head orientation)
- Degradation detection (5-minute rolling window, baseline comparison)
- Firebase Auth integration (Google Sign-In)
- Firestore real-time listeners for alert delivery
- PWA support for offline functionality and installation
- Served via Cloud Run (`posture-frontend`) with optional Firebase Hosting mirror for CDN

**Key Files**:
- `App.tsx`: Main application logic, posture analysis loop
- `utils/postureCalculations.ts`: Posture metrics calculations
- `utils/degradationDetector.ts`: Degradation event detection
- `services/firebaseConfig.ts`: Firebase initialization
- `services/authService.ts`: Authentication wrapper

### Cloud Run Services (FastAPI)

**Technology**: Python 3.11, FastAPI, Firebase Admin SDK (shared container image)

| Service | `SERVICE_TARGET` | Ingress | Responsibilities | Key Settings |
|---------|------------------|---------|------------------|--------------|
| API Service | `api` | Public | REST API (`/v1/events/degradation`, `/v1/alerts/*`, `/v1/feedback`), publishes events to Pub/Sub, enforces rate limits, handles Firestore & Secret Manager access | `concurrency=80`, `min-instances=0`, `max-instances=10`, `timeout=60s` |
| Worker Service | `worker` | `internal-and-cloud-load-balancing` (authenticated) | Receives Pub/Sub push on `/v1/events/degradation/push`, runs multi-agent workflow, generates TTS, writes alerts to Firestore | `concurrency=40`, `min-instances=0`, `max-instances=5`, `timeout=300s` |

Both services share the same codebase (`backend/app`) and are differentiated via `SERVICE_TARGET`.

**API Endpoints** (exposed by API service):
- `POST /v1/events/degradation`: Submit degradation event (returns 202 Accepted)
- `GET /v1/alerts/{job_id}`: Fetch alert by job ID
- `GET /v1/alerts/recent`: Get recent alerts for authenticated user
- `POST /v1/feedback`: Submit user feedback on intervention

**Worker Entry Point**:
- `POST /v1/events/degradation/push`: Pub/Sub push handler invoked only by authenticated Pub/Sub service accounts

**Key Files**:
- `backend/app/main.py`: FastAPI application entry point
- `backend/app/api/events.py`: Event API endpoints and Pub/Sub push handler
- `backend/app/worker_main.py`: Worker ASGI entry point
- `backend/app/services/firebase_service.py`: Firestore and Auth operations
- `backend/app/config.py`: Environment configuration

### Background Processing (Multi-Agent Workflow)

**Trigger**: Pub/Sub push to the private worker Cloud Run service (`/v1/events/degradation/push`) subscribed to `degradation-events`

**Agents**:

1. **Cause Analyst Agent** (`backend/app/agents/cause_analyst.py`)
   - Analyzes posture metrics (neck angle, shoulder diff, sitting time)
   - Identifies root cause of degradation
   - Uses Gemini API for contextual analysis
   - Output: Root cause summary + recommended intervention type

2. **Safety Checker Agent** (`backend/app/agents/safety_checker.py`)
   - Validates intervention content for safety and appropriateness
   - Checks for medical disclaimers where needed
   - Ensures on-brand tone (gentle, encouraging)
   - Output: Approved/rejected with feedback

3. **Nudge Agent** (`backend/app/agents/nudge.py`)
   - Selects delivery channel (audio, visual, notification)
   - Generates personalized message based on user preferences
   - Calls TTS service for voice nudges
   - Output: Formatted alert payload

**Flow**:
```
Pub/Sub Message → Cause Analyst → Safety Checker → Nudge Agent → Firestore Alert
                                                     ↓
                                               TTS Generation → Cloud Storage Cache
```

### Storage & Data

**Firestore Collections**:
- `users/{uid}/alerts/{job_id}`: AI-generated intervention alerts
- `users/{uid}/feedback/{job_id}`: User feedback on interventions
- `users/{uid}/stats_daily/{date}`: Daily aggregated posture statistics
- `users/{uid}/sessions/{session_id}`: Posture session tracking
- `users/{uid}/habits/{habit_id}`: User habits and completions
- `users/{uid}/improvement_plans/{plan_id}`: AI-generated 7-day improvement plans

**Cloud Storage Buckets**:
- `posturelyst-tts-cache`: Pre-generated and cached TTS audio files
  - Lifecycle: 90-day TTL
  - Access: Signed URLs with 5-minute expiry

**Secret Manager**:
- `gemini-api-key`: Gemini API key (latest version)
- `firebase-admin-key`: Firebase Admin SDK credentials (JSON)

---

## Data Flows

### 1. Sync Request (Posture Score Display)

```
User Browser → MediaPipe Pose → Calculate Score → Display in UI
```

**Latency**: <50ms (all client-side processing)

### 2. Degradation Event Submission

```
1. Browser detects score drop (DegradationDetector)
2. POST /v1/events/degradation with event payload
3. Cloud Run API validates and publishes to Pub/Sub
4. Return 202 Accepted with job_id
```

**Latency**: <100ms (API response time)

### 3. Async AI Pipeline

```
1. Pub/Sub pushes message to `/v1/events/degradation/push` (worker Cloud Run service)
2. Cause Analyst analyzes metrics → Gemini API call (~2s)
3. Safety Checker validates → Gemini API call (~1s)
4. Nudge Agent generates intervention → TTS call (~2s)
5. Store alert in Firestore → Realtime listener triggers
6. Browser receives alert and plays audio
```

**Total Latency**: ~5s (background processing, p95)

### 4. TTS Caching Flow

```
1. Check Cloud Storage for cached TTS (key: text hash)
2. If miss: Generate via Gemini TTS API → Store in GCS
3. Generate signed URL (5-minute expiry)
4. Return URL to client for playback
```

**Cache Hit Latency**: <400ms
**Cache Miss Latency**: ~2s (TTS generation + upload)

---

## Scaling & Performance

### Autoscaling Strategy

**Cloud Run Services**:
- **Min instances: 0** (API & worker) - Scale-to-zero for cost efficiency during idle periods
- **Max instances**: 10 (API) / 5 (worker) - Supports ~10k degradation events/hour
- **Concurrency**: 80 (API) / 40 (worker) - Tuned for FastAPI async workloads
- **CPU allocation**: Always allocated while requests run to keep async tasks responsive

**Load Test Results** (simulated with hey):
| Scenario | p50 | p95 | Error % | RPS | Notes |
|---|---:|---:|---:|---:|---|
| POST /v1/events/degradation | 60ms | 180ms | 0% | 200 | Pub/Sub publish |
| Background AI pipeline | 3.2s | 5.8s | 0.1% | N/A | Full workflow |

### Performance Optimizations

1. **TTS Caching**: 20 preset phrases pre-generated → <400ms delivery
2. **Firestore Indexing**: Composite indexes for user + timestamp queries
3. **Frontend Code Splitting**: Vite lazy loading for components
4. **CDN option**: Mirror static assets on Firebase Hosting CDN if a global edge cache is required

### Cold Start Mitigation

- Default to min-instances=0; optionally raise API service min instances during peak hours
- Keep container image lean (<100 MB) for fast cold starts
- Optional: schedule synthetic requests if consistent sub-100 ms latency is required

---

## Security

### IAM Matrix (Least Privilege)

| Service Account | Roles | Resources |
|---|---|---|
| `api-sa@PROJECT_ID.iam.gserviceaccount.com` | `roles/pubsub.publisher`<br/>`roles/datastore.user`<br/>`roles/storage.objectCreator`<br/>`roles/storage.objectViewer`<br/>`roles/iam.serviceAccountTokenCreator`<br/>`roles/secretmanager.secretAccessor` | Pub/Sub topic, Firestore, GCS TTS bucket, signed URL generation, Secret Manager |
| `service-[PROJECT_NUMBER]@gcp-sa-pubsub.iam.gserviceaccount.com` | `roles/run.invoker` | Invoke worker Cloud Run service via Pub/Sub push |
| `cloud-build-sa` | `artifactregistry.writer`<br/>`run.developer` | Artifact Registry<br/>Cloud Run |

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

      match /sessions/{sessionId} {
        allow read, write: if request.auth != null && request.auth.uid == userId;
      }

      match /habits/{habitId} {
        allow read, write: if request.auth != null && request.auth.uid == userId;
      }

      match /improvement_plans/{planId} {
        allow read, write: if request.auth != null && request.auth.uid == userId;
      }
    }
  }
}
```

### Transport Security

- **HTTPS Only**: Cloud Run (frontend & backend) enforces HTTPS; optional Firebase Hosting mirror also serves over HTTPS
- **Authentication**: Firebase ID tokens validated on backend via Firebase Admin SDK
- **Secrets**: No secrets in code/images; all via Secret Manager

### Privacy Guarantees

- **No Video Upload**: All video processing in-browser (MediaPipe Pose)
- **Minimal Data**: Only posture metrics (angles, scores) sent to backend
- **User Consent**: Camera permission requested explicitly
- **Data Retention**: 90-day TTL on alerts and feedback

---

## Trade-offs & Alternatives

### Cloud Run vs. GKE

**Why Cloud Run**:
- Managed infrastructure (no cluster ops)
- Built-in autoscaling and load balancing
- Pay-per-request pricing (cost-effective for MVP)
- Native Pub/Sub integration

**GKE Considerations**:
- More control over networking and scaling policies
- Better for multi-service mesh with complex dependencies
- Higher ops overhead and cost for MVP

### Cloud Run vs. App Engine

**Why Cloud Run**:
- Container-based (Docker) - more flexibility
- Better support for async patterns (Pub/Sub)
- Faster cold starts with container caching
- More granular autoscaling controls

### Cloud Run vs. Cloud Functions

**Why Cloud Run**:
- Longer request timeout (300s vs. 60s for Functions)
- Full FastAPI framework support
- Better for CPU-intensive workloads (AI processing)
- More control over concurrency settings

---

## Operational Readiness

### SLOs (Target)

| Metric | Target | Measurement |
|---|---:|---|
| API p95 latency | <200ms | Cloud Run metrics |
| Background pipeline p95 | <5s | Custom logs + metrics |
| Error rate (5xx) | <1% | Cloud Run error metrics |
| Availability | >99.5% | Cloud Run uptime |

### Alerting Policies (Roadmap)

- API p95 latency > 300ms for 5 minutes
- Error rate > 2% for 5 minutes
- Pub/Sub backlog > 1000 messages

### Rollback Strategy

**Traffic Splitting (Blue/Green)**:
```bash
# Deploy new revision (green)
gcloud run deploy posture-backend --image <new-image> --no-traffic

# Gradually shift traffic
gcloud run services update-traffic posture-backend \
  --to-revisions <new-revision>=20,<old-revision>=80

# Full rollback if needed
gcloud run services update-traffic posture-backend \
  --to-revisions <old-revision>=100
```

### Monitoring Runbook

**Check API Health**:
```bash
gcloud logging read \
  'resource.type="cloud_run_revision" AND resource.labels.service_name="posture-backend"' \
  --limit 50
```

**Check Pub/Sub Backlog**:
```bash
gcloud pubsub subscriptions describe degradation-events-sub \
  --format="value(numUnacknowledgedMessages)"
```

**Inspect Firestore Alert**:
- Navigate to Firestore console → `users/{uid}/alerts/{job_id}`
- Check `status` field (pending, completed, failed)

---

## Future Enhancements

### Cloud Run Jobs

**Use Case**: Scheduled TTS cache cleanup (remove files older than 90 days)

```bash
gcloud run jobs create tts-cleanup \
  --image gcr.io/posturelyst/cleanup:latest \
  --region asia-northeast1 \
  --tasks 1 \
  --schedule "0 2 * * *"  # Daily at 2 AM
```

### Multi-Region Deployment

- Deploy Cloud Run services in `us-central1`, `europe-west1`, `asia-northeast1`
- Global load balancer with Cloud CDN
- Firestore multi-region replication

### Progressive Rollout

- Canary deployments with 5% traffic
- Automated rollback based on error rate thresholds
- A/B testing for intervention variations

---

## Cost Optimization

**Current Architecture Cost**:
- Cloud Run: Pay per request + CPU/memory seconds (scale-to-zero)
- Firestore: Pay per read/write operation
- Cloud Storage: Pay per GB-month + egress
- Gemini API: Pay per token (flash model is cost-effective)

**Estimated Cost per 1k users/day**: ~$0.76

**Optimization Strategies**:
1. TTS caching reduces Gemini API calls by ~80%
2. Min instances = 0 during off-peak hours (configurable)
3. Firestore composite indexes reduce query costs
4. Optional Firebase Hosting CDN can reduce egress from Cloud Storage

---

## References

- [Cloud Run Documentation](https://cloud.google.com/run/docs)
- [Pub/Sub Best Practices](https://cloud.google.com/pubsub/docs/best-practices)
- [Firestore Security Rules](https://firebase.google.com/docs/firestore/security/get-started)
- [MediaPipe Pose](https://developers.google.com/mediapipe/solutions/vision/pose_landmarker)
- [Gemini API Documentation](https://ai.google.dev/docs)
