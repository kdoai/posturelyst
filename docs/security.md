# Security

Security architecture, threat model, and data protection for Posturelyst.

---

## Threat Model (STRIDE)

### Spoofing
**Threat**: Unauthorized users accessing other users' data or impersonating legitimate users.

**Mitigations**:
- Firebase Authentication with Google Sign-In (OAuth 2.0)
- Firebase ID tokens validated on backend via Firebase Admin SDK
- Firestore security rules enforce user ownership checks
- Cloud Run service account with IAM-restricted permissions

**Implementation**:
- `app/middleware/auth.py`: Validates Firebase ID token on every request
- `firestore.rules`: Helper function `isOwner(userId)` validates `request.auth.uid`

### Tampering
**Threat**: Malicious modification of data in transit or at rest.

**Mitigations**:
- HTTPS only for all communication (Cloud Run enforces TLS)
- Firestore data encrypted at rest (AES-256 by Google)
- Immutable audit logs in Cloud Logging
- Request validation via Pydantic models

**Implementation**:
- Cloud Run automatic HTTPS termination
- Pydantic models (`app/models/events.py`, `app/models/alerts.py`) validate request schemas
- Firestore automatic encryption at rest

### Repudiation
**Threat**: Users denying actions they performed (e.g., submitting feedback).

**Mitigations**:
- Structured audit logs with user ID and timestamps
- Firestore documents include `created_at` timestamp
- Cloud Logging retains logs for 30 days (configurable)
- Correlation IDs for request tracing

**Implementation**:
- `structlog` logger with user ID and job ID in all log entries
- Firestore documents include `created_at`, `updated_at` timestamps
- Cloud Run automatic request logging with trace IDs

### Information Disclosure
**Threat**: Sensitive data exposed to unauthorized parties.

**Mitigations**:
- **Privacy-first architecture**: All video processing in-browser (MediaPipe Pose)
- **No video upload**: Only posture metrics (angles, scores) sent to backend
- Secret Manager for API keys and credentials
- IAM least privilege for service accounts
- Firestore security rules prevent cross-user data access
- Signed URLs for Cloud Storage (5-minute expiry)

**Implementation**:
- MediaPipe Pose runs entirely in browser (see `App.tsx`)
- Secret Manager stores: `gemini-api-key` (plus optional `firebase-admin-key` for local dev)
- Service account roles: `secretmanager.secretAccessor`, `datastore.user`, `storage.objectCreator`
- `firestore.rules`: Users can only read/write their own documents

### Denial of Service (DoS)
**Threat**: Overwhelming the system with requests to cause unavailability.

**Mitigations**:
- Cloud Run autoscaling (1-10 instances, configurable to 1000+)
- Rate limiting: 100 requests per user per hour
- Request timeout: 300s (Cloud Run max)
- Quota limits on Gemini API (per-project basis)
- Optional Firebase Hosting CDN mirror for additional edge shielding

**Implementation**:
- `app/middleware/rate_limit.py`: In-memory rate limiter (100 req/hour per user)
- Cloud Run concurrency: 80 requests per instance
- Gemini API timeout: 30s
- Cloud Run timeout: 300s

### Elevation of Privilege
**Threat**: Users gaining unauthorized elevated permissions.

**Mitigations**:
- Isolated service accounts per component
- IAM roles scoped to minimal required permissions
- Firestore security rules enforce user ownership
- No admin API endpoints exposed publicly

**Implementation**:
- Cloud Run service account: `cloud-run-sa@posturelyst.iam.gserviceaccount.com`
- IAM roles: `pubsub.publisher`, `secretmanager.secretAccessor`, `datastore.user`
- Firestore rules: `allow write: if false` for `stats_daily` (backend-only writes)

---

## Data Classification

| Data Type | Classification | Storage Location | Retention | Protection |
|---|---|---|---|---|
| Video frames | **N/A** | Browser only (never stored) | Real-time processing | Local MediaPipe |
| Posture metrics | Non-PII | Firestore (`stats_daily`) | 90 days | AES-256 at rest |
| User profile | PII | Firestore (`users`) | Account lifetime | AES-256 at rest, TLS in transit |
| Alerts | Non-PII | Firestore (`alerts`) | 90 days | AES-256 at rest |
| Habit data | Non-PII | Firestore (`habits`) | Account lifetime | AES-256 at rest |
| TTS audio | Non-PII | Cloud Storage | 90 days | AES-256 at rest, signed URLs |
| API keys | Secrets | Secret Manager | Rotated quarterly | Encrypted, access-controlled |
| Logs | Operational | Cloud Logging | 30 days | Encrypted at rest |

---

## IAM Matrix (Least Privilege)

### Cloud Run Service Account (API & Worker)
**Service Account**: `api-sa@posturelyst.iam.gserviceaccount.com`

| Role | Resources | Justification |
|---|---|---|
| `pubsub.publisher` | `degradation-events` topic | API service publishes degradation events |
| `secretmanager.secretAccessor` | `gemini-api-key` (and `firebase-admin-key` for local dev) | Access Gemini key / optional Firebase admin key |
| `datastore.user` | Firestore database | Read/write alerts, sessions, rate-limit docs |
| `storage.objectCreator` / `storage.objectViewer` | `posturelyst-tts-cache` bucket | Upload/read cached TTS audio |
| `iam.serviceAccountTokenCreator` | N/A | Generate signed URLs for TTS cache |
| `logging.logWriter` | Cloud Logging | Structured application logs |

