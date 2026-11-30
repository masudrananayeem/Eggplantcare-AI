# EggplantCare AI — BI-EDE thesis interface (v8)

Web interface for the **BI-EDE** thesis: background-robust ensemble deep learning for three-class eggplant leaf disease classification (**Healthy / Fungal leaf disease / Mosaic Virus**), trained on public white-background images and evaluated on pathologist-labelled field images.

> Research prototype. It screens leaf photos; it does not diagnose. It never fabricates predictions and shows no accuracy numbers until frozen Stage 5 results exist.

বাংলা নির্দেশনা: **[RUN_GUIDE_BN.md](./RUN_GUIDE_BN.md)** · A–Z audit: **[THESIS_AUDIT_REPORT_BN.md](./THESIS_AUDIT_REPORT_BN.md)** · Changes: **[CHANGELOG.md](./CHANGELOG.md)**

## Architecture

```
Browser (web / admin, React + Vite)
   │ 1. upload original photo → Firebase Storage  leaf-images/{uid}/{uuid-name}   (owner-only, write-once)
   │ 2. POST /api/scans { imagePath }  + Firebase ID token
   ▼
Cloudflare Worker (backend/)
   │ verifies token → reads THAT object from Storage (service account, pinned generation)
   │ checks JPEG/PNG/WebP signature → SHA-256 fingerprint
   │ 3. POST imageBase64 → inference service
   ▼
Inference service (inference-service/, FastAPI + ONNX Runtime, CPU)
   │ verifies bundle hashes at start-up → EXIF transpose → frozen preprocessing
   │ MobileNetV3-Small + EfficientNet-B0 + ConvNeXt-Tiny → uniform soft voting
   ▼  contract "bi-ede-inference/2": classOrder, fused + per-member probabilities, bundle metadata
Worker validates the 3-class contract → writes scans/{id} to Firestore (only the Worker can write scans)
```

| Folder | What it is |
|---|---|
| `frontend/apps/web` | Grower app (English/বাংলা): analyze with photo check & camera, occlusion map ("where the models looked"), history (detail, print, delete), disease guide, how it works, **About the model** (live model card), profile |
| `frontend/apps/admin` | Admin console (custom claim `admin: true`): exact per-class totals, model bundle status, paginated records |
| `frontend/packages/shared` | API client, Firebase, **`thesis.ts` / `thesis.bn.ts` (single source of truth for classes, photo spec, model card — English and Bangla)** |
| `backend` | Cloudflare Worker API (+ vitest tests) |
| `inference-service` | Ensemble model server for the frozen ONNX bundle (+ pytest tests, Dockerfile) |
| `kaggle/export_app_bundle.py` | Run in Kaggle after the Stage 4 freeze: checkpoints → ONNX bundle + parity reference |
| `firebase` | Firestore/Storage rules and indexes |
| `contract-fixtures` | Real inference response shared by the Python and TypeScript tests |

## Quick start (UI only)

```bash
cd frontend
cp .env.example .env        # Windows: Copy-Item .env.example .env
pnpm install
pnpm dev:web                # http://localhost:5173
pnpm dev:admin              # http://localhost:5174
```

The UI works without Firebase; sign-in, scans and history need Firebase + the Worker.

## Full local pipeline with a dummy model (plumbing test)

```bash
# terminal 1 — inference service with a DUMMY bundle (outputs are meaningless)
cd inference-service
pip install -r requirements-dev.txt
python tools/make_dummy_bundle.py bundle-dummy
MODEL_BUNDLE_DIR=bundle-dummy ALLOW_DUMMY_BUNDLE=1 INFERENCE_TOKEN=localtoken uvicorn app.main:app --port 7860

# terminal 2 — Worker
cd backend && npm install && cp .dev.vars.example .dev.vars
# in .dev.vars: AI_INFERENCE_URL=http://127.0.0.1:7860/predict and AI_INFERENCE_TOKEN=localtoken
npm run dev                 # http://localhost:8787/api/health and /api/model
```

The web header then shows **“Test model connected”** in red, and every result carries a *Test model* warning.

## Tests

```bash
cd frontend && pnpm test && pnpm build      # 14 tests (translations, thesis content, flags, CSV) + type-check + build
cd backend && npm test                      # 31 tests: contract, image checks, scan create/delete/explain with mocked Google APIs
cd inference-service && python -m pytest    # 34 tests: preprocessing, bundle verification, fusion, occlusion map, API
```

The same three suites run in GitHub Actions (`.github/workflows/ci.yml`).

## Deploy (summary — details in RUN_GUIDE_BN.md and docs/DEPLOYMENT.md)

1. Firebase: Email/Password auth, Firestore, Storage → `firebase deploy --only firestore:rules,firestore:indexes,storage`.
2. Service account for the Worker with IAM roles **Cloud Datastore User** and **Storage Object Viewer**.
3. Worker: set vars `FIREBASE_PROJECT_ID`, `FIREBASE_STORAGE_BUCKET`, `ALLOWED_ORIGINS`; secrets `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `AI_INFERENCE_URL`, `AI_INFERENCE_TOKEN` → `npm run deploy`.
4. Model: after the Stage 4 freeze, run `kaggle/export_app_bundle.py` in Kaggle, copy the bundle to `inference-service/bundle/`, run `python tools/check_parity.py bundle`, deploy the Docker image (e.g. a free CPU Hugging Face Space).
5. Frontend: two Cloudflare Pages projects (`apps/web/dist`, `apps/admin/dist`) with the `VITE_*` variables.

## Research boundaries

- Photos uploaded through the app are **not** part of the thesis training, validation or locked field test sets.
- Interface warnings (“low top probability”, “models disagree”) are display heuristics, not calibrated thresholds or thesis results.
- Evaluation numbers go into `MODEL_CARD.evaluation` (`packages/shared/src/thesis.ts`) only from frozen Stage 5 outputs.

## License

The **source code** in this repository is released under the [MIT License](./LICENSE).

The MIT License does **not** cover:

- the public source dataset (Howlader et al., Mendeley Data, reported as CC BY 4.0 — verify and cite it under its own licence);
- the self-collected field images and pathologist labels (private research data; shared only with consent and permission);
- trained model weights / ONNX bundles, unless you publish them separately with their own licence;
- photos users upload through the app.

