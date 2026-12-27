import { invertedEffects } from '@codemirror/commands';
import { MapMode, StateEffect, StateField } from '@codemirror/state';

// The editor keeps a separate state for each open file. Follow the first
// character of each label through edits and drop entries for deleted labels.
function remap(entries, changes) {
  const next = new Map();
  for (const [pos, value] of entries) {
    const from = changes.mapPos(pos, 1, MapMode.TrackAfter);
    if (from != null) next.set(from, value);
  }
  return next;
}

export const adjustVoice = StateEffect.define();
const restoreVoices = StateEffect.define({ map: remap });
export const voiceState = StateField.define({
  create: () => new Map(),
  update(entries, tr) {
    if (!tr.docChanged) return entries;
    const adjustment = tr.effects.find((effect) => effect.is(adjustVoice))?.value;
    // A grouped undo carries snapshots in reverse order, oldest last.
    const snapshot = tr.effects.findLast((effect) => effect.is(restoreVoices));
    if (snapshot) return snapshot.value;
    if (!entries.size && !adjustment) return entries;
    const next = remap(entries, tr.changes);
    if (adjustment) {
      const { from, ceiling, mutedLabel } = adjustment;
      if (ceiling > 100 || mutedLabel) next.set(from, { ceiling, mutedLabel });
      else next.delete(from);
    }
    return next;
  },
  provide: (field) =>
    invertedEffects.of((tr) => {
      if (!tr.docChanged) return [];
      const before = tr.startState.field(field);
      return before.size || tr.effects.some((e) => e.is(adjustVoice) || e.is(restoreVoices))
        ? [restoreVoices.of(before)]
        : [];
    }),
});