### Pub/Sub Push Service Agent
**Service Account**: `service-[PROJECT_NUMBER]@gcp-sa-pubsub.iam.gserviceaccount.com`

| Role | Resources | Justification |
|---|---|---|
| `run.invoker` | `posture-backend-worker` Cloud Run service | Allow Pub/Sub to invoke the private worker endpoint |

### Cloud Build Service Account
**Service Account**: `cloud-build-sa@posturelyst.iam.gserviceaccount.com`

| Role | Resources | Justification |
|---|---|---|
| `artifactregistry.writer` | Artifact Registry | Push Docker images |
| `run.developer` | Cloud Run | Deploy services |

### Frontend (Client-Side)
**Authentication**: Firebase Auth (Google Sign-In)

| Access | Resources | Justification |
|---|---|---|
| Read/Write (via Firestore rules) | `users/{uid}/*` | User can access only their own data |
| None | Video data | All processing in-browser, never uploaded |

---

## Secrets Management

### Secret Manager
All sensitive credentials stored in Google Cloud Secret Manager:

**Secrets**:
1. `gemini-api-key`: Gemini API key
   - Used by: Cloud Run service
   - Rotation: Quarterly (manual)
   - Access: `cloud-run-sa` only

2. `firebase-admin-key`: Firebase Admin SDK credentials (JSON) — **local development only**
   - Used by: Local development / emulators (production relies on Workload Identity)
   - Rotation: Annually (or on compromise)
   - Access: Limited to developers or `api-sa` if required locally

**Access Pattern**:
```python
# app/config.py
firebase_credentials_path: str = os.getenv("FIREBASE_CREDENTIALS_PATH", "")

# app/services/secret_manager.py
firebase_creds_json = secret_manager.get_secret(settings.firebase_credentials_secret)
```

**Best Practices**:
- Secrets never committed to Git (see `.gitignore`)
- Environment variables reference secret *names*, not values
- Secret versions managed centrally (`:latest` tag)
- Audit logs for secret access

---

## Firestore Security Rules

### Rules Overview
File: `firestore.rules`

**Key Principles**:
1. **User isolation**: Users can only access their own documents
2. **Authentication required**: All operations require `request.auth != null`
3. **Backend-only writes**: `stats_daily` collection is read-only for clients

**Helper Function**:
```javascript
function isOwner(userId) {
  return request.auth != null && request.auth.uid == userId;
}
```

**Collection-Specific Rules**:

| Collection | Read | Write | Notes |
|---|---|---|---|
| `users/{userId}` | Owner only | Owner only | Profile data |
| `users/{userId}/alerts/{jobId}` | Owner only | Owner only | AI interventions |
| `users/{userId}/feedback/{jobId}` | Owner only | Owner only | User feedback |
| `users/{userId}/stats_daily/{date}` | Owner only | **Denied** | Backend-only writes |
| `users/{userId}/posture_sessions/{sessionId}` | Owner only | Owner only | Session tracking |
| `users/{userId}/improvement_plans/{planId}` | Owner only | Owner only | Habit plans |
| `users/{userId}/habits/{habitId}` | Owner only | Owner only | Habit definitions |
| `users/{userId}/habit_completions/{completionId}` | Owner only | Owner only | Habit tracking |

---

## Transport Security

### HTTPS Enforcement
- **Cloud Run (frontend & backend)**: Automatic HTTPS termination, HTTP→HTTPS redirects
- **Optional Firebase Hosting mirror**: Automatic HTTPS via CDN
- **TLS Version**: TLS 1.2+ enforced

### CORS Policy
**Allowed Origins** (configured in `app/main.py`):
```python
allowed_origins = [
    "http://localhost:5173",        # Local dev
    "https://posture-frontend-*.run.app",
    "https://XXX.web.app"  # Optional Firebase mirror
]
```

**Allowed Methods**: `GET`, `POST`, `PUT`, `DELETE`
**Allowed Headers**: `Content-Type`, `Authorization`

### Security Headers
Cloud Run automatically sets:
- `Strict-Transport-Security`: HSTS enabled
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`

---

## Privacy Guarantees

### Video Processing
**Guarantee**: No video or images are ever uploaded to servers.

**Implementation**:
- MediaPipe Pose runs in browser (WebAssembly)
- Only numeric metrics sent to backend:
  - Neck angle (degrees)
  - Shoulder tilt (degrees)
  - Head orientation (degrees)
  - Sitting time (minutes)

**Code Reference**: `App.tsx`, `utils/postureCalculations.ts`

### User Consent
**Camera Permission**:
- Explicitly requested via browser API
- Users can revoke at any time
- Permission status displayed in UI

**Data Collection**:
- Users informed of data collection in UI
- Opt-in for analytics (TBD)

### Data Retention
**Firestore TTL**:
- Alerts: 90 days (configurable via `app/config.py`)
- Feedback: 90 days
- TTS audio: 90 days (Cloud Storage lifecycle policy)

**Right to Deletion**:
- Users can delete their account via Firebase Auth
- Firestore documents auto-deleted on account deletion (via Firebase extensions)

## References

- [Firebase Security Rules Documentation](https://firebase.google.com/docs/firestore/security/get-started)
- [Cloud Run IAM](https://cloud.google.com/run/docs/securing/managing-access)
- [Secret Manager Best Practices](https://cloud.google.com/secret-manager/docs/best-practices)
- [OWASP Top 10](https://owasp.org/www-project-top-ten/)
