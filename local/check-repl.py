"""Offline smoke test against a running local server. Requires Python Playwright and Chromium."""
import argparse
import json
import re
import wave
from array import array
from pathlib import Path
from time import monotonic
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("port", type=int, default=4321, nargs="?")
parser.add_argument("--all-samples", action="store_true", help="Decode every cached WAV and MP3 in Chromium")
args = parser.parse_args()
port = args.port
url = f"http://127.0.0.1:{port}/"
output = Path(__file__).parent / "checks"
output.mkdir(exist_ok=True)
editor_selector = ".code-container .cm-content"
tone = 'note("a3").s("sine").gain(.2)'


def verify_audio(download):
    with wave.open(str(download.path()), "rb") as wav:
        assert wav.getframerate() == 48000 and wav.getsampwidth() == 2
        assert wav.getnframes() > 10000
        samples = array("h", wav.readframes(wav.getnframes()))
        peak = max(map(abs, samples))
        assert peak > 100, "Export was silent"
        print("WAV", wav.getparams(), "peak", peak)


def decode_samples(page):
    cache = Path(__file__).resolve().parents[1] / "website" / "public" / "local-audio"
    paths = sorted(p.relative_to(cache).as_posix() for p in cache.rglob("*") if p.suffix.lower() in {".mp3", ".wav"})
    assert paths, "No audio files in local-audio"
    result = page.evaluate("""async paths => {
        const ctx = new OfflineAudioContext(2, 1, 48000);
        let completed = 0;
        const failures = [];
        async function worker() {
            while (paths.length) {
                const path = paths.pop();
                try {
                    const response = await fetch('/local-audio/' + path.split('/').map(encodeURIComponent).join('/'),
                        { signal: AbortSignal.timeout(15000) });
                    if (!response.ok) throw Error('HTTP ' + response.status);
                    const sound = await ctx.decodeAudioData(await response.arrayBuffer());
                    if (!sound.length || !sound.numberOfChannels) throw Error('Empty audio buffer');
                    completed++;
                } catch (error) {
                    failures.push([path, String(error)]);
                }
            }
        }
        await Promise.all(Array.from({ length: 4 }, worker));
        return { completed, failures };
    }""", paths)
    assert result["completed"] == len(paths), result["failures"]
    print("PASS Web Audio decode", result["completed"], "files")


def check_restore(browser, backup, intercept):
    context = browser.new_context(viewport={"width": 1440, "height": 880}, service_workers="block")
    context.route("**/*", intercept)
    try:
        page = context.new_page()
        page.goto(url, wait_until="domcontentloaded", timeout=90000)
        editor = page.locator(editor_selector).first
        expect(editor).to_contain_text("tr909", timeout=60000)
        panel = page.locator('nav[aria-label="功能面板"]')
        panel.get_by_role("button", name="作品", exact=True).click()
        panel.locator('input[type="file"][accept*="application/json"]').set_input_files({
            "name": backup.suggested_filename, "mimeType": "application/json", "buffer": backup.path().read_bytes(),
        })
        panel.get_by_text("· 佚名").first.click()
        expect(editor).to_have_text(tone)
        print("PASS JSON restore in a new browser profile")
    finally:
        context.close()


def check_editor_help(page, editor, panel):
    panel.get_by_role("checkbox", name="自动补全代码").check()
    panel.get_by_role("checkbox", name="按住 Ctrl 并悬停时显示函数提示").check()
    editor.click()
    page.keyboard.press("Control+a")
    page.keyboard.type("slow")
    hint = page.locator(".cm-tooltip-autocomplete + .cm-tooltip, .cm-tooltip.cm-completionInfo").first
    expect(hint).to_contain_text("减速倍数", timeout=7000)
    page.keyboard.press("Escape")
    page.mouse.move(0, 0)
    page.keyboard.down("Control")
    try:
        editor.get_by_text("slow", exact=True).first.hover()
        tooltip = page.locator(".strudel-tooltip")
        expect(tooltip).to_contain_text("减速倍数", timeout=7000)
        expect(tooltip).to_contain_text("示例")
        page.screenshot(path=output / f"{port}-tooltip.png")
    finally:
        page.keyboard.up("Control")
        page.mouse.move(0, 0)
    page.keyboard.press("Control+a")
    page.keyboard.insert_text('s("bd")')
    page.keyboard.type(".ga")
    expect(page.locator('.cm-tooltip-autocomplete li[aria-selected="true"] .cm-completionLabel')).to_have_text("gain")
    page.keyboard.press("Tab")
    page.keyboard.type(".4)")
    expect(editor).to_have_text('s("bd").gain(.4)')
    page.keyboard.type(".dist")
    expect(hint).to_contain_text("失真处理后的线性增益")
    page.keyboard.press("Escape")
    page.keyboard.down("Control")
    try:
        editor.get_by_text("dist", exact=True).first.hover()
        expect(page.locator(".strudel-tooltip")).to_contain_text("失真处理后的线性增益")
    finally:
        page.keyboard.up("Control")
        page.mouse.move(0, 0)
    page.keyboard.press("Control+a")
    page.keyboard.insert_text(tone)
    print("PASS Chinese autocomplete, chained method insertion and Ctrl-hover help")


