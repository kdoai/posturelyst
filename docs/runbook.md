# Runbook

Operational procedures for deploying, monitoring, and troubleshooting Posturelyst.

---

## Deployment

### Frontend (Cloud Run)

```bash
# From repository root
gcloud builds submit --config=cloudbuild.yaml --project $PROJECT_ID
```

Cloud Build will:
1. Build the frontend container (`gcr.io/$PROJECT_ID/posture-frontend:$BUILD_ID`)
2. Push both the build-id tag and `latest`
3. Deploy to Cloud Run service `posture-frontend` (region `asia-northeast1`)

**Expected Output**:
- Cloud Build steps `build-image`, `push-image-*`, `deploy-cloud-run` succeed
- Cloud Run prints: `Service [posture-frontend] revision [...] deployed and serving 100 percent of traffic.`
- Service URL: `https://posture-frontend-xxxxx-an.a.run.app`

### Backend (Cloud Run)

```bash
cd backend

# Deploy via Cloud Build (recommended)
gcloud builds submit --config=cloudbuild.yaml

# Deploy API service (public HTTPS endpoints)
gcloud run deploy posture-backend \
  --source . \
  --region asia-northeast1 \
  --allow-unauthenticated \
  --concurrency 80 \
  --memory 512Mi \
  --cpu 1 \
  --min-instances 0 \
  --max-instances 10 \
  --timeout 60 \
  --set-env-vars ENVIRONMENT=production,GCP_PROJECT_ID=posturelyst,SERVICE_TARGET=api \
  --set-secrets GEMINI_API_KEY=gemini-api-key:latest

# Deploy worker service (private Pub/Sub push handler)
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
  --timeout 300 \
  --set-env-vars ENVIRONMENT=production,GCP_PROJECT_ID=posturelyst,SERVICE_TARGET=worker,\
      PUBSUB_SERVICE_ACCOUNT=service-[PROJECT_NUMBER]@gcp-sa-pubsub.iam.gserviceaccount.com,\
      PUBSUB_PUSH_AUDIENCE=https://posture-backend-worker-xxxxx-an.a.run.app/v1/events/degradation/push \
  --set-secrets GEMINI_API_KEY=gemini-api-key:latest
```

**Expected Output**:
```
Service [posture-backend] revision [...] deployed and serving 100% of traffic.
Service URL: https://posture-backend-xxxxx-an.a.run.app

Service [posture-backend-worker] revision [...] deployed and serving 100% of traffic.
Service URL: https://posture-backend-worker-xxxxx-an.a.run.app
```

### Firestore Rules & Indexes

```bash
# Deploy Firestore security rules
firebase deploy --only firestore:rules

# Deploy Firestore indexes
firebase deploy --only firestore:indexes
```

---

## Rollback

### Frontend (Cloud Run)

Cloud Run keeps all revisions of the `posture-frontend` service. To rollback:

```bash
# List revisions
gcloud run revisions list \
  --service posture-frontend \
  --region asia-northeast1

# Route 100% traffic back to a previous revision
gcloud run services update-traffic posture-frontend \
  --to-revisions <previous-revision>=100 \
  --region asia-northeast1

# Optional: split traffic for canary testing
gcloud run services update-traffic posture-frontend \
  --to-revisions <old-revision>=80,<new-revision>=20 \
  --region asia-northeast1
```

### Backend (Cloud Run)

Cloud Run keeps all revisions. To rollback:

```bash
# List revisions
gcloud run revisions list --service posture-backend --region asia-northeast1

# Route 100% traffic to a previous revision
gcloud run services update-traffic posture-backend \
  --to-revisions <previous-revision>=100 \
  --region asia-northeast1
```

**Gradual Rollback** (split traffic for testing):
```bash
# Route 80% to old, 20% to new
gcloud run services update-traffic posture-backend \
  --to-revisions <old-revision>=80,<new-revision>=20 \
  --region asia-northeast1
```

---

## Monitoring & Logs

### Cloud Run Logs

