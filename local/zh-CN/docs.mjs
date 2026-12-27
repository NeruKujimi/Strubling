const categories = {
  visualization: '可视化',
  codemirror: '编辑器',
  external_io: '外部输入输出',
  untagged: '其他',
  superdough: 'SuperDough',
  samples: '采样',
  core: '核心',
  wavetable: '波表',
  envelope: '包络',
  lfo: '低频振荡器',
  tonal: '调性',
  amplitude: '振幅',
  fm: '调频',
  pitch: '音高',
  filter: '滤波',
  orbit: '效果总线',
  generators: '生成器',
  distortion: '失真',
  midi: 'MIDI',
  combiners: '组合',
  temporal: '时间',
  internals: '内部接口',
  csound: 'Csound',
  dough: 'Dough',
  draw: '绘图',
  mini: '迷你记谱法',
  motion: '运动感应',
  osc: 'OSC',
  pattern: '模式',
  math: '数学',
  functional: '函数式操作',
  stepwise: '步进',
  webaudio: 'Web Audio',
  xen: '微分音',
};

export const referencePanel = {
  'export const Reference =': 'const tagNames = ' + JSON.stringify(categories) + ';\nexport const Reference =',
  'placeholder="Search..."': 'placeholder="函数名或中文"',
  'const lowerCaseSearch = search.toLowerCase();': 'const lowerCaseSearch = search.trim().toLowerCase();',
  '(entry.allNames || entry.name).toLowerCase().includes(lowerCaseSearch) ||': `(entry.allNames || entry.name).toLowerCase().includes(lowerCaseSearch) ||
    (entry.originalDescription && /[一-鿿]/.test(lowerCaseSearch) && entry.description.includes(lowerCaseSearch)) ||`,
  '<h2>Reference</h2>': '<h2>函数参考</h2>',
  '<p className="font-sans text-md">': '{!search && !selectedFunction && <><p className="font-sans text-md">',
  '{detailVisibleFunctions.map((entry, i) => (':
    '</>}\n          {search && !searchVisibleFunctions.length && <p>没有找到匹配的函数。</p>}\n          {detailVisibleFunctions.map((entry, i) => (',
  '}, [selectedFunction]);': `}, [selectedFunction]);
  useEffect(() => {
    document.getElementById('reference-container')?.scrollTo(0, 0);
  }, [search, referenceTag]);`,
  "This is the long list of functions you can use. Remember that you don't need to remember all of those and\n            that you can already make music with a small set of functions!":
    '这里列出了可用的函数。掌握几个常用函数，就能开始创作，无需全部记住。',
  '{referenceTag}\n': '{tagNames[referenceTag] ?? referenceTag}\n',
  '{t}&nbsp;({count})': '{tagNames[t] ?? t}&nbsp;({count})',
  "entry.tags.filter((t) => !ignoredTags.includes(t)).join(', ')":
    "entry.tags.filter((t) => !ignoredTags.includes(t)).map((t) => tagNames[t] ?? t).join('、')",
  'select-none text-white border': 'select-none whitespace-nowrap text-foreground border',
  'Search or select a tag to get started.': '搜索函数或选择一个分类。',
  'key={i} className="font-sans"': 'key={entry.longname} className="font-sans"',
  'h-full text-foreground flex flex-col w-1/3': 'h-full text-foreground flex flex-col min-w-0 w-1/3',
  'w-2/3 break-normal': 'w-2/3 min-w-0 break-words',
};