def check_doc_search(page, mobile):
    trigger = page.get_by_role("button", name="搜索文档")
    field = page.get_by_role("combobox", name="搜索本地文档")
    results = page.locator("#zh-results")
    first = results.get_by_role("option").first
    trigger.click()
    expect(field).to_be_focused()
    expect(results.get_by_role("option")).to_have_count(6)
    field.fill("查不到的内容123456")
    expect(page.get_by_text("没有找到匹配的内容。")).to_be_visible()
    field.press("Escape")
    expect(field).not_to_be_visible()
    page.keyboard.press("/")
    field.fill("低通")
    expect(results).to_contain_text("低通滤波器")
    expect(first).to_have_attribute("aria-selected", "true")
    field.press("ArrowDown")
    expect(field).to_have_attribute("aria-activedescendant", "result-1")
    field.press("ArrowUp")
    expect(field).to_have_attribute("aria-activedescendant", "result-0")
    assert results.evaluate("el => el.scrollWidth <= el.clientWidth")
    page.screenshot(path=output / f"{port}-search{'-mobile' if mobile else ''}.png")
    field.fill("音阶")
    expect(first).to_have_attribute("href", "/workshop/first-notes/#使用音阶")
    first.click()
    expect(page.locator('h2[id="使用音阶"]')).to_be_in_viewport(timeout=30000)
    expect(page.locator('astro-island:has(.zh-search-trigger)')).not_to_have_attribute("ssr", "")
    page.keyboard.press("Control+k")
    field.fill("slow")
    expect(first.locator("strong")).to_have_text("slow")
    field.fill("cutoff")
    expect(first).to_contain_text("别名 cutoff")
    expect(first).to_have_attribute("href", "/reference/#Pattern%23lpf")
    field.press("Enter")
    expect(page.locator('h2[id="Pattern#lpf"]')).to_be_in_viewport(timeout=30000)
    expect(page.locator("article")).to_contain_text("设置低通滤波器的截止频率")
    print("PASS local docs search, keyboard navigation, Chinese headings and function aliases")


def check_workshop(page, mobile):
    chapters = {
        "first-sounds": ("从鼓声开始", 41, "底鼓"),
        "first-notes": ("第一个音符", 29, "使用音阶"),
        "first-effects": ("初识音效", 27, "用信号调制参数"),
        "pattern-effects": ("变换音乐片段", 19, "反转事件顺序"),
        "recap": ("课程回顾", 33, "迷你记谱法"),
    }
    for slug, (title, count, phrase) in chapters.items():
        page.goto(url + "workshop/" + slug + "/", wait_until="domcontentloaded")
        article = page.locator("article")
        expect(page.locator("html")).to_have_attribute("lang", "zh-CN")
        expect(article.locator("h1")).to_contain_text(title)
        expect(article).to_contain_text(phrase)
        expect(article.locator('astro-island[component-export="MiniRepl"]')).to_have_count(count)
        expect(article.locator("table th").first).to_contain_text(re.compile("概念|名称"))
        expect(article.locator(".cm-content").first).to_be_visible(timeout=30000)
        if slug == "first-notes":
            keys = article.locator(".workshop-keyboard").first
            expect(keys).to_be_visible()
            assert keys.evaluate("el => el.clientWidth <= el.parentElement.clientWidth")
        if slug == "first-effects":
            answer = article.get_by_text("查看答案", exact=True)
            answer.first.scroll_into_view_if_needed()
            expect(article.locator('astro-island[component-export="default"]:not([ssr])').first).to_be_attached()
            answer.first.click()
            expect(article.get_by_role("img", name=re.compile("ADSR 音量包络"))).to_be_visible()
            article.get_by_role("img", name=re.compile("ADSR 音量包络")).scroll_into_view_if_needed()
            page.screenshot(path=output / f"{port}-adsr{'-mobile' if mobile else ''}.png")
            answer.last.scroll_into_view_if_needed()
            expect(answer.last.locator("xpath=ancestor::astro-island[1]")).not_to_have_attribute("ssr", "")
            answer.last.click()
            expect(article).to_contain_text("回声的延迟时间")
        if slug == "recap":
            expect(article.get_by_role("button", name="播放", exact=True).first).to_be_visible()
        page.screenshot(path=output / f"{port}-{slug}{'-mobile' if mobile else ''}.png")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), slug
        assert article.evaluate("el => el.scrollWidth <= el.clientWidth + 1"), "Article overflow in " + slug
    print("PASS five workshop chapters, 149 embedded editors and both answers")


