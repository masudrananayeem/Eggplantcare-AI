"""Creates a DUMMY bundle for plumbing tests only.

Each "model" is GlobalAveragePool -> Linear(3->3) on the normalized image, so its
output depends on average colour and NOTHING about disease. The manifest is marked
"dummy": true; the service refuses it unless ALLOW_DUMMY_BUNDLE=1 and the web app
shows a red "Test model" warning on every result.

Usage:  python tools/make_dummy_bundle.py bundle-dummy
"""
from __future__ import annotations

import hashlib
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper

MEMBERS = ["mobilenet_v3_small", "efficientnet_b0", "convnext_tiny"]


def make_member(path: Path, seed: int) -> None:
    rng = np.random.default_rng(seed)
    w = rng.normal(0, 2.0, size=(3, 3)).astype(np.float32)
    b = rng.normal(0, 0.5, size=(3,)).astype(np.float32)
    graph = helper.make_graph(
        [
            helper.make_node("GlobalAveragePool", ["input"], ["pooled"]),
            helper.make_node("Flatten", ["pooled"], ["flat"], axis=1),
            helper.make_node("Gemm", ["flat", "W", "B"], ["logits"]),
        ],
        "dummy_member",
        [helper.make_tensor_value_info("input", TensorProto.FLOAT, ["batch", 3, None, None])],
        [helper.make_tensor_value_info("logits", TensorProto.FLOAT, ["batch", 3])],
        initializer=[numpy_helper.from_array(w, "W"), numpy_helper.from_array(b, "B")],
    )
    model = helper.make_model(graph, opset_imports=[helper.make_opsetid("", 17)], producer_name="bi-ede-dummy")
    model.ir_version = 8
    onnx.checker.check_model(model)
    onnx.save(model, path)


def main(out_dir: str) -> None:
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    members = []
    for i, name in enumerate(MEMBERS):
        f = out / f"{name}.onnx"
        make_member(f, seed=100 + i)
        members.append({"name": name, "file": f.name, "sha256": hashlib.sha256(f.read_bytes()).hexdigest(),
                        "inputName": "input", "outputName": "logits", "outputType": "logits"})
    manifest = {
        "schema": "bi-ede-model-bundle/1",
        "bundleId": "DUMMY-plumbing-test",
        "dummy": True,
        "createdAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "classOrder": ["healthy", "fungal", "mosaic_virus"],
        "regime": "none",
        "checkpointPolicy": "none",
        "seed": 0,
        "freezeRecordSha256": None,
        "preprocessing": {"inputSize": 224, "resizeMode": "letterbox", "interpolation": "bilinear",
                          "padRGB": [0, 0, 0], "mean": [0.485, 0.456, 0.406], "std": [0.229, 0.224, 0.225],
                          "exifTranspose": True},
        "fusion": {"method": "uniform_soft_voting"},
        "members": members,
        "notes": "Plumbing test only. Outputs are meaningless.",
    }
    (out / "model_manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print(f"Dummy bundle written to {out}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "bundle-dummy")
