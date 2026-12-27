import React, { useEffect, useMemo, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowUturnLeftIcon,
  ArrowUturnRightIcon,
  ArrowDownTrayIcon,
  BookOpenIcon,
  CircleStackIcon,
  Cog6ToothIcon,
  CommandLineIcon,
  CodeBracketIcon,
  FolderIcon,
  ChevronRightIcon,
  DocumentDuplicateIcon,
  CheckIcon,
  ExclamationCircleIcon,
  XCircleIcon,
  ChatBubbleBottomCenterTextIcon,
  ArrowPathIcon,
  DocumentPlusIcon,
} from '@heroicons/react/24/outline';
import { PlayIcon, StopIcon } from '@heroicons/react/20/solid';
import { Sidebar, Tabs, Icon, Output, Modal } from './panels.jsx';
import { useStudio } from './useStudio.mjs';
import { download, isExample } from './workspace.mjs';
import './studio.css';
import './samples.css';

function Header({ studio: s }) {
  const label = s.pending ? '执行中' : s.started ? '更新' : '运行';
  const waiting = s.started && !s.pending && s.dirty && !s.previewing;
  return (
    <header className="toolbar">
      <div className="brand">
        <CommandLineIcon />
        <strong>CodingMusic</strong>
      </div>
      <div className="left-tools">
        <Icon
          label="资源管理器"
          icon={DocumentDuplicateIcon}
          shortcut="Ctrl+B"
          aria-pressed={!s.focus && s.side === 'files'}
          onClick={() => s.show('files')}
        />
        <i />
        <Icon label="撤销" icon={ArrowUturnLeftIcon} shortcut="Ctrl+Z" disabled={!s.cursor.undo} onClick={s.undo} />
        <Icon
          label="重做"
          icon={ArrowUturnRightIcon}
          shortcut="Ctrl+Shift+Z"
          disabled={!s.cursor.redo}
          onClick={s.redo}
        />
        <Icon
          label="切换行注释"
          disabled={!s.file.id}
          icon={ChatBubbleBottomCenterTextIcon}
          shortcut="Ctrl+/"
          onClick={s.comment}
        />
      </div>
      <div className="transport">
        <button
          disabled={!s.ready || s.pending || !s.file.id}
          className={'run primary' + (waiting ? ' waiting' : '')}
          title={(waiting ? '有改动尚未播放，点击更新' : label) + '  Ctrl+Enter'}
          aria-label={label}
          onClick={s.run}
        >
          {s.started ? <ArrowPathIcon /> : <PlayIcon />}
          {label}
        </button>
        <button
          className="stop"
          disabled={!s.started && !s.pending && !s.samples.preview?.active}
          title="停止  Ctrl+."
          onClick={s.stop}
          aria-label="停止"
        >
          <StopIcon />
          <span>停止</span>
        </button>
      </div>
      <div className="right-tools">
        <Icon
          label="下载代码"
          disabled={!s.file.id}
          icon={ArrowDownTrayIcon}
          shortcut="Ctrl+S"
          onClick={() => download(s.file)}
        />
        <i />
        <button
          className="reference-btn"
          aria-label="采样管理"
          title="采样管理"
          aria-pressed={s.side === 'samples' && !s.focus}
          onClick={() => s.show('samples')}
        >
          <CircleStackIcon />
          <span>采样管理</span>
        </button>
        <button
          className="reference-btn"
          aria-label="函数参考"
          title="函数参考"
          aria-pressed={s.side === 'refs' && !s.focus}
          onClick={() => s.show('refs')}
        >
          <BookOpenIcon />
          <span>函数参考</span>
        </button>
        <Icon label="设置" icon={Cog6ToothIcon} onClick={() => s.setModal({ type: 'settings' })} />
      </div>
    </header>
  );
}

function Minimap({ code, root, jump }) {
  const ref = useRef(null);
  const lines = useMemo(() => code.split('\n'), [code]);
  useEffect(() => {
    const canvas = ref.current;
    const scroller = root.current?.querySelector('.cm-scroller');
    if (!scroller) return;
    const ctx = canvas.getContext('2d');
    function paint() {
      const scale = window.devicePixelRatio;
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      if (!w || !h) return;
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      ctx.scale(scale, scale);
      const row = Math.min(4, h / lines.length);
      const height = row * lines.length;
      const ratio = scroller.clientHeight / scroller.scrollHeight;
      if (ratio < 1) {
        ctx.fillStyle = 'rgba(148,170,181,.12)';
        ctx.fillRect(0, (height * scroller.scrollTop) / scroller.scrollHeight, w, height * ratio);
      }
      ctx.font = '3px "JetBrains Mono", monospace';
      lines.forEach((text, i) => {
        ctx.fillStyle = text.trimStart().startsWith('//') ? '#798388' : '#9fcda5';
        ctx.fillText(text.slice(0, 64), 3, (i + 1) * row);
      });
    }
    const observer = new ResizeObserver(paint);
    observer.observe(canvas);
    observer.observe(scroller);
    scroller.addEventListener('scroll', paint);
    document.fonts.ready.then(paint);
    return () => {
      observer.disconnect();
      scroller.removeEventListener('scroll', paint);
    };
  }, [lines]);
  return (
    <canvas
      ref={ref}
      className="minimap"
      title="代码缩略图"
      aria-hidden="true"
      style={{ height: lines.length * 4 }}
      onPointerDown={(event) => {
        jump(
          Math.min(lines.length, Math.floor((event.nativeEvent.offsetY / ref.current.clientHeight) * lines.length) + 1),
        );
      }}
    />
  );
}

