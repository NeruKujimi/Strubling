import { invertedEffects, isolateHistory } from '@codemirror/commands';
import { StateEffect, Transaction } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { voiceState } from './voiceState.mjs';

// Carry the origin through undo/redo without evaluating normal text edits.
const control = StateEffect.define();
const isControl = (tr) => tr.effects.some((effect) => effect.is(control));
export function liveControls(preview) {
  return [
    voiceState,
    invertedEffects.of((tr) => (isControl(tr) ? [control.of(null)] : [])),
    EditorView.updateListener.of((update) => {
      if (update.docChanged && update.transactions.every((tr) => !tr.docChanged || isControl(tr))) {
        preview(update.startState.doc.toString());
      }
    }),
  ];
}

// A continuous drag remains a single undo step, even if the user pauses.
export function editControl(view, changes, drag, selection, effects = []) {
  const annotations = drag ? [Transaction.time.of(drag.time)] : [isolateHistory.of('full')];
  if (drag && !drag.changed) annotations.push(isolateHistory.of('before'));
  view.dispatch({ changes, selection, annotations, effects: [control.of(null), ...effects] });
  if (drag) drag.changed = true;
}

export function finishDrag(view, drag) {
  if (drag?.changed) view.dispatch({ annotations: isolateHistory.of('after') });
}
