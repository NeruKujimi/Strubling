"""Run the Strubling IDE with external networking disabled in a fresh browser profile."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--url', default='http://127.0.0.1:4322/')
parser.add_argument('--engine', default='chromium', choices=['chromium', 'webkit', 'firefox'])
parser.add_argument('--smoke', action='store_true')
parser.add_argument('--editor-only', action='store_true', help='Check editing in browsers without Web Audio')
parser.add_argument('--toy-dir', type=Path, help='Serve a local build from /toy/strubling/ without custom headers')
args = parser.parse_args()
out = Path(__file__).parent / 'checks'
out.mkdir(exist_ok=True)
prefix = 'ide-' if args.engine == 'chromium' else 'ide-' + args.engine + '-'


class ToyServer(SimpleHTTPRequestHandler):
    def do_GET(self):
        path = urlsplit(self.path).path
        if not path.startswith('/toy/strubling/'):
            return self.send_error(404)
        self.path = self.path.removeprefix('/toy/strubling')
        return super().do_GET()

    def log_message(self, *args):
        pass


if args.toy_dir:
    if not (args.toy_dir / 'index.html').is_file():
        parser.error('Missing index.html under --toy-dir')
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(ToyServer, directory=str(args.toy_dir.resolve())))
    Thread(target=server.serve_forever, daemon=True).start()
    args.url = f'http://127.0.0.1:{server.server_port}/toy/strubling/index.html'
    prefix += 'toy-'
origin = urlsplit(args.url)
errors, blocked, failed, samples = [], [], [], []


def intercept(route):
    location = urlsplit(route.request.url)
    if location.netloc and location.netloc != origin.netloc:
        blocked.append(route.request.url)
        return route.abort()
    if '/audio/' in location.path:
        samples.append(location.path)
    route.continue_()


def btn(name):
    return page.get_by_role('button', name=name, exact=True)


def screenshot(name):
    page.evaluate('document.fonts.ready')
    page.screenshot(path=out / (prefix + name + '.png'))


def size(w, h):
    page.set_viewport_size({'width': w, 'height': h})
    page.wait_for_timeout(180)
    assert page.evaluate("""() => ['.toolbar','.status','.studio','.workspace','.output header','.tabs'].every(sel=>{
        const el=document.querySelector(sel);return el.scrollWidth <= el.clientWidth + 1;
    })"""), f'Overflow at {w} x {h}'
    assert page.evaluate("""() => {
        const tab = document.querySelector('.tab.active')?.getBoundingClientRect();
        const strip = document.querySelector('.tabscroll').getBoundingClientRect();
        return !tab || (tab.left >= strip.left - 1 && tab.right <= strip.right + 1);
    }"""), f'Active tab clipped at {w} x {h}'


def code():
    return page.evaluate('strudelMirror.editor.state.doc.toString()')


def replace(text):
    page.locator('.cm-content').focus()
    page.keyboard.press('Control+a')
    if text:
        page.keyboard.insert_text(text)
    else:
        page.keyboard.press('Backspace')
    # Chromium's insertText can retain one trailing newline after replacing multiple lines.
    assert code().removesuffix('\n') == text, repr(code())


def play(shortcut=False):
    if shortcut:
        page.keyboard.press('Control+Enter')
    else:
        page.locator('button.run').click()
    page.wait_for_function("""() => {
        const {started, pending, activeCode, evalError}=strudelMirror.repl.state;
        return started && !pending && !evalError && activeCode===strudelMirror.code;
    }""", timeout=10000)
    expect(btn('更新')).to_be_enabled()
    expect(page.locator('.state')).to_have_text('运行中')


def stop():
    page.keyboard.press('Control+.')
    expect(btn('运行')).to_be_enabled()
    expect(btn('停止')).to_be_disabled()


def peak(silent=False):
    # Observe the existing output. No replacement synth or audio callback.
    value = page.evaluate("""async silent => {
        const gain=getSuperdoughAudioController().output.destinationGain;
        const probe=gain.context.createAnalyser();
        probe.fftSize=silent ? 1024 : 4096;
        gain.connect(probe);
        // Discard the preceding analysis window before checking for silence.
        if (silent) await new Promise(resolve=>setTimeout(resolve,1000*probe.fftSize/gain.context.sampleRate));
        const buffer=new Float32Array(probe.fftSize);
        let peak=0;
        for(let i=0;i<(silent ? 5 : 40) && peak<0.005;i++){
          await new Promise(resolve=>setTimeout(resolve,50));
          probe.getFloatTimeDomainData(buffer);
          for(const v of buffer) peak=Math.max(peak,Math.abs(v));
        }
        gain.disconnect(probe);
        return peak;
    }""", silent)
    if silent:
        assert value < 0.001, f'Unexpected audio output, peak {value}'
        return
    assert value > 0.001, f'No audio output, peak {value}'
    return round(value, 4)


def smoke():
    expect(btn('运行')).to_be_enabled(timeout=20000)
    expect(page.locator('.cm-lineNumbers')).to_be_visible()
    assert page.locator('.cm-content').get_attribute('contenteditable') == 'true'
    assert page.evaluate("document.fonts.check('16px \"JetBrains Mono\"')")
    expect(page.locator('.save-state')).to_have_text('已保存到本地')
    screenshot('desktop')
    default = code()
    function_completions(before_play=True)
    assert code() == default
    btn('可视化').click()
    help_text = page.locator('.drawing-help')
    expect(help_text).to_contain_text('钢琴卷帘图')
    expect(help_text.locator('code')).to_have_text(['.pianoroll()', '._pianoroll()'])
    btn('控制台').click()
    if not args.editor_only:
        play(True)
        value = peak()
        page.wait_for_timeout(500)
        assert samples, 'No local audio loaded'
        assert page.evaluate('getAudioContext().audioWorklet != null')
        assert page.evaluate('strudelMirror.repl.state.pattern.queryArc(0,1).length') > 8
        expect(page.locator('.cm-line span[style*="outline"]').first).to_be_attached()
        screenshot('running')
        stop()
        print('PASS Strudel, Web Audio and local samples, peak', value)
    elif not page.evaluate('!!window.AudioContext'):
        btn('运行').click()
        expect(page.locator('.entry.ERROR').last).to_contain_text('Web Audio')
        print('PASS missing Web Audio warning. Audio tests skipped explicitly.')
    for width,height in [(1366,768), (1024,768), (844,390), (812,375), (820,1024), (390,844), (360,740), (320,640)]:
        size(width,height)
        screenshot(str(width))
    size(390,844)
    btn('资源管理器').click()
    expect(page.locator('.tree')).to_be_visible()
    screenshot('drawer')
    page.locator('.tree').get_by_text('钢琴音阶.strudel').click()
    expect(page.locator('.sidebar')).to_have_count(0)
    if not args.editor_only:
        play()
        print('PASS mobile, piano peak', peak())
        btn('停止').click()
    btn('函数参考').click()
    page.get_by_label('搜索函数').fill('cutoff')
    expect(page.locator('.reference:visible').first).to_contain_text('低通滤波器')
    screenshot('mobile-reference')
    btn('收起侧栏').click()
    size(1440,900)
    page.locator('.tabs').get_by_text('main.strudel').click()
    assert code() == default
    assert not errors, errors
    assert not blocked, blocked
    assert not failed, failed
    print('PASS desktop and mobile dimensions, zero external traffic')


def playback_tail():
    original = code()
    replace('setcpm(60)\nnote("a3").s("sine").clip(.25).release(1).gain(.25)')
    play()
    sounding = peak()
    btn('停止').click()
    expect(btn('停止')).to_be_disabled()
    page.wait_for_timeout(120)
    tail = peak()
    page.wait_for_timeout(1300)
    peak(silent=True)
    print('PASS stop preserves release and then reaches silence, peaks', sounding, tail)

    # The dry note ends before the first echo. A global reset would erase that echo.
    replace('setcpm(60)\nnote("a3").s("sine").clip(.12).release(.02).delay(.8).delaytime(.45).delayfeedback(.25)')
    play()
    peak()
    stop()
    page.wait_for_timeout(220)
    print('PASS delayed echo after keyboard stop, peak', peak())

    replace('setcpm(60)\nnote("a3").s("sine").release(4).gain(.25)')
    play()
    peak()
    stop()
    btn('采样管理').click()
    btn('试听 piano').click()
    expect(page.locator('.sample-wave')).to_be_visible()
    peak()
    btn('停止试听').click()
    peak(silent=True)
    btn('资源管理器').click()
    replace(original.rstrip('\n'))
    print('PASS independent preview clears previous tail and stops immediately')


def sample_panel():
    original = code()
    requests = len(samples)
    btn('采样管理').click()
    search = page.get_by_label('搜索采样')
    snippet = page.locator('.sample-code code')
    expect(page.get_by_label('仅本地')).to_have_count(0)
    expect(snippet).to_have_text('s("bd")')
    expect(btn('删除采样组')).to_have_count(0)
    counts = page.locator('.sample-filters small')
    expect(counts).to_have_text(['40 组采样', '265 个变体'])
    expect(page.locator('.sample-row')).to_have_count(40)
    expect(page.locator('.sample-title')).to_contain_text('内置')
    expect(page.locator('.choose-bank svg')).to_have_count(0)
    search.fill('TR909_bd')
    expect(snippet).to_have_text('s("rolandtr909_bd")')
    for query in ['casio', 'ajkpercusyn_bd', 'dantranh', '虫鸣']:
        search.fill(query)
        expect(counts).to_have_text(['0 组采样', '0 个变体'])
        expect(page.locator('.sample-list')).to_contain_text('没有匹配')
        expect(page.locator('.sample-inspector')).to_have_count(0)
    search.fill('钢琴')
    expect(snippet).to_have_text('note("c4").s("piano")')
    btn('鼓组').click()
    expect(page.locator('.sample-list')).to_contain_text('没有匹配')
    search.fill('')
    btn('全部').click()
    expect(counts).to_have_text(['40 组采样', '265 个变体'])
    assert len(samples) == requests, 'Browsing the index should not download audio'
    btn('选择 piano').click()
    expect(snippet).to_have_text('note("c4").s("piano")')
    if not args.editor_only:
        btn('试听所选采样').click()
        expect(page.locator('.sample-wave')).to_be_visible()
        print('PASS sample preview peak', peak())
        btn('停止').click()
        expect(btn('停止')).to_be_disabled()
        peak(silent=True)
        btn('试听 bd').click()
        expect(page.locator('.sample-title code')).to_have_text('bd')
        expect(page.locator('.sample-wave path')).to_have_attribute('stroke', 'currentColor')
        expect(btn('停止')).to_be_disabled()
    elif not page.evaluate('!!window.AudioContext'):
        btn('试听所选采样').click()
        expect(page.locator('.sample-notice')).to_contain_text('Web Audio')
        btn('选择 bd').click()
    else:
        btn('选择 bd').click()
    page.mouse.move(0, 0)
    screenshot('samples')
    btn('下一个采样').click()
    expect(snippet).to_have_text('s("bd:1")')
    btn('添加声部').click()
    assert code().rstrip() == original.rstrip() + '\n$: s("bd:1")'
    btn('撤销').click()
    assert code() == original
    replace('setcpm(60)\ns("hh*4")')
    unlabelled = code()
    btn('添加声部').click()
    assert code().strip() == 'setcpm(60)\n$: s("hh*4")\n$: s("bd:1")'
    if not args.editor_only:
        play()
        assert page.evaluate('strudelMirror.repl.state.pattern.queryArc(0,1).map(h=>h.value.s)') == ['hh']*4+['bd']
        btn('试听 piano').click()
        expect(page.locator('.sample-wave')).to_be_visible()
        btn('停止试听').click()
        expect(btn('更新')).to_be_enabled()
        stop()
    btn('撤销').click()
    assert code() == unlabelled
    replace(original.rstrip('\n'))
    for w, h in [(812,375), (390,844), (320,640)]:
        size(w,h)
        if not page.locator('.side-samples').count():
            btn('采样管理').click()
        sample_layout()
        screenshot('samples-' + str(w))
    size(1440,900)
    print('PASS local-only sample search, counts, voice insertion, undo and mobile layout')


def sample_layout():
    assert page.evaluate("""() => {
        const panel=document.querySelector('.side-samples');
        const button=document.querySelector('.insert-voice').getBoundingClientRect();
        const elements=panel.querySelectorAll('.sample-list,.sample-inspector,.choose-bank,.sample-code,.sample-picker');
        return panel.scrollHeight <= panel.clientHeight + 1 &&
            button.bottom <= panel.getBoundingClientRect().bottom + 1 &&
            Array.from(elements).every(el=>el.scrollWidth <= el.clientWidth + 1);
    }"""), 'Clipped sample controls'


def imported_samples():
    folder = Path(__file__).resolve().parents[1] / 'website/public/local-audio/uzu-drumkit/bd'
    files = sorted(folder.glob('*.wav'))
    audio = files[0].read_bytes()
    original = code()
    btn('采样管理').click()
    notice = page.locator('.sample-notice')
    snippet = page.locator('.sample-code code')
    with page.expect_file_chooser() as choose:
        btn('导入采样文件夹').click()
    choose.value.set_files(folder)
    expect(notice).to_contain_text(f'已导入 {len(files)} 个文件，1 组')
    expect(page.locator('.sample-title')).to_contain_text('已导入')
    expect(snippet).to_have_text('s("bd_2")')
    expect(page.locator('.sample-picker option')).to_have_count(len(files))
    btn('下一个采样').click()
    expect(snippet).to_have_text('s("bd_2:1")')
    with page.expect_download() as saved:
        page.get_by_label('下载采样').click()
    assert saved.value.suggested_filename == files[1].name
    assert saved.value.path().read_bytes() == files[1].read_bytes()
    with page.expect_file_chooser() as choose:
        btn('导入采样').click()
    choose.value.set_files([
        {'name':name, 'mimeType':'audio/wav', 'buffer':audio if name != '损坏.wav' else b'invalid'}
        for name in ['鼓声.wav', '损坏.wav', 'bd.wav', 'a'*100 + '.wav', '808.wav', 'wt_wave.wav']
    ])
    expect(notice).to_contain_text('已导入 5 个文件，5 组。已跳过 1 个')
    expect(snippet).to_have_text('s("鼓声")')
    size(812,375)
    btn('采样管理').click()
    sample_layout()
    screenshot('samples-notice')
    size(1440,900)
    btn('采样管理').click()
    for key in ['bd_2','bd_3','sample_808','sample_wt_wave','鼓声']:
        expect(btn('选择 ' + key)).to_be_visible()
    btn('关闭提示').click()
    btn('试听所选采样').click()
    expect(page.locator('.sample-wave')).to_be_visible()
    screenshot('my-samples')
    replace('')
    btn('添加声部').click()
    assert code().strip() == '$: s("鼓声")'
    expect(page.locator('.save-state')).to_have_text('已保存到本地')
    page.reload(wait_until='networkidle')
    expect(btn('运行')).to_be_enabled()
    assert code().strip() == '$: s("鼓声")'
    play()
    assert page.evaluate('strudelMirror.repl.state.pattern.queryArc(0,1)[0].value.s') == '鼓声'
    print('PASS imported sample restored and played, peak', peak())
    stop()
    replace('s("鼓')
    selected = page.locator('.cm-tooltip-autocomplete li[aria-selected="true"] .cm-completionLabel')
    expect(selected).to_have_text('鼓声')
    page.keyboard.press('Tab')
    assert code().strip() == 's("鼓声'
    replace('s("bd_2:')
    expect(selected).to_have_text('bd_2:0')
    expect(page.locator('.cm-tooltip-autocomplete .cm-completionLabel')).to_have_count(len(files))
    page.keyboard.press('Escape')
    replace('$: s("鼓声")')
    btn('采样管理').click()
    btn('我的').click()
    btn('选择 鼓声').click()
    btn('删除采样组').click()
    expect(page.locator('.sample-warning')).to_contain_text('main.strudel')
    btn('取消').click()
    expect(btn('选择 鼓声')).to_be_visible()
    btn('删除采样组').click()
    btn('确认删除').click()
    expect(btn('选择 鼓声')).to_have_count(0)
    assert page.evaluate('!!soundMap.get().bd && !soundMap.get()["鼓声"]')
    replace(original.rstrip('\n'))
    size(320,640)
    btn('采样管理').click()
    btn('选择 ' + 'a'*54).click()
    sample_layout()
    size(1440,900)
    page.reload(wait_until='networkidle')
    expect(btn('运行')).to_be_enabled()
    assert page.evaluate('!!soundMap.get().bd_2 && !soundMap.get()["鼓声"]')
    print('PASS batch import, collision handling, invalid file, download, deletion and persistence')


def patterns():
    for filename in ['节奏入门.strudel', '声音包络.strudel','多声部.strudel']:
        page.locator('.tree').get_by_text(filename, exact=True).click()
        play()
        print('PASS', filename, peak())
        stop()
    page.locator('.tree').get_by_text('main.strudel').click()
    replace('s("bd*12")')
    play()
    assert page.evaluate("strudelMirror.repl.state.pattern.queryArc(0,1).length") == 12
    replace('setcpm(60)\nstack(s("hh*4"), note("a3").s("sine").gain(.2))')
    expect(page.locator('.state')).to_have_text('等待更新')
    expect(page.locator('button.run.waiting')).to_be_visible()
    play(True)
    expect(page.locator('button.run.waiting')).to_have_count(0)
    assert page.evaluate('strudelMirror.repl.scheduler.cps') == 1
    assert page.evaluate("strudelMirror.repl.state.pattern.queryArc(0,1).length") == 5
    replace('\n'.join(['$: s("hh").gain(.1)'] * 6))
    play()
    assert page.evaluate("strudelMirror.repl.state.pattern.queryArc(0,1).length") == 6
    for draw in ['pianoroll', 'punchcard', '_pianoroll']:
        replace('note("a3").s("sine").gain(.2).lpf(800).' + draw + '()')
        play()
        target = '.cm-content canvas' if draw.startswith('_') else '#test-canvas'
        expect(page.locator(target)).to_be_visible()
        page.wait_for_function("""selector => {
            const c = document.querySelector(selector);
            return c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(v=>v>0)
        }""", arg=target)
        if draw.startswith('_'):
            expect(page.locator('#test-canvas')).to_be_hidden()
        else:
            expect(page.locator('.drawing-help')).to_be_hidden()
            expect(page.locator('canvas.live-roll')).to_have_count(0)
            mode = page.get_by_label('可视化视图')
            expect(mode).to_have_value('code')
            mode.select_option('roll')
            expect(page.locator('#test-canvas')).to_be_hidden()
            expect(page.locator('canvas.live-roll')).to_be_visible()
            mode.select_option('code')
            expect(page.locator('#test-canvas')).to_be_visible()
            expect(page.locator('canvas.live-roll')).to_have_count(0)
        screenshot('draw' if draw == 'pianoroll' else 'draw-' + draw)
        stop()
        expect(page.locator('#test-canvas')).to_be_hidden()
    print('PASS 12 subdivisions, stack, setcpm, 6 voices, effects and drawing')
    replace('// 音符\nnote(')
    btn('运行').click()
    expect(page.locator('.entry.ERROR').last).to_be_visible()
    expect(page.locator('.cm-error-line')).to_contain_text('note(')
    page.keyboard.press('Control+Home')
    page.locator('.error-link').last.click()
    expect(page.locator('.status')).to_contain_text('行 2，列 6')
    expect(btn('停止')).to_be_disabled()
    screenshot('error')
    replace('')
    expect(page.locator('.cm-error-line')).to_have_count(0)
    page.keyboard.press('Control+Enter')
    expect(page.locator('.entry.ERROR').last).to_contain_text('文件为空')
    replace('s("notasample")')
    play()
    expect(page.locator('.entry.ERROR').last).to_contain_text('找不到音色')
    expect(page.locator('.status .bad')).to_have_count(1)
    stop()
    replace('s("bd*4")')
    play()
    assert page.locator('.status .bad').count()==0
    stop()
    print('PASS syntax error, empty file and recovery')


def audio_monitor():
    original = code()
    replace('note("a3").s("sine").gain(.4)')
    source = code()
    btn('可视化').click()
    size(320, 640)
    expect(btn('运行并预览')).to_be_visible()
    btn('运行并预览').click()
    mode = page.get_by_label('可视化视图')
    expect(mode).to_have_value('roll')
    monitor = page.locator('canvas.audio-monitor')
    for value, label in [('wave', '输出波形'), ('spectrum', '输出频谱')]:
        mode.select_option(value)
        size(320, 640)
        expect(monitor).to_have_attribute('aria-label', label)
        expect(page.locator('canvas.live-roll')).to_have_count(0)
        # Look for a non-flat waveform or bars around A3 (220 Hz), excluding grid and labels.
        page.wait_for_function("""wave => {
            const c = document.querySelector('canvas.audio-monitor');
            const {width:w, height:h} = c;
            const pixels = c.getContext('2d').getImageData(0, 0, w, h).data;
            const left = wave ? 0 : Math.floor(w*.31);
            const right = wave ? w : Math.ceil(w*.38);
            let count = 0;
            for (let y=0; y<h*.75; y++) {
                if (wave && Math.abs(y-h/2)<h*.12) continue;
                for (let x=left; x<right; x++) {
                    const i = 4*(y*w+x);
                    if (pixels[i+1]>180 && pixels[i]<130 && pixels[i+3]>127) count++;
                }
            }
            return count > 10;
        }""", arg=value == 'wave')
        screenshot(value + '-mobile')
        assert code() == source
    size(1440, 900)
    screenshot('spectrum')
    btn('控制台').click()
    expect(monitor).to_have_count(0)
    btn('可视化').click()
    expect(mode).to_have_value('spectrum')
    mode.select_option('roll')
    expect(monitor).to_have_count(0)
    expect(page.locator('canvas.live-roll')).to_be_visible()
    mode.select_option('wave')
    peak()
    stop()
    expect(monitor).to_have_count(0)
    play()
    btn('可视化').click()
    expect(mode).to_have_value('roll')
    mode.select_option('spectrum')
    page.locator('.tree').get_by_text('节奏入门.strudel', exact=True).click()
    expect(monitor).to_have_count(0)
    expect(btn('停止')).to_be_disabled()
    page.locator('.tabs').get_by_text('main.strudel').click()
    assert code() == source
    replace(original.rstrip('\n'))
    assert not errors, errors
    print('PASS live waveform, 220 Hz spectrum, switching views, cleanup and narrow controls')


def quick_help():
    original = code()
    replace('s("hh")')
    before = code()
    page.keyboard.press('F1')
    dialog = page.get_by_role('dialog', name='快捷帮助').locator('.quick-help')
    expect(dialog).to_be_visible()
    for label in ['等待更新', 'Ctrl+S', '音量', 'Alt+P', '._pianoroll()', '钢琴和弦']:
        expect(dialog).to_contain_text(label)
    project = dialog.get_by_role('link', name='github.com/NeruKujimi/Strubling')
    expect(project).to_have_attribute('href', 'https://github.com/NeruKujimi/Strubling')
    expect(project).to_have_attribute('target', '_blank')
    screenshot('help')
    page.keyboard.press('F1')
    expect(dialog).to_have_count(0)
    size(320, 640)
    btn('快捷帮助').click()
    expect(dialog).to_be_visible()
    assert page.evaluate("""() => ['.quick-help','.help-content','.modal-container'].every(sel=>{
        const el = document.querySelector(sel);return el.scrollWidth <= el.clientWidth+1;
    })""")
    screenshot('help-mobile')
    btn('添加钢琴和弦声部').click()
    expect(dialog).to_have_count(0)
    assert code().startswith('$: s("hh")\n$: note(')
    assert not page.evaluate('strudelMirror.repl.scheduler.started')
    size(1440, 900)
    if not args.editor_only:
        play()
        assert page.evaluate('strudelMirror.repl.state.pattern.queryArc(0,1).length') == 4
        stop()
    btn('撤销').click()
    assert code() == before
    replace(original.rstrip('\n'))
    print('PASS F1, help dialog layout, practice voice insertion, playback guard and undo')


def function_completions(before_play=False):
    popup = page.locator('.cm-tooltip-autocomplete')
    selected = popup.locator('li[aria-selected="true"] .cm-completionLabel')
    caption = popup.locator('li[aria-selected="true"] .cm-completionDetail')
    keys = page.keyboard

    def suggest(before, typed, expected):
        replace(before)
        keys.type(typed)
        expect(selected).to_have_text(expected)

    if before_play:
        # Use a temporary tab so the starter file keeps its cursor and undo history.
        btn('新建文件').click()
        page.get_by_label('文件名', exact=True).fill('completion-test')
        btn('创建').click()
        expect(page.locator('.tab.active')).to_contain_text('completion-test.strudel')
        editor = page.locator('.cm-content')
        hint = page.locator('.cm-parameter-help')
        tooltip = page.locator('.strudel-tooltip')
        for before, prefix, name, summary, param, help_text in [
            ('s("bd").', '_pi', '_pianoroll', '在代码下方嵌入钢琴卷帘图', 'options?', 'cycles 设置显示的周期数'),
            ('s("bd").', '_sc', '_scope', '在代码下方嵌入示波器', 'options?', 'scale 调整波形的显示倍率'),
            ('', 'setcps', 'setcps', '按每秒周期数设置全局速度', 'cps', '0.5 表示两秒一个周期'),
            ('s("bd").', 'cpm', 'cpm', '单独设置当前片段的速度', 'cpm', '当前片段的每分钟周期数'),
        ]:
            suggest(before, prefix, name)
            info = page.locator('.cm-completionInfo')
            expect(info.locator('.autocomplete-info-function-description')).to_contain_text(summary)
            expect(info.locator('.autocomplete-info-params-list')).to_contain_text(help_text)
            keys.press('Tab')
            assert code().strip() == before + name + '()'
            expect(hint.locator('strong')).to_have_text(param)
            expect(hint).to_contain_text(help_text)
            keys.press('Escape')
            expect(hint).to_have_count(0)
            page.mouse.move(0, 0)
            keys.down('Control')
            try:
                editor.get_by_text(name, exact=True).first.hover()
                expect(tooltip).to_contain_text(summary)
                expect(tooltip).to_contain_text(help_text)
            finally:
                keys.up('Control')
                page.mouse.move(0, 0)
        btn('函数参考').click()
        for query, name in [('延时', 'delay'), ('调式', 'scale'), ('音量', 'gain'), ('_scope', '_scope')]:
            page.get_by_label('搜索函数').fill(query)
            expect(page.locator('.refs summary code').first).to_have_text(name)
        expect(page.locator('.reference:visible').first).to_contain_text('在代码下方嵌入示波器')
        btn('资源管理器').click()
        page.locator('.tabs').get_by_text('main.strudel').click()
        btn('管理 completion-test.strudel').click()
        btn('删除文件').click()
        btn('确认删除').click()
        expect(page.locator('.tab.active')).to_contain_text('main.strudel')
        expect(page.locator('.tree')).not_to_contain_text('completion-test.strudel')
        expect(page.locator('.save-state')).to_have_text('已保存到本地')
        print('PASS inline visualizations, tempo, Chinese Ctrl hover, parameters and reference before first run')
        return

    suggest('', 'slo', 'slow')
    expect(caption).to_have_text('减速')
    expect(popup.locator('.cm-completionDetail')).to_contain_text(['减速', '逐周期串联', '轮换并推进'])
    labels = [name.lower() for name in popup.locator('.cm-completionLabel').all_text_contents()]
    assert all(name.startswith('slo') for name in labels) and labels.count('slowchunk') == 1
    keys.type('wCh')
    expect(selected).to_have_text('slowChunk')
    keys.press('Backspace')
    keys.press('Backspace')
    keys.type('ch')
    expect(selected).to_have_text('slowchunk')
    keys.press('Tab')
    assert code().strip() == 'slowchunk()'
    keys.press('Escape')
    suggest('', 'not', 'note')
    keys.press('Enter')
    assert code().strip() == 'note()'
    keys.type('"c4")')
    assert code().strip() == 'note("c4")'
    keys.type('.')
    expect(selected).to_have_text('gain')
    expect(caption).to_have_text('音量')
    keys.type('ga')
    expect(popup.locator('.cm-completionLabel')).to_have_count(1)
    keys.press('Tab')
    assert code().strip() == 'note("c4").gain()'
    keys.press('Control+z')
    assert code().strip() == 'note("c4").ga'

    suggest('s("bd")\n  .', 'cuto', 'cutoff')
    expect(caption).to_have_text('低通滤波器')
    expect(page.locator('.cm-completionInfo')).to_contain_text('低通滤波器')
    keys.press('Tab')
    keys.type('800)')
    assert code().strip() == 's("bd")\n  .cutoff(800)'
    for prefix, name, summary, param in [
        ('pianor', 'pianoroll', '「可视化」面板', '同时显示的周期数'),
        ('euclidR', 'euclidRot', '欧几里得节奏', '循环移位的步数'),
        ('dist', 'dist', '失真', '失真处理后的线性增益'),
        ('lpa', 'lpa', '低通截止频率', '起音时间'),
    ]:
        suggest('s("bd").', prefix, name)
        info = page.locator('.cm-completionInfo')
        expect(info.locator('.autocomplete-info-function-description')).to_contain_text(summary)
        expect(info.locator('.autocomplete-info-params-list')).to_contain_text(param)
        keys.press('Escape')
    suggest('', 'sin', 'sine')
    expect(caption).to_have_text('正弦波')
    keys.press('Tab')
    assert code().strip() == 'sine'
    suggest('', 'setcp', 'setcpm')
    keys.press('Escape')
    suggest('note(`c4 ${', 'slo', 'slow')
    keys.press('Escape')
    suggest('s("bd")?.', 'add', 'add')
    keys.press('Tab')
    assert code().strip() == 's("bd")?.add()'
    suggest('s("bd").jux(', 'rev', 'rev')
    keys.press('Tab')
    keys.type(')')
    assert code().strip() == 's("bd").jux(rev)'

    replace('s("bd").gin(.4)')
    for _ in 'in(.4)':
        keys.press('ArrowLeft')
    keys.type('a')
    expect(selected).to_have_text('gain')
    keys.press('Enter')
    assert code().strip() == 's("bd").gain(.4)'

    replace('no\n("c4")')
    keys.press('Control+Home')
    keys.press('End')
    keys.type('t')
    expect(selected).to_have_text('note')
    keys.press('Tab')
    assert code().strip() == 'note\n("c4")'

    for before, typed in [('s("bd").', 'setcp'), ('Math.', 'ga'), ('// ', 'slo'), ('/* ', 'slo'),
                          ('s("', 'slo'), ('note(`', 'slo'), ('const ', 'slo'), ('s("bd").gain(', '.'), ('', '0.3')]:
        replace(before)
        keys.type(typed)
        page.wait_for_timeout(180)
        expect(popup).to_have_count(0)
    replace('')
    keys.press('Control+Space')
    expect(selected).to_have_text('s')
    keys.press('Escape')
    expect(popup).to_have_count(0)
    keys.press('Tab')
    assert code().startswith((' ', '\t'))
    for enabled in [False, True]:
        btn('设置').click()
        page.get_by_role('switch', name='代码补全').click()
        keys.press('Escape')
        if enabled:
            suggest('', 'slo', 'slow')
            keys.press('Escape')
        else:
            replace('')
            keys.type('slo')
            page.wait_for_timeout(180)
            expect(popup).to_have_count(0)
    print('PASS Chinese captions, function and method completion, aliases, arguments, undo, contexts and indentation')


def hints():
    function_completions()
    editor = page.locator('.cm-content')
    for width, height in [(320, 640), (390, 844), (1024, 768), (1440, 900)]:
        size(width, height)
        editor.focus()
        page.keyboard.press('Control+a')
        page.keyboard.type('slow')
        hint = page.locator('.cm-completionInfo')
        expect(hint).to_contain_text('减速倍数')
        page.wait_for_function("""() => {
            const menu = document.querySelector('.cm-tooltip-autocomplete > ul');
            const list = menu.getBoundingClientRect();
            if (menu.scrollWidth > menu.clientWidth + 1 || !Array.from(menu.querySelectorAll('li')).every(row => {
                const detail = row.querySelector('.cm-completionDetail');
                return detail && detail.clientWidth > 0 && detail.getBoundingClientRect().right <= list.right + 1;
            })) return false;
            const info = document.querySelector('.cm-completionInfo').getBoundingClientRect();
            return info.left >= 0 && info.right <= innerWidth && info.bottom <= innerHeight + 1 &&
                (list.bottom <= info.top || list.top >= info.bottom || list.right <= info.left || list.left >= info.right);
        }""")
        screenshot('completion-' + str(width))
        page.keyboard.press('Escape')
    page.mouse.move(0, 0)
    page.keyboard.down('Control')
    try:
        editor.get_by_text('slow', exact=True).first.hover()
        expect(page.locator('.strudel-tooltip')).to_contain_text('减速倍数')
        expect(page.locator('.strudel-tooltip')).to_contain_text('示例')
        screenshot('tooltip')
    finally:
        page.keyboard.up('Control')
        page.mouse.move(0, 0)
    page.keyboard.press('Control+/')
    assert code().strip() == '// slow'
    page.keyboard.press('Control+/')
    assert code().strip() == 'slow'
    print('PASS Chinese completion, tooltip, line comments and narrow hints')


def editing_tools():
    original = code()
    original_file = page.locator('.tab.active .filename').get_attribute('title')
    keys = page.keyboard
    selected = page.locator('.cm-tooltip-autocomplete li[aria-selected="true"] .cm-completionLabel')
    hint = page.locator('.cm-parameter-help')
    replace('s("bd").')
    keys.insert_text('音量')
    expect(selected).to_have_text('gain')
    keys.press('Tab')
    assert code().strip() == 's("bd").gain()'
    expect(hint).to_contain_text('增益值')
    expect(hint).to_contain_text('Alt')
    expect(hint.locator('strong')).to_have_text('amount')
    keys.press('Escape')
    expect(hint).to_have_count(0)
    replace('s("bd").euclidRot(3, 8, ')
    expect(hint.locator('strong')).to_have_text('rotation')
    expect(hint).to_contain_text('循环移位的步数')
    replace('sound("钢琴')
    expect(selected).to_have_text('piano')
    keys.press('Enter')
    assert code().strip() == 'sound("piano'
    replace('s("bd:')
    expect(selected).to_have_text('bd:0')
    expect(page.locator('.cm-tooltip-autocomplete .cm-completionLabel')).to_have_count(8)
    keys.press('ArrowDown')
    keys.press('Tab')
    assert code().strip() == 's("bd:1'
    replace('s("TR909_bd:')
    expect(selected).to_have_text('tr909_bd:0')
    keys.press('Escape')
    size(320, 640)
    replace('s("sine')
    expect(selected).to_have_text('sine')
    expect(btn('试听 sine')).to_be_visible()
    screenshot('sound-completion')
    if not args.editor_only:
        btn('试听 sine').click()
        expect(btn('停止试听 sine')).to_be_visible()
        print('PASS synth preview from completion, peak', peak())
        keys.press('Alt+p')
        expect(btn('试听 sine')).to_be_visible()
        peak(silent=True)
        assert code().strip() == 's("sine'
    keys.press('Escape')
    btn('声部').click()
    expect(page.locator('.voices-empty')).to_contain_text('$:')
    replace('$: s("bd").postgain(1.5)\n$: s("hh").postgain(sine)')
    slider = page.locator('.voice-row input').first
    expect(page.locator('.voice-row input').last).to_be_disabled()
    slider.press('Home')
    expect(slider).to_have_value('0')
    slider.press('End')
    expect(slider).to_have_value('150')
    assert '.postgain(1.5)' in code()
    assert page.evaluate("""() => ['.output header','.voice-mixer','.voice-row'].every(sel => {
        const el=document.querySelector(sel); return el.scrollWidth <= el.clientWidth + 1;
    })""")
    screenshot('voices-mobile')
    size(1440, 900)
    print('PASS Chinese keywords, parameter help, sound variants, preview controls and mobile mixer')

    # Put the first voice on the same line as the bundled example. A mixer
    # keyed only by line and index would carry the 150% limit into that file.
    replace('// 鼓组\n_$: s("bd").postgain(1.5)\n'
            '$: stack(s("bd").postgain(0), s("hh").postgain(0.2))\n'
            '$: stack(s("bd"), s("hh"))')
    sliders = page.locator('.voice-row input')
    expect(sliders.nth(1)).to_be_disabled()
    expect(sliders.nth(2)).to_be_enabled()
    solo = btn('独奏声部 1')
    solo.click()
    slider.press('Home')
    solo_code = code()
    assert 'S$: s("bd").postgain(0)' in solo_code
    expect(slider).to_have_attribute('max', '150')
    example = '多声部.strudel'
    was_open = page.locator('.tabs').get_by_text(example, exact=True).count()
    page.locator('.tree').get_by_text(example, exact=True).click()
    try:
        expect(slider).to_have_attribute('max', '100')
        expect(solo).to_have_attribute('aria-pressed', 'false')
    finally:
        page.locator('.tabs').get_by_text(original_file, exact=True).click()
        if not was_open:
            btn('关闭 ' + example).click()
    assert code() == solo_code
    btn('控制台').click()
    btn('声部').click()
    expect(slider).to_have_attribute('max', '150')
    expect(slider).to_have_value('0')
    solo.click()
    muted_code = solo_code.replace('S$:', '_$:', 1)
    assert code() == muted_code
    expect(btn('静音声部 1')).to_have_attribute('aria-pressed', 'true')
    solo.press('Control+z')
    assert code() == solo_code
    solo.click()
    assert code() == muted_code
    print('PASS nested postgain protection, per-file volume limits and temporary solo restoration after undo')

    def drag(element, delta):
        box = element.bounding_box()
        x, y = box['x'] + box['width']/2, box['y'] + box['height']/2
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x + delta, y, steps=8)
        page.mouse.up()

    def synced():
        if not args.editor_only:
            page.wait_for_function("""() => {
                const {started, pending, activeCode} = strudelMirror.repl.state;
                return started && !pending && activeCode === strudelMirror.code;
            }""")

    def sounds(expected):
        if not args.editor_only:
            synced()
            assert page.evaluate('strudelMirror.repl.state.pattern.queryArc(0,1).map(h=>h.value.s)') == expected

    replace('$: s("bd").gain(0.5)\n$: s("hh")')
    base = code()
    if not args.editor_only:
        btn('可视化').click()
        btn('运行并预览').click()
        sounds(['bd', 'hh'])
        expect(page.locator('canvas.live-roll')).to_be_visible()
        page.wait_for_function("""() => {
            const c = document.querySelector('canvas.live-roll');
            return c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(v=>v>0)
        }""")
        assert code() == base
        screenshot('live-roll')
        btn('声部').click()
        expect(page.locator('canvas.live-roll')).to_have_count(0)
    keys.down('Alt')
    try:
        drag(page.locator('.cm-content').get_by_text('0.5', exact=True).first, 40)
    finally:
        keys.up('Alt')
    assert code() == base.replace('0.5', '0.6')
    synced()
    btn('撤销').click()
    assert code() == base
    synced()
    drag(slider, -40)
    adjusted = code()
    assert adjusted.count('.postgain(') == 1 and '.gain(0.5).postgain(' in adjusted
    synced()
    slider.press('Control+z')
    assert code() == base
    synced()
    btn('重做').click()
    assert code() == adjusted
    synced()
    btn('撤销').click()
    synced()
    btn('独奏声部 1').click()
    assert code().startswith('S$:')
    sounds(['bd'])
    btn('静音声部 1').click()
    assert code().startswith('_$:')
    sounds(['hh'])
    muted = code()
    solo.click()
    sounds(['bd'])
    solo.click()
    assert code() == muted
    sounds(['hh'])
    btn('撤销').click()
    sounds(['bd'])
    btn('重做').click()
    assert code() == muted
    sounds(['hh'])
    btn('静音声部 2').click()
    sounds([])
    if not args.editor_only:
        active = code()
        replace(base.rstrip() + '\n// 待更新')
        btn('静音声部 2').click()
        page.wait_for_timeout(240)
        expect(page.locator('.state')).to_have_text('等待更新')
        assert page.evaluate('strudelMirror.repl.state.activeCode') == active
        play()
        sounds(['bd'])
        btn('独奏声部 1').click()
        stop()
        page.wait_for_timeout(220)
        assert not page.evaluate('strudelMirror.repl.scheduler.started')
    btn('控制台').click()
    replace(original.rstrip('\n'))
    expect(page.locator('.tab.active .filename')).to_have_text(original_file)
    print('PASS Alt drag, volume slider, mute/solo, single-step undo/redo and playback guards')


def workspace():
    original=code()
    page.locator('.tree').get_by_text('节奏入门.strudel').click()
    example=code()
    assert not btn('撤销').is_enabled()
    page.locator('.cm-content').focus()
    page.keyboard.press('Control+End')
    page.keyboard.insert_text(' // test')
    expect(page.locator('.tab.active')).to_contain_text('节奏入门-1.strudel')
    page.locator('.tree').get_by_text('main.strudel').click()
    assert code()==original
    page.locator('.tree').get_by_text('节奏入门-1.strudel').click()
    btn('撤销').click()
    assert code()==example
    btn('重做').click()
    assert code().endswith(' // test')
    page.locator('.tree').get_by_text('节奏入门.strudel').click()
    assert code()==example and not btn('撤销').is_enabled()
    btn('新建文件').click()
    page.get_by_label('文件名',exact=True).fill('demo')
    btn('创建').click()
    assert code()=='' and not btn('撤销').is_enabled()
    hints()
    replace('s("hh*8")')
    page.keyboard.press('Control+f')
    expect(page.locator('.cm-panel.cm-search')).to_be_visible()
    page.locator('.cm-panel input[name=search]').fill('hh')
    page.keyboard.press('Enter')
    page.keyboard.press('Escape')
    btn('专注模式').click()
    expect(page.locator('.sidebar')).to_have_count(0)
    expect(page.locator('.output')).to_be_hidden()
    page.keyboard.press('F8')
    btn('设置').click()
    btn('增大字号').click()
    page.get_by_role('switch',name='自动换行').click()
    screenshot('settings')
    page.keyboard.press('Escape')
    expect(page.locator('.code')).to_have_css('font-size','18px')
    page.wait_for_timeout(320)
    page.reload(wait_until='networkidle')
    expect(btn('运行')).to_be_enabled()
    assert code()=='s("hh*8")'
    expect(page.locator('.code')).to_have_css('font-size','18px')
    expect(page.locator('.cm-lineWrapping')).to_have_count(0)
    with page.expect_download() as event:
        page.keyboard.press('Control+s')
    artifact=event.value
    assert artifact.suggested_filename=='demo.strudel'
    assert artifact.path().read_text(encoding='utf8')==code()
    page.locator('input[type=file]').set_input_files({
        'name':'demo.strudel','mimeType':'text/plain','buffer':code().encode()})
    expect(page.locator('.tab.active')).to_contain_text('demo-1.strudel')
    assert not btn('停止').is_enabled()
    btn('管理 demo-1.strudel').click()
    page.get_by_label('文件名',exact=True).fill('新文件')
    btn('重命名').click()
    btn('管理 新文件.strudel').click()
    btn('删除文件').click()
    btn('确认删除').click()
    expect(page.locator('.tree')).not_to_contain_text('新文件.strudel')
    btn('函数参考').click()
    page.get_by_label('搜索函数').fill('euclidRot')
    expect(page.locator('.reference:visible').first).to_contain_text('循环移位的步数')
    page.get_by_label('搜索函数').fill('punchcard')
    expect(page.locator('.reference:visible').first).to_contain_text('钢琴卷帘图')
    page.get_by_label('搜索函数').fill('减速')
    expect(page.locator('.refs')).to_contain_text('slow')
    screenshot('reference')
    print('PASS example copy, undo/redo, search, settings, persistence and file operations')


def tabs_and_storage():
    btn('资源管理器').click()
    count = page.locator('.tree .tree-item').count()
    while page.locator('.tab.active').count():
        page.locator('.tab.active .icon').click()
    expect(page.locator('.empty-editor')).to_be_visible()
    expect(btn('运行')).to_be_disabled()
    btn('快捷帮助').click()
    expect(btn('添加底鼓声部')).to_be_disabled()
    page.keyboard.press('Escape')
    btn('可视化').click()
    expect(page.locator('.drawing-help')).to_contain_text('请先打开作品')
    expect(btn('运行并预览')).to_be_disabled()
    expect(page.locator('.tree .tree-item')).to_have_count(count)
    page.reload(wait_until='networkidle')
    expect(page.locator('.empty-editor')).to_be_visible()
    expect(page.locator('.tree .tree-item')).to_have_count(count)
    screenshot('empty')
    btn('打开节奏入门').click()
    expect(page.locator('.tab.active')).to_contain_text('节奏入门.strudel')
    assert 'RolandTR909' in code()
    btn('关闭 节奏入门.strudel').click()
    expect(page.locator('.empty-editor')).to_be_visible()
    page.locator('.tree').get_by_text('demo.strudel',exact=True).click()
    expect(page.locator('.cm-content')).to_be_visible()
    assert code() == 's("hh*8")'
    expect(page.locator('.save-state')).to_have_text('已保存到本地')
    page.evaluate("""() => {
        const save=Storage.prototype.setItem;
        window.restoreSaving=()=>{ Storage.prototype.setItem=save; };
        Storage.prototype.setItem=function(key,value){
            if(key==='codingmusic.ide.v1')throw new DOMException('quota','QuotaExceededError');
            return save.call(this,key,value);
        };
    }""")
    replace('s("hh*4")')
    expect(page.locator('.save-state')).to_contain_text('保存失败')
    with page.expect_download() as event:
        page.keyboard.press('Control+s')
    assert event.value.path().read_text(encoding='utf8')==code()
    page.evaluate('restoreSaving()')
    replace('s("hh*2")')
    expect(page.locator('.save-state')).to_have_text('已保存到本地')
    print('PASS last tab, empty workspace, storage error, download and recovery')


with sync_playwright() as pw:
    browser = getattr(pw,args.engine).launch()
    ctx=browser.new_context(viewport={'width':1440,'height':900},service_workers='block')
    ctx.route('**/*',intercept)
    page=ctx.new_page()
    page.set_default_timeout(6000)
    page.on('pageerror',lambda err: errors.append(str(err)))
    page.on('requestfailed',lambda request: failed.append((request.url,request.failure)))
    page.on('response',lambda response: failed.append((response.url,response.status)) if response.status>=400 else None)
    try:
        page.goto(args.url,wait_until='networkidle',timeout=30000)
        smoke()
        if not args.smoke:
            sample_panel()
            if not args.editor_only:
                playback_tail()
                imported_samples()
                patterns()
                audio_monitor()
            quick_help()
            editing_tools()
            workspace()
            tabs_and_storage()
        assert not errors, errors
        assert not blocked, blocked
        assert not failed, failed
        print('PASS',args.engine,args.url)
    except Exception:
        screenshot('failure')
        print('ERRORS',errors,'BLOCKED',blocked,'FAILED',failed)
        print(page.locator('.logs').all_inner_texts())
        raise
    finally:
        browser.close()
        if args.toy_dir:
            server.shutdown()
            server.server_close()

