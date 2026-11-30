# Connecting the frozen BI-EDE model

The app never contains model weights or hard-coded predictions. Until a model is connected the Worker returns `AI_NOT_CONFIGURED`.

1. **Freeze first.** Finish Stage 4 (protocol §8.4, S4.07). Predeclare which checkpoints the app will serve, e.g. regime T3, `best_challenge`, seed 42, uniform soft voting.
2. **Export in Kaggle.** Run `kaggle/export_app_bundle.py` with your own `build_model` and deterministic `eval_transform`. It writes `model_manifest.json`, three ONNX files and a parity reference.
3. **Parity gate.** Copy the bundle to `inference-service/bundle/` and run `python tools/check_parity.py bundle` → must print `PASS`.
4. **Serve.** Run/deploy `inference-service` (Docker). Set `INFERENCE_TOKEN`.
5. **Connect the Worker.** Secrets `AI_INFERENCE_URL=https://<host>/predict` and `AI_INFERENCE_TOKEN`. `/api/model` then shows the bundle in the app's *About the model* page.
6. **Smoke test** with a few SOURCE validation images whose labels you know. Do not use the locked field test set for this.

## Explanation map

`/api/scans/:id/explain` (owner only) forwards the stored image to `<inference>/explain` (override with the Worker var `AI_EXPLAIN_URL`). The result is shown as an overlay and is not saved.

## Contract

Request: `POST { "imageBase64": "...", "mimeType": "image/jpeg" }` with `Authorization: Bearer <token>`.

Response (`bi-ede-inference/2`): `classOrder` must be exactly `["healthy","fungal","mosaic_virus"]`; `probabilities` and each member's `probabilities` must be in [0,1] and sum to 1 (±0.001). The Worker rejects anything else (502 `INVALID_INFERENCE_RESPONSE`) — for example a model that returns "Early blight" or a fourth class.

A legacy response `{ classId, disease, confidence, topPredictions? }` is still accepted when `classId` is one of the three study classes, but the app then cannot show per-model outputs.

If you change the class taxonomy after the pathologist review, change it in three places together: `frontend/packages/shared/src/thesis.ts`, the Worker var `CLASS_ORDER`, and the bundle's `classOrder` (`STUDY_CLASS_ORDER` in `inference-service/app/bundle.py`).
