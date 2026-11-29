# Kaggle → app bundle

`export_app_bundle.py` converts the **frozen** Stage 4 checkpoints into the ONNX bundle served by `inference-service/`. Run it in a Kaggle notebook (CPU is enough) only after `freeze_record.json` exists.

Checklist before running:

- [ ] Deployment checkpoints were predeclared in the freeze record (e.g. T3 · best_challenge · seed 42 · uniform fusion) — not picked from field-test results.
- [ ] `preprocessing` values are copied from the frozen `preprocessing_config.json` (input size, resize mode, interpolation, padding colour, mean/std, EXIF handling).
- [ ] `build_model` and `eval_transform` are imported from your own Stage 3/4 code, not rewritten.
- [ ] Parity images are 20–50 files from the **source selection/validation split** (public CC BY 4.0 data) — never internal-test or field-test images.

Afterwards read every printed line: each member must report `ONNX vs PyTorch max |Δp|` ≤ 1e-4. Then run `python tools/check_parity.py bundle` in `inference-service/`.

The script was written for PyTorch ≥ 2.1 and was **not executed** in the environment that produced this repository. Treat its first Kaggle run as a test and report any error.
