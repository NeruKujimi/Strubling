import React, { useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  ArrowUpTrayIcon,
  FolderPlusIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  MagnifyingGlassIcon,
  TrashIcon,
  XMarkIcon,
  PlusIcon,
  ArrowDownTrayIcon,
} from '@heroicons/react/24/outline';
import { PlayIcon, StopIcon } from '@heroicons/react/20/solid';
import { soundMap } from '@strudel/webaudio';
import { sampleBanks, snippet } from './sampleIndex.mjs';

const subscribe = (update) => soundMap.listen(update);
const snapshot = () => soundMap.get();
const pageSize = 60;

function BankList({ banks, selected, selectedIndex, samples }) {
  const [limit, setLimit] = useState(pageSize);
  const { preview, listen, stopPreview, change, filter } = samples;
  return (
    <div className="sample-list" aria-label="采样组">
      {banks.slice(0, limit).map((bank) => {
        const active = selected === bank;
        const playing = preview?.active && preview.bank === bank.source;
        const Glyph = playing ? StopIcon : PlayIcon;
        const label = (playing ? '停止试听 ' : '试听 ') + bank.name;
        const index = active ? selectedIndex : bank.defaultIndex;
        const select = () => change({ name: bank.name, index });
        const toggle = () => {
          if (playing) return stopPreview();
          select();
          listen(bank, bank.variants[index]);
        };
        return (
          <div className={'sample-row' + (active ? ' selected' : '')} key={bank.name}>
            <button className="icon sample-play" aria-label={label} title={label} onClick={toggle}>
              <Glyph />
            </button>
            <button
              className="choose-bank"
              aria-label={'选择 ' + bank.name}
              aria-pressed={active}
              title={[bank.name, bank.description, ...bank.aliases].filter(Boolean).join(' · ')}
              onClick={select}
            >
              <code className="ellipsis">{bank.name}</code>
              {bank.description && <span className="ellipsis">{bank.description}</span>}
              <span className="space" />
              <small title={bank.variants.length + ' 个采样'}>{bank.variants.length}</small>
            </button>
          </div>
        );
      })}
      {banks.length > limit && (
        <button className="more-samples" onClick={() => setLimit(limit + pageSize)}>
          显示更多
        </button>
      )}
      {!banks.length && (
        <p className="quiet">{filter.category === '我的' && !filter.query ? '还没有导入采样' : '没有匹配的采样'}</p>
      )}
    </div>
  );
}

export function SamplePanel({ samples, data, ready, modal, insertSample }) {
  const { filter, change, progress, notice, dismiss, add } = samples;
  const { category, query, name } = filter;
  const files = useRef(null),
    folder = useRef(null);
  const sounds = useSyncExternalStore(subscribe, snapshot);
  const all = useMemo(() => sampleBanks(sounds), [sounds]);
  const banks = useMemo(() => {
    const term = query.trim().toLowerCase();
    const matches = all.filter((b) => (category === '全部' || b.category === category) && b.search.includes(term));
    const exact = matches.findIndex((b) => b.name === term || b.aliases.includes(term));
    if (exact > 0) matches.unshift(...matches.splice(exact, 1));
    return matches;
  }, [all, category, query]);
  const bank = banks.find((item) => item.name === name) ?? banks[0];
  const index = bank?.name === name && bank.variants[filter.index] ? filter.index : bank?.defaultIndex;
  function importFiles(event) {
    const files = Array.from(event.target.files);
    event.target.value = '';
    add(files);
  }
  const reset = (patch) => change({ name: '', ...patch });
  return (
    <>
      <header className="panel-head">
        <h2>采样管理</h2>
        <button
          className="sample-import"
          disabled={!ready || !!progress}
          aria-label="导入采样"
          title="导入音频文件"
          onClick={() => files.current.click()}
        >
          <ArrowUpTrayIcon />
          导入
        </button>
        <button
          className="icon"
          disabled={!ready || !!progress}
          title="导入采样文件夹"
          aria-label="导入采样文件夹"
          onClick={() => folder.current.click()}
        >
          <FolderPlusIcon />
        </button>
        <input
          hidden
          type="file"
          ref={files}
          multiple
          accept="audio/*,.wav,.mp3,.ogg,.flac,.m4a,.aac,.aiff,.opus"
          onChange={importFiles}
        />
        <input hidden type="file" ref={folder} multiple webkitdirectory="" onChange={importFiles} />
      </header>
      <div className="ref-search">
        <MagnifyingGlassIcon />
        <input
          type="search"
          aria-label="搜索采样"
          placeholder="搜索采样名、别名或中文"
          value={query}
          onChange={(e) => reset({ query: e.target.value })}
        />
      </div>
      <div className="sample-tabs" aria-label="采样分类">
        {['全部', '鼓组', '音色', '我的'].map((item) => (
          <button key={item} aria-pressed={category === item} onClick={() => reset({ category: item })}>
            {item}
          </button>
        ))}
      </div>
      <div className="sample-filters">
        <small>{ready ? banks.length + ' 组采样' : '正在加载…'}</small>
        {ready && <small>{banks.reduce((total, item) => total + item.variants.length, 0)} 个变体</small>}
      </div>
      {(notice || progress) && (
        <div role="status" className="sample-notice">
          <span>{progress || notice}</span>
          {!progress && (
            <button className="icon" aria-label="关闭提示" onClick={dismiss}>
              <XMarkIcon />
            </button>
          )}
        </div>
      )}
      <BankList
        key={JSON.stringify([category, query])}
        banks={banks}
        selected={bank}
        selectedIndex={index}
        samples={samples}
      />
      {bank && <Inspector {...{ bank, index, samples, data, modal, insertSample }} />}
    </>
  );
}

