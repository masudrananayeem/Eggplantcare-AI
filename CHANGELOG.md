# Changelog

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
