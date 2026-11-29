"""Export the FROZEN BI-EDE ensemble to an app bundle — run inside a Kaggle notebook.

When to run
    Only after the Stage 4 freeze (freeze_record.json exists and is hashed).
    Exporting does not change any model; it converts frozen checkpoints to ONNX.

Which checkpoints
    Predeclare them BEFORE looking at any external test result, e.g.
    regime T3, checkpoint policy best_challenge, seed 42, fusion uniform.
    Never choose the seed/regime for the app by field-test performance.

What it writes (to --out, e.g. /kaggle/working/app_bundle)
    model_manifest.json                  schema "bi-ede-model-bundle/1"
    <backbone>.onnx                      one per ensemble member (logits output)
    parity/parity_reference.csv          fused probabilities computed with the TRAINING code
    parity/<image files>                 copies of a few SOURCE VALIDATION images (never test images)

Then download the folder (or publish it as a private Kaggle dataset version), copy it to
inference-service/bundle/ and run `python tools/check_parity.py bundle` before deploying.

You must provide your project's own model builder and evaluation transform so the
export uses exactly the code that produced the checkpoints, e.g.:

    from export_app_bundle import export_bundle
    from src.models import build_model            # your Stage 3/4 code
    from src.transforms import eval_transform     # deterministic Stage 2 eval transform
    export_bundle(
        checkpoints={
            "mobilenet_v3_small": "/kaggle/input/biede-ckpt/T3/mobilenet_v3_small/42/best_challenge.pth",
            "efficientnet_b0":    "/kaggle/input/biede-ckpt/T3/efficientnet_b0/42/best_challenge.pth",
            "convnext_tiny":      "/kaggle/input/biede-ckpt/T3/convnext_tiny/42/best_challenge.pth",
        },
        build_model=build_model, eval_transform=eval_transform,
        preprocessing={...exactly the frozen preprocessing_config.json values...},
        regime="T3", checkpoint_policy="best_challenge", seed=42,
        freeze_record="/kaggle/input/biede-freeze/freeze_record.json",
        parity_images=[...20-50 paths from the SOURCE selection/validation split...],
        out="/kaggle/working/app_bundle",
    )

NOTE: written for PyTorch >= 2.1 / onnxruntime >= 1.16. It was not executed in the
environment that produced this repository (no GPU/PyTorch there) — run it once on a
Kaggle CPU session and read every printed check before trusting the bundle.
"""
from __future__ import annotations

import csv
import hashlib
import json
import shutil
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable, Mapping, Sequence

import numpy as np

CLASS_ORDER = ["healthy", "fungal", "mosaic_virus"]
MEMBER_ORDER = ["mobilenet_v3_small", "efficientnet_b0", "convnext_tiny"]


def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def _load_state_dict(path: str):
    import torch
    state = torch.load(path, map_location="cpu", weights_only=True)
    for key in ("model", "model_state_dict", "state_dict"):
        if isinstance(state, dict) and key in state and isinstance(state[key], dict):
            return state[key]
    return state


