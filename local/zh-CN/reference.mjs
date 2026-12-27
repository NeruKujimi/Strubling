import { audio } from './audio.mjs';
import { controls } from './controls.mjs';
import { integration } from './integration.mjs';
import { patterns } from './patterns.mjs';
import { rhythm } from './rhythm.mjs';

// Each entry contains a Chinese summary followed by parameter descriptions in signature order.
export const summaries = {
  ...audio,
  ...controls,
  ...integration,
  ...patterns,
  ...rhythm,
  ply: ['在每个事件原有的时长内重复演奏指定次数。ply(2) 会把每个事件等分成两次触发。'],
  vowel: ['用共振峰滤波器模拟人声元音。', '可用 a、e、i、o、u、ae、aa、oe、ue、y、uh、un、en、an、on'],
  hush: ['用 .hush() 让当前片段静音。单独调用 hush() 可以停止播放。'],
  perlin: ['生成在 0 到 1 之间平滑变化的柏林噪声信号。'],
  slider: [
    '显示一个滑块，拖动它就能实时调整数值。',
    '初始值',
    '最小值，默认为 0',
    '最大值，默认为 1',
    '每次调整的步长',
  ],
  s: ['按名称选择音色或采样。也可以写成 sound。用冒号依次分隔音色名、采样编号 n 和增益 gain。', '音色名或音色序列'],
  n: ['按编号选择采样、音阶级数或和弦声部。采样从 0 开始编号，超出范围会循环取值。', '从 0 开始的编号'],
  note: [
    '用音名或 MIDI 编号指定音高。音名由 A 到 G 的字母、可选的升降号（# 或 b）和八度组成。省略八度时默认为 3。在十二平均律下，MIDI 编号 69 对应 A4（440 Hz）。',
  ],
  velocity: ['设置演奏力度，范围为 0 到 1。力度与增益相乘，共同决定音量。'],
  gain: ['调整音量，增益采用指数曲线。', '增益值'],
  postgain: ['在所有效果处理完成后调整输出增益。'],
  bank: ['选择音色库，常用来切换鼓机。它会在 s 指定的音色名前加上库名和下划线。', '音色库名称'],
  attack: ['设置音量包络的起音时间，也就是声音从触发到达到峰值所需的时间。', '起音时间，单位为秒'],
  decay: ['设置音量从峰值衰减到保持电平的时间。保持电平低于 1 时才能听到衰减。', '衰减时间，单位为秒'],
  sustain: ['设置衰减结束后一直维持到音符松开时的音量。', '保持电平，范围为 0 到 1'],
  release: ['设置音符松开后，音量从保持电平降到零的时间。', '释放时间，单位为秒'],
  adsr: [
    '一次设置音量包络的起音、衰减、保持和释放四个阶段。',
    '起音时间（秒）',
    '衰减时间（秒）',
    '保持电平（0 到 1）',
    '释放时间（秒）',
  ],
  begin: ['指定采样从哪里开始播放。设为 0.25 会跳过开头的四分之一。', '相对位置，0 为开头，1 为结尾'],
  end: ['指定采样播放到哪里结束。设为 0.5 会截去后半段。', '相对位置，0 为开头，1 为结尾'],
  loop: ['循环播放采样。循环速度与全局周期速度相互独立，可用 loopBegin 和 loopEnd 指定循环区间。', '设为 1 开启循环'],
  loopBegin: [
    '设置循环起点，位置应在 begin 与 end 之间，并早于 loopEnd。以 wt_ 开头的采样会自动循环。',
    '相对位置，范围为 0 到 1',
  ],
  loopEnd: ['设置循环终点，位置应在 begin 与 end 之间，并晚于 loopBegin。', '相对位置，范围为 0 到 1'],
  cut: ['同一截断组内，触发新采样时会停止上一个采样。可以用闭镲截断开镲的余音。', '截断组编号'],
  lpf: ['设置低通滤波器的截止频率，削弱高频。可用冒号追加共振参数 lpq。', '截止频率（Hz），通常在 0 到 20000 之间'],
  hpf: ['设置高通滤波器的截止频率，削弱低频。可用冒号追加共振参数 hpq。', '截止频率（Hz），通常在 0 到 20000 之间'],
  bpf: ['设置带通滤波器的中心频率，保留该频段附近的声音。可用冒号追加共振参数 bpq。', '中心频率（Hz）'],
  lpq: ['设置低通滤波器的共振强度。', 'Q 值，范围为 0 到 50'],
  hpq: ['设置高通滤波器的共振强度。', 'Q 值，范围为 0 到 50'],
  bpq: ['设置带通滤波器的共振强度。', 'Q 值'],
  delay: ['设置延迟效果的音量。可用冒号依次追加延迟时间 delaytime 和反馈量 delayfeedback。', '延迟音量，范围为 0 到 1'],
  delaytime: ['以秒为单位设置延迟时间。', '延迟时间（秒）'],
  delaysync: ['以周期为单位设置延迟时间，让回声跟随速度变化。', '延迟的周期数'],
  delayfeedback: [
    '设置延迟信号回送到输入端的比例。请保持在 1 以下，避免回声音量持续增大。',
    '反馈量，大于等于 0 且小于 1',
  ],
  dry: ['调整混响中的干声比例。可配合 room 和 roomsize 使用。', '0 为湿声，1 为干声'],
  room: ['设置混响的音量。可用冒号追加房间大小 size。', '混响音量'],
  roomsize: ['设置混响模拟的房间大小。每次修改都会重新计算混响，建议少量调整。', '房间大小，范围为 0 到 10'],
  orbit: ['分配效果总线。同一条总线上的片段共享全局效果。', '总线编号'],
  pan: ['设置立体声声像。多声道输出时，数值从 0 到 1 对应环绕一圈。', '0 为最左，0.5 为居中，1 为最右'],
  speed: ['调整采样播放速度，同时改变音高。使用负数可以倒放采样。', '播放速度倍率'],
  clip: ['按倍数改变事件的持续时间。超过这个时长的采样会被截断。', '非负时长倍率'],
  duration: ['按周期指定事件持续时间。超过这个时长的采样会被截断。', '非负持续时长'],
  jux: ['只对右声道的片段应用变换，形成左右不同的立体声效果。'],
  echo: [
    '多次叠加延后的片段，每次按反馈比例调整力度，产生回声。',
    '重复次数',
    '每次间隔的周期数',
    '每次重复的力度倍率',
  ],
  chop: ['将每个采样等分成指定数量的短片段，逐段触发，可用于颗粒合成。'],
  striate: ['把每个采样切成指定份数，每轮依次触发各采样的下一段。'],
  loopAt: ['改变采样速度，使采样恰好占满指定数量的周期。', '目标周期数', '要处理的片段', '每秒周期数'],
  slice: ['切分采样，再按编号序列播放切片。也可传入 0 到 1 之间的位置列表，指定各个切点。'],
  splice: ['像 slice 一样切分采样，并调整每个切片的播放速度，使它恰好占满当前步。'],
  fit: ['调整采样速度，使它恰好填满事件的持续时间。适合处理鼓循环。'],
  samples: ['载入一组采样，供 s 或 sound 按名称调用。'],
  piano: ['使用预设的钢琴音色。'],
  setcpm: ['设置全局速度，单位为每分钟的周期数。若每个周期有四拍，可将 BPM 除以 4。', '每分钟周期数'],
  setcps: ['按每秒周期数设置全局速度。setcps(0.5) 等同于 setcpm(30)。', '每秒周期数，0.5 表示两秒一个周期'],
  cpm: ['单独设置当前片段的速度，其他片段保持原速。', '当前片段的每分钟周期数，30 表示两秒一个周期'],
  _pianoroll: [
    '在代码下方嵌入钢琴卷帘图，查看当前片段的音高和时长。',
    '可选，cycles 设置显示的周期数，labels 开启音符标签，height 设置高度（像素）',
  ],
  _punchcard: [
    '在代码下方嵌入卷帘图，使用各声部共用的时间窗口。',
    '可选，labels 开启标签，width 和 height 设置宽高（像素）',
  ],
  _scope: ['在代码下方嵌入示波器，查看音频波形。', '可选，width 和 height 设置宽高（像素），scale 调整波形的显示倍率'],
  _spiral: ['在代码下方用螺旋图显示节奏和播放位置。', '可选，size 设置画布边长（像素），默认为 275'],
  _pitchwheel: ['在代码下方用音高轮显示音符在八度内的位置。', '可选，size 设置画布边长（像素），默认为 200'],
  _spectrum: ['在代码下方嵌入频谱图，查看各频段的强度。', '可选，size 设置画布边长（像素），默认为 200'],
  _print: [
    '在代码下方逐行列出事件的时间和值。重新运行时清空列表。',
    '可选，maxLines 限制保留的行数，width 和 height 设置宽高（像素）',
  ],
  stack: ['同时叠加多个片段，让它们并行播放。', '要同时播放的片段'],
  seq: ['把多个片段依次排进同一个周期。片段越多，每个片段分到的时间越短。'],
  slowcat: ['依次串联多个片段，每个周期切换到下一个片段。', '要依次播放的片段'],
  silence: ['返回静音片段，不触发任何事件。'],
  pure: ['创建每个周期重复一次的离散事件。', '要重复的值'],
  struct: ['用给定的节奏结构重新安排片段中各个事件的触发时间。', '节奏结构'],
  mask: ['用掩码控制哪些事件可以发声。掩码为 0 或 ~ 时保持静音。', '掩码序列'],
  euclid: [
    '生成欧几里得节奏，在给定步数中尽可能均匀地分配击打。负的击打数会反转节奏，负的步数会改用 euclidLegato。',
    '击打次数',
    '总步数',
  ],
  fast: ['按指定倍数加速片段。fast(2) 会让片段在原来的时间内播放两遍，对应迷你记谱法里的 *2。', '加速倍数'],
  slow: ['按指定倍数减速片段。slow(2) 会把原来一个周期的内容拉长到两个周期，对应迷你记谱法里的 /2。', '减速倍数'],
  fastGap: ['加速播放片段一次，周期内剩余时间留白。'],
  every: ['每隔指定数量的周期，在每组的第一个周期应用变换。它是 firstOf 的别名。', '每组周期数', '要应用的变换函数'],
  early: ['将整个片段提前指定的周期数。', '提前的周期数'],
  late: ['将整个片段推迟指定的周期数。', '推迟的周期数'],
  off: ['将变换后的片段延迟，再与原片段叠加播放。', '偏移时间', '要应用的变换函数'],
  rev: ['反转每个周期内事件的先后顺序。要反转整个片段，可使用 revv。'],
  palindrome: ['每隔一个周期应用 rev，让片段在正向与反向之间交替播放。'],
  swing: ['产生摇摆节奏，等同于偏移量为三分之一的 swingBy。', '每个周期的分段数'],
  swingBy: [
    '把每个周期等分为若干段，推迟每段后半部分的事件，产生摇摆节奏。偏移量以半段的时长为单位。',
    '每个周期的分段数',
    '偏移比例',
  ],
  add: ['给片段中的每个数值加上指定的数。'],
  mul: ['将片段中的每个数值乘以指定的倍数。'],
  range: ['将 0 到 1 之间的数值线性映射到指定范围，常用于连续变化的信号。'],
  rand: ['生成 0 到 1 之间的连续随机信号。'],
  irand: ['随机产生从 0 到 n − 1 的整数。', '上限，不包含该值'],
  choose: ['从给定的列表中随机选择一个值或片段。', '候选值或片段'],
  chooseCycles: ['每个周期随机选择一个片段。', '候选片段'],
  degradeBy: ['按指定概率随机移除事件。0 表示全部保留，1 表示全部移除。', '移除概率，范围为 0 到 1'],
  sometimes: ['以 50% 的概率应用变换。', '要应用的变换函数'],
  often: ['以 75% 的概率应用变换。'],
  rarely: ['以 25% 的概率应用变换。'],
  sine: ['生成在 0 到 1 之间变化的正弦波信号。'],
  sine2: ['生成在 −1 到 1 之间变化的双极性正弦波信号。'],
  saw: ['生成在 0 到 1 之间变化的锯齿波信号。'],
  saw2: ['生成在 −1 到 1 之间变化的双极性锯齿波信号。'],
  square: ['生成在 0 和 1 之间切换的方波信号。'],
  tri: ['生成在 0 到 1 之间变化的三角波信号。'],
  chord: ['指定要进行声部排列的和弦。', '和弦符号，可通过 addVoicings 定义'],
  voicing: ['根据和弦符号生成各声部的音符。可指定和弦字典、参考音、排列方式和转位，也可用 n 选取声部。'],
  arp: ['按序号从同时发声的音符中选取音符，形成琶音。'],
  transpose: ['按半音数或音程移调。使用音程缩写时，先写级数，再写音程性质，如 3M 表示大三度。', '半音数或音程缩写'],
  scale: [
    '将从 0 开始的级数转换为音阶内的音符，或将音符量化到指定音阶。负数可向下选音。根音与音阶类型用冒号分隔，音阶名中的空格也要换成冒号。',
    '音阶名称',
  ],
};

