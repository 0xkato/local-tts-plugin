# Portable Kokoro extension

A Windows or macOS user should be able to install the browser package and read an English selection with Kokoro Heart, including on first use offline. The portable edition includes the model, eight voices and the pronunciation data. The existing native edition remains available for Phonon and Ming.

1. Package pinned Kokoro ONNX weights, Misaki English pronunciation data and ONNX Runtime Web. Build browser-specific manifests from the existing extension. Verify file digests and include the upstream notices.
2. Connect an extension-owned audio document and synthesis worker to the existing selection, navigation, settings and highlighting protocol. Test selection offsets, long inputs and cancellation.
3. Exercise the built archives with the real model in fresh Firefox and Chromium profiles without a native helper. Test switching and stopping while speech is in flight.
4. Verify on macOS and Windows, then publish the tested packages as a GitHub prerelease. A Chromium ZIP can be loaded unpacked. A permanent Firefox build requires Mozilla signing.
