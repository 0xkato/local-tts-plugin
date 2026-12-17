"""Exercise the actual release archive with a clean browser and blocked remote HTTP."""
import argparse
import base64
import functools
import hashlib
import http.server
import json
from pathlib import Path
import shutil
import tempfile
import threading
import time
import zipfile

from selenium import webdriver
from selenium.webdriver.common.selenium_manager import SeleniumManager
from selenium.webdriver.support.ui import Select, WebDriverWait

PAGES = Path(__file__).parent / "pages"
FIREFOX_UUID = "5b6f0d1e-8c1a-4e8f-9a51-6c0d2f3a7b10"


class PageHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Content-Security-Policy", "default-src 'self'; style-src 'self'")
        super().end_headers()

    def log_message(self, *args):
        pass


def open_browser(name, archive, tmp):
    args = ["--browser", name, "--avoid-stats"]
    if name != "edge":
        # The browser downloaded here can be newer than a driver the runner has
        args += ["--force-browser-download", "--skip-driver-in-path"]
    paths = SeleniumManager().binary_paths(args)
    if name == "firefox":
        options = webdriver.FirefoxOptions()
        options.binary_location = paths["browser_path"]
        options.add_argument("-headless")
        options.set_preference("extensions.webextensions.uuids", json.dumps({"local-tts@local-tts-plugin": FIREFOX_UUID}))
        options.set_preference("network.proxy.type", 1)
        for scheme in ("http", "ssl"):
            options.set_preference("network.proxy." + scheme, "127.0.0.1")
            options.set_preference("network.proxy." + scheme + "_port", 9)
        options.set_preference("network.proxy.no_proxies_on", "127.0.0.1,localhost")
        service = webdriver.FirefoxService(paths["driver_path"], service_args=["--allow-system-access"])
        driver = webdriver.Firefox(options=options, service=service)
        try:
            if archive:
                driver.install_addon(str(archive.resolve()), temporary=True)
        except Exception:
            driver.quit()
            raise
        return driver

    options = webdriver.EdgeOptions() if name == "edge" else webdriver.ChromeOptions()
    if archive:
        extension = tmp / "extension"
        with zipfile.ZipFile(archive) as package:
            package.extractall(extension)
        options.add_argument(f"--load-extension={extension}")
    options.binary_location = paths["browser_path"]
    for flag in ("--headless=new", "--mute-audio", "--no-first-run",
                 f"--user-data-dir={tmp / 'profile'}",
                 "--proxy-server=http://127.0.0.1:9", "--proxy-bypass-list=localhost;127.0.0.1"):
        options.add_argument(flag)
    options.add_experimental_option("excludeSwitches", ["disable-extensions"])
    if name == "edge":
        return webdriver.Edge(options=options, service=webdriver.EdgeService(paths["driver_path"]))
    return webdriver.Chrome(options=options, service=webdriver.ChromeService(paths["driver_path"]))


def measure_voice_samples(driver, browser, manifest):
    if browser == "firefox":
        origin = "moz-extension://" + FIREFOX_UUID
    else:
        digest = hashlib.sha256(base64.b64decode(manifest["key"])).hexdigest()[:32]
        origin = "chrome-extension://" + "".join(chr(97 + int(c, 16)) for c in digest)
    driver.get(origin + "/popup.html")
    driver.set_script_timeout(120)
    measured = driver.execute_async_script("""
        const done = arguments[0];
        const worker = new Worker("portable/synth.mjs", {type:"module"});
        let id = 0, waiting;
        worker.onerror = event => waiting?.reject(new Error(event.message));
        worker.onmessage = ({data}) => data.error ? waiting.reject(new Error(data.error)) : waiting.resolve(data.samples);
        const say = (text, voice) => new Promise((resolve, reject) => {
          waiting = {resolve, reject};
          worker.postMessage({id:++id, type:"synth", text, voice, speed:1.5});
        });
        (async () => {
          const result = {};
          for (const voice of ["af_heart", "bf_emma"]) {
            const pcm = await say("The reader works offline.", voice);
            let sum = 0;
            for (const sample of pcm) sum += sample * sample;
            result[voice] = {samples:pcm.length, rms:Math.sqrt(sum / pcm.length)};
          }
          // Kokoro's front end used to drop numbers glued to symbols.
          const [ten, twenty] = [await say("It was 10°C.", "af_heart"), await say("It was 20°C.", "af_heart")];
          result.numbersHeard = ten.length !== twenty.length || ten.some((sample, i) => sample !== twenty[i]);
          return result;
        })().then(done, error => done({error:String(error.message || error)})).finally(() => worker.terminate());
    """)
    assert measured.pop("numbersHeard", None) is True, ("10°C and 20°C sounded the same", measured)
    assert set(measured) == {"af_heart", "bf_emma"}, measured
    for stats in measured.values():
        assert stats["samples"] > 2400 and 0.0001 < stats["rms"] < 1, stats
    return measured


