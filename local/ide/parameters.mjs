import { completionStatus } from '@codemirror/autocomplete';
import { syntaxTree } from '@codemirror/language';
import { Prec, StateEffect, StateField } from '@codemirror/state';
import { keymap, showTooltip, ViewPlugin } from '@codemirror/view';
import jsdoc from '../../doc.json';
import { publicReference, summaries } from '../zh-CN/reference.mjs';
import { editControl, finishDrag } from './controlEdits.mjs';
import './parameters.css';

// Fill in missing signatures and show the single colon-separated argument used by adsr.
const extra = {
  adsr: [['envelope', '依次填写起音、衰减、保持和释放，如 adsr("0.01:0.2:0.7:0.3")']],
  note: [['pitch', '音名或 MIDI 编号，69 对应 A4']],
  velocity: [['amount', '演奏力度，范围为 0 到 1']],
  postgain: [['amount', '效果处理后的输出增益，常用 0 到 1']],
  range: [
    ['min', '输出范围的下限'],
    ['max', '输出范围的上限'],
  ],
  jux: [['func', '对右声道应用的变换函数']],
  ply: [['count', '每个事件的重复次数']],
  chop: [['count', '每个采样等分的片数']],
  striate: [['count', '轮流播放的采样片数']],
};
const practical = {
  gain: '增益值，常用 0 到 1，0 为静音',
  room: '混响音量，常用 0 到 1，0 为关闭',
  delay: '延迟音量，常用 0 到 1，0 为关闭',
  pan: '声像，0 为最左，0.5 为居中，1 为最右',
  lpf: '低通截止频率（Hz），常用 0 到 20000，越低越暗',
  hpf: '高通截止频率（Hz），常用 0 到 20000，频率越高，低音越少',
  bpf: '带通中心频率（Hz），常用 20 到 20000',
  setcpm: '每分钟周期数，四拍一周期时常用 20 到 40（80 到 160 BPM）',
  attack: '起音时间（秒），常用 0 到 1，越小起音越快',
  decay: '衰减时间（秒），常用 0 到 1',
  release: '释放时间（秒），常用 0 到 2，越大尾音越长',
  delaytime: '延迟时间（秒），常用 0.1 到 1',
  speed: '播放速度倍率，常用 0.5 到 2，负数可倒放',
};
const signatures = new Map();
for (const { doc, aliases } of publicReference(jsdoc.docs)) {
  const params =
    extra[doc.name]?.map(([name, help]) => ({ name, help })) ||
    doc.params?.map((p, i) => ({ ...p, help: summaries[doc.name]?.[i + 1] })).filter((p) => !p.name.includes('.'));
  if (!params?.length) continue;
  if (practical[doc.name]) params[0].help = practical[doc.name];
  for (const name of [doc.name, ...aliases]) signatures.set(name, { canonical: doc.name, params });
}

// Only adjust known numeric controls. A rule is [step, minimum, maximum].
const unit = [0.01, 0, 1];
const time = [0.01, 0];
const count = [1, 1];
const frequency = [10, 0, 20000];
const controls = new Map();
function numeric(names, example, ...rules) {
  for (const name of names.split(' ')) controls.set(name, { example, rules });
}
numeric('gain postgain velocity dry sustain', 0.6, unit);
numeric('pan room delay begin loopBegin degradeBy', 0.25, unit);
numeric('end loopEnd', 0.75, unit);
numeric('sometimesBy', '0.3, rev', unit);
numeric('attack', 0.01, time);
numeric('decay release delaytime delaysync clip duration', 0.25, time);
numeric('delayfeedback', 0.4, [0.01, 0, 0.99]);
numeric('roomsize', 2, [0.05, 0, 10]);
numeric('lpf bpf', 800, frequency);
numeric('hpf', 200, frequency);
numeric('lpq hpq bpq', 2, [0.1, 0, 50]);
numeric('fast slow loopAt', 2, [0.05, 0.05]);
numeric('speed', 0.75, [0.05]);
numeric('setcpm cpm', 30, count);
numeric('setcps', 0.5, [0.01, 0.01]);
numeric('every', '4, rev', count);
numeric('ply chop striate segment', 4, count);
numeric('euclid', '3, 8', [1], count);
numeric('euclidRot', '3, 8, 1', [1], count, [1]);
numeric('echo', '3, 0.25, 0.5', count, time, unit);
numeric('n', 2, [1]);
numeric('transpose', 7, [1]);
numeric('note', 60, [1, 0, 127]);
numeric('range', '0.2, 0.8', [0.01], [0.01]);

function argument(state, args, pos) {
  if (args?.name !== 'ArgList' || args.parent?.name !== 'CallExpression') return;
  const callee = args.parent.firstChild;
  let name = callee;
  if (callee.name === 'MemberExpression') {
    const object = callee.firstChild;
    if (
      object.name === 'VariableName' &&
      /^(Math|JSON|console|window|document)$/.test(state.sliceDoc(object.from, object.to))
    )
      return;
    name = callee.lastChild;
    if (name.name !== 'PropertyName') return;
  } else if (name.name !== 'VariableName') return;
  const label = state.sliceDoc(name.from, name.to);
  const signature = signatures.get(label);
  if (!signature) return;
  const { canonical, params } = signature;
  let index = args.getChildren(',').filter((comma) => comma.to <= pos).length;
  if (params.at(-1).variable) index = Math.min(index, params.length - 1);
  if (!params[index]) return;
  const control = controls.get(canonical);
  return { label, params, index, from: args.from, rule: control?.rules[index], example: control?.example };
}