function Waveform({ buffer }) {
  const path = useMemo(() => {
    const pcm = buffer.getChannelData(0);
    const segments = [];
    const step = pcm.length / 160;
    for (let col = 0; col < 160; col++) {
      let peak = 0;
      const end = Math.min(pcm.length, Math.ceil((col + 1) * step));
      for (let i = Math.floor(col * step); i < end; i++) peak = Math.max(peak, Math.abs(pcm[i]));
      const height = Math.max(0.5, Math.sqrt(peak) * 18);
      segments.push('M' + (col * 2 + 1) + ' ' + (20 - height) + 'v' + 2 * height);
    }
    return segments.join('');
  }, [buffer]);
  return (
    <svg className="sample-wave" viewBox="0 0 320 40" preserveAspectRatio="none" aria-label="采样波形" role="img">
      <path stroke="currentColor" d={path} />
    </svg>
  );
}

function Inspector({ bank, index, samples, data, modal, insertSample }) {
  const { change, preview, listen, stopPreview } = samples;
  const variant = bank.variants[index];
  const imported = bank.source.data.imported?.[index];
  const code = snippet(bank, variant);
  const current = preview?.bank === bank.source && preview.url === variant.url ? preview : null;
  const Glyph = current?.active ? StopIcon : PlayIcon;
  const playLabel = current?.active ? '停止试听' : '试听所选采样';
  const duration = current?.duration ?? imported?.duration;
  const choose = (index) => change({ name: bank.name, index });
  const remove = () => {
    stopPreview();
    const token = new RegExp('(?:^|[^\\p{L}0-9_])' + bank.name + '(?![\\p{L}0-9_])', 'iu');
    const related = data.files.filter((f) => token.test(f.code)).map((f) => f.name);
    modal({ type: 'removeSample', file: bank, related });
  };
  return (
    <section className="sample-inspector" aria-label="采样详情">
      <div className="sample-title">
        <code className="ellipsis" title={bank.name}>
          {bank.name}
        </code>
        <small>{imported ? '已导入' : '内置'}</small>
        {duration && <small>{duration.toFixed(2)} s</small>}
        <span className="space" />
        {imported && (
          <>
            <a href={variant.url} download={imported.title} aria-label="下载采样" title="下载采样">
              <ArrowDownTrayIcon />
            </a>
            <button
              className="icon"
              onClick={remove}
              title="删除采样组"
              aria-label="删除采样组"
              disabled={!!samples.progress}
            >
              <TrashIcon />
            </button>
          </>
        )}
      </div>
      {current?.buffer && <Waveform buffer={current.buffer} />}
      <div className="sample-picker">
        <button
          className="icon play-variant"
          aria-label={playLabel}
          title={playLabel}
          onClick={() => (current?.active ? stopPreview() : listen(bank, variant))}
        >
          <Glyph />
        </button>
        <button
          className="icon"
          disabled={index === 0}
          onClick={() => choose(index - 1)}
          title="上一个采样"
          aria-label="上一个采样"
        >
          <ChevronLeftIcon />
        </button>
        <select aria-label="采样变体" value={index} onChange={(e) => choose(Number(e.target.value))}>
          {bank.variants.map((v, i) => (
            <option key={i} value={i}>
              {v.note ? '音高 ' : '编号 '}
              {v.label}
              {bank.source.data.imported ? ' · ' + bank.source.data.imported[i].title : ''}
            </option>
          ))}
        </select>
        <button
          className="icon"
          disabled={index === bank.variants.length - 1}
          onClick={() => choose(index + 1)}
          title="下一个采样"
          aria-label="下一个采样"
        >
          <ChevronRightIcon />
        </button>
      </div>
      {current?.loading && <small role="status">正在加载采样…</small>}
      <div className="sample-code">
        <code>{code || '名称不支持迷你记谱'}</code>
        <button
          className="insert-voice"
          title={data.selected ? '在文件末尾添加声部' : '请先打开文件'}
          disabled={!data.selected || !code}
          onClick={() => insertSample(code)}
        >
          <PlusIcon />
          添加声部
        </button>
      </div>
    </section>
  );
}
