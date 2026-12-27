import { StrudelMirror, defaultSettings, updateMiniLocations } from '@strudel/codemirror';
import { logger, silence } from '@strudel/core';
import { transpiler } from '@strudel/transpiler';
import { getDrawContext } from '@strudel/draw';
import { clearHydra } from '@strudel/hydra';
import {
  initAudio,
  getAudioContext,
  getAudioContextCurrentTime,
  webaudioOutput,
  getSuperdoughAudioController,
  getSampleBufferSource,
  connectToDestination,
  resetGlobalEffects,
} from '@strudel/webaudio';
import { restoreSamples, storageError } from './sampleStore.mjs';
import { soundCompletion } from './soundCompletion.mjs';
import { functionSearch } from './functionSearch.mjs';
import { parameterTools } from './parameters.mjs';
import { liveControls } from './controlEdits.mjs';
import { setInterval, clearInterval } from 'worker-timers';
import { loadModules, setVersionDefaultsFrom } from '@src/repl/util.mjs';
import { prebake } from '@src/repl/prebake.mjs';
import { StateEffect, StateField, EditorState, Prec, Transaction } from '@codemirror/state';
import { Decoration, EditorView, keymap } from '@codemirror/view';
import { search, searchKeymap, closeSearchPanel } from '@codemirror/search';
import { undoDepth, redoDepth, isolateHistory } from '@codemirror/commands';
import { foldGutter, foldKeymap, syntaxHighlighting, HighlightStyle, ensureSyntaxTree } from '@codemirror/language';
import { tags } from '@lezer/highlight';

export const hasAudio = !!window.AudioContext;
const errorLine = StateEffect.define();
const diagnostics = StateField.define({
  create: () => Decoration.none,
  update(value, tr) {
    const line = tr.effects.find((effect) => effect.is(errorLine))?.value;
    if (line && line <= tr.newDoc.lines) {
      const mark = Decoration.line({ class: 'cm-error-line' });
      return Decoration.set([mark.range(tr.newDoc.line(line).from)]);
    }
    return line === null || tr.docChanged ? Decoration.none : value;
  },
  provide: (field) => EditorView.decorations.from(field),
});
const mono = '"JetBrains Mono", Consolas, "Microsoft YaHei", monospace';
const highlight = HighlightStyle.define([
  { tag: tags.comment, color: '#849395', fontStyle: 'normal' },
  { tag: tags.keyword, color: '#f096ba' },
  { tag: tags.labelName, color: '#ef99cb' },
  { tag: tags.string, color: '#b1db91' },
  { tag: tags.function(tags.variableName), color: '#77d9ee' },
  { tag: tags.function(tags.propertyName), color: '#c0acff' },
  { tag: tags.number, color: '#ffb77b' },
  { tag: [tags.variableName, tags.propertyName], color: '#b1befc' },
  { tag: [tags.bracket, tags.separator, tags.operator, tags.punctuation], color: '#c2cbd5' },
]);
let audio;
let hasTail = false;

// Keep Strudel's release, reverb and delay connected until another playback takes over.
function clearTail() {
  if (!hasTail) return;
  hasTail = false;
  resetGlobalEffects();
}

async function startAudio() {
  if (!hasAudio) throw new Error('此浏览器无法启用 Web Audio，请用 Chrome 或 Edge 运行。');
  const context = getAudioContext();
  if (context.state === 'suspended') await context.resume();
  audio ??= initAudio({ maxPolyphony: 128 });
  try {
    await audio;
    clearTail();
  } catch (error) {
    audio = undefined;
    throw error;
  }
}
export function setLevel(value) {
  if (!audio) return;
  const node = getSuperdoughAudioController().output.destinationGain;
  node.gain.setTargetAtTime(value / 100, node.context.currentTime, 0.01);
}

export async function previewSample({ name, source, synth }, { note, n }, level, signal, loaded, ended) {
  await startAudio();
  if (signal.aborted) return;
  setLevel(level());
  if (synth) {
    const context = getAudioContext();
    const gain = context.createGain();
    gain.gain.value = 0.45;
    const duration = 0.55;
    const value = { s: name, duration, note: ['sbd', 'goabd'].includes(name) ? undefined : 60 };
    const stop = () => {
      gain.disconnect();
      handle.stop(context.currentTime);
    };
    const handle = source.onTrigger(context.currentTime, value, () => {
      signal.removeEventListener('abort', stop);
      gain.disconnect();
      if (!signal.aborted) ended();
    });
    handle.node.connect(gain);
    connectToDestination(gain);
    signal.addEventListener('abort', stop, { once: true });
    loaded(null, duration);
    return;
  }
  const { bufferSource, playbackDuration } = await getSampleBufferSource({ s: name, note, n }, source.data.samples);
  if (signal.aborted) return;
  const stop = () => bufferSource.stop();
  signal.addEventListener('abort', stop, { once: true });
  bufferSource.onended = () => {
    signal.removeEventListener('abort', stop);
    bufferSource.disconnect();
    if (!signal.aborted) ended();
  };
  connectToDestination(bufferSource);
  bufferSource.start();
  loaded(bufferSource.buffer, playbackDuration);
}

