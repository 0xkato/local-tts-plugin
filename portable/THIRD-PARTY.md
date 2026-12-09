# Components shipped with Local TTS

Local TTS is MIT licensed. The English Kokoro-82M v1.0 quantized model, tokenizer and eight voice embeddings are distributed by hexgrad and ONNX Community under Apache License 2.0. The package includes the license text in LICENSE. The inputs and their SHA-256 checksums are recorded in portable/model-assets.json in the source repository.

- [Kokoro model and voice packs](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/tree/1939ad2a8e416c0acfeecc08a694d14ef25f2231)
- [Misaki JS](https://github.com/CrealikaCom/misaki-js) 0.2.0 provides English pronunciation. Its LICENSE, NOTICE, THIRD_PARTY_NOTICES.md and referenced licenses accompany this file. Local TTS changed one of its files: `data/tagger.json` is stored as `tagger.1.json` to `tagger.3.json`, with `tagger.json` listing them, so that no file reaches Firefox's 5 MB limit. The contents are unchanged and are joined again when loaded.
- [ONNX Runtime Web](https://github.com/microsoft/onnxruntime/tree/v1.23.2) 1.23.2 provides CPU inference through WebAssembly. Its license and third-party notices accompany this file.