function Status({ studio: s }) {
  const state = s.failed
    ? '加载失败'
    : !s.ready
      ? '正在加载'
      : s.pending
        ? '执行中'
        : s.started
          ? s.dirty
            ? '等待更新'
            : '运行中'
          : '就绪';
  return (
    <footer className="status">
      <span className={'state ' + (s.failed ? 'bad' : s.started ? 'playing' : '')}>
        <span />
        {state}
      </span>
      <button
        className={s.issue ? 'bad' : ''}
        onClick={() => {
          if (s.focus) s.toggleFocus();
          s.setPanel('log');
        }}
        title={s.issue || '控制台'}
      >
        <XCircleIcon />
        {s.issue ? '1' : '0'}
      </button>
      <span className="space" />
      {s.file.id && (
        <>
          <span>
            行 {s.cursor.line}，列 {s.cursor.column}
          </span>
          <span className="encoding">UTF-8</span>
        </>
      )}
      <span className="lang">
        <CodeBracketIcon />
        Strudel
      </span>
      <button
        className="panel-toggle"
        aria-label="控制台面板"
        title="控制台面板"
        onClick={() => {
          if (s.focus) s.toggleFocus();
          s.setPanel(s.panel && !s.focus ? null : 'log');
        }}
      >
        <CommandLineIcon />
      </button>
    </footer>
  );
}
function Studio() {
  const s = useStudio();
  const outline = useMemo(
    () =>
      s.file.code.split('\n').flatMap((text, index) => {
        const name = text.match(/^\s*\/\/\s*(.+)/)?.[1];
        return name ? [{ line: index + 1, name }] : [];
      }),
    [s.file.code],
  );
  const section = outline.findLast((entry) => entry.line <= s.cursor.line);
  return (
    <div className={'studio ' + (s.focus ? 'focused' : '')}>
      <Header studio={s} />
      <div className="workspace">
        {s.side && !s.focus && (
          <>
            <button className="backdrop" aria-label="关闭侧栏" onClick={s.closeSide} />
            <Sidebar
              side={s.side}
              data={s.data}
              select={s.select}
              modal={s.setModal}
              create={s.create}
              importFile={s.importFile}
              samples={s.samples}
              insertSample={s.insertSample}
              ready={s.ready}
              outline={outline}
              jump={s.jump}
              close={s.closeSide}
            />
          </>
        )}
        <main>
          <Tabs
            data={s.data}
            select={s.select}
            close={s.closeTab}
            create={s.create}
            search={s.search}
            help={() => s.setModal({ type: 'help' })}
            focus={s.focus}
            toggleFocus={s.toggleFocus}
          />
          {s.file.id && (
            <div className="crumbs">
              <button onClick={() => s.show('files')}>
                <FolderIcon />
                {isExample(s.file.id) ? '示例' : '我的作品'}
              </button>
              <ChevronRightIcon />
              <span className="ellipsis">{s.file.name}</span>
              {section && (
                <span className="section">
                  <ChevronRightIcon />
                  <span className="ellipsis">{section.name}</span>
                </span>
              )}
              <span className="space" />
              <span className={'save-state ' + (s.saved === false ? 'bad' : '')}>
                {s.saved === false ? (
                  <>
                    <ExclamationCircleIcon />
                    保存失败，请下载代码
                  </>
                ) : isExample(s.file.id) ? (
                  '内置示例'
                ) : s.saved ? (
                  <>
                    <CheckIcon />
                    已保存到本地
                  </>
                ) : (
                  '正在保存…'
                )}
              </span>
            </div>
          )}
          <div className="code-pane">
            <div className="code" hidden={!s.file.id} ref={s.root} />
            {s.file.id ? (
              <Minimap root={s.root} code={s.file.code} jump={s.jump} />
            ) : (
              <div className="empty-editor">
                <CommandLineIcon />
                <button onClick={s.create}>
                  <DocumentPlusIcon />
                  新建文件
                </button>
                <button onClick={() => s.select('beats')}>
                  <CodeBracketIcon />
                  打开节奏入门
                </button>
                {s.data.files.length > 0 && (
                  <button onClick={() => s.select(s.data.files[0].id)}>
                    <FolderIcon />
                    <span className="ellipsis">{s.data.files[0].name}</span>
                  </button>
                )}
              </div>
            )}
            {s.failed && (
              <button className="reload primary" onClick={() => location.reload()}>
                重新加载
              </button>
            )}
          </div>
          <Output studio={s} />
        </main>
      </div>
      <Status studio={s} />
      {s.modal && (
        <Modal
          key={s.modal.type}
          value={s.modal}
          close={() => s.setModal(null)}
          data={s.data}
          setPrefs={s.setPrefs}
          submit={s.submit}
          setModal={s.setModal}
          insertVoice={s.file.id && s.ready ? s.insertSample : null}
        />
      )}
    </div>
  );
}
createRoot(document.querySelector('#app')).render(<Studio />);