export const docsUI = {
  'docs/JsDoc.jsx': {
    'import { MiniRepl }': "import { Fragment } from 'react';\nimport { MiniRepl }",
    'return <>{paramtoHtml(param, item.paramsHtml[i], subParameters)}</>;':
      'return <Fragment key={i}>{paramtoHtml(param, item.paramsHtml[i], subParameters)}</Fragment>;',
    '[paramtoHtml(p, item.paramsHtml[i])]': '[<Fragment key={i}>{paramtoHtml(p, item.paramsHtml[i])}</Fragment>]',
    '<div dangerouslySetInnerHTML={{ __html: item.examplesHtml[k] }}':
      '<div key={key} dangerouslySetInnerHTML={{ __html: item.examplesHtml[k] }}',
    'Could not load docs': '无法载入说明',
    'Synonyms: ': '别名 ',
    '>Syntax<': '>语法<',
    '>Arguments<': '>参数<',
    '>Returns<': '>返回值<',
    '>Examples<': '>示例<',
    '>(optional)<': '>（可选）<',
    '<div dangerouslySetInnerHTML={{ __html: description }} />': `<div dangerouslySetInnerHTML={{ __html: description }} />
          {item.originalDescription && (
            <details>
              <summary className="cursor-pointer">查看英文原文</summary>
              <div lang="en" dangerouslySetInnerHTML={{ __html: parseAndReplaceLink(item.originalDescription) }} />
            </details>
          )}`,
  },
  'docs/MiniRepl.jsx': {
    "aria-label={started ? 'stop' : 'play'}":
      "aria-label={started ? '停止' : '播放'} title={started ? '停止' : '播放'}",
    'aria-label="update"': 'aria-label="更新" title="更新"',
    'aria-label="previous example"': 'aria-label="上一个示例" title="上一个示例"',
    'aria-label="next example"': 'aria-label="下一个示例" title="下一个示例"',
  },
  'components/Claviature.jsx': {
    '<svg {...svg.attributes}>':
      '<svg {...svg.attributes} viewBox={`0 0 ${svg.attributes.width} ${svg.attributes.height}`} className="workshop-keyboard">',
  },
  'pages/index.astro': {
    'import HeadCommon from': "import '../../../local/zh-CN/panel.css';\nimport HeadCommon from",
    'lang="en"': 'lang="zh-CN"',
    '<title>Strudel REPL</title>': '<title>Strudel 现场编程编辑器</title>',
  },
  'pages/reference.astro': {
    "title: 'Reference'": "title: '函数参考', lang: 'zh-CN'",
    '<h1>Reference</h1>': '<h1>函数参考</h1>',
    "This is the long list of functions you can use. Remember that you don't need to remember all of those and that you\n    can already make music with a small set of functions!":
      '这里列出了可用的函数。掌握几个常用函数，就能开始创作，无需全部记住。',
  },
  'components/Header/Header.astro': {
    'title="Top Navigation"': 'title="顶部导航"',
    '>DOCS</span>': '>文档</span>',
    '>go to REPL</span>': '>返回编辑器</span>',
  },
  'layouts/MainLayout.astro': {
    'import HeadCommon from': "import '../../../local/zh-CN/docs.css';\nimport HeadCommon from",
    'title="Site Navigation"': 'title="站点导航"',
    'title="Table of Contents"': 'title="本页目录"',
  },
  'docs/MobileNav.jsx': {
    '>Open main menu</span>': '>{open ? "关闭主菜单" : "打开主菜单"}</span>',
    'href=".."': 'href="/"',
    '>go to REPL</span>': '>返回编辑器</span>',
  },
  'components/RightSidebar/MoreMenu.astro': {
    '>Edit this page</span>': '>查看上游原文</span>',
    '>Join our community</span>': '>加入社区</span>',
    '>@strudel on Mastodon</span>': '>在 Mastodon 关注 @strudel</span>',
  },
};

const headings = {
  Presentation: '项目介绍',
  Workshop: '入门教程',
  'Making Sound': '声音与音效',
  More: '更多主题',
  'Pattern Functions': '模式函数',
  Understand: '深入理解',
  Development: '开发文档',
};
const links = {
  'What is Strudel?': '认识 Strudel',
  Showcase: '作品展示',
  Blog: '博客',
  'First Sounds': '从鼓声开始',
  'First Notes': '第一个音符',
  'First Effects': '初识音效',
  'Pattern Effects': '变换音乐片段',
  Recap: '课程回顾',
  'Workshop in German': '德语教程',
  Samples: '采样',
  Synths: '合成器',
  'Audio Effects': '音频效果',
  FAQ: '常见问题',
  Recipes: '实用示例',
  'Mini-Notation': '迷你记谱法',
  'Mini-Notation (ORIG)': '迷你记谱法（原版）',
  'Visual Feedback': '可视化反馈',
  Offline: '离线使用',
  Patterns: '模式',
  'Mondo Notation': 'Mondo 记谱法',
  'Music metadata': '音乐元数据',
  'Input Devices': '输入设备',
  'Device Motion': '设备运动感应',
  Introduction: '简介',
  'Creating Patterns': '创建模式',
  'Time Modifiers': '时间变换',
  'Control Parameters': '控制参数',
  Signals: '信号',
  'Random Modifiers': '随机变换',
  'Conditional Modifiers': '条件变换',
  Accumulation: '累积',
  LFOs: '低频振荡器',
  'Tonal Functions': '调性函数',
  'Stepwise Functions': '步进函数',
  'Coding syntax': '代码语法',
  Pitch: '音高',
  'Xenharmonic Functions': '微分音函数',
  Cycles: '周期',
  Voicings: '和弦声部排列',
  'Pattern Alignment': '模式对齐',
  'Strudel vs Tidal': 'Strudel 与 Tidal',
  'Strudel in your Project': '在项目中使用 Strudel',
  Packages: '软件包',
  REPL: '交互式编辑器',
  Sounds: '音色',
  Docs: '文档',
  Testing: '测试',
  Reference: '函数参考',
};

// The upstream sidebar uses "en" as the default route group, including pages without a language prefix.
export function sidebar(source) {
  const key = '  en: {';
  const at = source.indexOf(key);
  if (at < 0) throw new Error('Review SIDEBAR.en in config.ts');
  const translated = source
    .slice(at)
    .replace(/^ {4}(?:'([^']+)'|(\w+)): \[/gm, (match, quoted, plain) => {
      const name = headings[quoted || plain];
      return name ? '    ' + JSON.stringify(name) + ': [' : match;
    })
    .replace(/text: '([^']+)'/g, (match, title) =>
      Object.hasOwn(links, title) ? 'text: ' + JSON.stringify(links[title]) : match,
    );
  return source.slice(0, at) + translated;
}