export function translatedEntry(entry) {
  if (!Object.hasOwn(summaries, entry.name) || Object.hasOwn(entry, 'originalDescription')) return entry;
  const [text, ...params] = summaries[entry.name];
  const result = {
    ...entry,
    originalDescription: entry.description,
    description: '<p>' + text + '</p>',
    params: entry.params?.map((param, index) => (params[index] ? { ...param, description: params[index] } : param)),
  };
  if (entry.name === 'choose' && entry.returns?.[0]) {
    result.returns = [{ ...entry.returns[0], description: '连续变化的模式。' }];
  }
  return result;
}

export function localizeReference(docs) {
  for (const entry of Object.values(docs)) {
    if (Object.hasOwn(summaries, entry.name)) Object.assign(entry, translatedEntry(entry));
  }
}

// The transpiler supplies the internal widget ID. Only the options object is user-facing.
const inlineExamples = {
  _pianoroll: 'note("c4")._pianoroll({ cycles: 2 })',
  _punchcard: 's("bd")._punchcard({ labels: 1 })',
  _scope: 's("bd")._scope({ height: 100 })',
  _spiral: 's("bd")._spiral({ size: 240 })',
  _pitchwheel: 'note("c4")._pitchwheel({ size: 240 })',
  _spectrum: 's("bd")._spectrum({ size: 240 })',
  _print: 's("bd")._print({ maxLines: 20 })',
};

