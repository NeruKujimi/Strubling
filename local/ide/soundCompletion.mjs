import { insertCompletionText, pickedCompletion, selectedCompletion } from '@codemirror/autocomplete';
import { isolateHistory } from '@codemirror/commands';
import { syntaxTree } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import { keymap } from '@codemirror/view';
import { soundMap } from '@strudel/webaudio';
import { sampleBanks } from './sampleIndex.mjs';
import './soundCompletion.css';

const synths = {
  sine: '正弦波',
  square: '方波',
  triangle: '三角波',
  sawtooth: '锯齿波',
  supersaw: '多重锯齿波',
  pulse: '脉冲波',
  white: '白噪声',
  pink: '粉红噪声',
  brown: '棕噪声',
  blue: '蓝噪声',
  crackle: '爆裂噪声',
  sbd: '合成底鼓',
  goabd: '果阿底鼓',
};

function soundBanks(sounds) {
  const banks = sampleBanks(sounds).filter((bank) => /^[\p{L}0-9_]+$/u.test(bank.name));
  for (const [name, description] of Object.entries(synths)) {
    const source = sounds[name];
    if (source?.data?.type !== 'synth') continue;
    const aliases = ['sin', 'sqr', 'tri', 'saw'].filter((alias) => sounds[alias] === source);
    banks.push({ name, source, synth: true, aliases, description, search: [name, ...aliases, description].join(' ') });
  }
  return banks;
}

function soundToken({ state, pos }) {
  const node = syntaxTree(state).resolveInner(pos, -1);
  if (node.name !== 'String' && node.name !== 'TemplateString') return null;
  if (pos === node.to && !node.lastChild?.type.isError) return null;
  if (node.parent?.name !== 'ArgList' || node.prevSibling?.name !== '(') return null;
  const call = node.parent.parent;
  if (call?.name !== 'CallExpression') return null;
  const callee = call.firstChild;
  const name = callee.name === 'MemberExpression' ? callee.lastChild : callee;
  if (!['VariableName', 'PropertyName'].includes(name.name) || !/^s(?:ound)?$/.test(state.sliceDoc(name.from, name.to)))
    return null;

  const line = state.sliceDoc(Math.max(node.from + 1, state.doc.lineAt(pos).from), pos);
  if (line.includes('//') || line.lastIndexOf('(') > line.lastIndexOf(')')) return null;
  // Match one mini-notation token, leaving timing modifiers and other voices alone.
  return /(?:^|[\s,[<{|^])([\p{L}\d_]*(?::\d*)?)$/u.exec(line)?.[1] ?? null;
}

function insertSound(view, option, from, to) {
  const { state } = view;
  const suffix = state.sliceDoc(to, state.doc.lineAt(to).to);
  const rest = option.label.includes(':') ? /^\d*/ : /^[\p{L}\d_]*/u;
  const change = insertCompletionText(state, option.label, from, to + rest.exec(suffix)[0].length);
  change.annotations = [pickedCompletion.of(option), isolateHistory.of('full')];
  view.dispatch(change);
}

function soundOption(bridge, bank, variant, label, detail) {
  const playing = ({ preview }) => preview?.active && preview.bank === bank.source && preview.url === variant.url;
  let button, timer;
  function show(active) {
    if (!button) return;
    const action = (active ? '停止试听 ' : '试听 ') + label;
    button.title = action + ' · Alt+P';
    button.setAttribute('aria-label', action);
    button.setAttribute('aria-pressed', String(!!active));
    // The shared player lives outside CodeMirror. Watch only the playing row.
    clearTimeout(timer);
    if (active) timer = setTimeout(() => button.isConnected && show(playing(bridge().samples)), 100);
  }
  function togglePreview() {
    const { samples } = bridge();
    const active = playing(samples);
    if (active) samples.stopPreview();
    else samples.listen(bank, variant);
    show(!active);
  }
  function previewButton() {
    button = document.createElement('button');
    button.type = 'button';
    button.className = 'cm-sound-preview';
    button.tabIndex = -1;
    // CodeMirror accepts a completion on mousedown anywhere inside its row.
    button.onmousedown = (event) => {
      event.preventDefault();
      event.stopPropagation();
    };
    button.onclick = togglePreview;
    show(playing(bridge().samples));
    return button;
  }
  return { label, detail, type: 'sound', apply: insertSound, previewButton, togglePreview };
}

function suggestions(bridge, banks, token) {
  const [query, index] = token.toLowerCase().split(':');
  const options = [];
  for (const bank of banks) {
    if (!bank.search.includes(query)) continue;
    const { name, aliases, variants, synth } = bank;
    const names = [name, ...aliases];
    const exact = names.find((entry) => entry.toLowerCase() === query);
    const detail = bank.description || bank.category;
    if (index !== undefined) {
      if (synth || !exact) continue;
      // Pitched samples restart their variant numbers at each note.
      const { note } = variants[bank.defaultIndex];
      for (const variant of variants) {
        if (variant.note !== note || !String(variant.n).startsWith(index)) continue;
        const title = bank.source.data.imported?.[variant.n]?.title || detail;
        options.push(soundOption(bridge, bank, variant, exact + ':' + variant.n, title));
      }
      return options;
    }
    const prefix = names.some((entry) => entry.toLowerCase().startsWith(query));
    const variant = synth ? { url: name } : variants[bank.defaultIndex];
    const option = soundOption(bridge, bank, variant, name, detail);
    option.rank = exact ? 0 : prefix ? 1 : 2;
    options.push(option);
  }
  return options.sort((a, b) => a.rank - b.rank);
}

export function soundCompletion(bridge) {
  let sounds, banks;
  function source(context) {
    const { selection } = context.state;
    if (!bridge().enabled || selection.ranges.length !== 1 || !selection.main.empty) return null;
    const token = soundToken(context);
    if (token === null) return null;
    const current = soundMap.get();
    if (sounds !== current) {
      sounds = current;
      banks = soundBanks(current);
    }
    const options = suggestions(bridge, banks, token);
    if (!options.length) return null;
    return {
      from: context.pos - token.length,
      filter: false,
      options,
      update: (_result, _from, _to, next) => source(next),
    };
  }
  function preview({ state }) {
    const option = selectedCompletion(state);
    if (!option?.togglePreview) return false;
    option.togglePreview();
    return true;
  }
  return [
    EditorState.languageData.of(() => [{ soundCompletion: source }]),
    keymap.of([{ key: 'Alt-p', run: preview }]),
  ];
}
