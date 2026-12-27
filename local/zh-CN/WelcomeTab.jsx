export function WelcomeTab() {
  return (
    <div className="prose dark:prose-invert min-w-full py-4 font-sans px-4 text-sm">
      <h3>欢迎使用 Strudel</h3>
      <p>Strudel 是一个免费、开源的现场编程平台。无论你刚开始学编程，还是经常写音乐，都可以在浏览器里边听边改。</p>
      <ol>
        <li>点击「播放」，听听编辑器里的示例。</li>
        <li>试着改一个数字，或换一种鼓声。</li>
        <li>点击「更新」，听听节奏有什么变化。</li>
      </ol>
      <p>
        打开
        <a href="/workshop/getting-started/" target="_blank">
          互动教程
        </a>
        ，从第一段节奏开始练习。 也欢迎到{' '}
        <a href="https://discord.com/invite/HGEdXmRkzT" target="_blank">
          Discord 社区
        </a>
        提问、反馈或打个招呼。
      </p>
      <h3>关于项目</h3>
      <p>
        Strudel 是一门基于 JavaScript 的现场编程语言。你可以用代码写出反复变化的音乐片段，就像用编织图样描述针法一样。
        官方项目倡导以人为本的创作方式，
        <a
          href="https://codeberg.org/uzu/strudel/src/branch/main/POLICY.md#post-ai-humane-policy-for-live-coding-development"
          target="_blank"
        >
          在源码和界面中不使用 AI 或大语言模型
        </a>
        。本机的中文改版由 AI 辅助制作，仅供个人使用。
      </p>
      <p>
        Strudel 和{' '}
        <a href="https://tidalcycles.org/" target="_blank">
          TidalCycles
        </a>{' '}
        同属{' '}
        <a href="https://uzu.lurk.org/t/uzu-language-directory/6121" target="_blank">
          uzu 家族
        </a>
        。 这个自由开源项目的版权归
        <a href="https://codeberg.org/uzu/strudel/activity/contributors" target="_blank">
          贡献者
        </a>
        所有。 你可以依照{' '}
        <a href="https://codeberg.org/uzu/strudel/src/branch/main/LICENSE" target="_blank">
          GNU Affero 通用公共许可证
        </a>{' '}
        修改和再分发软件。
      </p>
      <p>
        查看{' '}
        <a href="https://codeberg.org/uzu/strudel" target="_blank">
          Codeberg 源码
        </a>
        和
        <a href="https://github.com/felixroos/dough-samples/blob/main/README.md" target="_blank">
          默认音色库的授权说明
        </a>
        ， 或
        <a href="https://opencollective.com/tidalcycles" target="_blank">
          支持项目持续开发
        </a>
        。
      </p>
    </div>
  );
}
