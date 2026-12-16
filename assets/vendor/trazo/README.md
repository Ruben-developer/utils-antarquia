# Dependencias locales de Trazo

Todo lo que necesita `utils/trazo.html` para funcionar sin red ni backend. No se carga nada desde CDN.

- `mediapipe/`: MediaPipe Tasks Vision 1.4.0 (`vision_bundle.js`), WASM CPU (`wasm/`) y modelo `hand_landmarker.task`. Licencia Apache-2.0; avisos en `LICENSE.txt` y `NOTICE.txt`.
- `tesseract/`: Tesseract.js 7.0.0 (`tesseract.min.js`, `worker.min.js`), core SIMD-LSTM (`core/tesseract-core-simd-lstm.wasm.js`) y datos de idioma `spa` y `eng` (`lang/*.traineddata.gz`). Licencias en `LICENSE.txt` y `LICENSE-core.txt`.
- `trazo-model.js`: pesos y arquitectura de la CNN propia de Trazo (36 clases `0-9A-Z`, 32×32, 96 084 parámetros), empaquetados en base64 float32. Licencia del proyecto (ver `LICENSE` en la raíz).
- `clicks-worklet.js`: AudioWorklet propio para detectar clics por transitorios RMS en el hilo de audio.
