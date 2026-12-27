import React, { useState, useRef, useEffect } from 'react';
import {
  DocumentPlusIcon,
  ArrowUpTrayIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CodeBracketIcon,
  FolderIcon,
  FolderOpenIcon,
  XMarkIcon,
  PencilSquareIcon,
  TrashIcon,
  MagnifyingGlassIcon,
  CommandLineIcon,
  WindowIcon,
  AdjustmentsHorizontalIcon,
  ChevronUpIcon,
  MinusIcon,
  PlusIcon,
  DocumentDuplicateIcon,
  ArrowDownTrayIcon,
  ArrowsPointingOutIcon,
  ArrowsPointingInIcon,
  QuestionMarkCircleIcon,
} from '@heroicons/react/24/outline';
import { Dialog, DialogPanel, DialogTitle, Switch } from '@headlessui/react';
import jsdoc from '../../doc.json';
import { publicReference, summaries } from '../zh-CN/reference.mjs';
import { examples, allFiles, isExample, download } from './workspace.mjs';
import { SamplePanel } from './SamplePanel.jsx';
import { VoiceMixer } from './voices.jsx';
import { searchReference } from './functionSearch.mjs';
import { AudioMonitor, useCanvasSize } from './AudioMonitor.jsx';
import { QuickHelp } from './QuickHelp.jsx';
import { Drawer, getPunchcardPainter } from '@strudel/draw';

export function Icon({ icon: Glyph, label, shortcut, className = '', ...rest }) {
  return (
    <button
      type="button"
      className={'icon ' + className}
      title={label + (shortcut ? '  ' + shortcut : '')}
      aria-label={label}
      {...rest}
    >
      <Glyph aria-hidden="true" />
    </button>
  );
}

function Folder({ name, children }) {
  const [open, setOpen] = useState(true);
  const Chevron = open ? ChevronDownIcon : ChevronRightIcon;
  const Glyph = open ? FolderOpenIcon : FolderIcon;
  return (
    <section className="folder">
      <button className="folder-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Chevron />
        <Glyph />
        {name}
      </button>
      {open && <div className="branch">{children}</div>}
    </section>
  );
}
function Explorer({ data, select, modal, create, importFile, outline, jump }) {
  const [outlineOpen, setOutlineOpen] = useState(true);
  const input = useRef(null);
  const item = (file) => (
    <div key={file.id} className={'tree-item ' + (data.selected === file.id ? 'active' : '')}>
      <button
        title={file.name}
        className="filename"
        onClick={() => select(file.id)}
        aria-current={data.selected === file.id ? 'page' : undefined}
      >
        <CodeBracketIcon className={isExample(file.id) ? 'example' : 'source'} />
        <span>{file.name}</span>
      </button>
      {!isExample(file.id) && (
        <Icon
          label={'管理 ' + file.name}
          className="file-menu"
          icon={PencilSquareIcon}
          onClick={() => modal({ type: 'rename', file })}
        />
      )}
    </div>
  );
  return (
    <>
      <header className="panel-head">
        <h2>资源管理器</h2>
        <Icon label="新建文件" icon={DocumentPlusIcon} onClick={create} />
        <Icon label="打开本地文件" icon={ArrowUpTrayIcon} onClick={() => input.current.click()} />
        <input
          ref={input}
          type="file"
          hidden
          accept=".strudel,.txt,.js,.mjs"
          onChange={(e) => {
            const [file] = e.target.files;
            if (file) importFile(file);
            e.target.value = '';
          }}
        />
      </header>
      <div className="tree">
        <Folder name="我的作品">{data.files.map(item)}</Folder>
        <Folder name="示例">{examples.map(item)}</Folder>
      </div>
      <div className="outline">
        <button className="outline-head" aria-expanded={outlineOpen} onClick={() => setOutlineOpen(!outlineOpen)}>
          {outlineOpen ? <ChevronDownIcon /> : <ChevronRightIcon />} 大纲
        </button>
        {outlineOpen && (
          <div className="symbols">
            {outline.map(({ name, line }, index) => (
              <button onClick={() => jump(line)} key={index} title={name}>
                <span className="symbol">#</span>
                <span className="ellipsis">{name}</span>
                <small>{line}</small>
              </button>
            ))}
            {!outline.length && <span className="quiet">无分段注释</span>}
          </div>
        )}
      </div>
    </>
  );
}