export function isReferenceName(name) {
  return name && (!name.startsWith('_') || Object.hasOwn(inlineExamples, name));
}

function editorEntry(name, example, param, synonyms = []) {
  const optional = param === 'options';
  return {
    name,
    longname: name,
    kind: 'function',
    description: summaries[name][0],
    params: [{ name: param, type: { names: [optional ? 'object' : 'number'] }, optional }],
    examples: [example],
    synonyms,
  };
}

const extraEntries = [
  editorEntry('setcps', 'setcps(0.5)', 'cps', ['setCps']),
  editorEntry('cpm', 's("bd").cpm(30)', 'cpm'),
  ...Object.entries(inlineExamples).map(([name, example]) => editorEntry(name, example, 'options')),
];

// Keep these local additions out of the generated JSDoc and website links.
export function editorReference(docs) {
  return docs.map((doc) => (doc.name === 'setcpm' ? { ...doc, synonyms: ['setCpm'] } : doc)).concat(extraEntries);
}

// Mirror jsDocsUtils.mts so both searches use the public entry for each alias.
export function* publicReference(docs, { editor = true } = {}) {
  const seen = new Set();
  for (const doc of editor ? editorReference(docs) : docs) {
    const { name, tags } = doc;
    if (!isReferenceName(name) || doc.access === 'private' || !doc.description || seen.has(name)) continue;
    if (tags?.includes('superdirt') && !tags.includes('superdough')) continue;
    seen.add(name);
    const aliases = (doc.synonyms || []).filter((alias) => alias && !seen.has(alias));
    for (const alias of aliases) seen.add(alias);
    yield { doc, aliases };
  }
}