def check(browser, mobile=False):
    viewport = {"width": 390, "height": 844} if mobile else {"width": 1440, "height": 880}
    context = browser.new_context(viewport=viewport, service_workers="block", has_touch=mobile)
    page = context.new_page()
    page.set_default_timeout(15000)
    unexpected, samples, errors = [], set(), []

    def intercept(route):
        if route.request.url.startswith(url):
            route.continue_()
        else:
            unexpected.append(route.request.url)
            route.abort()

    def record_response(response):
        if response.status >= 400:
            errors.append((response.status, response.url))
        if "/local-audio/" in response.url and response.ok:
            samples.add(urlsplit(response.url).path)

    context.route("**/*", intercept)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("response", record_response)
    page.on("console", lambda msg: print(msg.type, msg.text[:180]) if msg.type == "error" else None)
    editor = page.locator(editor_selector).first
    panel = page.locator('nav[aria-label="功能面板"]')

    def select(label):
        panel.get_by_role("button", name=label, exact=True).click()

    def expect_samples(bank, minimum=1):
        deadline = monotonic() + 12
        while sum(bank in path for path in samples) < minimum:
            if monotonic() >= deadline:
                raise AssertionError(f"Expected {minimum} samples from {bank}, got {samples}")
            page.wait_for_timeout(100)

    def play_code(code):
        editor.click()
        page.keyboard.press("Control+a")
        page.keyboard.insert_text(code)
        page.keyboard.press("Control+Enter")
        page.wait_for_function("""code => {
            const state = window.strudelMirror.repl.state;
            return state.activeCode === code && state.started && !state.error;
        }""", arg=code)

    try:
        page.goto(url, wait_until="domcontentloaded", timeout=90000)
        expect(editor).to_contain_text("tr909", timeout=60000)
        expect(page.locator("html")).to_have_attribute("lang", "zh-CN")
        assert page.evaluate("crossOriginIsolated")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if mobile:
            expect(panel).not_to_be_visible()
            expect(editor).to_have_class(re.compile(r"cm-lineWrapping"))
            assert editor.evaluate("el => el.scrollWidth <= el.clientWidth + 1")
            page.locator('button[title="菜单"]:visible').first.tap()
            expect(panel.get_by_text("欢迎使用 Strudel", exact=True)).to_be_visible()
            page.screenshot(path=output / f"{port}-mobile-welcome.png")
            select("导出")
            expect(panel.get_by_text("最大复音数", exact=True)).to_be_visible()
            page.screenshot(path=output / f"{port}-mobile-export.png")
            select("参考")
            panel.get_by_placeholder("函数名或中文").fill("减速")
            expect(panel.locator("#doc-slow")).to_be_visible()
            page.screenshot(path=output / f"{port}-mobile-reference.png")
            panel.get_by_role("button", name="关闭菜单").tap()
        else:
            expect(panel).to_be_visible()
            expect(panel.get_by_text("欢迎使用 Strudel", exact=True)).to_be_visible()
        page.locator('button[title="播放"]:visible').first.click()
        page.wait_for_function("window.strudelMirror.repl.state.started")
        expect_samples("TR909", 3)
        page.screenshot(path=output / f"{port}-{'mobile' if mobile else 'desktop'}.png")
        page.locator('button[title="停止"]:visible').first.click()
        page.wait_for_function("!window.strudelMirror.repl.state.started")
        assert len(samples) >= 3
        if not mobile:
            play_code('s("bd").bank("tr808")')
            expect_samples("TR808")
            play_code('note("c4").piano()')
            expect_samples("/piano/")
            play_code(tone)
            page.keyboard.press("Control+.")
            page.wait_for_function("!window.strudelMirror.repl.state.started")
            page.goto(url, wait_until="domcontentloaded")
            page.reload(wait_until="domcontentloaded")
            expect(editor).to_have_text(tone, timeout=30000)
            select("作品")
            with page.expect_download() as backup:
                panel.locator('button[title="导出 JSON"]').click()
            patterns = json.loads(backup.value.path().read_text(encoding="utf-8"))
            assert any(pattern.get("code") == tone for pattern in patterns.values())
            check_restore(browser, backup.value, intercept)
            select("音色")
            select("导入采样")
            expect(panel.get_by_text("导入采样文件夹", exact=True)).to_be_visible()
            expect(panel.get_by_text("试听采样", exact=True)).to_be_visible()
            expect(panel.locator("pre").last).to_contain_text('s("sample-name")')
            page.screenshot(path=output / f"{port}-samples.png")
            select("参考")
            search = panel.get_by_placeholder("函数名或中文")
            search.fill("slow")
            expect(panel.locator("#doc-slow")).to_be_visible()
            search.fill("sound")
            expect(panel.locator("#doc-s")).to_be_visible()
            search.fill("减速")
            expect(panel.locator("#doc-slow")).to_be_visible()
            expect(panel.get_by_text("减速倍数", exact=True)).to_be_visible()
            panel.get_by_text("查看英文原文", exact=True).first.click()
            expect(panel.locator("details[open]")).to_contain_text("Slow down")
            page.screenshot(path=output / f"{port}-reference.png")
            search.clear()
            panel.locator("#reference-container a").filter(has_text=re.compile("^滤波")).first.click()
            expect(panel.locator("#doc-lpf")).to_be_visible()
            select("设置")
            expect(panel.get_by_text("字号", exact=True)).to_be_visible()
            select("初始化脚本")
            expect(panel.get_by_text("分享作品时附上初始化脚本", exact=True)).to_be_visible()
            expect(panel.locator(".cm-content")).to_contain_text("作品运行前会先加载这段代码")
            expect(panel.locator(".cm-content")).to_contain_text("const ratchet = register")
            select("常规")
            select("导出")
            with page.expect_download(timeout=30000) as event:
                panel.get_by_role("button", name="导出 WAV 音频").click()
            verify_audio(event.value)
            expect(page.locator("#exportProgressModal")).not_to_be_visible()
            play_code(tone)
            page.keyboard.press("Control+.")
            page.wait_for_function("!window.strudelMirror.repl.state.started")
            if args.all_samples:
                decode_samples(page)
            select("设置")
            check_editor_help(page, editor, panel)
        page.locator('a[title="教程"]:visible').first.click()
        expect(page.locator("html")).to_have_attribute("lang", "zh-CN")
        expect(page.locator("article h1")).to_contain_text("用代码做音乐")
        expect(page.locator("article .cm-content")).to_have_count(2, timeout=30000)
        expect(page.locator("article .cm-content").first).to_contain_text('s("bd sd")')
        expect(page.get_by_role("button", name="下一个示例")).to_be_visible()
        lesson = page.locator('article astro-island[component-export="MiniRepl"]').first
        lesson.get_by_role("button", name="播放", exact=True).click()
        lesson.get_by_role("button", name="停止", exact=True).click()
        expect(lesson.get_by_role("button", name="播放", exact=True)).to_be_visible()
        page.screenshot(path=output / f"{port}-tutorial{'-mobile' if mobile else ''}.png")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        check_doc_search(page, mobile)
        check_workshop(page, mobile)
        assert not unexpected, unexpected
        assert not errors, errors
        print("PASS", url, viewport, len(samples), "local samples")
    except Exception:
        print("Unexpected requests", unexpected, "Errors", errors, "Sample count", len(samples))
        page.screenshot(path=output / f"{port}-failure.png")
        raise
    finally:
        context.close()


with sync_playwright() as playwright:
    chromium = playwright.chromium.launch()
    try:
        check(chromium)
        check(chromium, mobile=True)
    finally:
        chromium.close()