```bash
# Real-time logs (API)
gcloud run services logs tail posture-backend --region asia-northeast1

# Real-time logs (worker – Pub/Sub push)
gcloud run services logs tail posture-backend-worker --region asia-northeast1

# Filter by severity (API + worker)
gcloud logging read \
  'resource.type="cloud_run_revision" AND resource.labels.service_name=("posture-backend" OR "posture-backend-worker") AND severity>=ERROR' \
  --limit 50 \
  --format json

# Filter by job_id (usually in worker logs)
gcloud logging read \
  'resource.type="cloud_run_revision" AND jsonPayload.job_id="job-abc123"' \
  --limit 20
```

### Firestore Queries (via Firebase Console)

Check alert status:
1. Navigate to Firestore console
2. Collection: `users/{uid}/alerts/{job_id}`
3. Check `status` field: `pending`, `processing`, `ready`, `fallback`

### Cloud Run Metrics

Check autoscaling and performance:
1. Navigate to Cloud Console → Cloud Run → `posture-backend` (API) and `posture-backend-worker`
2. Click "Metrics" tab
3. Review for each service:
   - Request count (spike detection)
   - Instance count (autoscaling)
   - Request latency (p50, p95, p99)
   - CPU/Memory utilization

---

## Common Operations

### Check Service Health

```bash
# Check API service
gcloud run services describe posture-backend \
  --region asia-northeast1 \
  --format="value(status.conditions.status)"

# Check worker service
gcloud run services describe posture-backend-worker \
  --region asia-northeast1 \
  --format="value(status.conditions.status)"
```

### Scale Instances Manually

```bash
# Increase max instances during high traffic (API)
gcloud run services update posture-backend \
  --max-instances 20 \
  --region asia-northeast1

# Increase worker max instances if background queue grows
gcloud run services update posture-backend-worker \
  --max-instances 10 \
  --region asia-northeast1

# Adjust min instances (both services)
gcloud run services update posture-backend --min-instances 0 --region asia-northeast1
gcloud run services update posture-backend-worker --min-instances 0 --region asia-northeast1
```

### Update Environment Variables

```bash
# Update API env var
gcloud run services update posture-backend \
  --update-env-vars LOG_LEVEL=DEBUG \
  --region asia-northeast1

# Update worker env var
gcloud run services update posture-backend-worker \
  --update-env-vars LOG_LEVEL=DEBUG \
  --region asia-northeast1
```

### Rotate Secrets

```bash
# Create new secret version in Secret Manager
printf "NEW_API_KEY_HERE" | gcloud secrets versions add gemini-api-key --data-file=-

# Cloud Run will automatically use :latest
# Trigger a new deployment to pick up the change
gcloud run services update posture-backend \
  --region asia-northeast1
```

---

## Troubleshooting

### Issue: High Latency (p95 > 5s)

**Diagnosis**:
```bash
# Check recent slow requests
gcloud logging read \
  'resource.type="cloud_run_revision" AND jsonPayload.latency>5' \
  --limit 20
```

**Root Causes**:
1. **Gemini API slow**: Check `jsonPayload.agent` logs for Gemini API latency
2. **Cold starts**: Check instance startup logs
3. **Firestore slow queries**: Check for missing indexes

**Mitigation**:
- Increase `--min-instances` to reduce cold starts
- Add Firestore composite indexes
- Implement request timeout and fallback

### Issue: 5xx Errors

**Diagnosis**:
```bash
# Filter 5xx errors
gcloud logging read \
  'resource.type="cloud_run_revision" AND httpRequest.status>=500' \
  --limit 50
```

**Root Causes**:
1. **Gemini API quota exceeded**: Check error message for "quota"
2. **Firebase Admin SDK auth failure**: Check `FIREBASE_CREDENTIALS_PATH` secret
3. **Firestore connection timeout**: Check network connectivity

**Mitigation**:
- Verify Secret Manager secrets are accessible
- Check IAM permissions for service account
- Review error stack traces in logs

