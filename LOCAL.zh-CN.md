# Strubling 本地使用与改造指南

Strubling 的本机目录仍为 `G:\CodingMusic`。改名后沿用原来的浏览器存储，使用相同的浏览器、主机名和端口即可访问已有作品和采样。这里保留了 Strudel 的完整上游源码和 Git 历史。本机的启动、默认设置、采样映射与测试集中在 [local](local/) 目录。

## 选择入口

| 入口 | 启动脚本 | 适合做什么 |
| --- | --- | --- |
| [Strubling IDE](http://127.0.0.1:4322/) | [start-ide.cmd](start-ide.cmd) | 在多文件工作区编写、运行和调试 Strudel 代码 |
| [原版中文站](http://127.0.0.1:4321/) | [start.cmd](start.cmd) | 阅读互动教程、试听音色、管理原版作品集和导出 WAV |

双击相应脚本，等浏览器打开后保留命令行窗口。两个服务可以同时运行，再次双击会沿用已经运行的服务。双击 [stop.cmd](stop.cmd) 可以关闭本目录启动的 IDE、原版中文站和静态预览服务。关闭标签页只会关闭页面。服务仅监听本机回环地址。

## 在 IDE 中写代码

1. 打开 `main.strudel`，点 **运行**。修改后点 **更新**，按 **停止** 结束播放。编辑器直接使用 Strudel 的语法和运行引擎，支持 `$:`、`stack()`、`setcpm()` 和迷你记谱法。函数名沿用原有拼写，自己导入的采样可使用中文名。
2. 左侧 **资源管理器** 可以新建、打开或管理文件。编辑内置示例时会在 **我的作品** 中生成副本。切换文件会停止当前运行，关闭标签页会保留作品。左下角的 **大纲** 根据独立成行的 `//` 注释生成，点击可跳到对应行。
3. 在 **函数参考** 里搜索中文、函数名或别名。输入函数名时可以看补全提示，按住 Ctrl 将鼠标移到函数名上可以查看说明。**控制台** 会显示执行结果，点击错误中的行号可定位到代码。调用 `.pianoroll()` 等绘图函数时可以在 **可视化** 标签查看输出。
4. IDE 会自动将作品、打开的标签页和设置写入当前浏览器的 `codingmusic.ide.v1`。看到 **已保存到本地** 表示浏览器已保存数据。用 **下载代码** 将当前文件备份为 `.strudel`，用资源管理器的 **打开本地文件** 导入 `.strudel`、`.txt`、`.js` 或 `.mjs`。同名文件会自动编号，导入后由你决定何时运行。

| 快捷键 | 操作 |
| --- | --- |
| `Ctrl + Enter` | 运行或更新 |
| `Ctrl + .` | 停止 |
| `Ctrl + S` | 下载当前文件 |
| `Ctrl + F` | 查找与替换 |
| `Ctrl + /` | 切换行注释 |
| `Ctrl + B` | 打开或收起资源管理器 |
| Ctrl + 反引号 | 切换底部面板 |
| `F8` | 切换专注模式 |

**两个入口的作品独立保存。** 可以直接复制 Strudel 源码在两边使用。原版的作品集 JSON 由原版导入，IDE 下载的 `.strudel` 是单个文件的纯文本源码。

### 在 IDE 中管理采样

打开顶栏的 **采样管理**。在手机上点书本旁的圆柱图标。左侧可按 **鼓组**、**音色** 和 **我的** 筛选。搜索支持中文描述、注册名、别名和导入时的文件名。比如搜索「底鼓」、`bd` 或 `TR909_bd`。同一组的别名合并显示。

1. 采样管理只列出可在本地播放的完整采样组，包括 40 组内置采样（265 个变体）和你自己导入的采样。列表上方的组数和变体数随分类和搜索结果变化。
2. 点击三角按钮试听。下方显示时长、波形、编号或音高，钢琴默认选中 C4。侧栏的停止图标会立即结束试听，不影响正在运行的作品。顶栏 **停止** 或 `Ctrl + .` 会同时停止试听和作品的节奏调度，保留作品的自然余音。重新运行、切换文件或开始新的试听时会清掉上一段余音。
3. 选择变体后点击 **添加声部**，在当前文件末尾插入原生 Strudel 代码，如 `$: s("bd:1")`。对常见的单表达式作品，编辑器也会给原表达式加上 `$:` 以便同时播放。可以一次撤销。点 **运行** 或 **更新** 才会执行。
4. **导入** 支持多选音频，每个文件单独成组。旁边的文件夹按钮按所在目录分组，同组文件按文件名自然排序，编号从 0 开始。格式以当前浏览器实际解码能力为准。损坏文件会跳过，控制台显示跳过的文件名。
5. **我的** 中可以试听、下载当前变体或删除整组。导入会保留常用汉字，空格等符号会替换为下划线，重名时自动追加编号。例子中已有 `bd`，再导入名为 `bd` 的目录会得到 `bd_2`。删除前会列出可能引用组名的作品，动态生成的名称可能无法识别。删除不会改写代码或磁盘原件。

**采样备份要和代码分开。** 导入的音频保存在当前站点的浏览器 IndexedDB（`codingmusic.samples`），刷新时自动恢复。IDE 不会上传原始音频。`.strudel` 文件只含代码。请保留原文件、目录结构及采样组名，换浏览器或端口后重新导入并核对名称。清除站点数据会删除浏览器中的采样副本。

## 使用原版中文站

1. 双击 [start.cmd](start.cmd)。首次加载要等文档生成和开发服务器编译完成。浏览器会自动打开 [http://127.0.0.1:4321/](http://127.0.0.1:4321/)。运行期间保留命令行窗口。服务已启动时，再次双击会沿用当前服务。
2. 单击右上角的 **播放** 或在编辑器里按 `Ctrl + Enter`。修改代码后，再按一次 `Ctrl + Enter` 或点 **更新**。按 `Ctrl + .` 或点 **停止** 结束播放。
3. 右上角的 **菜单** 可以打开或收起侧栏。在 **音色** 中试听采样，到 **设置** 调整主题和字号。点击 **教程** 可以打开[中文互动教程](http://127.0.0.1:4321/workshop/getting-started/)。

### 原版的保存与备份

编辑器在运行代码后将作品和最近一次代码写入浏览器。切换页面或关机前先运行一次需要保留的版本。在 **作品** 中点 **新建**，或用 **创建副本** 保留旧版本后再改。

- **备份代码** 在 **作品** 中点 **导出 JSON**，下载作品集。它不含音频文件、浏览器设置或单独导入的采样。
- **恢复代码** 在 **作品** 中点 **导入**，选择 JSON，再点作品名称载入。导入会合并作品，相同 ID 以导入内容为准。合并前可以先导出一份当前版本。
- **导出音频** 打开侧栏单独的 **导出** 标签，点 **导出 WAV 音频**。WAV 是渲染结果，后续改代码需要保留 JSON。

浏览器配置、主机名、协议和端口决定存储位置。`127.0.0.1:4322`、`127.0.0.1:4321`、`localhost:4321`、预览版的 `127.0.0.1:3009` 以及线上站点各自保存。清除站点数据或退出无痕会话会丢失其中的本地内容。重要作品请定期导出。

### 原版的中文说明与英文原文

本地版默认使用简体中文。入门教程共有六页，从[认识 Strudel](http://127.0.0.1:4321/workshop/getting-started/)到[课程回顾](http://127.0.0.1:4321/workshop/recap/)。代码、音色名和函数名沿用上游拼写。进阶文档和部分函数说明仍为英文。

在编辑器的 **参考** 面板里输入「减速」或 `slow` 可以查看同一条函数说明。已翻译的条目可展开 **查看英文原文**。在 **设置** 中启用 **自动补全代码** 和 **按住 Ctrl 并悬停时显示函数提示**，写代码时也能看到这些中文说明。

在文档页点放大镜，或在编辑区外按 `/`、`Ctrl + K`，可以搜索本地文档。输入「音阶」可以跳到教程中的「使用音阶」，输入别名 `cutoff` 可以找到 `lpf`。用上下方向键选择，按 Enter 打开，按 Esc 关闭。搜索范围包括导航标题、六页入门教程正文和公开函数的名称、别名与摘要。搜索词只在浏览器中处理。

切换语言前先保存作品。运行中的服务会复用启动时选定的语言。下面的命令在项目根目录的 PowerShell 中执行，环境变量只影响当前终端及其启动的进程。

```powershell
# 切到英文，保留本地采样和设置
node local/run.mjs stop dev
$env:STRUBLING_LANG = 'en'
node local/run.mjs dev --open

# 在上述终端按 Ctrl+C 退出后，恢复中文
Remove-Item Env:STRUBLING_LANG -ErrorAction SilentlyContinue
node local/run.mjs dev --open
```

正式版的语言在 `build` 时确定。切换预览语言需要先停掉预览、重新构建，再启动预览。

## 从哪里开始改

### Strubling IDE

界面源码独立放在 [local/ide](local/ide/)。修改后在项目根目录运行 `node local/ide/build.mjs`，等构建结束再刷新 4322 页面。正在运行的服务可以继续使用。

| 想改什么 | 对应入口 |
| --- | --- |
| 顶栏、代码区、代码缩略图、状态栏 | [studio.jsx](local/ide/studio.jsx) |
| 文件树、函数参考、标签页、控制台和对话框 | [panels.jsx](local/ide/panels.jsx) |
| 配色、尺寸、字体和窄屏布局 | [studio.css](local/ide/studio.css) |
| 启动示例、默认设置、浏览器存储和下载 | [workspace.mjs](local/ide/workspace.mjs) |
| 文件操作、快捷键、运行状态和错误信息 | [useStudio.mjs](local/ide/useStudio.mjs) |
| 采样侧栏、变体、波形和窄屏样式 | [SamplePanel.jsx](local/ide/SamplePanel.jsx)、[samples.css](local/ide/samples.css) |
| 采样索引、分类、中文名和 Strudel 表达式 | [sampleIndex.mjs](local/ide/sampleIndex.mjs) |
| 试听、导入、持久化和移除 | [useSamples.mjs](local/ide/useSamples.mjs)、[sampleStore.mjs](local/ide/sampleStore.mjs) |
| Strudel、CodeMirror、音频输出和语法高亮 | [engine.mjs](local/ide/engine.mjs) |
| 本地采样、构建和静态服务 | [build.mjs](local/ide/build.mjs) |

### 原版中文站

先看 [local/editor.mjs](local/editor.mjs)。改 `fontSize` 可以设置初始字号，`theme` 是主题名，`latestCode` 可以填写自己的初始代码字符串，留空沿用上游开场示例。当前在宽度不超过 980 像素时默认收起侧栏、开启自动换行。

已保存的设置优先。验证初始值时，用新的无痕窗口打开不带 `#` 的根地址，避免已有设置和链接里的代码覆盖初始值。日常修改当前浏览器的显示效果，直接用 **设置**。

| 想改什么 | 对应入口 |
| --- | --- |
| 欢迎页和编辑器中文文案 | [WelcomeTab.jsx](local/zh-CN/WelcomeTab.jsx)、[editor.mjs](local/zh-CN/editor.mjs) |
| 函数中文摘要和参数说明 | [reference.mjs](local/zh-CN/reference.mjs)，每项先写摘要，再按原函数的参数顺序填写说明 |
| 本地文档搜索和索引 | [Search.jsx](local/zh-CN/Search.jsx)、[search-index.mjs](local/zh-CN/search-index.mjs) |
| 教程正文和表格 | [教程首页](local/zh-CN/getting-started.mdx)、[各章词典](local/zh-CN/workshop/)、[表格词条](local/zh-CN/workshop.mjs) |
| 文档导航、样式和翻译接入 | [docs.mjs](local/zh-CN/docs.mjs)、[docs.css](local/zh-CN/docs.css)、[panel.css](local/zh-CN/panel.css)、[plugin.mjs](local/zh-CN/plugin.mjs) |
| 页面、工具栏和编辑区域 | [index.astro](website/src/pages/index.astro)、[Repl.jsx](website/src/repl/Repl.jsx)、[ReplEditor.jsx](website/src/repl/components/ReplEditor.jsx) |
| 侧栏与各个标签页 | [Panel.jsx](website/src/repl/components/panel/Panel.jsx) 和同目录里的各个 Tab 组件 |
| 编辑器设置、快捷键和语法高亮 | [settings.mjs](website/src/settings.mjs)、[packages/codemirror](packages/codemirror/) |
| 运行、停止、保存与导出 | [useReplContext.jsx](website/src/repl/useReplContext.jsx)、[user_pattern_utils.mjs](website/src/user_pattern_utils.mjs) |
| 注册音色与映射本地文件 | [prebake.mjs](website/src/repl/prebake.mjs)、[local/sounds.mjs](local/sounds.mjs)、[local/astro.config.mjs](local/astro.config.mjs) |
| 模式运算、调度与声音合成 | [packages/core](packages/core/)、[packages/webaudio](packages/webaudio/)、[packages/superdough](packages/superdough/) |

开发模式下保存组件或样式通常会热更新。改了配置、采样映射、文档注释或工作区依赖后，建议重新启动。若要保留上游文件原样，可在 `local/` 增加自己的模块，再通过本地 Astro 配置接入。配置中的 Vite 插件在编译时注入默认值、采样映射和 [教程函数说明](local/manual.mjs)。直接运行上游的 `pnpm dev` 会跳过这些本地配置。

## 采样与离线使用

本机已缓存 281 个文件，共约 32 MiB，包括 TR-808、TR-909、Uzu 鼓组中的单个音色、Uzu 波表和钢琴。内置合成器直接在浏览器中运行。其他鼓机、`brk` 循环、VCSL、远程采样和在线服务仍可能需要联网。**音色** 面板和教程示例会用到部分未缓存的音色。

采样在 [website/public/local-audio](website/public/local-audio/) 下，路径与上游音色索引一致。映射在开发服务启动或构建时生成。这个目录里的音频、依赖和构建结果均未纳入 Git。换机器时可以复制缓存，或在项目根目录运行以下命令。

```powershell
# 只检查清单与文件头，不联网
node local/prepare-sounds.mjs --check

# 从上游采样 CDN 补全缺失或文件头异常的文件
node local/prepare-sounds.mjs
```

若浏览器报告某个文件解码失败但文件头正常，可先将该文件移出缓存，再补全。恢复后重启开发服务，预览版需要重新构建。

## 开发、构建与测试

以下命令都从项目根目录执行。当前环境已装好依赖，使用 Node.js 24.15.0 和 pnpm 10.15.0。重装依赖时用 `pnpm.cmd install --frozen-lockfile`。原版启动开发服务和构建时会生成 `doc.json`，IDE 在缺少该文件时自动生成。

```powershell
# 构建并启动 IDE，等同于双击 start-ide.cmd
node local/run.mjs ide --open

# 只构建 IDE，输出到 local/dist/ide/
node local/ide/build.mjs

# 原版中文站，等同于双击 start.cmd
node local/run.mjs dev --open

# 生成 website/dist，然后在 http://127.0.0.1:3009/ 预览
node local/run.mjs build
node local/run.mjs preview --open

# 在另一个终端按需关闭单个服务，省略最后一个参数可关闭全部三个服务
node local/run.mjs stop ide
node local/run.mjs stop preview
node local/run.mjs stop dev
```

请通过 HTTP 服务打开构建后的页面。若 4322、4321 或 3009 被其他应用占用，对应的启动脚本会报错。先确认占用者，再决定是否关闭它。

```powershell
# 在另一个终端测试 4322 的 IDE
python.exe -X utf8 -u local/check-ide.py

# 用本地临时 HTTP 服务模拟 Toy 子路径，测试静态产物
python.exe -X utf8 -u local/check-ide.py --toy-dir local/dist/ide

# 测试不具备 Web Audio 的 WebKit 环境中的编辑功能
python.exe -X utf8 -u local/check-ide.py --engine webkit --editor-only --toy-dir local/dist/ide

# 上游单元测试
pnpm.cmd exec vitest run --maxWorkers=2 --minWorkers=1 --pool=forks --reporter=default

# 首次启动或构建后，核对中文词条、函数签名和 151 个互动示例
node local/check-zh.mjs

# 构建中文版后，再检查搜索结果对应的页面和小节是否存在
node local/check-zh.mjs --dist

# 在另一个终端测试正在运行的中文版。把 4321 改成 3009 可测试预览版
python.exe -X utf8 -u local/check-repl.py 4321 --all-samples
```

[IDE 测试](local/check-ide.py) 和[原版测试](local/check-repl.py) 使用 Python Playwright，默认运行 Chromium。新环境可用 `python.exe -m pip install playwright`、`python.exe -m playwright install chromium` 安装。测试会使用独立会话、阻止外部 HTTP 请求并禁用 Service Worker。截图保存在 `local/checks/`。

IDE 测试检查真实的音频输出、采样、绘图、错误定位、文件管理和窄屏布局。采样测试使用缓存中的 WAV，覆盖中文与别名搜索、筛选、试听和停止、声部添加和撤销、批量导入、文件夹导入、下载、刷新恢复与删除。`--toy-dir` 只模拟子路径下的静态加载，平台实际的运行权限和包体限制需要另行验证。`--editor-only` 跳过音频测试。

原版测试检查默认示例、运行和停止、作品备份与恢复、WAV 音量、中英文函数搜索、补全提示、文档搜索与跳转、六页教程和窄屏布局。`--all-samples` 额外用 Web Audio 解码缓存里的每个 WAV 和 MP3。测试以当前初始示例和界面为基准，主动修改它们后也要调整对应断言。

## 上游版本与署名

上游远端为 `upstream`，本地改造分支为 `local/custom`，初始版本为 `23e2663873b34a554453d562d0e5c685e52e040f`。`main` 保留原始版本。本地新增文件尚未提交，备份时请一并保存 `local/`、`start-ide.cmd`、`start.cmd`、`stop.cmd`、本指南和采样目录中的 `.gitignore`。只复制 Git 历史不会带走这些文件。

将来同步时，先备份本地改动，再运行 `git fetch upstream` 和 `git log --oneline HEAD..upstream/main` 查看更新。决定合入哪些改动后，重点检查 [本地编译配置](local/astro.config.mjs) 匹配的上游源码、重新安装锁定依赖、构建并运行测试。

源码沿用 [AGPL-3.0-or-later](LICENSE)。本地扩展仅用于个人改造，未提交或推送到上游。上游的 [AGENTS.md](AGENTS.md) 和 [POLICY.md](POLICY.md) 说明了贡献与命名要求。音频素材另有各自的授权和署名，公开发布或提供网络访问前请分别核对。

钢琴素材来自 Alexander Holm 的 [Salamander Grand Piano V3](https://archive.org/details/SalamanderGrandPianoV3)，署名协议为 [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)。鼓机采样来自 [tidal-drum-machines](https://github.com/ritchse/tidal-drum-machines)，其他本地素材使用上游的 [Uzu 鼓组索引](website/public/uzu-drumkit.json) 和 [Uzu 波表索引](website/public/uzu-wavetables.json)。本地缓存保留上游提供的音频文件。
