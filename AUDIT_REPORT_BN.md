# EggplantCare AI — V3 Interface & Functionality Audit

## What was checked
- User app navigation, sidebar, route states, dashboard, scan history, detection, profile and account modal
- Admin authentication, preview/live states, refresh and reporting screen
- Firebase Auth initialization, Firestore reads/writes, Storage upload paths and security rules
- Worker CORS, token verification, image validation, inference response handling and placeholder routes
- Workspace manifests, Firebase deploy configuration and Firestore query indexes

## Fixes included
1. Scan History reloads when the signed-in user changes; loading, error, empty and signed-out states are separated.
2. Dashboard no longer silently converts Firestore failures into an empty scan list.
3. API reachability and AI endpoint configuration are shown as separate statuses.
4. Added a 404 route instead of leaving unknown routes blank.
5. Added profile photo upload (JPG/PNG/WebP, up to 5 MB), with Firebase Storage rules.
6. Scan upload validates file type/size at the shared API layer; failed Firestore persistence attempts clean up the uploaded image.
7. Scan images are stored by private Storage path rather than persisting a bearer download URL.
8. Added the required Firestore composite index for `userId` + descending `createdAtMs`.
9. Tightened Firestore profile/scan field allowlists and Storage size/type/path rules.
10. Worker validates JSON, content type, base64 shape, size and actual JPEG/PNG/WebP file signatures.
11. Worker no longer returns fake empty data for unused history/dashboard/admin routes; it returns explicit HTTP 501 responses.
12. Inference supports up to five valid `topPredictions`, has a timeout and clearer error responses.
13. Admin Preview mode no longer offers a fake live refresh; live admin view has refresh/loading/sign-out states.
14. Admin security notice and setup documentation now describe the actual custom-claim + Firestore Rules model.
15. Firebase initialization waits for the complete set of expected frontend config values.

## Deployment steps after extracting
From project root:
```bash
cd frontend
pnpm install
```
Create `frontend/.env` from `.env.example`, configure Firebase values and `VITE_API_BASE_URL`, then run:
```bash
pnpm dev:web
pnpm dev:admin
```
Deploy Firebase rules and indexes from project root:
```bash
firebase deploy --only firestore:rules,firestore:indexes,storage
```
Set the Cloudflare Worker `ALLOWED_ORIGINS` to the exact deployed web/admin origins. Configure `FIREBASE_PROJECT_ID`, and set `AI_INFERENCE_URL` only after the trained model endpoint is available.

## Admin panel deep audit (V4)

Admin-এর authentication UX, custom-claim pre-check, bounded Firestore count queries, ২০-record cursor pagination, recent-100 sample breakdown, account-switch stale-response guard এবং responsive/accessibility polish আলাদাভাবে করা হয়েছে। বিস্তারিত: `ADMIN_AUDIT_REPORT_BN.md`।

## Known boundaries (not falsely marked as complete)
- A real disease prediction cannot work until a trained model inference endpoint is configured and tested with known validation images.
- Admin reporting is currently read directly from Firestore with custom-claim protected rules. The Worker admin endpoints are reserved and return HTTP 501.
- The app still needs a full dependency-installed build, browser/device QA, Firebase emulator tests, rate limiting, monitoring and production deployment checks.
- The source environment used for this audit had no network access to install npm dependencies, so a full `pnpm build` could not be run. TypeScript/TSX transpile syntax checks were run instead.
