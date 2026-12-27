import { EditorState } from '@codemirror/state';
import jsdoc from '../../doc.json';
import { createFunctionIndex } from './functionIndex.mjs';
import './functionSearch.css';

const index = createFunctionIndex(jsdoc.docs);

// The same ranked option is reused as the user types or reopens the menu.
const captioned = new WeakMap();
function withCaption(option) {
  if (captioned.has(option)) return captioned.get(option);
  const detail = index.get(option.label)?.caption;
  const result = detail ? { ...option, detail } : option;
  captioned.set(option, result);
  return result;
}

// Keep one row per spelling, but respect explicit casing (setCpm versus setcpm).
// Only group aliases that exist on the current receiver and share a definition.
function functionOptions(context, from, matches, identifier) {
  const options = [];
  const positions = new Map();
  const variants = new Map();
  for (const match of matches) {
    const option = withCaption(match);
    const key = option.label.toLowerCase();
    const pos = positions.get(key);
    const entry = index.get(option.label);
    if (pos !== undefined && entry && entry === index.get(options[pos].label)) {
      if (!variants.has(pos)) variants.set(pos, [options[pos]]);
      variants.get(pos).push(option);
    } else {
      positions.set(key, options.length);
      options.push(option);
    }
  }
  if (!variants.size) return { from, options, validFor: identifier };

  function result(start, word) {
    const rows = options.slice();
    for (const [pos, group] of variants) {
      rows[pos] = group.find((option) => option.label.startsWith(word)) ?? group[0];
    }
    return { from: start, options: rows, update };
  }
  function update(_previous, start, end, next) {
    const word = next.state.sliceDoc(start, end);
    return identifier.test(word) ? result(start, word) : null;
  }
  return result(from, context.state.sliceDoc(from, context.pos));
}

function match({ descriptions, terms }, query) {
  const detail = terms[0];
  if (terms.includes(query)) return { rank: 0, detail };
  if (detail?.startsWith(query)) return { rank: 1, detail };
  if (terms.some((term) => term.includes(query))) return { rank: 2, detail };
  // Prefer the summary to a passing mention in a parameter description.
  const field = descriptions.findIndex((text) => text.toLowerCase().includes(query));
  if (field === -1) return null;
  const text = descriptions[field];
  const phrase = text.split(/[。，（）：]/).find((part) => part.includes(query));
  return { rank: field ? 4 : 3, detail: detail ?? phrase?.trim(), at: text.toLowerCase().indexOf(query) };
}

function compareHits(a, b) {
  return a.rank - b.rank || (a.at ?? 0) - (b.at ?? 0);
}

export function searchReference(items, query) {
  const key = query.trim().toLowerCase();
  if (!key) return items;
  const hits = [];
  for (const item of items) {
    const names = [item.name, ...item.aliases].map((name) => name.toLowerCase());
    if (names.includes(key)) hits.push({ item, rank: -3 });
    else if (names.some((name) => name.startsWith(key))) hits.push({ item, rank: -2 });
    else if (names.some((name) => name.includes(key))) hits.push({ item, rank: -1 });
    else {
      const entry = index.get(item.name);
      const hit = entry && match(entry, key);
      if (hit) hits.push({ item, ...hit });
      else if (item.params?.some((param) => param.name.toLowerCase().includes(key))) hits.push({ item, rank: 5 });
    }
  }
  return hits.sort(compareHits).map(({ item }) => item);
}

function search(context, options) {
  const word = context.matchBefore(/\p{Script=Han}+$/u);
  if (!word) return null;
  // A synonym can be the only spelling available on the current receiver.
  const available = new Map();
  for (const option of options) {
    const name = index.get(option.label)?.name ?? option.label;
    if (option.label === name || !available.has(name)) available.set(name, option);
  }

  const results = [];
  for (const [name, option] of available) {
    const entry = index.get(name);
    const hit = entry && match(entry, word.text);
    if (hit) results.push({ ...hit, option });
  }
  if (!results.length) return null;
  results.sort((a, b) => compareHits(a, b) || b.option.boost - a.option.boost);
  return {
    from: word.from,
    filter: false,
    options: results.map(({ detail, option }) => ({ ...option, detail })),
  };
}

export function functionSearch() {
  return EditorState.languageData.of(() => [{ functionSearch: search, functionOptions }]);
}
