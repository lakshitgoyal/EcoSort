"""WasteClassifier wrapper for EcoSort FastAPI inference service.

Handles image decoding (JPG, PNG, HEIC), magic-byte validation, 224x224 RGB resizing,
MobileNetV2 normalization ([-1, 1]), and 6-class probability formatting.
"""

from __future__ import annotations

import io
import os
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, UnidentifiedImageError

from stub_model import CLASSES, StubWasteModel

# Optional HEIC/HEIF decoder support
try:
    import pillow_heif  # type: ignore

    pillow_heif.register_heif_opener()
except ImportError:
    pass

IMAGE_SIZE = (224, 224)
MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024  # 10 MB
ALLOWED_MIME_TYPES = {
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/heic",
    "image/heif",
}


class UnsupportedFileTypeError(ValueError):
    """Raised when uploaded file type is not JPG, PNG, or HEIC."""


class InvalidImageError(ValueError):
    """Raised when image bytes are empty or corrupt."""


@dataclass(frozen=True)
class PredictionResult:
    predicted_class: str
    confidence: float
    probabilities: dict[str, float]
    top_3: list[dict[str, Any]]
    low_confidence: bool
    model_mode: str


def detect_image_format(data: bytes) -> str | None:
    """Inspect leading magic bytes to validate genuine JPG, PNG, or HEIC files."""
    if len(data) < 12:
        return None
    if data[:3] == b"\xff\xd8\xff":
        return "jpeg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if data[4:8] == b"ftyp" and data[8:12] in {
        b"heic",
        b"heix",
        b"hevc",
        b"hevx",
        b"mif1",
        b"msf1",
    }:
        return "heic"
    return None


def preprocess_image_bytes(data: bytes) -> np.ndarray:
    """Decode image bytes, resize to 224x224 RGB, and normalize to [-1, 1]."""
    if not data:
        raise InvalidImageError("Uploaded file is empty.")

    fmt = detect_image_format(data)
    if fmt is None:
        raise UnsupportedFileTypeError(
            "Unsupported image format. Please upload a JPG, PNG, or HEIC photo."
        )

    try:
        with Image.open(io.BytesIO(data)) as img:
            rgb = img.convert("RGB")
            resized = rgb.resize(IMAGE_SIZE, Image.Resampling.BILINEAR)
            arr = np.asarray(resized, dtype=np.float32)
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise InvalidImageError("Could not decode the uploaded image file.") from exc

    # Standard MobileNetV2 normalization: scale [0, 255] -> [-1.0, 1.0]
    normalized = (arr / 127.5) - 1.0
    return np.expand_dims(normalized, axis=0)


class WasteClassifier:
    """Loads a fine-tuned MobileNetV2 Keras model or falls back to StubWasteModel."""

    def __init__(
        self,
        model_path: str | None = None,
        use_stub: bool | None = None,
        confidence_threshold: float = 0.60,
    ) -> None:
        self.model_path = model_path or os.getenv(
            "MODEL_PATH", "./models/ecosort_mobilenetv2.keras"
        )
        env_stub = os.getenv("USE_STUB_MODEL", "true").lower() in {"1", "true", "yes"}
        self.use_stub = env_stub if use_stub is None else use_stub
        self.confidence_threshold = confidence_threshold
        self.model_mode = "stub"
        self.model = self._load_model()

    def _load_model(self) -> Any:
        if not self.use_stub and Path(self.model_path).is_file():
            import tensorflow as tf  # type: ignore

            self.model_mode = "keras_mobilenetv2"
            return tf.keras.models.load_model(self.model_path, compile=False)

        self.model_mode = "stub"
        return StubWasteModel()

    def predict_bytes(self, data: bytes) -> PredictionResult:
        tensor = preprocess_image_bytes(data)
        raw_preds = self.model.predict(tensor, verbose=0)
        probs_vec = np.asarray(raw_preds[0], dtype=np.float64)

        if probs_vec.shape != (len(CLASSES),):
            raise RuntimeError(
                f"Model output shape mismatch: expected ({len(CLASSES)},), got {probs_vec.shape}"
            )

        # Normalize probabilities defensively in case model outputs logits or slight float drift
        probs_vec = np.clip(probs_vec, 0.0, None)
        total = float(probs_vec.sum())
        if total <= 0.0:
            raise RuntimeError("Model returned invalid zero-sum probabilities.")
        probs_vec = probs_vec / total

        probabilities = {
            cls: round(float(probs_vec[idx]), 4) for idx, cls in enumerate(CLASSES)
        }
        ranked = sorted(
            probabilities.items(), key=lambda item: item[1], reverse=True
        )
        top_class, top_conf = ranked[0]
        top_3 = [
            {"class": cls, "confidence": conf} for cls, conf in ranked[:3]
        ]

        return PredictionResult(
            predicted_class=top_class,
            confidence=top_conf,
            probabilities=probabilities,
            top_3=top_3,
            low_confidence=top_conf < self.confidence_threshold,
            model_mode=self.model_mode,
        )
