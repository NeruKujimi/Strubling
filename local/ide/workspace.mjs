// Strudel workshop exercises, laid out for editing. Only the comments are localized.
const firstEffects = `// 节奏 · 踩镲的强弱交替
$: sound("hh*8")
  .gain("[.25 1]*4")

// 底鼓与军鼓
$: sound("bd*4,[~ sd:1]*2")

// 贝斯 · 低通滤波
$: note("<[c2 c3]*4 [bb1 bb2]*4 [f2 f3]*4 [eb2 eb3]*4>")
  .sound("sawtooth")
  .lpf("200 1000 200 1000")

// 和弦 · 元音变化
$: note("<[c3,g3,e4] [bb2,f3,d4] [a2,f3,c4] [bb2,g3,eb4]>")
  .sound("sawtooth")
  .vowel("<a e i o>")`;
export const examples = [
  {
    id: 'beats',
    name: '节奏入门.strudel',
    code: `// 鼓组 · Roland TR-909
sound("bd*4, [- cp]*2, [- hh]*4")
  .bank("RolandTR909")`,
  },
  {
    id: 'scale',
    name: '钢琴音阶.strudel',
    code: `// C 小调
setcpm(60)

n("0 2 4 <[6,8] [7,9]>")
  .scale("C:minor")
  .sound("piano")`,
  },
  {
    id: 'envelope',
    name: '声音包络.strudel',
    code: `// 低通滤波与 ADSR 包络
note("c3 bb2 f3 eb3")
  .sound("sawtooth")
  .lpf(600)
  .attack(.1)
  .decay(.1)
  .sustain(.25)
  .release(.2)`,
  },
  { id: 'layers', name: '多声部.strudel', code: firstEffects },
];
const key = 'codingmusic.ide.v1';
export const isExample = (id) => examples.some((item) => item.id === id);
export const allFiles = (files) => [...files, ...examples];
export function initial() {
  const empty = {
    files: [{ id: 'main', name: 'main.strudel', code: firstEffects }],
    tabs: ['main', 'beats'],
    selected: 'main',
    fontSize: 17,
    wrap: true,
    level: 55,
    mini: true,
    complete: true,
  };
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (
      !Array.isArray(saved?.files) ||
      !saved.files.every(
        (f) => f && typeof f.id === 'string' && typeof f.code === 'string' && typeof f.name === 'string',
      )
    )
      return empty;
    const tabs = saved.tabs.filter((id) => allFiles(saved.files).some((f) => f.id === id));
    return { ...empty, ...saved, tabs, selected: tabs.includes(saved.selected) ? saved.selected : (tabs[0] ?? null) };
  } catch {
    return empty;
  }
}
export function persist(data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
export function filename(name, files) {
  const base =
    name
      .trim()
      .replace(/[/\\:*?"<>|]/g, '-')
      .replace(/\.strudel$/i, '') || 'untitled';
  let candidate = base + '.strudel',
    i = 1;
  while (allFiles(files).some((f) => f.name.toLowerCase() === candidate.toLowerCase())) {
    candidate = base + '-' + i + '.strudel';
    i++;
  }
  return candidate;
}
export function newFile(name, code, files) {
  return { id: crypto.randomUUID(), name: filename(name, files), code };
}
export function download(file) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([file.code], { type: 'text/plain;charset=utf-8' }));
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
