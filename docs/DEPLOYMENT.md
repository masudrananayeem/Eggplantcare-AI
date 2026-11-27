# Deployment checklist

## 1. Local run
Follow the Quick start section in the root README. The UI can be inspected without Firebase; real authentication and scans need credentials.

## 2. Firebase
- Enable Email/Password sign-in.
- Create Firestore and Firebase Storage.
- Deploy `firebase/firestore.rules` and `firebase/storage.rules`.
- Fill every `VITE_FIREBASE_*` setting in `frontend/.env`.
- The frontend saves successful scan metadata and uploaded leaf images to Firestore/Storage.
- Add the required Firestore composite index if Firebase reports one for `scans`: `userId` ascending + `createdAtMs` descending.

## 3. Worker
- Set `FIREBASE_PROJECT_ID` to your Firebase project ID (Wrangler var or secret).
- Set `AI_INFERENCE_URL` only when your model-serving endpoint is ready.
- Set `AI_INFERENCE_TOKEN` if required.
- Set `ALLOWED_ORIGINS` to the exact deployed frontend origins.
- Deploy with `npm run deploy`.

The Worker verifies Firebase ID tokens directly with Google's Secure Token JWK set using `jose`. Admin access requires a server-controlled Firebase custom claim `admin: true`; never grant it from client-editable profile data.

## 4. Cloudflare Pages
Create two Pages projects:
- User app: root `frontend`, build `pnpm --filter @eggplant/web build`, output `apps/web/dist`.
- Admin app: root `frontend`, build `pnpm --filter @eggplant/admin build`, output `apps/admin/dist`.

Set the Firebase config and Worker API base URL in both Pages projects.

## 5. Important current boundaries
- Real model predictions require your private inference endpoint. Without it, the Worker returns `AI_NOT_CONFIGURED`.
- Scan history is saved by the signed-in user's browser to Firebase after a successful Worker inference response.
- The admin overview endpoints currently return empty aggregate placeholders. Before public deployment, implement admin Firestore aggregation in the Worker using a trusted server-side Firebase Admin/Google service account integration.
- Add rate limiting, abuse protection, monitoring, image retention policy and automated tests before production.