function currentArgument(state) {
  const { main, ranges } = state.selection;
  if (!main.empty || ranges.length !== 1) return;
  const pos = main.head;
  for (let node = syntaxTree(state).resolveInner(pos, -1); node; node = node.parent) {
    if (['LineComment', 'BlockComment', 'RegExp', 'TemplateString', 'String'].includes(node.name)) return;
    if (node.name === 'ArgList' && pos > node.from && (pos < node.to || node.lastChild?.name !== ')')) {
      return argument(state, node, pos);
    }
  }
}

function hint({ label, params, index, rule, example }) {
  const dom = document.createElement('div');
  dom.className = 'cm-parameter-help';
  dom.setAttribute('role', 'tooltip');
  const signature = document.createElement('code');
  signature.append(label + '(');
  params.forEach((p, i) => {
    if (i) signature.append(', ');
    const item = document.createElement(i === index ? 'strong' : 'span');
    item.textContent = (p.variable ? '…' : '') + p.name + (p.optional ? '?' : '');
    signature.append(item);
  });
  signature.append(')');
  dom.append(signature, params[index].help);
  if (rule) {
    const tip = document.createElement('small');
    tip.textContent = '示例 ' + label + '(' + example + ') · 按住 Alt 横向拖动数字调整';
    dom.append(tip);
  }
  return { dom };
}

const dismiss = StateEffect.define();
function parameterHints(bridge) {
  const field = StateField.define({
    create: () => ({}),
    update(previous, tr) {
      const visible = bridge()?.enabled && !completionStatus(tr.state);
      const dismissed = tr.effects.some((e) => e.is(dismiss));
      if (!tr.selection && !tr.docChanged && !dismissed && visible === previous.visible) return previous;
      const arg = visible && currentArgument(tr.state);
      if (!arg) return { visible };
      const { from, label, index } = arg;
      const same = previous.from === from && previous.label === label;
      const pos = tr.state.selection.main.head;
      if (dismissed || (same && previous.dismissed)) return { visible, from, label, dismissed: true };
      if (same && previous.index === index && previous.tooltip?.pos === pos) return previous;
      return { visible, from, label, index, tooltip: { pos, above: true, create: () => hint(arg) } };
    },
    provide: (value) => showTooltip.from(value, (state) => state.tooltip || null),
  });
  return [
    field,
    keymap.of([
      {
        key: 'Escape',
        run(view) {
          if (!view.state.field(field).tooltip) return false;
          view.dispatch({ effects: dismiss.of(null) });
          return true;
        },
      },
    ]),
  ];
}

function numberAt(state, pos) {
  const tree = syntaxTree(state);
  for (const side of [1, -1]) {
    let node = tree.resolveInner(pos, side);
    if (node.name !== 'Number' && node.name !== 'ArithOp') continue;
    if (node.parent?.name === 'UnaryExpression') node = node.parent;
    const { from, to } = node;
    const original = state.sliceDoc(from, to);
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(original)) continue;
    const rule = argument(state, node.parent, from)?.rule;
    if (!rule) continue;
    const [step, min = -Infinity, max = Infinity] = rule;
    const value = Number(original);
    if (Math.abs(value) > Number.MAX_SAFE_INTEGER) continue;
    // A manually entered out-of-range value can move back towards the usual range.
    return { from, to, original, value, step, min: Math.min(min, value), max: Math.max(max, value) };
  }
}

function dragNumbers() {
  return ViewPlugin.fromClass(
    class {
      destroy() {
        this.cancel?.();
      }

      start(event, view) {
        if (!event.altKey || event.ctrlKey || event.metaKey || event.button !== 0 || view.state.readOnly) return false;
        const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
        const target = pos != null && numberAt(view.state, pos);
        if (!target) return false;
        this.cancel?.();
        view.focus();
        const { from, original, value, step, min, max } = target;
        const drag = { time: Date.now() };
        const controller = new AbortController();
        const options = { signal: controller.signal };
        const win = view.dom.ownerDocument.defaultView;
        let doc = view.state.doc;
        let text = original;
        view.dom.classList.add('cm-drag-number');
        this.cancel = () => {
          controller.abort();
          view.dom.classList.remove('cm-drag-number');
          this.cancel = null;
        };
        const end = () => {
          this.cancel();
          finishDrag(view, drag);
        };
        win.addEventListener(
          'mousemove',
          (move) => {
            if (view.state.doc !== doc || !(move.buttons & 1)) return end();
            const steps = Math.trunc((move.clientX - event.clientX) / 4);
            const next = Math.max(min, Math.min(max, Number((value + steps * step).toFixed(8))));
            const insert = next === value || !steps ? original : String(next);
            if (insert === text) return;
            editControl(view, { from, to: from + text.length, insert }, drag, { anchor: from + insert.length });
            doc = view.state.doc;
            text = insert;
          },
          options,
        );
        win.addEventListener('mouseup', end, options);
        win.addEventListener('blur', end, options);
        return true;
      }
    },
    {
      eventHandlers: {
        mousedown(event, view) {
          return this.start(event, view);
        },
      },
    },
  );
}

export function parameterTools(bridge) {
  return [parameterHints(bridge), Prec.highest(dragNumbers())];
}
