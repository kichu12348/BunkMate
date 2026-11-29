---
title: BunkMate Seating OCR
emoji: 📋
colorFrom: blue
colorTo: indigo
sdk: gradio
sdk_version: 6.32.0
python_version: '3.12'
app_file: app.py
pinned: false
startup_duration_timeout: 30m
---

# BunkMate seating notice reader

This private Gradio Space runs the complete PaddleOCR-VL 1.6 layout and recognition pipeline with the Transformers backend on Hugging Face ZeroGPU. The `parse_notice` endpoint accepts one JPEG, PNG, WebP, or PDF, up to 15 MB and sixteen pages. Its JSON output is consumed by the BunkMate Worker and reviewed by an admin before publication.

Keep the Space private. The Worker authenticates with a Hugging Face access token stored as the `BUNKMATE_HF_TOKEN` Worker secret. Configure `BUNKMATE_OCR_SPACE_URL` with this Space's `https://…hf.space` origin. Model downloads happen during startup. Inference receives a GPU for the duration of each request and consumes the calling account's ZeroGPU quota.

Source files live in the BunkMate monorepo under `services/seating-ocr`. Copy these files into the Space repository when deploying changes. Uploads and extracted text must be kept out of source control and application logs.
