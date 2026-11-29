"""Deployment-equivalence check (run before connecting a real bundle to the app).

Compares this service's preprocessing + ONNX inference with reference probabilities
that `kaggle/export_app_bundle.py` computed in Kaggle using the *training code's*
deterministic evaluation transform and the PyTorch checkpoints.

Reference images must be SOURCE validation images (never internal-test or field-test
images). Usage:

    python tools/check_parity.py BUNDLE_DIR [--atol 0.002]

Exit code 0 = PASS, 1 = FAIL.
"""
from __future__ import annotations

import argparse
import csv
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.bundle import load_bundle  # noqa: E402
from app.preprocess import decode_image, to_tensor  # noqa: E402


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("bundle_dir")
    ap.add_argument("--atol", type=float, default=2e-3, help="max allowed absolute probability difference")
    ap.add_argument("--allow-dummy", action="store_true")
    args = ap.parse_args()

    root = Path(args.bundle_dir)
    ref_path = root / "parity" / "parity_reference.csv"
    if not ref_path.is_file():
        print(f"FAIL: {ref_path} not found — export it from Kaggle with export_app_bundle.py --parity-csv")
        return 1
    bundle = load_bundle(root, allow_dummy=args.allow_dummy)
    cols = [f"fused_{c}" for c in bundle.class_order]

    worst, mismatched, n = 0.0, [], 0
    with ref_path.open(newline="") as fh:
        for row in csv.DictReader(fh):
            image_path = root / "parity" / row["file"]
            image = decode_image(image_path.read_bytes(), bundle.preprocess.exif_transpose)
            fused, _ = bundle.predict(to_tensor(image, bundle.preprocess))
            ref = np.asarray([float(row[c]) for c in cols])
            diff = float(np.abs(fused[0] - ref).max())
            worst = max(worst, diff)
            if int(np.argmax(fused[0])) != int(np.argmax(ref)):
                mismatched.append(row["file"])
            n += 1

    print(f"images checked: {n}")
    print(f"max |p_service - p_kaggle|: {worst:.6f} (tolerance {args.atol})")
    print(f"argmax disagreements: {len(mismatched)} {mismatched[:10]}")
    ok = n > 0 and worst <= args.atol and not mismatched
    print("PASS" if ok else "FAIL — fix preprocessing/export before using this bundle in the app")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
