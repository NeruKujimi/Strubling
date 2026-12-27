import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const tableTerms = {
  Concept: '概念',
  Syntax: '写法',
  Example: '示例',
  Name: '名称',
  Description: '说明',
  name: '名称',
  description: '说明',
  example: '示例',
  Sequence: '序列',
  space: '空格',
  'Sample Number': '采样编号',
  Rests: '休止',
  '- or ~': '- 或 ~',
  Alternate: '交替',
  'Sub-Sequences': '子序列',
  'Sub-Sub-Sequences': '嵌套子序列',
  'Speed up': '加速',
  Parallel: '并行',
  'Slow down': '减速',
  Elongate: '延长',
  Replicate: '重复',
  'plays the sound of the given name': '播放指定音色',
  'selects the sound bank': '选择音色库',
  'sets the tempo in cycles per minute': '设置每分钟的周期数',
  'select sample number': '选择采样编号',
  'set pitch as number or letter': '用数字或音名指定音高',
  'interpret `n` as scale degree': '把 `n` 作为音阶级数',
  'set note in scale': '按级数从音阶中取音',
  'play patterns in parallel': '让多个片段同时播放',
  signals: '信号',
  'speed up': '加速',
  'slow down': '减速',
  reverse: '反转事件顺序',
  'split left/right, modify right': '只对右声道应用变换',
  'add numbers / notes': '给数值或音符做加法',
  'speed up each event n times': '在原时长内重复每个事件 n 次',
  'copy, shift time & modify': '复制片段，变换并错开播放',
};

// Only whole prose lines and table cells are translated. MiniRepl props include
// arbitrary JavaScript, so keep them and the original code fences intact.
export function translateWorkshop(source, catalog, name) {
  const remaining = new Set(Object.keys(catalog));
  let code = source.replaceAll('\r\n', '\n').replace(/<MiniRepl\b[\s\S]*?\/>|```[\s\S]*?```|^[^\n]+/gm, (line) => {
    if (Object.hasOwn(catalog, line)) {
      remaining.delete(line);
      return catalog[line];
    }
    if (!line.startsWith('|')) return line;
    // A table's last cell contains a live example, which can itself contain pipes.
    const end = line.indexOf('<MiniRepl');
    const prefix = end < 0 ? line : line.slice(0, end);
    return (
      prefix
        .split('|')
        .map((cell) => {
          const key = cell.trim();
          return Object.hasOwn(tableTerms, key) ? ' ' + tableTerms[key] + ' ' : cell;
        })
        .join('|') + line.slice(prefix.length)
    );
  });
  if (remaining.size) throw new Error('请核对 ' + name + ' 的译文，原文中未找到 ' + [...remaining][0]);
  if (name === 'first-effects') {
    code = code.replace(
      'import QA from',
      "import AdsrDiagram from '../../../../local/zh-CN/AdsrDiagram.astro';\nimport QA from",
    );
  }
  if (name === 'pattern-effects') code += '\n\n[下一页 · 课程回顾](/workshop/recap/)\n';
  return code;
}

export function workshopPage(file, id, watch) {
  const match = /^pages\/workshop\/(first-sounds|first-notes|first-effects|pattern-effects|recap)\.mdx$/.exec(file);
  if (!match) return null;
  const name = match[1];
  const dictionary = fileURLToPath(new URL('./workshop/' + name + '.json', import.meta.url));
  watch(dictionary);
  return translateWorkshop(readFileSync(id, 'utf8'), JSON.parse(readFileSync(dictionary, 'utf8')), name);
}
