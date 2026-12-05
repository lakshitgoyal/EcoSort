"""Deterministic stub MobileNetV2 model for local development and CI tests.

Matches the Keras Model.predict(batch) contract: accepts a float32 tensor of shape
(N, 224, 224, 3) normalized to [-1, 1] and returns softmax probabilities of shape (N, 6)
corresponding to: ["cardboard", "glass", "metal", "paper", "plastic", "trash"].
"""

from __future__ import annotations

import hashlib
import math
from typing import Any

import numpy as np

CLASSES = ["cardboard", "glass", "metal", "paper", "plastic", "trash"]


class StubWasteModel:
    """Drop-in stand-in for a trained tf.keras.Model when weights are absent."""

    input_shape = (None, 224, 224, 3)
    output_shape = (None, 6)

    def predict(self, batch: np.ndarray, verbose: int = 0) -> np.ndarray:
        if batch.ndim != 4 or batch.shape[1:] != (224, 224, 3):
            raise ValueError(
                f"Expected input batch of shape (N, 224, 224, 3), got {batch.shape}"
            )

        outputs = []
        for sample in batch:
            # Compute deterministic color/texture statistics + digest so each image
            # produces stable, realistic-looking class logits in dev/test mode.
            mean_rgb = sample.mean(axis=(0, 1))  # in [-1, 1]
            std_rgb = sample.std(axis=(0, 1))
            digest = hashlib.sha256(sample[::16, ::16, :].tobytes()).digest()

            # Heuristic bias blended with deterministic hash noise
            r, g, b = float(mean_rgb[0]), float(mean_rgb[1]), float(mean_rgb[2])
            brightness = (r + g + b) / 3.0
            warmth = r - b
            saturation = float(max(r, g, b) - min(r, g, b))
            contrast = float(std_rgb.mean())

            raw_logits = [
                1.2 + warmth * 2.1 - brightness * 0.4,          # cardboard (warm kraft tones)
                1.0 + (b - r) * 1.4 + contrast * 0.8,           # glass (cool highlights)
                1.1 - saturation * 1.8 + contrast * 1.1,        # metal (low saturation, specular)
                1.1 + brightness * 1.9 - saturation * 1.4,      # paper (bright, low saturation)
                1.0 + b * 0.9 + saturation * 0.9,               # plastic
                0.4 - brightness * 0.6 + (digest[5] / 255.0),   # trash
            ]

            # Add slight deterministic image-specific variation
            logits = [
                score + ((digest[idx] / 255.0) - 0.5) * 1.4
                for idx, score in enumerate(raw_logits)
            ]

            # Sharpen with temperature and apply numerically stable softmax
            temp = 0.55
            max_l = max(logits)
            exps = [math.exp((l - max_l) / temp) for l in logits]
            denom = sum(exps)
            probs = [e / denom for e in exps]
            outputs.append(probs)

        return np.asarray(outputs, dtype=np.float32)


def export_stub_metadata(path: str) -> dict[str, Any]:
    """Return metadata describing the stub model architecture."""
    return {
        "model_path": path,
        "architecture": "MobileNetV2-Stub",
        "input_size": [224, 224, 3],
        "classes": CLASSES,
    }
