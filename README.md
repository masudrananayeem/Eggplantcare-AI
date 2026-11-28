# EggplantCare AI — FYDP Starter

A responsive eggplant leaf disease diagnosis platform with a frontend monorepo (`web` + `admin`) and a separate Cloudflare Worker backend.

## Architecture
- `frontend/apps/web`: farmer/user-facing React app
- `frontend/apps/admin`: admin dashboard React app
- `frontend/packages/shared`: shared API client, Firebase setup, types, utilities
- `backend`: separate Cloudflare Worker API
- Firebase: Authentication, Firestore, Storage
- AI inference: external endpoint configured later; no model or Colab code is included.

## Important
The application does **not** fabricate predictions. Until `AI_INFERENCE_URL` is configured, scan requests return `503 AI_NOT_CONFIGURED` and the UI explains that model integration is pending.

## Requirements
- Node.js 20+
- pnpm 9+
- Cloudflare account / Wrangler
- Firebase project

## Run frontend
```bash
cd frontend
cp .env.example .env
pnpm install
pnpm dev:web
```
Web: http://localhost:5173

Run admin separately:
```bash
pnpm dev:admin
```
Admin: http://localhost:5174

## Build
```bash
pnpm build
```

## Deploy frontend
Build each app separately:
```bash
pnpm --filter @eggplant/web build
pnpm --filter @eggplant/admin build
```
Deploy `frontend/apps/web/dist` and `frontend/apps/admin/dist` as separate Cloudflare Pages projects. Set each app's `VITE_API_BASE_URL` to the deployed Worker URL and configure the Firebase `VITE_*` variables.

## Backend
```bash
cd ../backend
cp .dev.vars.example .dev.vars
npm install
npm run dev
```

Set Worker variables/secrets:
```bash
# FIREBASE_PROJECT_ID can be a Wrangler variable.
npx wrangler secret put AI_INFERENCE_URL
npx wrangler secret put AI_INFERENCE_TOKEN
npx wrangler secret put FIREBASE_CLIENT_EMAIL
npx wrangler secret put FIREBASE_PRIVATE_KEY
```
The service account must have Google Cloud IAM role `roles/datastore.user` (Cloud Datastore User). For local development, put these values in ignored `backend/.dev.vars`. Never add the service-account private key to frontend variables or commit it.

## Firebase setup
1. Create a Firebase project.
2. Enable Email/Password Authentication.
3. Create Firestore database.
4. Enable Firebase Storage (required for leaf scan images and profile photos).
5. Register two web apps (or use one Firebase project for both apps).
6. Fill frontend environment variables.
7. Grant the administrator Firebase custom claim `admin: true` using `scripts/set-admin-claim.cjs`; do not set admin permissions from the browser or profile form.
8. From the project root, deploy Firestore rules, the composite index and Storage rules: `firebase deploy --only firestore:rules,firestore:indexes,storage`.

## AI inference contract
Configure `AI_INFERENCE_URL` to an HTTPS endpoint that accepts:
```json
{ "imageBase64": "<base64>", "mimeType": "image/jpeg" }
```
Expected response:
```json
{
  "disease": "Early blight",
  "confidence": 0.94,
  "classId": "early_blight",
  "topPredictions": [
    { "classId": "early_blight", "disease": "Early blight", "confidence": 0.94 }
  ]
}
```
The Worker validates and normalizes the response. Adapt the endpoint adapter in `backend/src/index.ts` to match your own model-serving API. Your Colab notebook/model remains private and is not part of this repository.

## Notes
- Protected routes verify Firebase ID tokens directly using Google's published Secure Token JWK set through `jose`.
- Admin UI reads Firestore directly under Security Rules requiring the server-controlled Firebase custom claim `admin: true`. The Worker admin routes are reserved and return HTTP 501.
- Scan images are uploaded to owner-restricted Firebase Storage. The browser sends the image payload and its owner-scoped Storage path to the Worker; after validating the Firebase ID token and AI result, the Worker writes the scan document to Firestore using server-only credentials. Firestore client rules deny scan creation.
- Update CORS origins before production.

## Authentication verification adapter
The Worker verifies Firebase ID tokens directly using Google's published Secure Token JWK set through `jose`. Admin access requires a server-controlled Firebase custom claim `admin: true`; never allow a client to set this claim.


## Quick start (local interface preview)

1. Install Node.js 20+ and pnpm:
   ```bash
   npm install -g pnpm
   ```
2. Open a terminal in `eggplantcare-ai/frontend`.
3. Create `.env` from `.env.example`:
   ```bash
   cp .env.example .env
   ```
   On Windows PowerShell:
   ```powershell
   Copy-Item .env.example .env
   ```
4. Install dependencies:
   ```bash
   pnpm install
   ```
5. Start the user website:
   ```bash
   pnpm dev:web
   ```
6. Open `http://localhost:5173`.
7. In a second terminal, from the same `frontend` folder, start admin:
   ```bash
   pnpm dev:admin
   ```
8. Open `http://localhost:5174`.

You can inspect the user interface without Firebase credentials. The sign-in dialog explains which setup is missing. Authentication, real scan submission, Firestore history and admin data require Firebase and Worker configuration. A real prediction is never simulated.

## Run the API locally

In a separate terminal:
```bash
cd eggplantcare-ai/backend
npm install
cp .dev.vars.example .dev.vars
npm run dev
```
Open `http://localhost:8787/api/health` to check the Worker. Health may report `aiConfigured: false` until you set your private inference endpoint.

## Recommended setup order
1. Run the UI locally first.
2. Create/configure Firebase and fill `frontend/.env`.
3. Deploy/configure the Worker and set its Firebase project ID.
4. Configure the private model-serving endpoint when ready.
5. Test with real leaf photos and compare model results against known validation samples.


বাংলায় ধাপে ধাপে চালানোর নির্দেশনা: [`RUN_GUIDE_BN.md`](./RUN_GUIDE_BN.md)

## Latest UI improvements

The web app now includes a collapsible desktop sidebar (expand/collapse from the sidebar or top bar), a step-by-step How it works page, extended grower sign-up fields, an editable My profile page backed by Firestore, searchable scan history with CSV export, searchable disease reference cards, and an expanded dashboard with field checklist and quick links. These profile and scan features require Firebase configuration; real predictions require a configured model inference endpoint.


## Audit update
This build includes improved auth-aware history loading, clearer API-vs-model status, profile photo uploads, Firestore query indexes, stricter Firebase rules, image signature validation in the Worker, and admin preview/live-state handling. Run the Firebase deployment command in `RUN_GUIDE_BN.md` after updating the project.


### V5 storage/database security note
Cloudinary is not connected in this project; image files use owner-restricted Firebase Storage. Scan documents are now written only by the authenticated Cloudflare Worker using server-side Firestore credentials. Configure `FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY` as Worker secrets (service account role: Cloud Datastore User); never expose them to frontend code.
