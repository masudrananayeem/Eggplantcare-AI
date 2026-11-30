# Changelog

## v8 — "Where did the models look?" occlusion map (2026-12-01)

- **Inference service `POST /explain`**: occlusion sensitivity map for the fused ensemble. A 7×7 grid (4–10 allowed) of patches is replaced by the normalization mean; the drop in the target class's fused probability is returned per cell, already mapped back to the original image (letterbox padding, resize and centre-crop handled). ONNX-only, no gradients, so it works for all three backbones. Cost ≈ grid² + 1 forward passes per model.
- Preprocessing refactored around one `layout()` function shared by `to_tensor` and the map, with a test that the tensor is bit-identical to v7.
- **Worker `POST /api/scans/:id/explain`**: owner-only, re-reads the stored image, targets the saved predicted class, validates the map (cells inside the image, finite drops, study class only). Nothing is stored.
- **UI**: "Show where the models looked" under the leaf image (Detect result and history), red overlay scaled by probability drop with a minimum threshold so tiny effects stay faint, hide/show toggle, legend and caveat in English and Bangla. Hidden in print.
- Tests: inference 27 → 34, backend 28 → 31.

## v7 — Bangla UI, field-friendly upload, privacy controls (2026-11-30)

### UI
- **English / বাংলা toggle** in the header for the whole grower app (all pages, errors, flags, dates and numbers in Bangla digits). Choice is remembered; Bangla browsers start in Bangla. Bangla thesis texts live in `packages/shared/src/thesis.bn.ts`, next to the English canonical text.
- **Photo check** after choosing an image: warns about low resolution, very dark or over-exposed photos. Advisory only — the uploaded file is never changed.
- **Take a photo / Choose from gallery** buttons (rear camera on phones).
- **Print / save PDF** report for a result (page or history dialog) with a report header and disclaimer; navigation is hidden in print.
- **Delete scan** from the history dialog (record + photo).
- Scan history shows cards on phones and a table on larger screens; review flags now show their explanation, not only a label.
- Installable on phones (web app manifest + icons); page titles follow the current page; dialogs lock background scrolling and focus the close button.

### Backend / model server
- Worker `DELETE /api/scans/:id`: ownership checked server-side (404 for missing or someone else's scan), deletes with `currentDocument.exists`; the browser then removes the photo. No new IAM role needed.
- Inference service: CPU work moved off the event loop (health checks stay responsive); malformed EXIF returns 422 instead of 500.

### Licence
- Added MIT `LICENSE` for the source code; `"license": "MIT"` in every package.json. README explains that datasets, field images, model weights and user photos are not covered.

### Quality
- Frontend unit tests (14): every English UI string has a Bangla translation with the same placeholders, Bangla thesis content mirrors the English structure, review flags, CSV escaping.
- Backend tests 24 → 28 (scan deletion).
- GitHub Actions CI (`.github/workflows/ci.yml`) runs all three test suites and the frontend build.

## v6 — thesis-aligned interface (2026-11-30)

### Thesis alignment
- Single source of truth `frontend/packages/shared/src/thesis.ts`: 3 classes (Healthy 0, Fungal 1, Mosaic Virus 2), out-of-scope list, ensemble members, draft deployment photo spec, model card.
- Disease library rewritten for the three study classes + "Not covered" section (White Mold, Wilt, insect damage, mixed infections, non-leaf photos). Removed "Early blight" / "Leaf curl" cards.
- Photo tips no longer say "use a plain background" (contradicted the field-background design).
- Result panel: fused probability for every class, per-backbone table, fusion method, bundle/seed/regime, advisory flags (low top probability, models disagree, test model), closed-set warning.
- New **About the model** page with live bundle info (hashes, class order check), evaluation-results placeholder (empty until Stage 5), data-use statement.
- Inference contract v2 with strict validation; out-of-study classes are rejected, never stored.
- Each scan stores model bundle metadata and the image SHA-256.

### New components
- `inference-service/`: FastAPI + ONNX Runtime ensemble server, manifest hash verification, required preprocessing config, EXIF handling, decompression-bomb guard, uniform/weighted soft voting, dummy bundle generator, parity checker, Dockerfile, 27 tests.
- `kaggle/export_app_bundle.py`: frozen checkpoints → ONNX + manifest + parity reference (not executed here).
- `contract-fixtures/`: real service output consumed by the Worker tests.

### Backend / security
- Worker reads the image from Storage itself (pinned generation) instead of trusting a second base64 copy from the browser; request body is now just `{ imagePath }`.
- Deterministic scan IDs (retries cannot duplicate records), typed Firestore encoding, `ApiError` mapping, optional rate limiter, configurable timeout, `/api/model`.
- Storage: leaf images write-once; Firestore: profile field types/lengths validated; extra indexes for class filters.
- Worker refactored into modules with 24 vitest tests.

### Frontend
- Web app split into pages/components; lazy routes and vendor chunks (main chunk 48 kB instead of 759 kB).
- Fixed CSV export (rows were joined with a literal `\n`; BOM broken); added formula-injection guard and more columns.
- Server-side class filter in history; scan detail dialog with the stored image.
- Exact per-class counts on dashboard and admin (admin previously used a 100-scan sample).
- Service status re-checks when the tab becomes visible; drag-and-drop upload; upload/analyze stages; friendly Firebase auth errors; skip link and ARIA improvements.
- Removed unused `recharts`; fonts loaded once.

### Admin
- Per-class totals, model bundle panel, dummy/class-order warnings, storage status card, class filter, overview no longer reloaded on every page change, 3×2 metric grid.
