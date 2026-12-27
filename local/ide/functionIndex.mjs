import { editorReference, summaries } from '../zh-CN/reference.mjs';

// A short caption and common search terms, including words absent from the reference.
const keywords = {
  s: '音色 采样 声音 乐器',
  n: '采样编号或音阶级数 采样编号 音阶级数',
  note: '音符 音名 音高',
  freq: '频率 音频频率',
  bank: '音色库 鼓机 鼓组',
  gain: '音量 增益 音量大小',
  postgain: '效果后音量 输出增益',
  velocity: '力度',
  pan: '声像 左右声道 立体声',
  lpf: '低通滤波器 低通 高切 滤波器 截止频率',
  hpf: '高通滤波器 高通 低切',
  bpf: '带通滤波器 带通',
  lpq: '低通共振 共振',
  lpattack: '低通起音时间 低通包络',
  hpq: '高通共振',
  bpq: '带通共振',
  delay: '延迟 延时',
  delaytime: '延迟时间 延时时间',
  delayfeedback: '延迟反馈 延时反馈 反馈',
  echo: '回声 回音',
  room: '混响 混响音量 空间感',
  roomsize: '房间大小 混响大小',
  distort: '失真',
  compressor: '压缩器 动态压缩',
  vib: '颤音',
  tremolo: '震音',
  adsr: '音量包络 包络',
  attack: '起音 淡入',
  decay: '衰减',
  sustain: '保持 延音',
  release: '释放 淡出',
  duration: '持续时间 音符时长 时值',
  speed: '采样速度 播放速度 倒放',
  loop: '循环 循环播放',
  chop: '等分采样 颗粒合成 颗粒',
  slice: '切片 切分采样',
  stack: '叠加 同时播放 多声部',
  seq: '序列 顺序播放',
  setcpm: '全局速度 速度 节拍速度 每分钟周期数',
  setcps: '每秒周期数 每秒速度',
  cpm: '局部速度 片段速度 声部速度',
  slow: '减速 放慢 变慢',
  slowcat: '逐周期串联 串联',
  slowcatPrime: '轮换并推进 轮换',
  chunk: '轮流变换分段 分段变换',
  fast: '加速 加快 变快',
  rev: '反转 逆序 倒序',
  jux: '右声道变换 立体声',
  ply: '重复 连打',
  swing: '摇摆',
  euclid: '欧几里得节奏 欧几里得 欧式节奏',
  euclidRot: '旋转欧几里得节奏 节奏移位',
  euclidLegato: '连奏欧几里得节奏',
  euclidLegatoRot: '旋转连奏节奏',
  struct: '节奏结构 节奏',
  rand: '随机 随机数',
  choose: '随机选择',
  sine: '正弦波',
  cosine: '余弦波',
  tri: '三角波',
  saw: '锯齿波',
  square: '方波',
  scale: '音阶 调式',
  transpose: '移调 转调 变调 升调 降调',
  chord: '和弦',
  arp: '琶音',
  hush: '静音 停止',
  pianoroll: '钢琴卷帘图 可视化 卷帘图 钢琴窗',
  scope: '示波器 波形 波形图 波形可视化',
  fscope: '频域示波器 频域可视化',
  spectrum: '频谱图 频谱 频谱可视化',
  spiral: '螺旋图 节奏可视化',
  pitchwheel: '音高轮 音高可视化',
  wordfall: '纵向卷帘图 纵向可视化',
  _pianoroll: '内嵌钢琴卷帘图 内嵌卷帘图 行内卷帘图 内嵌可视化 代码下方',
  _punchcard: '内嵌同步卷帘图 内嵌打孔卡 行内打孔卡',
  _spiral: '内嵌螺旋图 行内螺旋图',
  _pitchwheel: '内嵌音高轮 行内音高轮',
  _scope: '内嵌示波器 内嵌波形 行内示波器',
  _spectrum: '内嵌频谱图 行内频谱图',
  _print: '内嵌事件列表 行内打印 打印事件',
};

export function createFunctionIndex(docs) {
  const index = new Map();
  // Use the editor's labels, including aliases that the reference sidebar filters out.
  for (const doc of editorReference(docs)) {
    const name = doc.name || doc.longname;
    if (!Object.hasOwn(summaries, name)) continue;
    const descriptions = summaries[name];
    const terms = keywords[name]?.split(' ') ?? [];
    const caption = terms[0] ?? descriptions[0].split(/[。，]/, 1)[0];
    const entry = { name, descriptions, terms, caption };
    for (const label of [name, ...(doc.synonyms || [])]) {
      if (label && !index.has(label)) index.set(label, entry);
    }
  }
  return index;
}
