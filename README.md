# Local TTS for Windows, macOS and Linux

Listen to an article with eight English Kokoro voices. Both downloads are free,
work offline from the first reading and run without an account or a helper app.
You only need one of them.

<a name="download-for-windows-or-macos"></a>

**[Read on webpages · Edge or Chrome (82 MB ZIP)](https://github.com/0xkato/local-tts-plugin/releases/download/v0.3.1-beta.1/local-tts-0.3.1-chromium.zip)** · [Setup](#read-on-webpages) · [Firefox preview](#firefox-preview)

**[Paste text · Offline reader (107 MB HTML)](https://github.com/0xkato/local-tts-plugin/releases/download/v0.3.1-beta.1/Local-TTS.html)** · [Open without installing](#offline-reader)

## Read on webpages

1. Extract the ZIP. On Windows, right-click it and choose **Extract All**.
   On a Mac, double-click it. On Linux, use your archive manager.
   Keep the extracted folder somewhere permanent.
   It contains a copy of these instructions in **Start Here.html**.
2. Open `chrome://extensions` in Chrome, `edge://extensions` in Edge, or
   `brave://extensions` in Brave. Enable **Developer mode**, choose **Load
   unpacked**, and select the folder containing `manifest.json`.
3. Open or refresh an article. Highlight a paragraph and click **▶**.
   The toolbar panel lets you pick a different voice.

Upgrading from the earlier portable beta? Disable the old copy before loading
the new folder so you only see one play button.

### Firefox preview

Firefox 140 or newer can load this beta until you restart the browser. Download
the [Firefox ZIP](https://github.com/0xkato/local-tts-plugin/releases/download/v0.3.1-beta.1/local-tts-0.3.1-firefox.zip).
Open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on**
and select the ZIP. Allow access to the site if Firefox asks.

## Offline reader

1. [Download Local-TTS.html](https://github.com/0xkato/local-tts-plugin/releases/download/v0.3.1-beta.1/Local-TTS.html) and keep it anywhere you like.
2. Open it in Edge, Chrome or Firefox. On Windows or Mac you can right-click
   the file and choose **Open with**.
3. Paste your text or choose **Try a sample**, then press **Play**.
   Give the first sentence a moment to load.

The reader highlights the current sentence and lets you change voice and speed.
**Remember** saves your text and position in that browser for this file. Leave
it off for private reading. Uncheck it to remove the saved copy before moving
or deleting the file.

[Version 0.3.1 beta 1 and checksums](https://github.com/0xkato/local-tts-plugin/releases/tag/v0.3.1-beta.1)
· [Offline tests](https://github.com/0xkato/local-tts-plugin/actions/workflows/portable.yml)
cover the reader and extension on Windows (Edge, Chrome, Firefox), macOS
and Linux (Chrome, Firefox). Brave uses the Chromium ZIP and is untested.

## Extension features

![Local TTS highlights the current sentence in an article, with playback controls in the corner](.github/screenshot.png)

- **Read any selection.** A play button appears next to text you highlight.
  You can also right-click and choose *Read aloud* or use a keyboard shortcut.
- **Follow along.** The sentence being read is highlighted on the page, and the
  page scrolls with it. Scroll away yourself and the page stays where you put it.
- **A small control bar.** Pause, previous and next sentence, speed from 0.5×
  to 2×, and a level meter that moves with the voice.
- **Voices you can choose.** The portable edition includes American and British
  Kokoro voices, with Heart selected by default.
- **Private.** The text never leaves your computer: no account, no cloud, no
  tracking.
- **Light.** The voice model loads when you press play and is unloaded after
  five minutes of quiet.

## Using the extension

| Action | How |
|---|---|
| Start reading | Highlight text and click **▶**, or right-click and choose *Read aloud*. The shortcut is **Alt+Shift+Y** on Windows and Linux and **Option+Shift+R** on macOS. |
| Pause or resume | Click the middle button, or press **Alt+Shift+K** on Windows and Linux or **Option+Shift+P** on macOS. |
| Skip a sentence | Use ⏮ or ⏭ on the control bar. |
| Change speed | Use − or + on the bar, or the slider in the toolbar panel. |
| Follow along | Click the target button on the bar, or use the switch in the toolbar panel. |
| Find your place | Click the bar's title to jump back to the current sentence. |
| Hide the play button | Turn off *Play button* in the toolbar panel. The shortcut and right-click menu still work. |
| Change voice | Open the extension's toolbar panel and choose a voice. |

Reading continues when you switch tabs and stops when you close the article.
The first play takes a few seconds while the voice loads. The toolbar panel shows
the shortcuts your browser set; you can change them in its extension settings.
You can uninstall the portable edition from your browser's extensions page.

## Native edition on macOS

This edition and the [desktop application](https://github.com/0xkato/local-tts)
also support Phonon and Ming.

### Requirements for the native edition

- A Mac. Kokoro and Ming need Apple Silicon; Phonon also runs on Intel Macs.
  Linux may work with Phonon but is untested.
- Firefox 140 or newer, Chrome, or Brave.
- [Homebrew](https://brew.sh) for `espeak-ng` (Kokoro's pronunciation of
  unusual words) and `ffmpeg` (speed control for Phonon and Ming).
- [uv](https://docs.astral.sh/uv/getting-started/installation/) to install the
  Python parts.
- About 1.3 GB of disk for the voice software, plus 220 MB to 3 GB per voice,
  downloaded the first time that voice reads.

### Install the native edition

**1. The tools**

```bash
brew install espeak-ng ffmpeg
```

**2. The voices and the helper**

```bash
git clone https://github.com/0xkato/local-tts-plugin.git
cd local-tts-plugin
./install.sh
```

This sets up the voices (shared with the local-tts desktop app, if you use
it) and the small helper program the extension talks to, and registers the
helper with whichever of Firefox, Chrome and Brave you have (run it again if
you add one later). Everything goes in `~/.local/share/local-tts-plugin`; the
cloned folder is not needed afterwards.

**3. The extension**

- **Firefox:** download `local-tts.xpi` from
  [the native release](https://github.com/0xkato/local-tts-plugin/releases/tag/v0.2.1) and open it in
  Firefox, then click **Add**.
- **Chrome or Brave:** open `chrome://extensions` (or `brave://extensions`),
  turn on **Developer mode**, click **Load unpacked** and pick
  `~/.local/share/local-tts-plugin/extension`.

## How it works

In the portable edition, the extension splits a selection into sentences and
sends each one to a browser worker. The worker pronounces the text with Misaki
and runs the packaged Kokoro model with ONNX Runtime Web. An extension page
plays the waveform and reports the current sentence and audio levels to the
article. Switching tabs keeps the reading going. Closing the article stops it.
Pausing or stopping allows the model to be released after five minutes.

The native edition uses the desktop engine and a separate helper:

```
browser extension ──native messaging──▶ helper program ──▶ voice worker
  play button, control bar,              sentences, playback   Kokoro / Phonon / Ming
  sentence highlighting                  (local-tts engine)
```

The native extension hands the text to a small helper program on your computer, over the browser's *native
messaging* channel, which only this extension can reach. The helper splits
the text into sentences, has the voice prepare the next few while one plays,
and plays the audio; the page shows which sentence is being read. When
nothing has played for five minutes the helper quits, freeing the model's
memory, and the next play starts it again.

## Privacy

The extension asks to "access your data for all websites" so that the play
button can appear wherever you select text. When you press play, the portable
edition reads the selection inside your browser. The native edition passes it
to the helper on your computer. Neither edition sends your text over the
internet or collects usage data. The browser stores your voice and speed
choices. During a pause the portable edition keeps the tab and sentence
position in temporary session storage so it can resume.

## Troubleshooting the native edition

- **"The Local TTS helper isn't installed"**: run `./install.sh`.
- **No play button on a page**: extensions can't run on the browser's own pages
  (`about:`, `chrome://`), the add-on stores or the built-in PDF viewer, and
  Google Docs draws its text in a way the extension can't select.
- **Check what is missing**:
  ```bash
  ~/.local/share/local-tts-plugin/env/bin/python -m local_tts_plugin.register status
  ```
- **Logs**: `~/.local/share/local-tts-plugin/host.log`, and `voices-worker.log`
  next to it.

## Uninstall the native edition

Remove the extension from your browser, then:

```bash
~/.local/share/local-tts-plugin/env/bin/python -m local_tts_plugin.register uninstall
rm -rf ~/.local/share/local-tts-plugin
```

The voices stay in `~/.local/share/local-tts/voices-env`, and their models in
`~/.cache/huggingface`, in case the local-tts desktop app uses them; delete
those too if it doesn't.

## Development

To build the portable downloads, install Node.js 22+ and Python 3.10+ and run:

```sh
npm ci --ignore-scripts
npm test
python scripts/build_portable.py
```

The build verifies the pinned model and voice file hashes and writes both
archives and the standalone reader to `dist/`. GitHub Actions tests them in
clean browser profiles on Windows, macOS and Linux with remote HTTP blocked.
To run the same check locally with Selenium installed:

```sh
python tests/check_portable_browser.py chrome dist/local-tts-0.3.1-chromium.zip --reader dist/Local-TTS.html
python tests/check_portable_browser.py firefox dist/local-tts-0.3.1-firefox.zip --reader dist/Local-TTS.html
```

### Native helper development

```bash
./install.sh --dev        # the helper runs from this folder: edits apply at once
uv venv -p 3.11 .venv && VIRTUAL_ENV=.venv uv pip install -e ".[dev]"
.venv/bin/python -m pytest tests/
```

The helper is tested the way a browser runs it, on a silent test voice.
`tests/test_browsers.py` drives headless Firefox and Chrome that Selenium
downloads into `~/.cache/selenium`, never your installed browsers. To try
extension changes in Firefox without signing, load `extension/manifest.json`
from `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on…**; for
Chrome and Brave, run `./install.sh` again and reload the extension.

To move to a newer local-tts, change the tag in `pyproject.toml` and run
`./install.sh` again.

### Releasing

Firefox installs only add-ons signed by Mozilla. `./sign.sh` signs the
extension as an *unlisted* add-on: not listed on addons.mozilla.org, but
installable from anywhere. It needs an API key from
[addons.mozilla.org](https://addons.mozilla.org/developers/addon/api/key/).

1. Raise `version` in `extension/manifest.json`; each signed version is final.
2. `WEB_EXT_API_KEY=user:… WEB_EXT_API_SECRET=… ./sign.sh`
3. Attach `~/.local/share/local-tts-plugin/local-tts.xpi` to a GitHub release as
   `local-tts.xpi`.

## License

[MIT](LICENSE)