def shortcuts(driver):
    """The keys the browser set for the extension's commands. A browser leaves
    a suggested key unset when one of its own features has it: outside the
    Mac, Chrome gives Alt+Shift+R to Reading mode and Alt+Shift+P to new tab
    groups. Run on an extension page."""
    keys = driver.execute_async_script("""
        const done = arguments[0];
        (globalThis.browser ?? chrome).commands.getAll().then(
          all => done(Object.fromEntries(all.map(c => [c.name, c.shortcut || ""]))),
          error => done({error: String(error)}));
    """)
    keys = {name: keys.get(name) for name in ("read-selection", "toggle-pause")}
    assert all(keys.values()), ("a shortcut was left unset", keys)
    return keys


def smoke(name, archive):
    if not archive.is_file():
        raise AssertionError(f"Missing release archive: {archive}")
    with zipfile.ZipFile(archive) as package:
        manifest = json.loads(package.read("manifest.json"))
        assert "nativeMessaging" not in manifest["permissions"]
        assert "connect-src 'self'" in manifest["content_security_policy"]["extension_pages"]
        if name != "firefox":
            guide = package.read("Start Here.html").decode()
            assert "chrome://extensions" in guide and "edge://extensions" in guide
    serve = functools.partial(PageHandler, directory=str(PAGES))
    with tempfile.TemporaryDirectory() as directory, http.server.ThreadingHTTPServer(("127.0.0.1", 0), serve) as site:
        threading.Thread(target=site.serve_forever, daemon=True).start()
        driver = open_browser(name, archive, Path(directory))
        try:
            driver.set_window_size(1280, 860)
            driver.get(f"http://127.0.0.1:{site.server_port}/csp.html")
            select = """
              const s = getSelection();
              s.selectAllChildren(document.getElementById('story'));
              document.dispatchEvent(new MouseEvent('mouseup', {bubbles:true, button:0}));
            """
            shadow = "document.querySelector('local-tts-ui')?.shadowRoot"
            wait = WebDriverWait(driver, 90, poll_frequency=0.1)
            def element(selector):
                return driver.execute_script(f"return {shadow}?.querySelector(arguments[0])", selector)
            def offer(_):
                driver.execute_script(select)
                time.sleep(0.25)
                return element(".bubble.shown")
            bubble = wait.until(offer)
            driver.execute_script(f"""
              window.observed = {{ seen: [], peak: 0, states: [],
                reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches }};
              window.scan = () => {{
                const root = {shadow};
                const state = root.querySelector('.bar').dataset.state;
                if (state && window.observed.states.at(-1) !== state) window.observed.states.push(state);
                const r = CSS.highlights.get('local-tts-sentence')?.values().next().value;
                if (r && window.observed.seen.at(-1) !== String(r)) window.observed.seen.push(String(r));
                for (const b of root.querySelectorAll('.viz i')) {{
                  window.observed.peak = Math.max(window.observed.peak, parseFloat(b.style.height) || 0);
                }}
              }};
              new MutationObserver(window.scan).observe({shadow}, {{subtree:true, attributes:true, childList:true}});
            """)
            bubble.click()
            def state(wanted):
                def check(_):
                    error = element('.bar[data-state="error"]')
                    if error:
                        raise AssertionError(error.text)
                    return element(f'.bar[data-state="{wanted}"]')
                return wait.until(check)
            state("playing")
            element(".main").click()
            state("paused")
            paused = element(".sub").text
            # Firefox can unload the background page after 30 seconds.
            time.sleep(40 if name == "firefox" else 0.4)
            assert paused == element(".sub").text
            element(".main").click()
            state("finished")
            result = driver.execute_script("return window.observed")
            assert result["seen"] == [
                "Why it matters", "The study ran for ten years, and the results surprised everyone.",
                "Its authors called it a turning point 😀.", "Nobody expected that.",
                "First finding in the list", "Second finding",
            ], result
            assert "Heart" in element(".title").text

            wait.until(offer).click()
            state("playing")
            element(".next").click()
            wait.until(lambda _: "Sentence 2 of 6" in element(".sub").text)
            element('button[aria-label="Faster"]').click()
            wait.until(lambda _: "1.6" in element(".value").text)
            element(".close").click()
            time.sleep(1)
            assert not element(".bar.shown"), "a cancelled reading reopened"
            assert not driver.execute_script("return CSS.highlights.has('local-tts-sentence')")
            samples = measure_voice_samples(driver, name, manifest)
            if not result["reducedMotion"]:
                assert result["peak"] > 30, (result, samples)
            keys = shortcuts(driver)
            print(f"{name} {driver.capabilities['browserVersion']}: six highlighted sentences, "
                  f"pause/resume, skip, speed, stop, offline; reduced motion {result['reducedMotion']}; "
                  f"PCM {samples}; shortcuts {keys}", flush=True)
        finally:
            driver.quit()
            site.shutdown()


