# Cross-platform offline reader

Open a downloaded HTML file in a desktop browser and play pasted text with the same Kokoro voices as the extension. Keep the existing browser ZIPs for reading selections in place. Bundle the same model, pronunciation data, license notices and Web Audio player into the file so first play also works offline.

1. Exercise the file in tests/check_portable_browser.py with remote HTTP blocked. Check non-silent audio, the selected voice, sentence navigation, interruption and playback after editing.
2. Share the portable synthesis worker and playback code. Bundle modules at build time and load the compressed local assets inside the worker. Keep the page responsive while the model starts.
3. Put setup instructions in the Chromium ZIP, make the reader and extension downloads distinct and point both projects to them. Use the existing offline checks for the packaged browser extension.
4. Run the exact build in clean Windows Chrome, Edge and Firefox profiles and macOS Chrome and Firefox. Verify asset digests before publishing the GitHub prerelease.