const refs = Array.from(publicReference(jsdoc.docs), ({ doc, aliases }) => {
  const { name } = doc;
  const [description, ...info] = summaries[name] ?? [doc.description];
  return {
    name,
    description,
    info,
    aliases,
    sample: doc.examples?.[0],
    params: doc.params || [],
  };
}).sort((a, b) => a.name.localeCompare(b.name));
function Reference() {
  const [query, setQuery] = useState('');
  const key = query.trim().toLowerCase();
  const matches = searchReference(refs, key);
  return (
    <>
      <header className="panel-head">
        <h2>函数参考</h2>
        <small>{matches.length}</small>
      </header>
      <div className="ref-search">
        <MagnifyingGlassIcon />
        <input
          type="search"
          placeholder="函数名、别名或中文"
          aria-label="搜索函数"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <div className="refs" key={key}>
        {matches.map((item) => (
          <details
            key={item.name}
            open={
              matches.length === 1 || (!!key && [item.name, ...item.aliases].some((name) => name.toLowerCase() === key))
            }
          >
            <summary>
              <span className="ref-label">
                <ChevronRightIcon />
                <code>{item.name}</code>
                <small>{item.aliases.join(', ')}</small>
              </span>
              {key && <span className="ref-preview">{item.description}</span>}
            </summary>
            <div className="reference">
              <p>{item.description}</p>
              {item.info.map((text, i) => (
                <p key={i}>
                  <code>{item.params[i]?.name}</code> {text}
                </p>
              ))}
              {item.sample && <pre>{item.sample}</pre>}
            </div>
          </details>
        ))}
        {!matches.length && <p className="quiet">没有匹配的函数</p>}
      </div>
    </>
  );
}
export function Sidebar(props) {
  return (
    <aside className={'sidebar ' + (props.side === 'files' ? '' : 'wide ') + 'side-' + props.side} aria-label="侧栏">
      <Icon className="close-side" label="收起侧栏" icon={XMarkIcon} onClick={props.close} />
      {props.side === 'refs' ? (
        <Reference />
      ) : props.side === 'samples' ? (
        <SamplePanel {...props} />
      ) : (
        <Explorer {...props} />
      )}
    </aside>
  );
}

export function Tabs({ data, select, close, create, search, help, focus, toggleFocus }) {
  const active = useRef(null);
  useEffect(() => {
    const tab = active.current;
    if (!tab) return;
    const reveal = () => tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const observer = new ResizeObserver(reveal);
    observer.observe(tab.parentElement);
    observer.observe(tab);
    return () => observer.disconnect();
  }, [data.selected, data.tabs]);
  return (
    <nav className="tabs" aria-label="已打开的文件">
      <div className="tabscroll">
        {data.tabs.map((id) => {
          const file = allFiles(data.files).find((item) => item.id === id);
          const current = id === data.selected;
          return (
            <div key={id} className={'tab ' + (current ? 'active' : '')} ref={current ? active : null}>
              <button
                className="filename"
                title={file.name}
                aria-current={current ? 'page' : undefined}
                onClick={() => select(id)}
              >
                <CodeBracketIcon className={isExample(id) ? 'example' : 'source'} />
                <span>{file.name}</span>
              </button>
              <Icon icon={XMarkIcon} label={'关闭 ' + file.name} onClick={() => close(id)} />
            </div>
          );
        })}
        <Icon label="新建标签页" icon={PlusIcon} onClick={create} />
      </div>
      <div className="tab-tools">
        <Icon label="快捷帮助" shortcut="F1" icon={QuestionMarkCircleIcon} onClick={help} />
        <Icon
          label="查找代码"
          disabled={!data.selected}
          shortcut="Ctrl+F"
          icon={MagnifyingGlassIcon}
          onClick={search}
        />
        <Icon
          label={focus ? '退出专注模式' : '专注模式'}
          shortcut="F8"
          icon={focus ? ArrowsPointingInIcon : ArrowsPointingOutIcon}
          onClick={toggleFocus}
        />
      </div>
    </nav>
  );
}

function LiveRoll({ scheduler, pattern }) {
  const canvas = useCanvasSize();
  const empty = useRef(null);
  useEffect(() => {
    const ctx = canvas.current.getContext('2d');
    const message = empty.current;
    const span = [-1, 2];
    const paint = getPunchcardPainter({
      active: '#59dfbd',
      inactive: '#6089bf',
      playheadColor: '#d3f6eb',
      fillActive: true,
    });
    const drawer = new Drawer((haps, time) => {
      const notes = haps.filter((hap) => hap.whole);
      if (message.hidden !== notes.length > 0) message.hidden = notes.length > 0;
      paint(ctx, time, notes, span);
    }, span);
    drawer.start(scheduler);
    return () => drawer.stop();
  }, [scheduler, pattern]);
  return (
    <>
      <canvas ref={canvas} className="live-roll" aria-label="实时钢琴卷帘图" />
      <div className="drawing-help" ref={empty} hidden>
        当前没有可显示的音符
      </div>
    </>
  );
}

