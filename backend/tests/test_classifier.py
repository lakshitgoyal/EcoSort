"""Unit tests for EcoSort classifier wrapper, FastAPI endpoint, and tip lookup."""

from __future__ import annotations

import io
import json
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from classifier import (  # noqa: E402
    InvalidImageError,
    UnsupportedFileTypeError,
    WasteClassifier,
    preprocess_image_bytes,
)
from main import app, reset_rate_limiter  # noqa: E402
from stub_model import CLASSES  # noqa: E402

client = TestClient(app)


def _make_image_bytes(fmt: str = "JPEG", size: tuple[int, int] = (400, 300), color=(180, 140, 100)) -> bytes:
    buf = io.BytesIO()
    img = Image.new("RGB", size, color=color)
    img.save(buf, format=fmt)
    return buf.getvalue()


@pytest.fixture(autouse=True)
def _clear_limits():
    reset_rate_limiter()
    yield
    reset_rate_limiter()


def test_exact_six_classes_in_order():
    assert CLASSES == ["cardboard", "glass", "metal", "paper", "plastic", "trash"]


def test_preprocess_resizes_and_normalizes_to_mobilenetv2_range():
    raw = _make_image_bytes("PNG", size=(640, 480), color=(255, 0, 127))
    tensor = preprocess_image_bytes(raw)
    assert tensor.shape == (1, 224, 224, 3)
    assert float(tensor.min()) >= -1.001
    assert float(tensor.max()) <= 1.001


def test_preprocess_rejects_wrong_magic_bytes():
    with pytest.raises(UnsupportedFileTypeError):
        preprocess_image_bytes(b"not an image file at all")


def test_preprocess_rejects_empty_payload():
    with pytest.raises(InvalidImageError):
        preprocess_image_bytes(b"")


def test_classifier_returns_normalized_six_class_probabilities():
    clf = WasteClassifier(use_stub=True)
    result = clf.predict_bytes(_make_image_bytes("JPEG"))
    assert result.predicted_class in CLASSES
    assert list(result.probabilities.keys()) == CLASSES
    assert len(result.top_3) == 3
    assert abs(sum(result.probabilities.values()) - 1.0) < 0.01
    assert result.top_3[0]["class"] == result.predicted_class


def test_api_classify_success_jpeg():
    img = _make_image_bytes("JPEG")
    response = client.post(
        "/api/classify",
        files={"file": ("box.jpg", img, "image/jpeg")},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["predicted_class"] in CLASSES
    assert len(body["top_3"]) == 3
    assert isinstance(body["low_confidence"], bool)


def test_api_classify_rejects_wrong_type_415():
    response = client.post(
        "/api/classify",
        files={"file": ("notes.txt", b"hello world", "text/plain")},
    )
    assert response.status_code == 415


def test_api_classify_rejects_oversized_file_413():
    oversized = b"\xff\xd8\xff" + (b"\x00" * (10 * 1024 * 1024 + 10))
    response = client.post(
        "/api/classify",
        files={"file": ("huge.jpg", oversized, "image/jpeg")},
    )
    assert response.status_code == 413


def test_api_classify_rejects_corrupt_jpeg_400():
    corrupt = b"\xff\xd8\xff\xe0" + b"\x00" * 32
    response = client.post(
        "/api/classify",
        files={"file": ("broken.jpg", corrupt, "image/jpeg")},
    )
    assert response.status_code == 400


def test_tip_config_contains_all_six_classes_and_regional_fallback():
    tips_data = json.loads((ROOT_DIR / "config" / "tips.json").read_text(encoding="utf-8"))
    assert tips_data["classes"] == CLASSES
    for cls in CLASSES:
        entry = tips_data["tips"][cls]
        assert entry["default"]["en"]
        assert entry["bin"]["en"]
        assert "us" in entry["regions"]
