import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { messages, panels } from './editor.mjs';
import { docsUI, referencePanel, sidebar } from './docs.mjs';
import { workshopPage } from './workshop.mjs';
import { searchIndex } from './search-index.mjs';

const directory = 'repl/components/panel/';
const replacements = {
  ...messages,
  ...docsUI,
  ...Object.fromEntries(Object.entries(panels).map(([file, labels]) => [directory + file, labels])),
  [directory + 'Reference.jsx']: referencePanel,
  'autocomplete.mjs': {
    "import { autocompletion } from '@codemirror/autocomplete';": '',
    'for (const doc of jsdoc.docs)': 'for (const doc of editorReference(jsdoc.docs).map(translatedEntry))',
    "label && !label.startsWith('_')": 'isReferenceName(label)',
    '>Parameters</h4>': '>参数</h4>',
    '>Examples</h4>': '>示例</h4>',
    '>Synonyms: ': '>别名 ',
    'import { h }':
      "import { editorReference, isReferenceName, translatedEntry } from '../../local/zh-CN/reference.mjs';\nimport { h }",
  },
  'tooltip.mjs': {
    "import jsdoc from '../../doc.json';": `import original from '../../doc.json';
import { editorReference, translatedEntry } from '../../local/zh-CN/reference.mjs';
const jsdoc = {docs: editorReference(original.docs).map(translatedEntry)};`,
  },
};

const overrides = {
  [directory + 'WelcomeTab.jsx']: 'WelcomeTab.jsx',
  'components/Header/Search.tsx': 'Search.jsx',
  'pages/workshop/getting-started.mdx': 'getting-started.mdx',
};

function sourcePath(id) {
  const path = id.replaceAll('\\', '/');
  if (/\/packages\/codemirror\/(autocomplete|tooltip)\.mjs$/.test(path)) return path.split('/').at(-1);
  const parts = path.split('/website/src/');
  if (parts.length === 2 && !parts[1].includes('?')) return parts[1];
  return undefined;
}

function replaceLabels(source, file) {
  let code = source.replaceAll('\r\n', '\n');
  for (const [from, to] of Object.entries(replacements[file])) {
    if (!code.includes(from)) throw new Error('检查中文翻译 ' + file + '，未找到原文 ' + from);
    code = code.replaceAll(from, () => to);
  }
  return code;
}

const completionModule = fileURLToPath(new URL('../completion.mjs', import.meta.url));

export function chinese() {
  return {
    name: 'coding-music-zh-cn',
    enforce: 'pre',
    resolveId(id) {
      if (id === 'virtual:codingmusic-search') return '\0' + id;
      return null;
    },
    load(id) {
      if (id === '\0virtual:codingmusic-search') {
        return 'export default ' + JSON.stringify(searchIndex((path) => this.addWatchFile(path)));
      }
      const file = sourcePath(id);
      // Astro compiles templates before Vite transforms their JS. Match the original markup.
      if (file?.endsWith('.astro') && Object.hasOwn(replacements, file)) {
        return replaceLabels(readFileSync(id, 'utf8'), file);
      }
      const override = overrides[file];
      if (!override) return workshopPage(file, id, (path) => this.addWatchFile(path));
      const path = fileURLToPath(new URL(override, import.meta.url));
      this.addWatchFile(path);
      return readFileSync(path, 'utf8');
    },
    transform(source, id) {
      const file = sourcePath(id);
      if (file === 'config.ts') return { code: sidebar(source), map: null };
      if (file === 'jsDocsUtils.mts') {
        const translate =
          "import { localizeReference } from '../../local/zh-CN/reference.mjs';\nlocalizeReference(docs);";
        return { code: source + '\n' + translate, map: null };
      }
      if (file?.endsWith('.astro') || !Object.hasOwn(replacements, file)) return null;
      let code = replaceLabels(source, file);
      if (file === 'autocomplete.mjs') {
        // Keep CodeMirror imports in the editor package for both Vite and Astro SSR.
        this.addWatchFile(completionModule);
        const start = code.indexOf('export const strudelAutocomplete =');
        if (start < 0 || !code.includes('export const isAutoCompletionEnabled =', start)) {
          throw new Error('请检查编辑器的自动补全入口');
        }
        code =
          readFileSync(completionModule, 'utf8') +
          '\n' +
          code.slice(0, start) +
          `
export const strudelAutocomplete = createSource(jsdocCompletions);
export const isAutoCompletionEnabled = (enabled) => enabled ? completionExtensions(strudelAutocomplete) : [];
`;
      }
      return { code, map: null };
    },
  };
}
