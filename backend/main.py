"""EcoSort FastAPI Inference Backend.

Exposes POST /api/classify for MobileNetV2 6-class waste material classification
with strict file validation, 224x224 server-side resizing, and per-IP rate limiting.
"""

from __future__ import annotations

import json
import os
import time
from collections import defaultdict, deque
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from classifier import (
    ALLOWED_MIME_TYPES,
    MAX_FILE_SIZE_BYTES,
    InvalidImageError,
    UnsupportedFileTypeError,
    WasteClassifier,
)

ROOT_DIR = Path(__file__).resolve().parent.parent
CONFIG_DIR = ROOT_DIR / "config"

RATE_LIMIT_PER_MINUTE = int(os.getenv("RATE_LIMIT_PER_MINUTE", "30"))
RATE_WINDOW_SECONDS = 60.0

allowed_origins = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGIN", "http://localhost:3000").split(",")
    if origin.strip()
]

app = FastAPI(
    title="EcoSort Classification API",
    version="1.0.0",
    description="MobileNetV2 6-class waste material inference API.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "Authorization"],
)

classifier = WasteClassifier()
_rate_buckets: dict[str, deque[float]] = defaultdict(deque)


def reset_rate_limiter() -> None:
    """Clear in-memory rate limit buckets (used by unit tests)."""
    _rate_buckets.clear()


def _enforce_rate_limit(client_ip: str) -> None:
    now = time.monotonic()
    bucket = _rate_buckets[client_ip]
    cutoff = now - RATE_WINDOW_SECONDS
    while bucket and bucket[0] < cutoff:
        bucket.popleft()
    if len(bucket) >= RATE_LIMIT_PER_MINUTE:
        raise HTTPException(
            status_code=429,
            detail="Too many requests. Please wait a minute before scanning again.",
            headers={"Retry-After": "60"},
        )
    bucket.append(now)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "model_mode": classifier.model_mode}


@app.get("/api/config/tips")
def get_tips_config() -> JSONResponse:
    tips_path = CONFIG_DIR / "tips.json"
    if not tips_path.is_file():
        raise HTTPException(status_code=500, detail="Tips configuration file not found.")
    return JSONResponse(json.loads(tips_path.read_text(encoding="utf-8")))


@app.get("/api/config/metrics")
def get_metrics_config() -> JSONResponse:
    metrics_path = CONFIG_DIR / "metrics.json"
    if not metrics_path.is_file():
        raise HTTPException(status_code=500, detail="Metrics configuration file not found.")
    return JSONResponse(json.loads(metrics_path.read_text(encoding="utf-8")))


@app.post("/api/classify")
async def classify_image(
    request: Request,
    file: UploadFile = File(...),
) -> JSONResponse:
    client_ip = (
        request.headers.get("x-forwarded-for", "").split(",")[0].strip()
        or (request.client.host if request.client else "unknown")
    )
    _enforce_rate_limit(client_ip)

    content_type = (file.content_type or "").lower().strip()
    if content_type and content_type not in ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=415,
            detail="Unsupported file type. Please upload a JPG, PNG, or HEIC image.",
        )

    # Read up to MAX_FILE_SIZE_BYTES + 1 byte to reject oversized files without
    # buffering unbounded payloads in memory.
    data = await file.read(MAX_FILE_SIZE_BYTES + 1)
    await file.close()

    if not data:
        raise HTTPException(
            status_code=400,
            detail="No image data received. Please select a valid photo.",
        )
    if len(data) > MAX_FILE_SIZE_BYTES:
        raise HTTPException(
            status_code=413,
            detail="Image exceeds the 10 MB maximum file size.",
        )

    try:
        result = classifier.predict_bytes(data)
    except UnsupportedFileTypeError as exc:
        raise HTTPException(status_code=415, detail=str(exc)) from exc
    except InvalidImageError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail="The classification model encountered an internal error. Please try again.",
        ) from exc

    return JSONResponse(
        {
            "predicted_class": result.predicted_class,
            "confidence": result.confidence,
            "probabilities": result.probabilities,
            "top_3": result.top_3,
            "low_confidence": result.low_confidence,
            "model_mode": result.model_mode,
        }
    )