export function Output({ studio }) {
  const { panel, setPanel, logs, clear, visual, expanded, toggleHeight, jumpToError } = studio;
  const [mode, setMode] = useState('auto');
  const playing = studio.started && studio.pattern;
  const visible = panel === 'draw' && !studio.focus && playing;
  const selected = mode === 'auto' || (mode === 'code' && !visual) ? (visual ? 'code' : 'roll') : mode;
  useEffect(() => {
    if (!studio.started || visual) setMode('auto');
  }, [studio.started, visual]);
  const list = useRef(null),
    canvas = useCanvasSize();
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [logs, panel]);
  return (
    <section className={'output ' + (!panel ? 'collapsed ' : '') + (expanded ? 'large' : '')} aria-label="运行输出">
      <header>
        <button aria-pressed={panel === 'log'} onClick={() => setPanel('log')}>
          <CommandLineIcon />
          控制台
        </button>
        <button aria-pressed={panel === 'draw'} onClick={() => setPanel('draw')}>
          <WindowIcon />
          可视化
        </button>
        <button aria-pressed={panel === 'voices'} onClick={() => setPanel('voices')}>
          <AdjustmentsHorizontalIcon />
          声部
        </button>
        <span className="space" />
        {panel === 'draw' && !visual && !studio.started && (
          <button
            className="start-roll"
            onClick={studio.run}
            disabled={!studio.ready || studio.pending || !studio.file.id}
          >
            运行并预览
          </button>
        )}
        {visible && (
          <select
            className="visual-mode"
            aria-label="可视化视图"
            value={selected}
            onChange={(event) => setMode(event.target.value)}
          >
            {visual && <option value="code">代码绘图</option>}
            <option value="roll">卷帘图</option>
            <option value="wave">波形</option>
            <option value="spectrum">频谱</option>
          </select>
        )}
        {panel === 'voices' && (
          <small className="voice-hint">
            {studio.started && studio.dirty && !studio.previewing
              ? '有待运行的改动，点「更新」后生效'
              : '调整会写入代码，可撤销'}
          </small>
        )}
        {panel === 'log' && <Icon icon={TrashIcon} label="清空控制台" onClick={clear} />}
        {panel && (
          <Icon
            icon={expanded ? ChevronDownIcon : ChevronUpIcon}
            label={expanded ? '还原面板' : '放大面板'}
            onClick={toggleHeight}
          />
        )}
        <Icon
          icon={panel ? XMarkIcon : ChevronUpIcon}
          label={panel ? '收起面板' : '展开面板'}
          onClick={() => setPanel(panel ? null : 'log')}
        />
      </header>
      {panel === 'voices' && <VoiceMixer view={studio.view} jump={studio.jump} />}
      <div hidden={panel !== 'log'} className="logs" role="log" aria-live="polite" ref={list}>
        {logs.map(({ time, tag, message, id, location }) => (
          <div key={id} className={'entry ' + tag}>
            <time>{time}</time>
            <b>{tag}</b>
            <span title={location?.raw}>
              {location?.line && (
                <button className="error-link" onClick={() => jumpToError(location)}>
                  第 {location.line} 行{location.column != null ? '，第 ' + (location.column + 1) + ' 列' : ''}
                </button>
              )}
              {message}
            </span>
          </div>
        ))}
      </div>
      <div className="drawing" hidden={panel !== 'draw'}>
        <canvas ref={canvas} id="test-canvas" style={{ visibility: selected === 'code' ? 'visible' : 'hidden' }} />
        {visible && selected === 'roll' && <LiveRoll scheduler={studio.scheduler} pattern={studio.pattern} />}
        {visible && ['wave', 'spectrum'].includes(selected) && <AudioMonitor mode={selected} />}
        {!playing && (
          <div className="drawing-help">
            <p>
              {studio.file.id
                ? '点击「运行并预览」查看钢琴卷帘图，播放时可切换到波形或频谱。'
                : '请先打开作品，再运行并预览钢琴卷帘图。'}
            </p>
            <p>
              声部末尾加 <code>.pianoroll()</code> 可单独显示，加 <code>._pianoroll()</code> 可在代码下方查看。
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

function Toggle({ label, checked, change }) {
  return (
    <div className="setting">
      <span>{label}</span>
      <Switch aria-label={label} className="switch" checked={checked} onChange={change}>
        <span />
      </Switch>
    </div>
  );
}
export function Modal({ value, close, data, setPrefs, submit, setModal, insertVoice }) {
  const { type, file } = value;
  const [name, setName] = useState(file?.name.replace(/\.strudel$/i, '') || '');
  const title = {
    help: '快捷帮助',
    settings: '编辑器设置',
    create: '新建文件',
    rename: '管理文件',
    remove: '删除文件',
    removeSample: '删除采样组',
  }[type];
  const scale = (delta) => setPrefs({ fontSize: Math.min(28, Math.max(12, data.fontSize + delta)) });
  return (
    <Dialog open onClose={close} className="dialog">
      <div className="shade" aria-hidden="true" />
      <div className="modal-container">
        <DialogPanel className={type === 'help' ? 'modal quick-help' : 'modal'}>
          <div className="modal-head">
            <DialogTitle>{title}</DialogTitle>
            <Icon icon={XMarkIcon} label="关闭" onClick={close} />
          </div>
          {type === 'help' ? (
            <QuickHelp insertVoice={insertVoice} close={close} />
          ) : type === 'settings' ? (
            <>
              <div className="setting">
                <span>代码字号</span>
                <div className="stepper">
                  <Icon label="减小字号" icon={MinusIcon} disabled={data.fontSize <= 12} onClick={() => scale(-1)} />
                  <output>{data.fontSize} px</output>
                  <Icon label="增大字号" icon={PlusIcon} disabled={data.fontSize >= 28} onClick={() => scale(1)} />
                </div>
              </div>
              <Toggle label="自动换行" checked={data.wrap} change={(wrap) => setPrefs({ wrap })} />
              <Toggle label="代码补全" checked={data.complete} change={(complete) => setPrefs({ complete })} />
              <Toggle label="播放时高亮代码" checked={data.mini} change={(mini) => setPrefs({ mini })} />
              <div className="setting volume">
                <label htmlFor="volume">输出音量</label>
                <input
                  id="volume"
                  type="range"
                  min="0"
                  max="100"
                  value={data.level}
                  onChange={(e) => setPrefs({ level: +e.target.value })}
                />
                <output>{data.level}%</output>
              </div>
            </>
          ) : type === 'remove' || type === 'removeSample' ? (
            <>
              {type === 'removeSample' ? (
                <>
                  <p>
                    确定从此浏览器删除「{file.name}」中的 {file.variants.length} 个采样吗？磁盘上的原文件会保留。
                  </p>
                  {value.related.length > 0 && (
                    <p className="sample-warning">
                      以下作品可能用到了这组采样，删除后可能无法正常播放。{value.related.join('、')}
                    </p>
                  )}
                </>
              ) : (
                <p>确定删除「{file.name}」吗？删除后无法撤销。</p>
              )}
              <div className="actions">
                <button onClick={close}>取消</button>
                <button className="danger" onClick={() => submit(type, file)}>
                  确认删除
                </button>
              </div>
            </>
          ) : (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (name.trim()) submit(type, file, name);
              }}
            >
              <label className="name-edit">
                <input
                  data-autofocus
                  aria-label="文件名"
                  placeholder="文件名"
                  value={name}
                  maxLength="90"
                  onChange={(e) => setName(e.target.value)}
                  onFocus={(e) => e.target.select()}
                />
                <span>.strudel</span>
              </label>
              <div className="actions">
                {file && (
                  <>
                    <Icon icon={ArrowDownTrayIcon} label="下载文件" onClick={() => download(file)} />
                    <Icon
                      icon={DocumentDuplicateIcon}
                      label="创建副本"
                      onClick={() => submit('copy', file, file.name)}
                    />
                    <Icon icon={TrashIcon} label="删除文件" onClick={() => setModal({ type: 'remove', file })} />
                  </>
                )}
                <span className="space" />
                <button type="button" onClick={close}>
                  取消
                </button>
                <button className="primary" type="submit" disabled={!name.trim()}>
                  {file ? '重命名' : '创建'}
                </button>
              </div>
            </form>
          )}
        </DialogPanel>
      </div>
    </Dialog>
  );
}