def export_bundle(
    *,
    checkpoints: Mapping[str, str],
    build_model: Callable[[str, int], "object"],
    eval_transform: Callable,
    preprocessing: dict,
    regime: str,
    checkpoint_policy: str,
    seed: int,
    out: str,
    freeze_record: str | None = None,
    parity_images: Sequence[str] = (),
    fusion_method: str = "uniform_soft_voting",
    fusion_weights: Mapping[str, float] | None = None,
    opset: int = 17,
) -> Path:
    import onnxruntime as ort
    import torch
    from PIL import Image, ImageOps

    if sorted(checkpoints) != sorted(MEMBER_ORDER):
        raise ValueError(f"checkpoints must contain exactly {MEMBER_ORDER}")
    required = {"inputSize", "resizeMode", "interpolation", "mean", "std", "exifTranspose"}
    if missing := required - set(preprocessing):
        raise ValueError(f"preprocessing missing {sorted(missing)} — copy them from the frozen preprocessing config")
    if fusion_method == "weighted_soft_voting":
        if not fusion_weights or sorted(fusion_weights) != sorted(MEMBER_ORDER) or abs(sum(fusion_weights.values()) - 1) > 1e-6:
            raise ValueError("weighted fusion needs the frozen validation-fitted weights for all three members")

    out_dir = Path(out)
    if out_dir.exists():
        shutil.rmtree(out_dir)
    (out_dir / "parity").mkdir(parents=True)
    size = int(preprocessing["inputSize"])
    torch.manual_seed(0)
    members, torch_models = [], {}

    for name in MEMBER_ORDER:
        model = build_model(name, len(CLASS_ORDER))
        model.load_state_dict(_load_state_dict(checkpoints[name]), strict=True)  # strict: head must match exactly
        model.eval()
        torch_models[name] = model
        onnx_path = out_dir / f"{name}.onnx"
        dummy = torch.randn(2, 3, size, size)
        torch.onnx.export(
            model, dummy, str(onnx_path), input_names=["input"], output_names=["logits"],
            dynamic_axes={"input": {0: "batch"}, "logits": {0: "batch"}}, opset_version=opset, do_constant_folding=True,
        )
        # Numerical check: ONNX Runtime vs PyTorch on random inputs (eval mode, logits).
        sess = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
        x = torch.randn(4, 3, size, size)
        with torch.no_grad():
            ref = torch.softmax(model(x).float(), dim=1).numpy()
        got = sess.run(["logits"], {"input": x.numpy()})[0]
        got = np.exp(got - got.max(1, keepdims=True)); got /= got.sum(1, keepdims=True)
        diff = float(np.abs(ref - got).max())
        print(f"[{name}] ONNX vs PyTorch max |Δp| = {diff:.2e}")
        if diff > 1e-4:
            raise RuntimeError(f"{name}: ONNX export does not match PyTorch (max |Δp| {diff:.2e})")
        members.append({"name": name, "file": onnx_path.name, "sha256": _sha256(onnx_path),
                        "inputName": "input", "outputName": "logits", "outputType": "logits",
                        "sourceCheckpoint": Path(checkpoints[name]).name,
                        "sourceCheckpointSha256": _sha256(Path(checkpoints[name]))})

    weights = (np.full(3, 1 / 3) if fusion_method == "uniform_soft_voting"
               else np.asarray([fusion_weights[n] for n in MEMBER_ORDER], dtype=np.float64))  # type: ignore[index]

    # Parity reference with the TRAINING code's deterministic eval transform.
    rows = []
    for i, src in enumerate(parity_images):
        src_path = Path(src)
        dst_name = f"{i:03d}{src_path.suffix.lower()}"
        shutil.copyfile(src_path, out_dir / "parity" / dst_name)
        image = Image.open(src_path)
        if preprocessing["exifTranspose"]:
            image = ImageOps.exif_transpose(image)
        x = eval_transform(image.convert("RGB")).unsqueeze(0)
        with torch.no_grad():
            probs = [torch.softmax(torch_models[n](x).float(), dim=1).numpy()[0] for n in MEMBER_ORDER]
        fused = np.tensordot(weights, np.stack(probs), axes=1)
        fused = fused / fused.sum()
        rows.append({"file": dst_name, "source": src_path.name, **{f"fused_{c}": f"{fused[j]:.8f}" for j, c in enumerate(CLASS_ORDER)}})
    with (out_dir / "parity" / "parity_reference.csv").open("w", newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=["file", "source"] + [f"fused_{c}" for c in CLASS_ORDER])
        writer.writeheader()
        writer.writerows(rows)

    freeze_sha = _sha256(Path(freeze_record)) if freeze_record else None
    created = datetime.now(timezone.utc)
    manifest = {
        "schema": "bi-ede-model-bundle/1",
        "bundleId": f"biede-{regime}-{checkpoint_policy}-seed{seed}-{created:%Y%m%d}",
        "dummy": False,
        "createdAt": created.isoformat(timespec="seconds"),
        "classOrder": CLASS_ORDER,
        "regime": regime,
        "checkpointPolicy": checkpoint_policy,
        "seed": seed,
        "freezeRecordSha256": freeze_sha,
        "preprocessing": preprocessing,
        "fusion": {"method": fusion_method, **({"weights": dict(fusion_weights)} if fusion_method == "weighted_soft_voting" else {})},
        "members": members,
        "environment": {"torch": torch.__version__, "onnxruntime": ort.__version__, "opset": opset},
    }
    (out_dir / "model_manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print(f"Bundle written to {out_dir} — parity images: {len(rows)}; freeze record sha256: {freeze_sha}")
    if not rows:
        print("WARNING: no parity images given; the service-side parity check cannot run.")
    return out_dir
