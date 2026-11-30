"""BI-EDE ensemble inference service (contract "bi-ede-inference/2").

Environment variables
  MODEL_BUNDLE_DIR      directory with model_manifest.json + ONNX files (default: ./bundle)
  INFERENCE_TOKEN       shared secret; the Cloudflare Worker sends it as a Bearer token
  ALLOW_NO_TOKEN=1      allow unauthenticated /predict (local development only)
  ALLOW_DUMMY_BUNDLE=1  allow serving a dummy plumbing-test bundle
  ORT_THREADS           ONNX Runtime intra-op threads (default: library default)
  MAX_IMAGE_BYTES       default 8388608
"""
from __future__ import annotations

import base64
import binascii
import hmac
import logging
import os
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool

from .bundle import Bundle, load_bundle
from .explain import DEFAULT_GRID, occlusion_map
from .preprocess import PreprocessError, decode_image, to_tensor

CONTRACT_VERSION = "bi-ede-inference/2"
log = logging.getLogger("bi-ede-inference")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

MAX_IMAGE_BYTES = int(os.environ.get("MAX_IMAGE_BYTES", 8 * 1024 * 1024))
ALLOWED_MIME = {"image/jpeg", "image/png", "image/webp"}
STATE: dict[str, Bundle] = {}


def _truthy(name: str) -> bool:
    return os.environ.get(name, "").strip().lower() in {"1", "true", "yes"}


@asynccontextmanager
async def lifespan(_: FastAPI):
    token = os.environ.get("INFERENCE_TOKEN", "")
    if not token and not _truthy("ALLOW_NO_TOKEN"):
        raise RuntimeError("Set INFERENCE_TOKEN (or ALLOW_NO_TOKEN=1 for local development).")
    threads = int(os.environ["ORT_THREADS"]) if os.environ.get("ORT_THREADS") else None
    bundle = load_bundle(os.environ.get("MODEL_BUNDLE_DIR", "bundle"), allow_dummy=_truthy("ALLOW_DUMMY_BUNDLE"), intra_op_threads=threads)
    STATE["bundle"] = bundle
    log.info("Loaded bundle %s (dummy=%s, members=%s, manifest sha256=%s)", bundle.bundle_id, bundle.dummy,
             [m.name for m in bundle.members], bundle.manifest_sha256)
    if bundle.dummy:
        log.warning("Serving a DUMMY bundle — predictions are meaningless.")
    yield
    STATE.clear()


app = FastAPI(title="BI-EDE inference", version="1.0.0", lifespan=lifespan, docs_url=None, redoc_url=None)


def _bundle() -> Bundle:
    bundle = STATE.get("bundle")
    if bundle is None:
        raise HTTPException(503, "model bundle not loaded")
    return bundle


@app.get("/health")
def health():
    b = _bundle()
    return {"ok": True, "bundleId": b.bundle_id, "dummy": b.dummy, "contractVersion": CONTRACT_VERSION}


@app.get("/model-info")
def model_info():
    return _bundle().public_info()


def _check_token(request: Request) -> None:
    token = os.environ.get("INFERENCE_TOKEN", "")
    if not token:
        return
    supplied = request.headers.get("authorization", "")
    if not hmac.compare_digest(supplied.encode(), f"Bearer {token}".encode()):
        raise HTTPException(401, "invalid token")


async def _read_image(request: Request) -> tuple[bytes, dict]:
    _check_token(request)
    if int(request.headers.get("content-length") or 0) > MAX_IMAGE_BYTES * 1.4 + 4096:
        raise HTTPException(413, "image too large")
    try:
        body = await request.json()
    except Exception:
        raise HTTPException(400, "body must be JSON")
    image_b64 = body.get("imageBase64") if isinstance(body, dict) else None
    mime = body.get("mimeType") if isinstance(body, dict) else None
    if not isinstance(image_b64, str) or mime not in ALLOWED_MIME:
        raise HTTPException(400, "imageBase64 and a supported mimeType are required")
    if len(image_b64) > MAX_IMAGE_BYTES * 1.4 + 16:
        raise HTTPException(413, "image too large")
    try:
        data = base64.b64decode(image_b64, validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(400, "imageBase64 is not valid base64")
    if not data or len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(413, "image must be non-empty and within the size limit")
    return data, body


@app.post("/predict")
async def predict(request: Request):
    data, _ = await _read_image(request)
    bundle = _bundle()
    started = time.perf_counter()

    def run():
        image = decode_image(data, bundle.preprocess.exif_transpose)
        return bundle.predict(to_tensor(image, bundle.preprocess))

    try:
        # CPU-bound work runs in a worker thread so /health stays responsive.
        fused, member_probs = await run_in_threadpool(run)
    except PreprocessError as exc:
        raise HTTPException(422, str(exc))
    elapsed_ms = (time.perf_counter() - started) * 1000

    return {
        "contractVersion": CONTRACT_VERSION,
        "classOrder": bundle.class_order,
        "probabilities": [round(float(v), 6) for v in _renormalize(fused[0])],
        "members": [
            {"name": m.name, "probabilities": [round(float(v), 6) for v in _renormalize(p[0])]}
            for m, p in zip(bundle.members, member_probs)
        ],
        "fusion": {"method": bundle.fusion_method},
        "model": {
            "bundleId": bundle.bundle_id,
            "regime": bundle.manifest.get("regime"),
            "checkpointPolicy": bundle.manifest.get("checkpointPolicy"),
            "seed": bundle.manifest.get("seed"),
            "inputSize": bundle.preprocess.input_size,
            "manifestSha256": bundle.manifest_sha256,
            "dummy": bundle.dummy,
        },
        "timingMs": round(elapsed_ms, 1),
    }


@app.post("/explain")
async def explain(request: Request):
    """Occlusion map for one image. Costs ~grid² extra forward passes per member."""
    data, body = await _read_image(request)
    bundle = _bundle()
    target = body.get("targetClass")
    if target is not None and target not in bundle.class_order:
        raise HTTPException(400, "targetClass must be one of the bundle classes")
    grid = body.get("grid", DEFAULT_GRID)
    if not isinstance(grid, int):
        raise HTTPException(400, "grid must be an integer")
    started = time.perf_counter()

    def run():
        image = decode_image(data, bundle.preprocess.exif_transpose)
        tensor = to_tensor(image, bundle.preprocess)
        idx = bundle.class_order.index(target) if target else None
        return occlusion_map(bundle, tensor, image.size, idx, grid)

    try:
        result = await run_in_threadpool(run)
    except PreprocessError as exc:
        raise HTTPException(422, str(exc))
    result.update({"contractVersion": CONTRACT_VERSION, "bundleId": bundle.bundle_id, "dummy": bundle.dummy,
                   "timingMs": round((time.perf_counter() - started) * 1000, 1)})
    return result


def _renormalize(p):
    """Rounding to 6 decimals can drift the sum; keep it exactly 1 within float error."""
    total = float(sum(p))
    return [float(v) / total for v in p]


@app.exception_handler(HTTPException)
async def http_error(_: Request, exc: HTTPException):
    return JSONResponse({"error": exc.detail}, status_code=exc.status_code)
