# Strubling

用中文查函数，用代码写音乐。Strubling 是基于 [Strudel](https://strudel.cc/) 的独立浏览器音乐编程工作台。你可以让一段节奏循环播放，一边改代码，一边试听音色、调整声部，在卷帘图里观察每个音符的起点和时长。

![Strubling 演奏界面，左侧用中文查找低通滤波器，中间显示正在播放的代码，下方为实时卷帘图](docs/strubling.png)

## 第一次演奏

打开编辑器后，选中 `main.strudel`，按 **Ctrl + Enter** 开始播放。试着把第一行鼓组里的 `hh*8` 改成 `hh*4`，再按一次 **Ctrl + Enter**。踩镲会慢一半，其他声部保持原来的节奏。

- **想看节奏**　打开底部的「可视化」，在卷帘图、波形和频谱之间切换。
- **想听清某一层**　打开「声部」，独奏贝斯，或把鼓组的音量拉低。操作会写回代码，可用 **Ctrl + Z** 撤销。
- **想换音色**　在 `s("…")` 的引号里搜索音色，按 **Alt + P** 试听候选。也可以在「采样管理」中导入自己的音频。
- **想查用法**　在「函数参考」中搜「低通」或 `cutoff`，找到 `lpf`。写代码时，按住 **Ctrl** 悬停可看中文说明。

按 **Ctrl + .** 停止，按 **F1** 查看快捷帮助和项目地址。[本地使用指南](LOCAL.zh-CN.md) 收录了快捷键、采样管理、备份和测试方法。

## 本地启动

这个仓库包含 Strubling 的编辑器、中文扩展、启动脚本和测试。运行时还需要配套的 Strudel 源码。请使用一个新的工作目录，保留原有工程。

1. 从 [Strudel 官方仓库](https://codeberg.org/uzu/strudel) 取得提交 `23e2663873b34a554453d562d0e5c685e52e040f` 的源码，解压到工作目录。
2. [下载 Strubling](https://github.com/NeruKujimi/Strubling/archive/refs/heads/main.zip)，将解压后 **Strubling-main 文件夹内的内容** 合并到该目录。确认 `local/`、`website/`、`package.json` 和 `start-ide.cmd` 位于同一级。
3. 准备 Node.js 和 pnpm。已验证的组合为 Node.js 24.15.0 与 pnpm 10.15.0。在工作目录打开终端，依次运行以下命令。

```sh
pnpm install --frozen-lockfile
node local/prepare-sounds.mjs
node local/run.mjs ide --open
```

首次安装需要联网。第二条命令会准备约 32 MiB 的基础采样，已有的有效文件会直接复用。等构建完成后，浏览器会打开 [本地编辑器](http://127.0.0.1:4322/)。以后在 Windows 上可以直接双击 `start-ide.cmd`，用 `stop.cmd` 关闭服务。

## 常见问题

**没有声音怎么办？** 先点击「运行」并检查「控制台」。可用「示例 → 声音包络」测试浏览器合成器。如果合成器能响、鼓组没声音，运行 `node local/prepare-sounds.mjs --check` 检查本地采样。缺失时重新执行准备命令，然后重启编辑器。

**在哪里保存作品？** 作品和导入的采样保存在当前浏览器中。按 **Ctrl + S** 下载当前作品的 `.strudel` 代码。换电脑之前请另存原始音频，代码文件不含导入的采样。

## 项目与许可

Strubling 由 [NeruKujimi](https://github.com/NeruKujimi) 独立维护，与 Strudel 官方项目分开发布。当前仓库已关闭 **Pull Requests**。如遇到问题，请在 [Issues](https://github.com/NeruKujimi/Strubling/issues) 中提供浏览器版本、复现步骤和报错信息。

代码采用 [AGPL-3.0-or-later](LICENSE)。感谢 Strudel 和 TidalCycles 社区。基础采样按各自的许可使用，详见[来源与署名](LOCAL.zh-CN.md#上游版本与署名)。