def check_reader(name, reader):
    """Test a single local file, in its own directory, with no extension or helper."""
    with tempfile.TemporaryDirectory() as directory:
        tmp = Path(directory)
        download = tmp / "My downloads" / "Local TTS.html"
        download.parent.mkdir()
        shutil.copyfile(reader, download)
        driver = open_browser(name, None, tmp)
        try:
            driver.set_page_load_timeout(90)
            driver.get(download.as_uri())
            wait = WebDriverWait(driver, 120, poll_frequency=0.1)
            script = driver.execute_script

            def element(key):
                return driver.find_element("id", key)

            def expect(state):
                def check(_):
                    actual = script("return document.body.dataset.state")
                    assert actual != "error", element("status").text
                    return actual == state
                wait.until(check)

            script("""
                window.heard = [];
                const start = AudioBufferSourceNode.prototype.start;
                AudioBufferSourceNode.prototype.start = function (...args) {
                    const pcm = this.buffer.getChannelData(0);
                    let sum = 0;
                    for (const sample of pcm) sum += sample * sample;
                    window.heard.push({rms: Math.sqrt(sum / pcm.length), samples: pcm.length});
                    return start.apply(this, args);
                };
            """)
            assert not element("play").is_enabled()
            element("credits").click()
            driver.find_element("css selector", "dialog button").click()
            assert not driver.find_element("tag name", "dialog").is_displayed()
            element("sample").click()
            assert element("text").get_property("value")
            element("clear").click()
            element("text").send_keys("The reader works offline. This is the second sentence.")
            element("play").click()
            expect("playing")
            element("play").click()
            expect("paused")
            element("next").click()
            assert element("passage").find_element("css selector", "mark").text == "This is the second sentence."
            element("prev").click()
            Select(element("speed")).select_by_value("1")
            element("play").click()
            expect("playing")
            element("play").click()
            expect("paused")
            element("next").click()
            element("play").click()
            expect("finished")
            element("edit").click()
            element("clear").click()
            Select(element("speed")).select_by_value("1.5")
            Select(element("voice")).select_by_value("bf_emma")
            element("text").send_keys("The reader works offline.")
            element("play").click()
            expect("finished")
            clips = script("return window.heard")
            assert len(clips) == 4 and all(c["samples"] > 2400 and 0.0001 < c["rms"] < 1 for c in clips), clips
            assert clips[1]["samples"] > clips[0]["samples"], ("speed did not change", clips)
            assert clips[0] != clips[-1], "voice did not change"
            assert script("return localStorage.length") == 0
            element("edit").click()
            element("clear").click()
            element("sample").click()
            sample = element("text").get_property("value")
            element("remember").click()
            element("play").click()
            element("play").click()
            expect("paused")
            element("next").click()
            driver.refresh()
            assert element("remember").is_selected()
            assert element("text").get_property("value") == sample
            assert element("voice").get_property("value") == "bf_emma"
            assert element("status").text == "Saved at sentence 2"
            element("remember").click()
            assert script("return localStorage.length") == 0
            print(f"{name} standalone reader offline, Heart and Emma, pause/skip/resume, speed, bookmarks: {clips}", flush=True)
        finally:
            driver.quit()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("browser", choices=("chrome", "edge", "firefox"))
    parser.add_argument("archive", type=Path, nargs="?")
    parser.add_argument("--reader", type=Path)
    args = parser.parse_args()
    if not (args.archive or args.reader):
        parser.error("provide an extension archive or --reader")
    if args.archive:
        smoke(args.browser, args.archive)
    if args.reader:
        check_reader(args.browser, args.reader)
