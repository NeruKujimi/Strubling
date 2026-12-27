import { useState, useRef, useLayoutEffect, useEffect } from 'react';
import { EditorView } from '@codemirror/view';
import { undo, redo, toggleLineComment } from '@codemirror/commands';
import { openSearchPanel } from '@codemirror/search';
import { addVoice, mountEditor, setLevel } from './engine.mjs';
import { useSamples } from './useSamples.mjs';
import { allFiles, isExample, newFile, filename, initial, persist, download } from './workspace.mjs';

const emptyFile = { id: null, name: '', code: '' };
const selected = (data) => allFiles(data.files).find((file) => file.id === data.selected) ?? emptyFile;
const narrow = matchMedia('(max-width: 840px)');
let counter = 0;
function line(tag, message, location) {
  return { id: ++counter, time: new Date().toTimeString().slice(0, 8), tag, message, location };
}
function describeError(err) {
  const raw = err?.message || String(err);
  const mini = raw.match(/^\[mini\] parse error at line (\d+): (.*)/s);
  const missing = raw.match(/sound (.+?) not found! Is it loaded\?/);
  const loc = err?.loc ?? (mini ? { line: Number(mini[1]) } : undefined);
  let message = raw;
  if (missing) message = '找不到音色「' + missing[1] + '」，请检查拼写和采样库。';
  else if (mini) message = '节奏表达式有误。' + mini[2];
  else if (raw.startsWith('Unexpected token')) message = '此处语法有误，请检查括号、引号或逗号。';
  else if (raw.startsWith('Unterminated string')) message = '字符串缺少结束引号。';
  else if (raw.endsWith(' is not a function')) message = '无法调用这个函数。' + raw;
  else if (raw.endsWith(' is not defined')) message = '未定义的名称。' + raw;
  return { message, raw, loc };
}
export function useStudio() {
  const [data, setData] = useState(initial);
  const current = useRef(data);
  const file = selected(data);
  const root = useRef(null),
    engine = useRef(null);
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  const [logs, setLogs] = useState([]);
  const [saved, setSaved] = useState(null);
  const [side, setSide] = useState(narrow.matches ? null : 'files');
  const [panel, setPanel] = useState(innerHeight < 610 ? null : 'log');
  const [visual, setVisual] = useState(false);
  const [pattern, setPattern] = useState(null);
  const [expanded, setExpanded] = useState(false);
  const [modal, setModal] = useState(null);
  const [focus, setFocus] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [issue, setIssue] = useState('');
  const [started, setStarted] = useState(false);
  const [pending, setPending] = useState(false);
  const [dirty, setDirty] = useState(false);
  const evaluating = useRef(false),
    cancelled = useRef(false);
  const hasError = useRef(false);
  const samples = useSamples(side === 'samples' && !focus, current, log);
  const latestSamples = useRef(samples);
  latestSamples.current = samples;
  const live = useRef({ timer: null, next: null, running: false });

  function cancelLive() {
    clearTimeout(live.current.timer);
    live.current.timer = null;
    live.current.next = null;
  }
  // Only an uninterrupted sequence of control edits can update the running
  // program. Ordinary typing or switching files requires a manual run.
  function preview(before) {
    const editor = engine.current?.editor;
    const queue = live.current;
    if (!editor?.repl.scheduler.started || hasError.current || cancelled.current) return;
    if (evaluating.current && !queue.running) return;
    if (before !== (queue.next ?? editor.repl.state.activeCode)) return cancelLive();
    queue.next = editor.code;
    if (!queue.timer && !queue.running) queue.timer = setTimeout(flushLive, 85);
  }
  async function flushLive() {
    const editor = engine.current?.editor;
    const queue = live.current;
    queue.timer = null;
    const code = queue.next;
    if (!editor?.repl.scheduler.started || editor.code !== code || code === editor.repl.state.activeCode) {
      return cancelLive();
    }
    evaluating.current = queue.running = true;
    try {
      await editor.repl.evaluate(code, false);
      if (cancelled.current) editor.stop();
    } catch (err) {
      error(err);
    } finally {
      evaluating.current = queue.running = false;
      if (queue.next && queue.next !== code) queue.timer = setTimeout(flushLive, 85);
      else cancelLive();
    }
  }

  function write(patch) {
    setSaved(null);
    current.current = { ...current.current, ...patch };
    setData(current.current);
  }
  function log(tag, message, location) {
    const entry = line(tag, message, location);
    setLogs((items) => [...items.slice(-119), entry]);
  }
  function error(err) {
    cancelLive();
    const { message, raw, loc } = describeError(err);
    hasError.current = true;
    const id = current.current.selected;
    if (loc) engine.current?.markError(loc.line);
    setIssue(message);
    setPanel('log');
    setFocus(false);
    log('ERROR', message, { id, raw, ...loc });
  }
  function changed(update) {
    if (!update.docChanged) return;
    if (live.current.next && update.state.doc.toString() !== live.current.next) cancelLive();
    const { files, selected: id, tabs } = current.current;
    if (!id) return;
    const code = update.state.doc.toString();
    if (isExample(id)) {
      const source = selected(current.current);
      const copy = newFile(source.name, code, files);
      write({ files: [...files, copy], selected: copy.id, tabs: tabs.map((key) => (key === id ? copy.id : key)) });
      engine.current.forget(id);
      log('FILE', '已创建副本  ' + copy.name);
    } else {
      write({ files: files.map((f) => (f.id === id ? { ...f, code } : f)) });
    }
  }
  useLayoutEffect(() => {
    const first = selected(current.current);
    function initError(err) {
      setFailed(true);
      error('Strudel 初始化失败，刷新后重试。' + (err.message || err));
    }
    try {
      engine.current = mountEditor(root.current, first, {
        ready() {
          setReady(true);
          log('READY', 'Strudel 运行环境已就绪');
        },
        error,
        initError,
        changed,
        enabled: () => current.current.complete,
        samples: () => latestSamples.current,
        preview,
        cursor: setCursor,
        level: () => current.current.level,
        state(state) {
          setStarted(state.started);
          setPending(state.pending);
          setDirty(state.isDirty);
        },
        toggle(playing) {
          if (!playing) {
            cancelLive();
            setPattern(null);
            setVisual(false);
            setPanel((open) => (open === 'draw' ? 'log' : open));
            log('STOP', '运行已停止');
          }
        },
        visual(drawn, active, automatic) {
          setVisual(drawn);
          setPattern(() => active);
          if (drawn && !automatic && !hasError.current) setPanel('draw');
        },
        evaluated() {
          if (!hasError.current && !live.current.running)
            log('RUN', selected(current.current).name + '  ·  代码已执行');
          return live.current.running;
        },
        log({ message, type }) {
          const text = String(message);
          if (text.startsWith('[eval]') || ['load-sample', 'loaded-sample'].includes(type)) return;
          if (type === 'error' || /\] error:/i.test(text)) error(text);
          else if (!/^\[(cyclist|superdough|sampler)\]/.test(text) && text !== '[kabelsalat] ready') log('INFO', text);
        },
      });
      if (first.id) log('FILE', '已打开  ' + first.name);
    } catch (err) {
      initError(err);
    }
    const resize = () => setSide(narrow.matches ? null : 'files');
    narrow.addEventListener('change', resize);
    return () => {
      cancelLive();
      cancelled.current = true;
      narrow.removeEventListener('change', resize);
      engine.current?.destroy();
    };
  }, []);
  useLayoutEffect(() => {
    const ed = engine.current?.editor;
    if (!ed) return;
    ed.setFontSize(data.fontSize);
    ed.setLineWrappingEnabled(data.wrap);
    ed.setAutocompletionEnabled(data.complete);
    ed.changeSetting('isPatternHighlightingEnabled', data.mini);
    ed.editor.requestMeasure();
  }, [data.selected, data.wrap, data.fontSize, data.complete, data.mini]);
  useEffect(() => {
    setLevel(data.level);
  }, [data.level]);
  useEffect(() => {
    document.title = file.name ? file.name + ' · CodingMusic' : 'CodingMusic';
  }, [file.name]);
  useEffect(() => {
    const save = () => setSaved(persist(current.current));
    const timeout = setTimeout(save, 180);
    window.addEventListener('pagehide', save);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener('pagehide', save);
    };
  }, [data]);
  function stop() {
    cancelLive();
    samples.stopPreview();
    cancelled.current = true;
    if (engine.current?.editor.repl.scheduler.started) engine.current.editor.stop();
  }
  async function run() {
    if (!ready || evaluating.current || !engine.current || !current.current.selected) return;
    cancelLive();
    const { editor } = engine.current;
    samples.stopPreview();
    hasError.current = false;
    setIssue('');
    engine.current.markError(null);
    if (!editor.code.trim()) {
      error('文件为空，请先输入 Strudel 代码。');
      return;
    }
    evaluating.current = true;
    cancelled.current = false;
    try {
      await editor.evaluate();
      if (cancelled.current) editor.stop();
    } catch (err) {
      error(err);
    } finally {
      evaluating.current = false;
    }
  }

  function select(id, patch = {}) {
    if (evaluating.current) {
      log('INFO', '代码正在执行，稍后可切换文件。');
      return;
    }
    const before = current.current;
    const next = { ...before, ...patch, selected: id };
    if (id && !next.tabs.includes(id)) next.tabs = [...next.tabs, id];
    if (before.selected !== id) {
      cancelLive();
      samples.stopPreview();
      const target = selected(next);
      engine.current?.switchFile(before.selected, target);
      setIssue('');
      setVisual(false);
      if (panel === 'draw') setPanel('log');
      if (id) log('FILE', '已打开  ' + target.name);
    }
    write(next);
    if (narrow.matches) setSide(null);
  }
  function closeTab(id, files = current.current.files) {
    const data = current.current;
    if (evaluating.current) return;
    const index = data.tabs.indexOf(id);
    const tabs = data.tabs.filter((key) => key !== id);
    let next = data.selected;
    if (id === next) next = tabs[index] || tabs.at(-1) || null;
    select(next, { tabs, files });
    engine.current?.forget(id);
  }
  function create() {
    setModal({ type: 'create' });
  }
  function submit(type, item, name) {
    if (type === 'removeSample') {
      samples.remove(item);
      setModal(null);
      return;
    }
    if (evaluating.current) return;
    const { files } = current.current;
    if (type === 'remove') {
      closeTab(
        item.id,
        files.filter((f) => f.id !== item.id),
      );
    } else if (type === 'rename') {
      const value = filename(
        name,
        files.filter((f) => f.id !== item.id),
      );
      write({ files: files.map((f) => (f.id === item.id ? { ...f, name: value } : f)) });
    } else {
      const copy = newFile(name, item?.code || '', files);
      select(copy.id, { files: [...files, copy] });
    }
    setModal(null);
  }
  async function importFile(source) {
    try {
      const code = await source.text();
      submit('copy', { code }, source.name.replace(/\.(txt|m?js)$/i, ''));
    } catch (err) {
      error('文件读取失败。' + err.message);
    }
  }
  function action(command) {
    if (!engine.current || !current.current.selected) return;
    const { view } = engine.current;
    view.focus();
    command(view);
  }
  function insertSample(code) {
    if (narrow.matches) setSide(null);
    action((view) => addVoice(view, code));
  }
  function jump(number, column = 0) {
    if (narrow.matches) setSide(null);
    action((view) => {
      const line = view.state.doc.line(Math.min(number, view.state.doc.lines));
      const anchor = Math.min(line.from + column, line.to);
      view.dispatch({ selection: { anchor }, effects: EditorView.scrollIntoView(anchor, { y: 'center' }) });
    });
  }
  function jumpToError({ id, line, column }) {
    if (evaluating.current || !allFiles(current.current.files).some((file) => file.id === id)) return;
    if (id !== current.current.selected) select(id);
    jump(line, column);
  }
  function search() {
    if (narrow.matches) setSide(null);
    action(openSearchPanel);
  }
  function show(name) {
    setFocus(false);
    setSide(side === name && !focus ? null : name);
  }
  function toggleFocus() {
    setFocus(!focus);
    if (narrow.matches) setSide(null);
  }
  useEffect(() => {
    const shortcut = (event) => {
      if (event.isComposing) return;
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      let command;
      if ((mod || event.altKey) && key === '.') command = stop;
      else if (key === 'f1' && !mod && !event.altKey && !event.shiftKey)
        command = () => setModal((open) => (open?.type === 'help' ? null : (open ?? { type: 'help' })));
      else if (modal) return;
      else if ((mod || event.altKey) && key === 'enter') command = run;
      else if (mod && key === 'z' && event.target.closest?.('.voice-mixer'))
        command = () => action(event.shiftKey ? redo : undo);
      else if (mod && key === 's')
        command = () => {
          if (current.current.selected) download(selected(current.current));
        };
      else if (mod && key === 'b') command = () => show('files');
      else if (mod && key === 'f' && event.target.tagName !== 'INPUT') command = search;
      else if (mod && key === '`')
        command = () => {
          setFocus(false);
          setPanel(panel ? null : 'log');
        };
      else if (key === 'f8') command = toggleFocus;
      else if (key === 'escape' && narrow.matches && side) command = () => setSide(null);
      else if (key === 'escape' && focus && !root.current?.querySelector('.cm-panel,.cm-tooltip'))
        command = toggleFocus;
      else return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) command();
    };
    window.addEventListener('keydown', shortcut, true);
    return () => window.removeEventListener('keydown', shortcut, true);
  });
  return {
    data,
    file,
    cursor,
    root,
    saved,
    ready,
    failed,
    issue,
    started,
    pending,
    dirty,
    run,
    stop,
    samples,
    insertSample,
    side,
    show,
    closeSide: () => setSide(null),
    select,
    closeTab,
    create,
    importFile,
    submit,
    jump,
    jumpToError,
    search,
    undo: () => action(undo),
    redo: () => action(redo),
    comment: () => action(toggleLineComment),
    panel,
    setPanel,
    logs,
    visual,
    pattern,
    scheduler: engine.current?.editor.repl.scheduler,
    view: engine.current?.view,
    previewing: live.current.next === file.code,
    clear: () => setLogs([]),
    expanded,
    toggleHeight: () => setExpanded(!expanded),
    focus,
    toggleFocus,
    modal,
    setModal,
    setPrefs: write,
  };
}
