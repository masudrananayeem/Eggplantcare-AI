# Connect your privately trained Colab model

You do not need to share your notebook, dataset or model weights with this project.

1. Deploy your own inference endpoint wherever you choose.
2. Make it accept `POST` JSON `{ imageBase64, mimeType }`.
3. Return `{ disease, classId, confidence }`, where confidence is between 0 and 1. You may also return `topPredictions: [{ disease, classId, confidence }]` with up to five ranked entries.
4. Configure the backend's `AI_INFERENCE_URL` and optional `AI_INFERENCE_TOKEN`.
5. If your model endpoint uses a different request/response shape, modify only `infer()` in `backend/src/index.ts`.
6. Test with known images and verify class order, preprocessing, image resize/normalization and confidence calibration.

The web interface deliberately does not contain hard-coded predictions. Until the endpoint is configured, the Worker returns `AI_NOT_CONFIGURED`.
