# EcoSort

EcoSort is a mobile-first web application that identifies everyday waste materials from a photo across 6 classes (`cardboard`, `glass`, `metal`, `paper`, `plastic`, `trash`), reports confidence and top-3 probabilities, and provides region-aware recycling disposal tips (including India and Hindi support).

---

## Secrets Configuration (Google AI Studio)

Add these **3 secrets** in **Settings → Secrets** (or `.env` for local runs):

| Secret Name | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Server-side key powering EcoSort's classification backend. |
| `CLERK_PUBLISHABLE_KEY` | Clerk public key (`pk_test_...` / `pk_live_...`) for sign-in and sign-up UI. |
| `CLERK_SECRET_KEY` | Clerk server-side secret (`sk_test_...` / `sk_live_...`) for verifying session tokens and protecting per-account history. |

---

## Features

- **Scan**: Take a photo with your camera, upload JPG/PNG/HEIC (max 10 MB), or drag-and-drop on desktop. Displays predicted class, confidence bar, top-3 horizontal probability chart, regional disposal tips, `<60%` low-confidence guidance, and opt-in "Wrong result?" corrections.
- **History (Signed In)**: Persisted in-app per Clerk account, displayed in a searchable and sortable table (sort by item, material type, confidence, or date/time), with one-click **Export CSV** and **Export JSON** downloads.
- **About**: Explains EcoSort's 6-class MobileNetV2 model, limitations, and loads test accuracy, macro-F1, and per-class F1 scores dynamically from `config/metrics.json`.
- **Settings**: Region selector (`Generic (Default)`, `India`, US, EU, UK, Canada, Japan), language selector (`English (Default)`, `हिन्दी (Hindi)`, Español, Français, Deutsch), and dark mode toggle.

---

## Running Locally & Tests

```bash
cp .env.example .env
npm install
npm run dev
```

Run tests:
```bash
npm test                                    # Vitest unit tests
pytest backend/tests/test_classifier.py -v  # FastAPI / Python classifier tests
npm run test:e2e                            # Playwright E2E test
```
