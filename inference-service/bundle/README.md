Put the frozen bundle exported from Kaggle here:

    model_manifest.json
    mobilenet_v3_small.onnx
    efficientnet_b0.onnx
    convnext_tiny.onnx
    parity/            (parity_reference.csv + a few SOURCE validation images)

For a plumbing test only: `python tools/make_dummy_bundle.py bundle` and run with ALLOW_DUMMY_BUNDLE=1.
