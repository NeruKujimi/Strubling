// These keys are still used by the MDX manual. Keep fallbacks out of the
// enumerable reference list so a synonym never appears as a duplicate entry.
const aliases = {
  cat: 'slowcat',
  'Pattern#drawLine': 'drawLine',
  toBipolar: 'Pattern#exports.toBipolar',
  fromBipolar: 'Pattern#exports.fromBipolar',
  focus: 'Pattern#exports.focus',
};

const methods = [
  [
    'bindWhole(chooseWhole, func)',
    'Map each value to a pattern and choose the whole span from the outer and inner events.',
  ],
  ['bind(func)', 'Map each value to a pattern and intersect the whole spans of matching events.'],
  ['join()', 'Flatten nested patterns by intersecting the whole spans of matching events.'],
  ['outerBind(func)', 'Map each value to a pattern and keep the whole span of its outer event.'],
  ['outerJoin()', 'Flatten nested patterns using the whole span of each outer event.'],
  ['innerBind(func)', 'Map each value to a pattern and keep the whole span of each inner event.'],
  ['innerJoin()', 'Flatten nested patterns using the whole span of each inner event.'],
  [
    'resetJoin(restart = false)',
    'Align the start of an inner cycle with each discrete outer onset. Pass true to start the inner pattern at cycle zero each time.',
  ],
  ['restartJoin()', 'Start the inner pattern at cycle zero on every discrete outer onset.'],
  ['squeezeJoin()', 'Fit the first cycle of each inner pattern into the duration of its outer event.'],
  ['squeezeBind(func)', 'Map values to patterns and fit one cycle of each into its outer event.'],
  ['withQuerySpanMaybe(func)', 'Transform the query span before querying. An empty span produces no events.'],
  ['cpm(cyclesPerMinute)', 'Set the cycle rate of this pattern relative to the current scheduler tempo.'],
];

export function completeManual(docs) {
  function add(key, value) {
    if (value && !Object.hasOwn(docs, key)) Object.defineProperty(docs, key, { value });
  }
  for (const [key, name] of Object.entries(aliases)) add(key, docs[name]);
  function describe(key, syntax, description) {
    add(key, {
      name: key.split('#').at(-1),
      longname: key,
      syntaxHtml: '<pre><code>' + syntax + '</code></pre>',
      description,
    });
  }
  for (const [syntax, text] of methods) {
    describe('Pattern#' + syntax.split('(')[0], 'pattern.' + syntax, text);
  }
  describe(
    'groupHapsBy',
    'groupHapsBy(eq, haps)',
    'Group events by comparing each one with the first event in each group. This helper is internal to the pattern module.',
  );
  describe(
    'compressSpan',
    'pattern.compressSpan(span)',
    'Compress the pattern into the portion of a cycle between span.begin and span.end.',
  );
}
