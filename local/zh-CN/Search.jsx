import { useEffect, useRef, useState } from 'react';
import MagnifyingGlassIcon from '@heroicons/react/24/outline/MagnifyingGlassIcon';
import XMarkIcon from '@heroicons/react/24/outline/XMarkIcon';
import { SIDEBAR } from '../../config';
import index from 'virtual:codingmusic-search';

const pages = Object.entries(SIDEBAR.en).flatMap(([group, links]) =>
  links.map(({ text, link }) => ({ title: text, text: '', group, href: '/' + link + '/' })),
);
const items = [...index, ...pages];

function match(query) {
  if (!query) return index.filter((item) => item.group === '入门教程');
  const matches = new Map();
  for (const item of items) {
    const aliases = item.aliases || [];
    const names = [item.title, ...aliases].map((name) => name.toLowerCase());
    const pos = item.text.toLowerCase().indexOf(query);
    const score = names.includes(query) ? 3 : names.some((name) => name.includes(query)) ? 2 : pos >= 0 ? 1 : 0;
    if (!score || score <= (matches.get(item.href)?.score || 0)) continue;
    const start = Math.max(0, pos - 20);
    const detail = item.text.slice(start, start + 85).trim();
    const alias = aliases.find((name) => name.toLowerCase() === query);
    matches.set(item.href, {
      ...item,
      score,
      alias,
      detail: (start ? '…' : '') + detail + (start + 85 < item.text.length ? '…' : ''),
    });
  }
  return [...matches.values()].sort((a, b) => b.score - a.score);
}

export default function Search() {
  const modal = useRef(null);
  const input = useRef(null);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const results = match(query.trim().toLowerCase());

  function open() {
    modal.current.showModal();
    input.current.focus();
    input.current.select();
  }

  useEffect(() => {
    function shortcut(event) {
      if (event.isComposing || event.defaultPrevented || modal.current.open) return;
      if (event.target.closest?.('input, textarea, select, [contenteditable]')) return;
      if (event.key !== '/' && !((event.ctrlKey || event.metaKey) && event.key === 'k')) return;
      event.preventDefault();
      open();
    }
    document.addEventListener('keydown', shortcut);
    return () => document.removeEventListener('keydown', shortcut);
  }, []);

  function navigate(event) {
    if (event.nativeEvent.isComposing || !results.length) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      document.getElementById('result-' + selected)?.click();
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const next = (selected + (event.key === 'ArrowUp' ? -1 : 1) + results.length) % results.length;
      setSelected(next);
      document.getElementById('result-' + next)?.scrollIntoView({ block: 'nearest' });
    }
  }

  return (
    <>
      <button type="button" className="zh-search-trigger" title="搜索文档" aria-label="搜索文档" onClick={open}>
        <MagnifyingGlassIcon width={21} aria-hidden="true" />
        <span>搜索文档</span>
        <kbd>/</kbd>
      </button>
      <dialog
        className="zh-search"
        lang="zh-CN"
        ref={modal}
        aria-label="搜索文档"
        onClick={(event) => {
          if (event.target === modal.current) modal.current.close();
        }}
      >
        <div>
          <div className="zh-query">
            <MagnifyingGlassIcon width={22} aria-hidden="true" />
            <input
              type="text"
              enterKeyHint="search"
              autoComplete="off"
              spellCheck={false}
              role="combobox"
              aria-label="搜索本地文档"
              placeholder="搜索教程、函数名或别名"
              ref={input}
              value={query}
              onKeyDown={navigate}
              aria-expanded="true"
              aria-controls="zh-results"
              aria-activedescendant={results.length ? 'result-' + selected : undefined}
              onChange={(event) => {
                setQuery(event.target.value);
                setSelected(0);
                document.getElementById('zh-results').scrollTop = 0;
              }}
            />
            <button type="button" onClick={() => modal.current.close()} title="关闭搜索" aria-label="关闭搜索">
              <XMarkIcon width={21} aria-hidden="true" />
            </button>
          </div>
          <div id="zh-results" role="listbox" aria-label="搜索结果">
            {results.map((item, i) => (
              <a
                key={item.href}
                id={'result-' + i}
                href={item.href}
                role="option"
                tabIndex={-1}
                aria-selected={selected === i}
                onClick={() => modal.current.close()}
              >
                <strong>{item.title}</strong>
                <small>{item.alias ? '别名 ' + item.alias : item.group}</small>
                {item.detail && <span>{item.detail}</span>}
              </a>
            ))}
          </div>
          {!results.length && <p role="status">没有找到匹配的内容。</p>}
        </div>
      </dialog>
    </>
  );
}
