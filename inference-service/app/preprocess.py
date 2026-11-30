"""Deterministic preprocessing that must reproduce the frozen Stage 2/4 evaluation transform.

All parameters come from the bundle manifest — there are deliberately no silent
defaults, because a mismatch between training and serving preprocessing would make
app predictions differ from the thesis model. `tools/check_parity.py` verifies the
match against reference probabilities exported from Kaggle.
"""
from __future__ import annotations

import io
import warnings
from dataclasses import dataclass

import numpy as np
from PIL import Image, ImageOps

# Refuse decompression bombs (a tiny file that expands to a huge bitmap).
MAX_PIXELS = 60_000_000
Image.MAX_IMAGE_PIXELS = MAX_PIXELS * 2  # PIL's own hard error, as a second line of defence

_INTERPOLATION = {
    "nearest": Image.Resampling.NEAREST,
    "bilinear": Image.Resampling.BILINEAR,
    "bicubic": Image.Resampling.BICUBIC,
    "lanczos": Image.Resampling.LANCZOS,
}
_RESIZE_MODES = {"letterbox", "resize", "resize_center_crop"}


class PreprocessError(ValueError):
    """The uploaded bytes are not a usable image."""


@dataclass(frozen=True)
class PreprocessConfig:
    input_size: int
    resize_mode: str
    interpolation: str
    mean: tuple[float, float, float]
    std: tuple[float, float, float]
    pad_rgb: tuple[int, int, int]
    exif_transpose: bool
    resize_shorter_to: int | None = None  # only for resize_center_crop

    @staticmethod
    def from_manifest(raw: dict) -> "PreprocessConfig":
        required = ["inputSize", "resizeMode", "interpolation", "mean", "std", "exifTranspose"]
        missing = [k for k in required if k not in raw]
        if missing:
            raise ValueError(f"preprocessing is missing required keys: {missing}")
        cfg = PreprocessConfig(
            input_size=int(raw["inputSize"]),
            resize_mode=str(raw["resizeMode"]),
            interpolation=str(raw["interpolation"]),
            mean=tuple(float(v) for v in raw["mean"]),  # type: ignore[arg-type]
            std=tuple(float(v) for v in raw["std"]),  # type: ignore[arg-type]
            pad_rgb=tuple(int(v) for v in raw.get("padRGB", [0, 0, 0])),  # type: ignore[arg-type]
            exif_transpose=bool(raw["exifTranspose"]),
            resize_shorter_to=int(raw["resizeShorterTo"]) if raw.get("resizeShorterTo") else None,
        )
        if not 32 <= cfg.input_size <= 1024:
            raise ValueError("inputSize must be between 32 and 1024")
        if cfg.resize_mode not in _RESIZE_MODES:
            raise ValueError(f"resizeMode must be one of {sorted(_RESIZE_MODES)}")
        if cfg.interpolation not in _INTERPOLATION:
            raise ValueError(f"interpolation must be one of {sorted(_INTERPOLATION)}")
        if len(cfg.mean) != 3 or len(cfg.std) != 3 or any(s <= 0 for s in cfg.std):
            raise ValueError("mean/std must have 3 values and std must be positive")
        if len(cfg.pad_rgb) != 3 or any(not 0 <= v <= 255 for v in cfg.pad_rgb):
            raise ValueError("padRGB must be three integers in [0, 255]")
        if cfg.resize_mode == "resize_center_crop" and (cfg.resize_shorter_to or 0) < cfg.input_size:
            raise ValueError("resize_center_crop needs resizeShorterTo >= inputSize")
        return cfg


def decode_image(data: bytes, exif_transpose: bool) -> Image.Image:
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", Image.DecompressionBombWarning)
            image = Image.open(io.BytesIO(data))  # reads the header only
            if image.width * image.height > MAX_PIXELS:
                raise PreprocessError("image dimensions are too large")
            image.load()
    except PreprocessError:
        raise
    except Image.DecompressionBombError as exc:
        raise PreprocessError("image dimensions are too large") from exc
    except Exception as exc:  # PIL raises many types for corrupt files
        raise PreprocessError("could not decode image") from exc
    if image.format not in {"JPEG", "PNG", "WEBP"}:
        raise PreprocessError(f"unsupported image format {image.format}")
    try:
        if exif_transpose:
            image = ImageOps.exif_transpose(image)
        return image.convert("RGB")
    except Exception as exc:  # malformed EXIF / mode conversion problems
        raise PreprocessError("could not read image orientation or colours") from exc


def to_tensor(image: Image.Image, cfg: PreprocessConfig) -> np.ndarray:
    """Returns a float32 NCHW array of shape (1, 3, S, S)."""
    s = cfg.input_size
    resample = _INTERPOLATION[cfg.interpolation]
    w, h = image.size
    if cfg.resize_mode == "resize":
        image = image.resize((s, s), resample)
    elif cfg.resize_mode == "letterbox":
        scale = s / max(w, h)
        nw, nh = max(1, round(w * scale)), max(1, round(h * scale))
        resized = image.resize((nw, nh), resample)
        canvas = Image.new("RGB", (s, s), cfg.pad_rgb)
        canvas.paste(resized, ((s - nw) // 2, (s - nh) // 2))
        image = canvas
    else:  # resize_center_crop (torchvision Resize(shorter) + CenterCrop)
        r = int(cfg.resize_shorter_to or s)
        if w <= h:
            nw, nh = r, int(r * h / w)
        else:
            nw, nh = int(r * w / h), r
        image = image.resize((nw, nh), resample)
        left = int(round((nw - s) / 2.0))
        top = int(round((nh - s) / 2.0))
        image = image.crop((left, top, left + s, top + s))
    arr = np.asarray(image, dtype=np.float32) / 255.0
    arr = (arr - np.asarray(cfg.mean, dtype=np.float32)) / np.asarray(cfg.std, dtype=np.float32)
    return np.ascontiguousarray(arr.transpose(2, 0, 1)[None, ...], dtype=np.float32)
