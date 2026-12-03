# EggplantCare AI — backend (v9)

Server side of the BI-EDE thesis prototype (*Investigating Background Sensitivity and Cross-Domain Generalization in Eggplant Disease Classification Using Deep Learning Ensembles*, FYDP SP26D01849, Daffodil International University).

The web app and admin console live in the separate **eggplantcare-frontend** repo.

বাংলা A–Z deploy নির্দেশনা: **[DEPLOY_GUIDE_BN.md](./DEPLOY_GUIDE_BN.md)**

```
Browser (web / admin on Cloudflare Pages)
   │ Firebase ID token
   ▼
worker/  Cloudflare Worker API ──────────── Firestore (scans, model registry)
   │ resolves the ACTIVE model from the registry (admin console → Models)
   │ X-Inference-Token, { imageBase64, mimeType, profile }
   ▼
inference-service/  FastAPI + ONNX Runtime (Hugging Face Space, CPU)
   │ bundle downloaded from a private HF model repo, SHA-256 verified
   ▼ profiles: t3_uniform (default) · t3_weighted · t3_convnext
```

| Folder | What it is | Tests |
|---|---|---|
| `worker/` | Cloudflare Worker: scans, explanation maps, model registry + admin model API, rate limiting | 67 (vitest) |
| `inference-service/` | Ensemble server for the frozen ONNX bundle (profiles, MPO phone photos, HF Hub download, parity tool) | 57 (pytest) |
| `model-export/` | Colab/Kaggle script: frozen T3 checkpoints → ONNX bundle + parity reference | covered by inference tests |
| `firebase/` | Firestore rules/indexes (+ optional Storage rules) | — |
| `scripts/` | `set-admin` custom-claim script | — |
| `contract-fixtures/` | Real inference response shared by the Python and TypeScript tests | — |

## Model registry

Which trained model the app uses is data, not code. Firestore holds:

- `models/{id}` — public metadata (name, version, backbones, fusion, bundle profile, thesis results)
- `modelSecrets/{id}` — custom endpoint URL and tokens (no client can read it)
- `settings/inference` — `activeModelId`
- `modelEvents/*` — audit trail

Admin API (Firebase ID token with `admin: true`):

| Method | Path | |
|---|---|---|
| GET | `/api/admin/models` | models, active id, recent events, default endpoint, preset status |
| POST | `/api/admin/models` | register a model |
| POST | `/api/admin/models/presets` | add the three thesis models; activates T3 Uniform if nothing is active |
| PATCH | `/api/admin/models/:id` | edit, retire (`status: "retired"`), restore |
| POST | `/api/admin/models/:id/test` | health, model card, class order, profile, backbones, real probe prediction |
| POST | `/api/admin/models/:id/activate` | re-test, then switch atomically (`{ "force": true }` to override a failed test) |
| DELETE | `/api/admin/models/:id` | only retired, inactive models |

Public: `GET /api/health`, `GET /api/model` (active model + live bundle card), `GET /api/models`.
Scans: `POST /api/scans`, `DELETE /api/scans/:id`, `POST /api/scans/:id/explain`.

Every scan stores `modelId`, `registryModel {name, version, profile}`, the bundle metadata and the image SHA-256. The explanation map is computed by the model that produced the scan.

Without any registry entry the Worker uses `AI_INFERENCE_URL` directly (`environment-default`), so a fresh deployment works before the admin opens the Models page.

## Photo storage modes

`IMAGE_STORAGE = "none"` (default): the browser sends the photo to the Worker, nothing is stored except a small preview — runs on Firebase's free Spark plan. `IMAGE_STORAGE = "firebase"`: photos stay in Firebase Storage (Blaze plan) and the Worker reads them from there (pinned generation).

## Local development

```bash
# inference service with a dummy bundle (outputs are meaningless)
cd inference-service && pip install -r requirements-dev.txt
python tools/make_dummy_bundle.py bundle-dummy
MODEL_BUNDLE_DIR=bundle-dummy ALLOW_DUMMY_BUNDLE=1 INFERENCE_TOKEN=localtoken uvicorn app.main:app --port 7860

# Worker
cd worker && npm install && cp .dev.vars.example .dev.vars && npm run dev   # http://localhost:8787/api/health
```

## Tests

```bash
cd worker && npm test && npx wrangler deploy --dry-run
cd inference-service && python -m pytest
```

## Research boundaries

- Photos uploaded through the app are not part of the thesis training, validation or field test sets, and no reported number was measured on them.
- Field labels are expert-assisted visual reassessments; the app never claims laboratory confirmation.
- Interface warnings (low top probability, models disagree) are display heuristics, not calibrated thresholds.

## License

Source code: MIT (see `LICENSE`). Not covered: the public dataset (its own CC BY 4.0 licence), the self-collected field images and labels, model weights/ONNX bundles, and photos users upload.
