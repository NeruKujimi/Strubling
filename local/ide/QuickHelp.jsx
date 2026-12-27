import React from 'react';
import { PlusIcon } from '@heroicons/react/24/outline';

const exercises = [
  ['底鼓', 's("bd*4").gain(.55)'],
  ['踩镲', 's("~ hh ~ hh").gain(.3)'],
  ['钢琴和弦', 'note("[c4,e4,g4]").s("piano").gain(.4)'],
];

export function QuickHelp({ insertVoice, close }) {
  return (
    <div className="help-content">
      <h3>运行与保存</h3>
      <p>
        <kbd>Ctrl+Enter</kbd> 运行或更新，<kbd>Ctrl+.</kbd> 停止。作品自动保存在当前浏览器，按 <kbd>Ctrl+S</kbd>{' '}
        下载代码。看到「等待更新」时，仍在播放上次运行的版本。
      </p>
      <h3>查函数与调参数</h3>
      <p>
        输入函数名或中文关键词（如「音符」），也可在点号后输入「音量」「延时」。用方向键查看候选的详细说明，按{' '}
        <kbd>Tab</kbd> 或 <kbd>Enter</kbd> 插入。按住 <kbd>Ctrl</kbd> 将鼠标移到函数名上可看说明。
      </p>
      <p>
        在 <code>s("…")</code> 的引号内搜索音色，按 <kbd>Alt+P</kbd> 试听或停止。参数提示中标有 Alt 时，可按住{' '}
        <kbd>Alt</kbd> 左右拖动数字，按 <kbd>Ctrl+Z</kbd> 撤销。
      </p>
      <h3>声部与可视化</h3>
      <p>
        每个声部用 <code>$:</code> 开头。在「声部」中可静音、独奏或调音量，调整会写入代码。播放时可直接听到变化，
        有待更新的代码时需先点「更新」。
      </p>
      <p>
        打开「可视化」并运行，查看音符的起点和时长。右侧菜单可切换到波形或频谱。波形左上角的倍率只影响显示，音量不变。
        在声部末尾加 <code>._pianoroll()</code> 可把图放在代码下方。
      </p>
      <h3>添加练习声部</h3>
      <p>{insertVoice ? '点击添加到文末，按「运行」或「更新」试听。' : '请先打开作品，等待编辑器就绪。'}</p>
      {exercises.map(([name, code]) => (
        <button
          key={name}
          className="help-exercise"
          aria-label={'添加' + name + '声部'}
          disabled={!insertVoice}
          onClick={() => {
            close();
            insertVoice(code);
          }}
        >
          <PlusIcon />
          {name}
          <code>{code}</code>
        </button>
      ))}
      <h3>项目源码</h3>
      <p>
        Strubling 是基于 Strudel 的独立扩展，采用 AGPL-3.0-or-later 许可。
        <a className="project-link" href="https://github.com/NeruKujimi/Strubling" target="_blank" rel="noopener noreferrer">
          github.com/NeruKujimi/Strubling
        </a>
      </p>
    </div>
  );
}
