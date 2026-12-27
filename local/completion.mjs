import {
  acceptCompletion,
  autocompletion,
  insertBracket,
  insertCompletionText,
  pickedCompletion,
} from '@codemirror/autocomplete';
import { isolateHistory } from '@codemirror/commands';
import { syntaxTree } from '@codemirror/language';
import { Prec } from '@codemirror/state';
import { keymap } from '@codemirror/view';
import { Pattern, strudelScope } from '@strudel/core';

// The REPL installs these globals just before the first evaluation.
const replGlobals = new Set(['setcpm', 'setCpm', 'setcps', 'setCps', 'cpm', 'all', 'each', 'hush']);
const starters = ['s', 'note', 'sound', 'n', 'stack', 'setcpm', 'seq', 'slow', 'fast', 'sine', 'rand'];
const methods = ['gain', 'sound', 'slow', 'fast', 'lpf', 'room', 'delay', 'pan', 'bank', 'scale', 'pianoroll', 'rev'];
const jsReceivers = new Set([
  'Math',
  'JSON',
  'Object',
  'Array',
  'Number',
  'String',
  'Date',
  'Promise',
  'console',
  'window',
  'document',
  'globalThis',
]);
const transforms = new Set(['rev', 'palindrome', 'degrade', 'brak', 'invert']);
const excluded = new Set([
  'LineComment',
  'BlockComment',
  'String',
  'TemplateString',
  'RegExp',
  'Number',
  'VariableDefinition',
  'PropertyDefinition',
]);
const identifierPattern = /^[a-zA-Z_]\w*$/;
const chinesePattern = /^\p{Script=Han}+$/u;

function completionTarget(context) {
  const { state, pos, explicit } = context;
  const node = syntaxTree(state).resolveInner(pos, -1);
  const identifier = node.name === 'VariableName' || node.name === 'PropertyName';
  const dot = node.name === '.' || node.name === '?.';
  if (!identifier && !dot && !explicit) return null;

  // Template text is notation, but the expressions inside it are JavaScript.
  for (let parent = node; parent; parent = parent.parent) {
    if (parent.name === 'Interpolation') break;
    if (excluded.has(parent.name)) return null;
  }
  if (node.name === 'PropertyName' && node.parent?.name !== 'MemberExpression') return null;
  const from = identifier ? node.from : pos;
  const word = state.sliceDoc(from, pos);
  const chinese = chinesePattern.test(word);
  if (identifier && !chinese && !identifierPattern.test(word)) return null;
  const member = node.name === 'PropertyName' || dot;
  if (!member && word.startsWith('_')) return null;
  if (member) {
    // The parser may recover an incomplete decimal like gain(. as a member access.
    const receiver = node.parent?.firstChild;
    if (!receiver || receiver.name === 'Number' || receiver.lastChild?.type.isError) return null;
    if (receiver.name === 'CallExpression' && receiver.lastChild?.lastChild?.name !== ')') return null;
    if (receiver.name === 'VariableName' && jsReceivers.has(state.sliceDoc(receiver.from, receiver.to))) return null;
  }
  return { from, member, chinese };
}

function applyCompletion(view, option, from, to) {
  const { state } = view;
  const single = state.selection.ranges.length === 1 && state.selection.main.empty;
  // Only replace the suffix of the identifier being completed.
  const token = syntaxTree(state).resolveInner(to, -1);
  if (single && from < to && (token.name === 'VariableName' || token.name === 'PropertyName')) to = token.to;
  const expression = token.parent?.name === 'MemberExpression' ? token.parent : token;
  const hasArguments = expression.nextSibling?.name === 'ArgList';
  // A direct argument like jux(rev) passes the transformation itself.
  const callback = token.parent?.name === 'ArgList' && transforms.has(option.label);
  const name = insertCompletionText(state, option.label, from, to);
  name.annotations = [pickedCompletion.of(option), isolateHistory.of('full')];
  if (single && option.type === 'function' && !hasArguments && !callback) {
    // Use CodeMirror's pair tracking so typing ')' skips the inserted closing bracket.
    const pair = insertBracket(state.update(name).state, '(');
    if (pair) {
      view.dispatch({
        ...name,
        changes: name.changes.compose(pair.changes),
        selection: pair.selection,
        effects: pair.effects,
      });
      return;
    }
  }
  view.dispatch(name);
}

function rank(options, preferred, type) {
  return options.map((option) => {
    const position = preferred.indexOf(option.label);
    return { ...option, type, boost: position < 0 ? 0 : preferred.length - position, apply: applyCompletion };
  });
}

export function createSource(options) {
  const chained = rank(options, methods, 'function');
  const globals = rank(options, starters, 'function');
  const values = rank(options, starters, 'variable');
  return (context) => {
    const sound = context.state.languageDataAt('soundCompletion', context.pos)[0]?.(context);
    if (sound) return sound;
    const target = completionTarget(context);
    if (!target) return null;
    const { from, member } = target;
    // Modules load asynchronously. Check the live registry once per new word,
    // without invoking getters such as Pattern.prototype.add.
    const matches = [];
    for (let i = 0; i < options.length; i++) {
      const { label } = options[i];
      if (member) {
        if (label === 'cpm' || Object.hasOwn(Pattern.prototype, label)) matches.push(chained[i]);
      } else if (replGlobals.has(label) || typeof strudelScope[label] === 'function') {
        matches.push(globals[i]);
      } else if (Object.hasOwn(strudelScope, label)) {
        matches.push(values[i]);
      }
    }
    if (target.chinese) {
      return context.state.languageDataAt('functionSearch', context.pos)[0]?.(context, matches) ?? null;
    }
    const complete = context.state.languageDataAt('functionOptions', context.pos)[0];
    if (complete) return complete(context, from, matches, identifierPattern);
    return { from, options: matches, validFor: identifierPattern };
  };
}

export function completionExtensions(source) {
  return [
    autocompletion({
      override: [source],
      filterStrict: true,
      activateOnTypingDelay: 60,
      interactionDelay: 0,
      addToOptions: [{ position: 10, render: (option) => option.previewButton?.() ?? null }],
    }),
    Prec.highest(keymap.of([{ key: 'Tab', run: acceptCompletion }])),
  ];
}
