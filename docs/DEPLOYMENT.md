# Deployment checklist

## 1. Firebase
- Enable Email/Password sign-in; create Firestore and Storage.
- `firebase deploy --only firestore:rules,firestore:indexes,storage` from the project root (copy `.firebaserc.example` to `.firebaserc` first).
- Indexes: `scans(userId, createdAtMs desc)`, `scans(userId, classId, createdAtMs desc)`, `scans(classId, createdAtMs desc)`.
- Leaf images: `leaf-images/{uid}/{file}` — owner read, create-once, delete (for failed scans). Profile photo: `profile-images/{uid}/avatar`.

## 2. Service account for the Worker
Google Cloud Console → IAM → service account with **Cloud Datastore User** and **Storage Object Viewer** (on the Firebase bucket). Create a JSON key, keep it offline, never commit it.

## 3. Worker
```bash
cd backend
npx wrangler secret put FIREBASE_CLIENT_EMAIL
npx wrangler secret put FIREBASE_PRIVATE_KEY
npx wrangler secret put AI_INFERENCE_URL
npx wrangler secret put AI_INFERENCE_TOKEN
npm run deploy
```
In `wrangler.toml` set `FIREBASE_PROJECT_ID`, `FIREBASE_STORAGE_BUCKET`, `ALLOWED_ORIGINS` (exact web + admin origins, no wildcard), `ENVIRONMENT="production"`. Optionally enable the `SCAN_RATE_LIMITER` block.

Check `/api/health`: `aiConfigured`, `databaseConfigured`, `storageConfigured` should all be `true` (presence of configuration, not a live write test). `/api/model` should show your bundle.

## 4. Inference service
See `inference-service/README.md` (parity gate first). Free option: Hugging Face Space (Docker SDK, CPU).

## 5. Cloudflare Pages
- Web: root `frontend`, build `pnpm --filter @eggplant/web build`, output `apps/web/dist`.
- Admin: root `frontend`, build `pnpm --filter @eggplant/admin build`, output `apps/admin/dist`.
- Variables: `VITE_API_BASE_URL` and all `VITE_FIREBASE_*`.

## 6. Admin claim
`cd scripts && npm install && GOOGLE_APPLICATION_CREDENTIALS=/secure/key.json npm run set-admin -- <UID>`; the user signs out and in again.

## 7. Before showing it to anyone
- Replace any dummy bundle; the app shows red warnings while a dummy is connected.
- Finalize `DEPLOYMENT_INPUT_SPEC` and class texts in `thesis.ts` after the pathologist answers (set `status: "locked"`).
- End-to-end test with a real account and a source validation image.
- Not included: monitoring, an automatic image retention policy (users can delete their own scans), automated rules tests (Firebase emulator).
