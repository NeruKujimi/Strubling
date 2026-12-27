import React, { useMemo, useRef } from 'react';
import { ensureSyntaxTree } from '@codemirror/language';
import { editControl, finishDrag } from './controlEdits.mjs';
import { adjustVoice, voiceState } from './voiceState.mjs';
import './voices.css';

// Only replace a literal on the outer chain. A pattern-valued gain, or the
// gain of a voice inside stack(), must keep its own dynamics.
function volumeFor(state, expression) {
  if (expression?.name !== 'CallExpression') return null;
  for (let call = expression; call.name === 'CallExpression';) {
    const args = call.getChild('ArgList');
    if (args?.lastChild?.name !== ')') return null;
    const member = call.firstChild;
    if (member.name !== 'MemberExpression') break;
    const property = member.lastChild;
    if (state.sliceDoc(property.from, property.to) === 'postgain') {
      const number = args.getChild('Number');
      if (!number || number.prevSibling?.name !== '(' || number.nextSibling?.name !== ')') return null;
      const { from, to } = number;
      const value = Number(state.sliceDoc(from, to));
      return Number.isFinite(value) && value >= 0 ? { from, to, value } : null;
    }
    call = member.firstChild;
  }
  // An appended postgain would override even a muted child inside stack().
  let nested = false;
  expression.cursor().iterate((node) => {
    if (nested) return false;
    if (node.name === 'PropertyName' || node.name === 'VariableName' || node.name === 'PropertyDefinition') {
      nested = state.sliceDoc(node.from, node.to) === 'postgain';
    } else if (node.name === 'String' && state.sliceDoc(node.from + 1, node.to - 1) === 'postgain') {
      const { parent, nextSibling } = node.node;
      nested =
        parent?.name === 'MemberExpression' || (parent?.name === 'Property' && [':', ']'].includes(nextSibling?.name));
    }
  });
  return nested ? null : { from: expression.to, to: expression.to, value: 1 };
}

function voicesIn(state) {
  const tree = ensureSyntaxTree(state, state.doc.length, 60);
  const memory = state.field(voiceState);
  const voices = [];
  for (const statement of tree?.topNode.getChildren('LabeledStatement') ?? []) {
    const label = statement.getChild('Label');
    const expression = statement.getChild('ExpressionStatement')?.firstChild;
    if (!label || !expression || expression.type.isError) continue;
    const name = state.sliceDoc(label.from, label.to);
    if (!/^_?S?\$_?$/.test(name)) continue;
    const line = state.doc.lineAt(label.from).number;
    const heading = line > 1 && state.doc.line(line - 1).text.match(/^\s*\/\/\s*(.+)/)?.[1];
    const text = state.sliceDoc(expression.from, Math.min(expression.to, state.doc.lineAt(expression.from).to));
    const volume = volumeFor(state, expression);
    const previous = memory.get(label.from);
    const percent = Math.round((volume?.value ?? 1) * 100);
    const ceiling = Math.max(percent, previous?.ceiling ?? 100);
    const mutedLabel = name.includes('_') ? name : name === 'S$' ? previous?.mutedLabel : undefined;
    voices.push({ label, line, title: heading || text, mutedLabel, solo: name === 'S$', volume, percent, ceiling });
  }
  return voices;
}

function Voice({ voice, number, edit, jump, view }) {
  const { label, title, line, mutedLabel, solo, volume, percent, ceiling } = voice;
  const muted = Boolean(mutedLabel && !solo);
  const gesture = useRef(null);
  const toggle = (insert) =>
    edit({ from: label.from, to: label.to, insert }, null, {
      from: label.from,
      ceiling,
      mutedLabel: insert === 'S$' ? mutedLabel : undefined,
    });
  const change = (event) => {
    const { from, to } = volume;
    const value = Number(event.target.value) / 100;
    const insert = from === to ? '.postgain(' + value + ')' : String(value);
    edit({ from, to, insert }, gesture.current, {
      from: label.from,
      ceiling,
      mutedLabel: solo ? mutedLabel : undefined,
    });
  };
  const end = () => {
    finishDrag(view, gesture.current);
    gesture.current = null;
  };
  return (
    <div className="voice-row">
      <button className="voice-name" title={'定位到第 ' + line + ' 行 · ' + title} onClick={() => jump(line)}>
        <small>{line}</small>
        <span className="ellipsis">{title}</span>
      </button>
      <button
        className="mute"
        aria-label={'静音声部 ' + number}
        aria-pressed={muted}
        title={solo ? '切换为静音，同时取消独奏' : '静音 · 切换 _$: 和 $:'}
        onClick={() => toggle(muted ? '$' : mutedLabel || '_$')}
      >
        静音
      </button>
      <button
        className="solo"
        aria-label={'独奏声部 ' + number}
        aria-pressed={solo}
        title={muted ? '临时独奏，结束后恢复静音' : mutedLabel ? '结束独奏并恢复静音' : '独奏 · 可以同时选中多个声部'}
        onClick={() => toggle(solo ? mutedLabel || '$' : 'S$')}
      >
        独奏
      </button>
      <label title={volume ? '调节效果处理后的音量，写入 .postgain()' : '请在代码中调节动态音量或各子声部的音量'}>
        <input
          type="range"
          aria-label={'声部 ' + number + ' 音量'}
          min="0"
          max={ceiling}
          value={percent}
          disabled={!volume}
          onPointerDown={() => (gesture.current = { time: Date.now() })}
          onPointerUp={end}
          onPointerCancel={end}
          onBlur={end}
          onChange={change}
        />
        <output>{volume ? percent + '%' : '动态'}</output>
      </label>
    </div>
  );
}

export function VoiceMixer({ view, jump }) {
  const doc = view?.state.doc;
  const voices = useMemo(() => (view ? voicesIn(view.state) : []), [view, doc]);
  if (!voices.length) {
    return (
      <p className="voices-empty">
        在每个声部的开头加上 <code>$:</code>，就能单独静音、独奏或调节音量。
      </p>
    );
  }
  function edit(changes, drag, memory) {
    if (view.state.doc !== doc || view.state.readOnly) return;
    editControl(view, changes, drag, undefined, [adjustVoice.of(memory)]);
  }
  return (
    <div className="voice-mixer">
      {voices.map((voice, i) => (
        <Voice key={voice.line + '-' + i} voice={voice} number={i + 1} edit={edit} jump={jump} view={view} />
      ))}
    </div>
  );
}
