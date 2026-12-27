const drums = {
  bd: '底鼓',
  sd: '军鼓',
  hh: '闭镲',
  oh: '开镲',
  cp: '拍手',
  cb: '牛铃',
  cr: '碎音镲',
  rd: '叮叮镲',
  ht: '高音通鼓',
  mt: '中音通鼓',
  lt: '低音通鼓',
  sh: '沙锤',
  rim: '鼓边',
  tb: '铃鼓',
  perc: '打击乐',
  misc: '其他',
  brk: '鼓循环',
};
const instruments = {
  piano: '钢琴',
  recorder: '竖笛',
  flute: '长笛',
  clarinet: '单簧管',
  trumpet: '小号',
  violin: '小提琴',
  cello: '大提琴',
  guitar: '吉他',
  bass: '贝斯',
  harp: '竖琴',
  sax: '萨克斯',
  ocarina: '陶笛',
  organ: '风琴',
  marimba: '马林巴',
  wind: '风声',
  insect: '虫鸣',
  crow: '乌鸦',
  metal: '金属',
  numbers: '数字',
  space: '空间',
};
const preferred = ['bd', 'sd', 'hh', 'oh', 'cp', 'piano', 'cb', 'cr', 'rd', 'rim', 'sh', 'ht', 'mt', 'lt', 'tb'];
const rank = (name) => (preferred.includes(name) ? preferred.indexOf(name) : preferred.length);

function variations(samples) {
  function group(urls, note) {
    return [urls]
      .flat()
      .map((url, n) => ({
        url,
        note,
        n,
        label: note ? note + (Array.isArray(urls) && urls.length > 1 ? ' · ' + n : '') : String(n),
      }))
      .filter((item) => typeof item.url === 'string' && item.url.length);
  }
  if (Array.isArray(samples)) return group(samples);
  return Object.entries(samples).flatMap(([note, urls]) => (note.startsWith('_') ? [] : group(urls, note)));
}

export function sampleBanks(sounds) {
  const unique = new Map();
  for (const [name, source] of Object.entries(sounds)) {
    const data = source?.data;
    if (data?.type !== 'sample' || !data.samples || name.startsWith('_')) continue;
    if (unique.has(source)) {
      unique.get(source).aliases.push(name);
      continue;
    }
    const variants = variations(data.samples);
    // Keep complete local banks so the displayed note and n still match Strudel's source.
    if (!variants.length || !variants.every(({ url }) => /^(?:\.\/audio\/|blob:|data:audio\/)/i.test(url))) continue;
    const category = data.imported ? '我的' : data.tag === 'drum-machines' ? '鼓组' : '音色';
    const description =
      data.imported?.[0]?.title ??
      (category === '鼓组' ? drums[name.split('_').at(-1)] : instruments[name.split('_')[0]]);
    const defaultIndex = Math.max(
      0,
      variants.findIndex((v) => v.note === 'C4'),
    );
    unique.set(source, { name, source, variants, defaultIndex, category, description, aliases: [] });
  }
  return [...unique.values()]
    .map((bank) => {
      const names = [
        bank.name,
        ...bank.aliases,
        bank.description,
        ...(bank.source.data.imported || []).map((f) => f.title),
      ];
      return { ...bank, search: names.join(' ').toLowerCase(), priority: rank(bank.name) };
    })
    .sort((a, b) => a.priority - b.priority || a.name.localeCompare(b.name));
}

export function snippet(bank, variant) {
  const { note, n } = variant;
  const prefix = note ? 'note("' + note.toLowerCase().replaceAll('#', 's') + '").' : '';
  const sound = bank.name + (n ? ':' + n : '');
  // Only emit valid mini tokens. A live samples() call can register arbitrary keys.
  if (!/^[\p{L}0-9_]+$/u.test(bank.name) || (note && !/^[a-g][#bsf]*-?\d+$/i.test(note))) return '';
  return prefix + 's("' + sound + '")';
}