// Strudel plays labeled patterns together. Preserve the previous last expression
// when adding the first $: voice to an unlabelled program.
export function addVoice(view, code) {
  const { state } = view;
  const length = state.doc.length;
  const tree = ensureSyntaxTree(state, length, 100);
  const script = tree?.topNode;
  const changes = [];
  const labelled = script?.getChild('LabeledStatement');
  const last = script?.getChildren('ExpressionStatement').at(-1);
  if (!labelled && last && !/^(?:setcpm|setcps|samples|all|each|hush)\s*\(/i.test(state.sliceDoc(last.from, last.to))) {
    changes.push({ from: last.from, insert: '$: ' });
  }
  const separator = !state.doc.toString().trim() || !state.doc.lineAt(length).length ? '' : '\n';
  changes.push({ from: length, insert: separator + '$: ' + code });
  const set = state.changes(changes);
  view.dispatch({
    changes: set,
    selection: { anchor: set.newLength },
    annotations: isolateHistory.of('full'),
    scrollIntoView: true,
  });
}

export function mountEditor(root, file, events) {
  const code = file.code;
  const drawContext = getDrawContext();
  let frame;
  const ready = Promise.all([loadModules(), prebake()]).then(() =>
    restoreSamples().catch((err) => events.log({ type: 'warning', message: storageError(err) })),
  );
  ready.then(events.ready, events.initError);
  const editor = new StrudelMirror({
    root,
    initialCode: code,
    bgFill: false,
    transpiler,
    onSchedule: webaudioOutput,
    getTime: getAudioContextCurrentTime,
    pattern: silence,
    setInterval,
    clearInterval,
    drawTime: [-2, 2],
    drawContext,
    prebake: () => ready,
    onUpdateState: events.state,
    onEvalError: events.error,
    beforeEval: async ({ code }) => {
      cancelAnimationFrame(frame);
      setVersionDefaultsFrom(code);
      await startAudio();
      setLevel(events.level());
    },
    afterEval({ pattern }) {
      const automatic = events.evaluated();
      // Strudel clears the canvas before evaluation. pianoroll() draws its own
      // frame, while punchcard() and onPaint() register with the shared drawer.
      frame = requestAnimationFrame(() => {
        const { width, height } = drawContext.canvas;
        const drawn =
          editor.hasPainters || drawContext.getImageData(0, 0, width, height).data.some((value) => value !== 0);
        events.visual(drawn, pattern, automatic);
      });
    },
    onToggle(started) {
      if (!started) {
        cancelAnimationFrame(frame);
        if (audio) hasTail = true;
        clearHydra();
        window.postMessage('strudel-stop', window.location.origin);
      }
      events.toggle(started);
    },
  });
  const settings = {
    ...defaultSettings,
    theme: 'vscodeDark',
    isActiveLineHighlighted: true,
    isAutoCompletionEnabled: true,
    isTooltipEnabled: true,
    isMultiCursorEnabled: true,
    isBracketMatchingEnabled: true,
    isLineWrappingEnabled: true,
    isFlashEnabled: false,
    isTabIndentationEnabled: true,
    fontFamily: mono,
    fontSize: 17,
  };
  for (const [key, value] of Object.entries(settings)) editor.changeSetting(key, value);
  const view = editor.editor;
  const bridge = () => ({
    enabled: events.enabled(),
    samples: events.samples(),
  });
  view.dispatch({
    effects: StateEffect.appendConfig.of([
      Prec.highest(syntaxHighlighting(highlight)),
      soundCompletion(bridge),
      functionSearch(),
      parameterTools(bridge),
      liveControls(events.preview),
      EditorView.contentAttributes.of({
        'aria-label': 'Strudel 代码',
        spellcheck: 'false',
        autocorrect: 'off',
        autocapitalize: 'off',
        translate: 'no',
      }),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) events.changed(update);
        if (update.docChanged || update.selectionSet) report(update.state);
      }),
      diagnostics,
      foldGutter(),
      search({ top: true }),
      keymap.of([...searchKeymap, ...foldKeymap]),
      EditorState.phrases.of({
        Find: '查找',
        Replace: '替换',
        next: '下一个',
        previous: '上一个',
        replace: '替换',
        'replace all': '全部替换',
        all: '全部',
        'match case': '区分大小写',
        regexp: '正则表达式',
        'by word': '全词匹配',
        close: '关闭',
        'Fold line': '折叠行',
        'Unfold line': '展开行',
      }),
    ]),
  });
  // Retain the configured, unedited state so each file gets an independent history.
  const states = new Map();
  function report(state) {
    const { head } = state.selection.main;
    const line = state.doc.lineAt(head);
    events.cursor({
      line: line.number,
      column: head - line.from + 1,
      undo: undoDepth(state) > 0,
      redo: redoDepth(state) > 0,
    });
  }
  const template = view.state;
  report(view.state);
  editor.repl.setCode(code);
  const log = (e) => events.log(e.detail);
  document.addEventListener(logger.key, log);
  window.strudelMirror = editor;
  return {
    editor,
    view,
    markError(line) {
      view.dispatch({ effects: errorLine.of(line) });
    },
    switchFile(previous, next) {
      if (editor.repl.scheduler.started) editor.stop();
      clearTail();
      editor.miniLocations = [];
      closeSearchPanel(view);
      view.dispatch({ effects: errorLine.of(null) });
      updateMiniLocations(view, []);
      if (previous)
        states.set(previous, { state: view.state, scroll: view.scrollDOM.scrollTop, left: view.scrollDOM.scrollLeft });
      const saved = states.get(next.id);
      const state =
        saved?.state ||
        template.update({
          changes: { from: 0, to: template.doc.length, insert: next.code },
          annotations: Transaction.addToHistory.of(false),
        }).state;
      view.setState(state);
      editor.code = state.doc.toString();
      editor.repl.setCode(editor.code);
      view.scrollDOM.scrollTop = saved?.scroll || 0;
      view.scrollDOM.scrollLeft = saved?.left || 0;
      report(view.state);
    },
    forget(id) {
      states.delete(id);
    },
    destroy() {
      cancelAnimationFrame(frame);
      document.removeEventListener(logger.key, log);
      editor.stop();
      clearTail();
      editor.clear();
      view.destroy();
      delete window.strudelMirror;
    },
  };
}
