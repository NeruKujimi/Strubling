import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chinese } from './zh-CN/plugin.mjs';
import { createFunctionIndex } from './ide/functionIndex.mjs';
import { editorReference, isReferenceName, publicReference, summaries, translatedEntry } from './zh-CN/reference.mjs';
import { searchIndex } from './zh-CN/search-index.mjs';

const root = new URL('../', import.meta.url);
const plugin = { ...chinese(), addWatchFile() {} };
const examples = (text) => text.replaceAll('\r\n', '\n').match(/<MiniRepl\b[\s\S]*?\/>/g);
const pages = ['getting-started', 'first-sounds', 'first-notes', 'first-effects', 'pattern-effects', 'recap'];
let count = 0;

for (const page of pages) {
  const path = fileURLToPath(new URL('website/src/pages/workshop/' + page + '.mdx', root));
  const source = readFileSync(path, 'utf8');
  const translated = plugin.load(path);
  assert.match(translated, /^lang: zh-CN$/m);
  assert.deepEqual(examples(translated), examples(source), page);
  count += examples(source).length;
}
assert.equal(count, 151);
console.log('PASS', pages.length, 'Chinese workshop pages,', count, 'unchanged MiniREPL examples');

const settingsPath = fileURLToPath(new URL('website/src/settings.mjs', root));
const settings = readFileSync(settingsPath, 'utf8').replaceAll('\r\n', '\n');
const translatedSettings = plugin.transform(settings, settingsPath).code;
const stripComments = (text) => text.replaceAll(/\/\/[^\n]*/g, '');
assert.match(translatedSettings, /\/\/ 初始化脚本/);
assert.equal(stripComments(translatedSettings), stripComments(settings));
console.log('PASS default script translation only changes comments');

const { docs } = JSON.parse(readFileSync(new URL('doc.json', root), 'utf8'));
const names = new Set();
const completions = new Set();
const labels = new Set();
const completionIndex = createFunctionIndex(docs);
for (const entry of editorReference(docs)) {
  const name = entry.name || entry.longname;
  if (!isReferenceName(name) || entry.kind === 'package') continue;
  if (!entry.tags?.some((tag) => ['noAutocomplete', 'superdirtOnly'].includes(tag.originalTitle))) {
    completions.add(name);
    for (const label of [name, ...(entry.synonyms || [])]) {
      if (!label || labels.has(label)) continue;
      labels.add(label);
      const item = completionIndex.get(label);
      assert.equal(item?.name, name, label);
      assert.match(item.caption, /\p{Script=Han}/u, label);
    }
  }
  assert.ok(Object.hasOwn(summaries, name), '缺少中文说明 ' + name);
  const result = translatedEntry(entry);
  names.add(name);
  assert.match(result.description, /\p{Script=Han}/u, entry.longname);
  assert.equal(result.originalDescription, entry.description);
  assert.equal(translatedEntry(result), result);
  assert.equal(summaries[entry.name].length - 1, entry.params?.length || 0, entry.longname);
  for (const prop of ['name', 'longname', 'synonyms', 'examples']) assert.deepEqual(result[prop], entry[prop]);
  for (const [i, param] of (result.params || []).entries()) {
    assert.equal(param.name, entry.params[i].name);
    assert.match(param.description, /\p{Script=Han}/u, entry.longname);
  }
}
assert.deepEqual(names, new Set(Object.keys(summaries)));
const inline = ['_pianoroll', '_punchcard', '_spiral', '_scope', '_pitchwheel', '_spectrum', '_print'];
const editorOnly = [...inline, 'setcps', 'cpm'];
const refs = new Map(Array.from(publicReference(docs), ({ doc, aliases }) => [doc.name, { doc, aliases }]));
assert.deepEqual(new Set([...labels].filter((name) => name.startsWith('_'))), new Set(inline));
for (const name of editorOnly) {
  const { doc } = refs.get(name);
  assert.ok(labels.has(name));
  assert.ok(doc.examples[0].includes(name + '('));
  assert.equal(doc.params.length, 1);
  if (inline.includes(name)) {
    assert.equal(doc.params[0].name, 'options');
    assert.equal(doc.params[0].optional, true);
  }
}
for (const alias of ['setCps', 'setCpm']) {
  assert.ok(labels.has(alias));
  assert.ok(refs.get(alias.toLowerCase()).aliases.includes(alias));
}
for (const file of ['autocomplete.mjs', 'tooltip.mjs']) {
  const path = fileURLToPath(new URL('packages/codemirror/' + file, root));
  const source = plugin.transform(readFileSync(path, 'utf8'), path).code;
  assert.match(source, /editorReference\(\w+\.docs\)\.map\(translatedEntry\)/);
}
console.log('PASS', completions.size, 'completion names,', labels.size, 'Chinese captions including aliases');
console.log('PASS', names.size, 'Chinese function summaries with original names, parameters, synonyms and examples');

const index = searchIndex();
assert.ok(!index.some((item) => editorOnly.includes(item.title)));
const lessons = index.filter((entry) => entry.group === '入门教程');
assert.deepEqual(
  lessons.map((entry) => entry.href),
  pages.map((page) => '/workshop/' + page + '/'),
);
assert.equal(new Set(index.map((entry) => entry.href)).size, index.length);
assert.ok(index.find((entry) => entry.title === 'lpf').aliases.includes('cutoff'));
assert.ok(index.find((entry) => entry.title === 'pianoroll').text.includes('钢琴卷帘图'));
assert.ok(index.find((entry) => entry.title === 'distort').aliases.includes('dist'));
assert.equal(index.filter((entry) => ['slowcat', 'cat'].includes(entry.title)).length, 1);
assert.ok(index.some((entry) => entry.title === '使用音阶' && entry.text.includes('音阶')));
console.log('PASS', index.length, 'local search targets');

if (process.argv.includes('--dist')) {
  const headings = new Map();
  for (const { href } of index) {
    const [path, hash] = href.split('#');
    if (!headings.has(path)) {
      const html = readFileSync(new URL('website/dist' + path + 'index.html', root), 'utf8');
      headings.set(path, new Set([...html.matchAll(/<h[1-6]\b[^>]*\bid="([^"]+)"/g)].map((match) => match[1])));
    }
    if (hash) assert.ok(headings.get(path).has(decodeURIComponent(hash)), href);
  }
  console.log('PASS local search links in built pages');
}
