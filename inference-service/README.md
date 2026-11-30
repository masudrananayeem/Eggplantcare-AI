# BI-EDE inference service

Serves the **frozen** three-backbone ensemble (MobileNetV3-Small, EfficientNet-B0, ConvNeXt-Tiny) as ONNX on CPU and answers the Worker with contract `bi-ede-inference/2`.

## Endpoints

| Method | Path | Notes |
|---|---|---|
| GET | `/health` | `{ ok, bundleId, dummy }` |
| GET | `/model-info` | Public model card: class order, preprocessing, fusion, member SHA-256, manifest SHA-256 |
| POST | `/predict` | Bearer `INFERENCE_TOKEN`; body `{ imageBase64, mimeType }` |
| POST | `/explain` | Bearer token; body `{ imageBase64, mimeType, targetClass?, grid? }` → occlusion map cells `{x, y, w, h, drop}` in original-image fractions |

`/explain` hides one grid cell at a time (filled with the normalization mean) and reports how much the fused probability of the target class drops. It needs grid² + 1 forward passes per model (50 for the default 7×7), so on a free CPU host it can take tens of seconds with ConvNeXt-Tiny. It is a qualitative display aid, not the thesis's Grad-CAM analysis (protocol §9.3), and is never stored.

`/predict` response:

```json
{
  "contractVersion": "bi-ede-inference/2",
  "classOrder": ["healthy", "fungal", "mosaic_virus"],
  "probabilities": [0.12, 0.71, 0.17],
  "members": [{ "name": "mobilenet_v3_small", "probabilities": [0.2, 0.6, 0.2] }, "..."],
  "fusion": { "method": "uniform_soft_voting" },
  "model": { "bundleId": "...", "regime": "T3", "checkpointPolicy": "best_challenge", "seed": 42, "inputSize": 224, "manifestSha256": "...", "dummy": false },
  "timingMs": 85.2
}
```

## Safety checks at start-up

- every ONNX file's SHA-256 must equal the manifest (tampering/mix-ups fail loudly);
- `classOrder` must be exactly `healthy, fungal, mosaic_virus`;
- preprocessing keys are **required** (no silent defaults that could differ from training);
- weighted fusion weights must be non-negative and sum to 1;
- a self-test inference must return finite probabilities of the right shape;
- dummy bundles are refused unless `ALLOW_DUMMY_BUNDLE=1`; a token is required unless `ALLOW_NO_TOKEN=1`.

Images are decoded with Pillow, EXIF orientation is applied (`exifTranspose`), formats are limited to JPEG/PNG/WebP and images above 60 MP are rejected.

## Bundle → parity → deploy

1. In Kaggle, after the Stage 4 freeze: `kaggle/export_app_bundle.py` (see its docstring).
2. Copy the bundle folder to `inference-service/bundle/`.
3. **Parity gate**: `python tools/check_parity.py bundle` must print `PASS`. It re-runs the service pipeline on the SOURCE-validation parity images and compares with probabilities that the training code computed in Kaggle.
4. Run locally: `INFERENCE_TOKEN=... uvicorn app.main:app --port 7860`.
5. Deploy the Docker image. A free CPU option is a Hugging Face Space with the Docker SDK (port 7860); store `INFERENCE_TOKEN` as a Space secret and keep the Space private if possible. Free hosts sleep when idle, so the first request can be slow — the Worker timeout is 60 s by default.

> Kaggle-only rule: the thesis protocol requires all *research computation* (training, evaluation, statistics) on Kaggle. Serving a frozen model for a demo is not research computation, but confirm the hosting choice with your supervisor. App latency measured on this host must not be reported as the thesis efficiency benchmark (protocol §9.5).

## Tests

```bash
pip install -r requirements-dev.txt
python -m pytest
```
