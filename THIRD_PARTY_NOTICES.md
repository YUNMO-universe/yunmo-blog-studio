# Third-party notices

云墨博客工作台本身以 MIT 许可证发布。应用与安装包中包含或使用了以下开源软件。完整许可证文本保存在各依赖包的 `LICENSE` 文件中，也可以通过 `npm ls --omit=dev --all` 查看完整的生产依赖树。

## 运行时依赖

| 项目 | 版本 | 许可证 | 用途 |
| --- | --- | --- | --- |
| [React](https://react.dev/) / React DOM | 19.3.1 | MIT | 界面 |
| [React Router](https://reactrouter.com/) | 7.18.7 | MIT | Hash 路由 |
| [Zustand](https://zustand.docs.pmnd.rs/) | 5.1.0 | MIT | 状态管理 |
| [markdown-it](https://github.com/markdown-it/markdown-it) | 15.1.0 | MIT | Markdown 渲染 |
| [js-yaml](https://github.com/nodeca/js-yaml) | 5.6.0 | MIT | front matter 解析 |
| [highlight.js](https://highlightjs.org/) | 11.13.0 | BSD-3-Clause | 代码高亮 |
| [DOMPurify](https://github.com/cure53/DOMPurify) | 3.5.1 | MPL-2.0 OR Apache-2.0 | HTML 清洗 |
| [pinyin-pro](https://github.com/zh-lx/pinyin-pro) | 3.29.5 | MIT | 拼音文件名 |
| [Lucide](https://lucide.dev/) | 1.92.0 | ISC | 图标 |
| [fflate](https://github.com/101arrowz/fflate) | 0.8.4 | MIT | Markdown ZIP 导出 |
| [idb](https://github.com/jakearchibald/idb) | 8.0.4 | ISC | IndexedDB 封装 |

## 桌面运行时

| 项目 | 版本 | 许可证 |
| --- | --- | --- |
| [Electron](https://www.electronjs.org/) | 45.7.0 | MIT |
| Chromium 及随 Electron 分发的第三方组件 | 随 Electron 45.7.0 | 见安装目录中的 `LICENSES.chromium.html` |

## 构建与测试工具（不随应用运行）

Vite、TypeScript、Vitest、Playwright、Sharp、resedit-js、@electron/asar、pe-library、NSIS、R8/D8、Android SDK Build-Tools。它们分别遵循各自的 MIT、Apache-2.0、BSD、ISC 或 zlib 风格许可证。

## 字体

界面随应用分发以下拉丁字体（可变字重 woff2），以便与「云墨宇宙」博客及「云墨个人站」保持一致的排版。它们均以 SIL Open Font License 1.1 授权，完整许可证文本位于 `public/licenses/`，并会随安装包分发。

| 字体 | 版权 | 来源 | 许可证 |
| --- | --- | --- | --- |
| Space Grotesk | © 2020 The Space Grotesk Project Authors | [floriankarsten/space-grotesk](https://github.com/floriankarsten/space-grotesk) | `OFL-SpaceGrotesk.txt` |
| Instrument Sans | © 2022 The Instrument Sans Project Authors | [Instrument/instrument-sans](https://github.com/Instrument/instrument-sans) | `OFL-InstrumentSans.txt` |
| JetBrains Mono | © 2020 The JetBrains Mono Project Authors | [JetBrains/JetBrainsMono](https://github.com/JetBrains/JetBrainsMono) | `OFL-JetBrainsMono.txt` |

中文界面仍使用系统自带的 Noto Serif CJK SC、Noto Sans CJK SC、Microsoft YaHei、PingFang SC 等字体。
