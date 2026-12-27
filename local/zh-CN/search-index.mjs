import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { publicReference, translatedEntry } from './reference.mjs';
import { workshopPage } from './workshop.mjs';

const chapters = ['getting-started', 'first-sounds', 'first-notes', 'first-effects', 'pattern-effects', 'recap'];

// Only index prose. In particular, do not evaluate arbitrary JavaScript from MiniRepl props.
function sections(source, slug) {
  const text = source
    .replaceAll(/<MiniRepl\b[\s\S]*?\/>|```[\s\S]*?```/g, '')
    .replaceAll(/!?\[(.*?)\]\([^)]+\)/g, '$1')
    .replaceAll(/<[^>\n]*>|[`*|]/g, ' ');
  const items = [];
  const url = '/workshop/' + slug + '/';
  for (const line of text.split(/\r?\n/)) {
    const heading = /^(#{1,2}) (.+)$/.exec(line);
    if (heading) {
      const title = heading[2].trim();
      const anchor = title.toLowerCase().replaceAll('？', '').replaceAll(' ', '-');
      const top = heading[1] === '#';
      items.push({ title, group: top ? '入门教程' : items[0].title, href: top ? url : url + '#' + anchor, text: '' });
    } else if (items.length && /\p{Script=Han}/u.test(line)) {
      items.at(-1).text +=
        ' ' +
        line
          .trim()
          .replace(/^[-+] /, '')
          .replaceAll(/\s+/g, ' ');
    }
  }
  return items;
}

export function searchIndex(watch = () => {}) {
  const pathOf = (path) => {
    const id = fileURLToPath(new URL(path, import.meta.url));
    watch(id);
    return id;
  };
  const items = chapters.flatMap((slug) => {
    const file = 'pages/workshop/' + slug + '.mdx';
    const source =
      slug === 'getting-started'
        ? readFileSync(pathOf('./getting-started.mdx'), 'utf8')
        : workshopPage(file, pathOf('../../website/src/' + file), watch);
    return sections(source, slug);
  });

  const { docs } = JSON.parse(readFileSync(pathOf('../../doc.json'), 'utf8'));
  for (const { doc, aliases } of publicReference(docs, { editor: false })) {
    const { name, longname } = doc;
    const entry = translatedEntry(doc);
    const plain = entry.description
      .replaceAll(/<[^>]*>/g, '')
      .replaceAll(/\s+/g, ' ')
      .trim();
    items.push({
      title: name,
      group: '函数参考',
      href: '/reference/#' + encodeURIComponent(longname),
      aliases,
      text: plain,
    });
  }
  return items;
}