### Issue: Alerts Not Appearing in Frontend

**Diagnosis**:
1. Check Cloud Run logs for `job_id`
2. Check Firestore document exists: `users/{uid}/alerts/{job_id}`
3. Check alert `status` field

**Root Causes**:
1. **Background processing failed**: Check for error logs with `job_id`
2. **Firestore write failed**: Check IAM permissions
3. **Frontend realtime listener not set up**: Check browser console

**Mitigation**:
- Review error logs for the specific `job_id`
- Check Firestore security rules allow user read/write
- Verify Firebase Auth token is valid

### Issue: TTS Audio Not Playing

**Diagnosis**:
```bash
# Check TTS generation logs
gcloud logging read \
  'resource.type="cloud_run_revision" AND jsonPayload.service="tts_service"' \
  --limit 20
```

**Root Causes**:
1. **Cloud Storage bucket permissions**: Service account can't write
2. **Signed URL expired**: URLs expire after 5 minutes
3. **Gemini TTS API failure / 429**: Check error message

**Mitigation**:
- Check service account has `storage.objectCreator` role on bucket
- Frontend should request fresh signed URL if expired
- Worker automatically falls back to Google Cloud TTS presets when Gemini returns 429 or produces empty audio (`voice_url` may be a data URI). If repeated failures occur, check `tts_service` logs for errors and confirm IAM on the GCS bucket.

### Issue: Rate Limiting Too Aggressive

**Diagnosis**:
```bash
# Check rate limit denials
gcloud logging read \
  'resource.type="cloud_run_revision" AND httpRequest.status=429' \
  --limit 20
```

**Mitigation**:
- Update `RATE_LIMIT_PER_HOUR` environment variable
- Implement user-specific rate limit overrides in Firestore

---

## Incident Response

### Step 1: Assess Impact

1. Check Cloud Run metrics for request count and error rate
2. Review recent deployments (potential regression)
3. Check Cloud Status Dashboard: https://status.cloud.google.com/

### Step 2: Communicate

- Post to internal status channel
- Update status page (if applicable)
- Estimate time to resolution

### Step 3: Mitigate

**Quick Fixes**:
- Rollback to previous revision (see Rollback section)
- Increase instance limits if capacity issue
- Disable problematic feature via environment variable

**Long-term Fixes**:
- Hotfix deployment
- Add monitoring alerts to prevent recurrence

### Step 4: Post-Mortem

Document:
- Incident timeline
- Root cause
- Impact (users affected, duration)
- Action items to prevent recurrence

---

## Scheduled Maintenance

### Weekly Tasks

1. **Review Cloud Run logs** for errors and warnings
2. **Check Firestore quota usage** (read/write operations)
3. **Review Cloud Storage bucket size** (TTS cache)
4. **Monitor Gemini API quota** (token usage)

### Monthly Tasks

1. **Rotate API keys** in Secret Manager
2. **Review and optimize Firestore indexes**
3. **Analyze cost trends** (Cloud Run, Firestore, Gemini API)
4. **Update dependencies** (npm, pip)

---

## Performance Benchmarks

Reference values for expected performance:

| Metric | Target | Measurement Method |
|---|---:|---|
| API p50 latency | <100ms | Cloud Run metrics |
| API p95 latency | <200ms | Cloud Run metrics |
| Background pipeline p95 | <5s | Custom logs |
| Error rate (5xx) | <1% | Cloud Run metrics |
| Cold start time | <2s | Cloud Run logs |
| TTS cache hit rate | >80% | Custom logs |

---

## Emergency Contacts

**Google Cloud Support**: https://cloud.google.com/support

**Firebase Support**: https://firebase.google.com/support

## Additional Resources

- [Cloud Run Documentation](https://cloud.google.com/run/docs)
- [Firestore Documentation](https://firebase.google.com/docs/firestore)
- [Secret Manager Best Practices](https://cloud.google.com/secret-manager/docs/best-practices)
- [Gemini API Documentation](https://ai.google.dev/docs)
