import { useEffect, useRef, useState } from 'react';
import { previewSample, hasAudio } from './engine.mjs';
import { importSamples, deleteSample, storageError } from './sampleStore.mjs';

export function useSamples(open, workspace, log) {
  const controller = useRef(null);
  const [preview, setPreview] = useState(null);
  const [notice, setNotice] = useState('');
  const [progress, setProgress] = useState('');
  const [filter, setFilter] = useState({ category: '全部', query: '', name: '', index: 0 });
  function stopPreview() {
    controller.current?.abort();
    controller.current = null;
    setPreview(null);
  }
  useEffect(() => {
    if (!open) stopPreview();
    return () => controller.current?.abort();
  }, [open]);
  function change(patch) {
    stopPreview();
    setNotice('');
    setFilter((old) => ({ ...old, index: 0, ...patch }));
  }
  async function listen(bank, variant) {
    stopPreview();
    setNotice('');
    function warn(message) {
      setNotice(message);
      if (!open) log('SAMPLE', message);
    }
    if (!hasAudio) {
      warn('此浏览器无法启用 Web Audio，请用 Chrome 或 Edge 试听。');
      return;
    }
    controller.current = new AbortController();
    const { signal } = controller.current;
    const entry = { bank: bank.source, url: variant.url };
    setPreview({ ...entry, active: true, loading: true });
    try {
      await previewSample(
        bank,
        variant,
        () => workspace.current.level,
        signal,
        (buffer, duration) => setPreview({ ...entry, active: true, buffer, duration }),
        () => setPreview((prev) => prev && { ...prev, active: false }),
      );
    } catch {
      if (signal.aborted) return;
      setPreview(null);
      warn('无法试听「' + bank.name + '」，请检查音色或文件格式。');
    }
  }
  async function add(files) {
    if (!files.length || progress) return;
    stopPreview();
    setNotice('');
    if (!hasAudio) {
      setNotice('此浏览器无法解码音频，请用 Chrome 或 Edge 导入。');
      return;
    }
    try {
      const { banks, skipped } = await importSamples(files, (i, total) => setProgress('正在导入 ' + i + ' / ' + total));
      if (banks.length) change({ name: banks[0].name, category: '我的', query: '' });
      const result = [
        banks.length && '已导入 ' + (files.length - skipped.length) + ' 个文件，' + banks.length + ' 组',
        skipped.length && '已跳过 ' + skipped.length + ' 个无法解码或不支持的文件',
      ]
        .filter(Boolean)
        .join('。');
      setNotice(result);
      log('SAMPLE', result + (skipped.length ? '  ' + skipped.slice(0, 4).join('、') : ''));
    } catch (error) {
      setNotice(storageError(error));
      log('SAMPLE', storageError(error));
    } finally {
      setProgress('');
    }
  }
  async function remove(bank) {
    stopPreview();
    try {
      await deleteSample(bank.name, bank.source);
      change({ name: '' });
      log('SAMPLE', '已删除采样组  ' + bank.name);
    } catch (error) {
      setNotice(storageError(error));
      log('SAMPLE', storageError(error));
    }
  }
  return { preview, notice, progress, filter, change, listen, stopPreview, add, remove, dismiss: () => setNotice('') };
}
