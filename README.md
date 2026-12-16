<div align="center">

<img src="assets/icon.png" width="104" alt="云墨博客工作台图标" />

# 云墨博客工作台

**把写作留在本机，把发布交给一次同步。**

一个为个人 Hexo 博客与静态个人站设计的跨端管理台：Windows 桌面端与 Android 移动端共用同一套界面、数据模型和同步引擎。现在同时管理「云墨宇宙」博客与「云墨 · 个人站」，内置 **AI 辅助编辑**、**网页预览**与带位置选择的**添加文件**流程，并采用与两个网站同源的薄荷青绿 / 深墨视觉主题。

可以通过左侧的站点切换在两个工作区之间移动。

[![Release](https://img.shields.io/github/v/release/YUNMO-universe/yunmo-blog-studio?style=flat-square&color=0b9494)](https://github.com/YUNMO-universe/yunmo-blog-studio/releases)
[![License](https://img.shields.io/github/license/YUNMO-universe/yunmo-blog-studio?style=flat-square)](LICENSE)
![Platforms](https://img.shields.io/badge/platforms-Windows%20%7C%20Android-08241f?style=flat-square)

[下载安装](#下载安装) · [功能](#它在做什么) · [工作方式](#工作方式) · [界面预览](#界面预览) · [本地开发](#本地开发) · [设计文档](docs/DESIGN.md)

</div>

---

## 下载安装

最新版本：**[v1.4.0 · 本地文件 / 文件夹 AI 生成](https://github.com/YUNMO-universe/yunmo-blog-studio/releases/tag/v1.4.0)**

| 平台 | 文件 | 说明 |
| --- | --- | --- |
| Windows 10+ x64 | [YunmoBlogStudio-Setup-1.4.0-win-x64.exe](https://github.com/YUNMO-universe/yunmo-blog-studio/releases/download/v1.4.0/YunmoBlogStudio-Setup-1.4.0-win-x64.exe) | NSIS 安装程序，约 152 MB |
| Windows 10+ x64 | [YunmoBlogStudio-1.4.0-win-x64-portable.zip](https://github.com/YUNMO-universe/yunmo-blog-studio/releases/download/v1.4.0/YunmoBlogStudio-1.4.0-win-x64-portable.zip) | 免安装版，解压后运行 `YunmoBlogStudio.exe` |
| Android 10+ | [YunmoBlogStudio-1.3.0-android.apk](https://github.com/YUNMO-universe/yunmo-blog-studio/releases/download/v1.3.0/YunmoBlogStudio-1.3.0-android.apk) | v1.3.0 已签名 release APK，约 0.62 MB（本次未重建） |

每个文件名对应的 SHA-256 在 [v1.4.0 Release](https://github.com/YUNMO-universe/yunmo-blog-studio/releases/tag/v1.4.0) 的 `SHA256SUMS-windows-1.4.0.txt` 中（Android 校验和见 v1.3.0）。验证方式：

```bash
sha256sum -c SHA256SUMS-windows-1.4.0.txt
```

> **v1.4.0 更新**：桌面端支持选择或拖入本地文件与整个文件夹，自动解析 Markdown、TXT、HTML、JSON、CSV、代码文本、DOCX 与图片素材，由 AI 生成博客文章或个人站手记/页面；结果先进入可编辑审阅，再保存到本机。详见 [v1.4.0 发布说明](docs/RELEASE_NOTES_v1.4.0.md)。
>
> **Windows 提示**：当前没有购买商业代码签名证书，Windows SmartScreen 可能会提示「未知发布者」。请核对 SHA-256，或使用免安装版。源码、构建脚本和产物生成过程全部公开。
>
> **Android 提示**：安装 APK 时需要在系统中允许「安装未知应用」。官方 release 使用固定的维护者签名密钥，后续版本可直接覆盖安装。

## 它在做什么

云墨博客工作台现在管理两个现有站点：云墨宇宙博客（Hexo）与云墨个人站（手写 HTML）。你的博客仍然由 Hexo 和 GitHub Actions 构建，个人站仍然由 GitHub Pages 从 HTML 发布；管理台只负责让内容修改、检查和同步变得可控。

- **双站点工作区**：左侧切换「博客」与「个人站」，两个站点各有独立的本地页面库、同步记录和连接设置，共用本机 GitHub 令牌。
- **本地文件 / 文件夹 AI 生成**：桌面端选择或拖入本机文件与整个文件夹，自动读取 Markdown、TXT、HTML、JSON、CSV、代码文本、DOCX 与图片素材，由 AI 解析后生成博客文章或个人站手记/页面；结果先进入可编辑审阅，再保存到本机。
- **AI 辅助编辑**：在 Markdown / HTML 编辑器里选中片段或整篇内容，调用 OpenAI Chat Completions 兼容服务进行润色、精简、扩写、校对或自定义优化；结果先对比审阅，再手动应用。
- **网页预览**：博客文章与个人站页面可在应用内以线上站点的主题样式预览；支持桌面 / 手机宽度，预览会移除并停用页面脚本。
- **选择位置添加文件**：一个「添加文件」对话框可切换博客或个人站，并选择草稿 / 已发布、站点页面 / 手记 / 自定义目录；新页面会复用站点现有页头与页脚。
- **两站同源视觉**：浅色取博客的薄荷纸页、网格与青绿强调，深色取个人站的深墨夜色、星点、青绿光晕与朱砂点缀；随包分发 Space Grotesk、Instrument Sans、JetBrains Mono。
- **本地优先的写作**：文章、草稿、分类、标签、个人站页面和同步记录保存在本机 IndexedDB；断网也可以继续修改。
- **文章管理**：新建、编辑、删除、草稿 / 发布切换、搜索、筛选、排序、按标题生成拼音 slug。
- **Markdown 编辑器**：编辑 / 预览 / 分栏、实时渲染、工具栏、字数与预计阅读时间、`Ctrl/⌘ + S`。
- **个人站 HTML 编辑器**：读取 yunmo-site 仓库中的 HTML 页面与手记，显示从 `<title>`、meta 提取的标题和摘要；支持源码编辑、自动保存、删除与恢复、页面级同步。
- **分类与标签**：从文章自动汇总，支持重命名、合并、删除，并批量应用到本地文章。
- **图片上传**：从相册选择或拖入图片，自动转 WebP 并上传到写作分支，插入 Markdown；也可插入图片链接。
- **一键同步**：把本地的创建、修改、移动、删除合并成**一个原子 Git 提交**，再读取远端变化。
- **冲突保护**：两边同时修改同一篇文章或页面时不会静默覆盖，冲突会留在同步中心等你选择。
- **只读模式**：不填写令牌也能读取公开仓库的文章和 HTML 页面；本地修改会保留，但不会上传。
- **博客备份与迁移**：导出完整 JSON 备份或 Markdown 压缩包，导入备份恢复本机数据；备份不包含访问令牌。
- **双端体验**：Windows 桌面与 Android 手机共用响应式界面；桌面支持原生菜单、快捷键、系统安全存储，Android 支持硬件返回键、Keystore 和下载目录导出。
- **外观**：薄荷纸页、深夜墨色，或跟随系统。两站共用当前设备的外观偏好。

## 工作方式

管理台同时连接两个现有仓库：

- **博客**：[`YUNMO-universe/yunmo-universe.github.io`](https://github.com/YUNMO-universe/yunmo-universe.github.io) 的 `source` 分支，文章目录 `source/_posts`、草稿目录 `source/_drafts`、图片目录 `source/images/studio`。
- **个人站**：[`YUNMO-universe/yunmo-site`](https://github.com/YUNMO-universe/yunmo-site) 的 `master` 分支，读取仓库里的 HTML 页面，并用 `notes/` 识别手记。

```text
博客 Markdown / 个人站 HTML（本地 IndexedDB）
        │
        ▼
一次同步
  ├─ 读取对应仓库的最新目录树
  ├─ 按 blob SHA 检测远端是否变化
  ├─ 通过 Git Data API 创建 blobs / tree / commit
  ├─ 更新 source / master 分支引用（一次原子提交）
  └─ 再拉取远端，更新本地副本与冲突
        │
        ├─ 博客：GitHub Actions → Hexo build → main 分支 → GitHub Pages
        └─ 个人站：现有部署流程 → GitHub Pages
```

博客工作区不会直接改动生成后的 `main` 分支，也不会修改 `_config.yml` 或主题配置；个人站工作区直接读写 HTML 源文件，由现有部署流程重新发布。

### AI 辅助优化

1. 任意工作区进入 **设置 → AI 辅助**，选择 DeepSeek / OpenAI 预设，或填写自定义的 OpenAI Chat Completions 兼容 HTTPS 服务地址与模型。
2. 填写 API Key。密钥保存在当前设备的 Windows 安全存储 / Android Keystore 中（Web 预览才回退到 localStorage），不会写入备份，也不会随内容同步到 GitHub。
3. 打开文章或静态页面，点击编辑器顶部的 **AI 优化**。如果先选中了文本，就只处理选中片段；否则处理整篇。
4. 选择润色、精简、扩写、校对或自定义要求，AI 会返回一个可编辑的建议。点击 **应用到正文** 之前，正文不会被修改，也不会自动推送。

AI 请求由应用直接发往你配置的服务地址，不经过云墨自建后端；API Key 和草稿内容只在你主动点击「开始优化」时发送。DeepSeek 已验证可直接从应用内请求，自定义服务需要允许浏览器跨域请求并支持 Chat Completions 接口。AI 可能出错，应用前请检查事实、代码与 HTML 结构。

### 本地文件 / 文件夹 AI 生成

1. 在侧栏、页面头部或概览点击 **本地文件生成**（桌面菜单 **文件 → 从本地文件生成…**，快捷键 `Ctrl/⌘ + Shift + O`），也可以从「添加文件」对话框直接进入。
2. 拖入文件或文件夹，或点击 **选择文件 / 选择文件夹**。桌面端通过系统原生选择框读取本地路径与子目录；应用会自动跳过隐藏文件、密钥/证书、`node_modules`、`.git` 等目录，并移除非 UTF-8 二进制、空文件与不支持的格式。
3. 在文件列表里勾选要交给 AI 的素材，点击 **下一步：设置生成**，选择生成到博客草稿/已发布或个人站手记/页面/自定义目录，并设置写作风格、篇幅与补充要求。
4. 点击 **AI 解析并生成**，人工智能会基于素材生成标题、摘要、标签/分类与正文（博客为 Markdown，个人站为可嵌入站点的 HTML 片段）。结果先展示在 **审阅保存** 步骤，你可以修改标题、摘要、标签/分类和正文，博客还支持 Markdown 预览。
5. 点击保存后，内容只写入本机 IndexedDB，并打开对应编辑器；个人站新页面会复用现有页头、页脚与样式，正文经过安全清洗。确认无误后再由你手动同步到 GitHub。

支持范围与限制：

- 文档：`.md` / `.markdown` / `.mdx`、`.txt`、`.html` / `.htm`、`.json`、`.csv` / `.tsv`、`.yml` / `.yaml`、`.xml`、常见代码与配置文件、Word `.docx`（桌面端本机解析）。
- 图片：PNG / JPG / WebP / GIF 可读取缩略图，但只把文件名提供给 AI 参考，不会解析图片像素内容；PDF 与旧版 `.doc` 暂不支持，可先另存为 TXT / Markdown / DOCX。
- 隐私：本地文件只在当前设备读取；只有你点击 **AI 解析并生成** 后，已勾选文件的文本内容才会发送给你在 **设置 → AI 辅助** 中配置的 AI 服务，原文件不会上传。单次最多读取 120 个文件、约 80 万字符，超出部分会截断并提示。
- 浏览器预览版可用文件选择、拖拽和文件夹上传完成同样流程，但 DOCX 解析仅在桌面端可用。

### 网页预览

- 打开文章或个人站页面，点击编辑器顶栏的 **预览网页**。
- 博客预览会把本地 Markdown 放进「云墨宇宙」博客当前的线上文章外壳，加载线上 CSS 与字体；个人站预览直接渲染本地 HTML，并加载线上 `assets/css/style.css` 等样式与资源。
- 可以切换桌面 / 手机宽度；预览框是沙箱 iframe，页面脚本会被移除并停用，避免预览执行任意脚本。完整交互请用「在浏览器打开」查看线上页面。
- 预览显示的是本地未同步内容；样式依赖线上站点，因此完整效果需要网络。个人站的脚本与音乐后端不会在预览中运行。

### 添加文件与位置选择

侧栏、移动端顶栏和页面头部的 **添加文件** 都会打开同一个对话框：

1. 选择目标站点：**博客文章** 或 **个人站文件**。
2. 选择位置：
   - 博客：**草稿**（`source/_drafts`）或 **已发布**（`source/_posts`）；
   - 个人站：**站点页面**（根目录）、**手记**（`notes/`）或 **自定义目录**。
3. 填写标题（个人站还可以设置文件名和摘要），对话框会显示最终写入路径。
4. 创建后直接打开编辑器；个人站新页面会复用已有页面的页头、页脚和样式，并根据目录深度生成 `<base>`。

新页面不会自动加入站点导航；手记文件也不会自动插入 `notes.html` 的手记列表，需要时可在对应页面添加入口。添加过程中只创建 Markdown 或 HTML 内容文件，不支持上传 CSS / JS / 图片等任意资产。

### 首次使用

1. 打开应用，默认进入博客；点击左侧「个人站」切换到个人站页面。未填写令牌时，两个工作区都会以只读方式拉取公开仓库。
2. 要提交本地修改，请在任一工作区的 **设置 → 访问令牌** 填写一个能访问两个仓库的 GitHub 令牌。令牌由博客和个人站共用。
3. 推荐使用 **Fine-grained personal access token**：
   - 选择 `YUNMO-universe/yunmo-universe.github.io` 与 `YUNMO-universe/yunmo-site` 两个仓库
   - Repository permissions → **Contents: Read and write**
4. 保存后，在文章或页面编辑页点击「同步」，或到同步中心点击「立即同步」。
5. 若要使用 AI 优化，再到 **设置 → AI 辅助** 配置服务地址、模型和自己的 API Key；不配置也不影响编辑、备份与同步。
6. 点击编辑器顶栏的 **预览网页** 可以查看本地内容的网页效果；点击 **添加文件** 可以选择站点和目录新建 Markdown / HTML 文件。

如果使用经典令牌，需要 `repo` 权限。公开仓库的匿名读取有每小时 60 次 API 限额，填写令牌后是 5,000 次。

令牌在 Windows 上保存在系统安全存储（DPAPI）中，在 Android 上使用 Android Keystore 加密保存；它只会发送给 `api.github.com`，不会写入备份文件。

## 界面预览

> 博客工作区截图使用演示数据；个人站工作区截图显示真实公开站点内容。网页预览截图使用站点线上样式渲染本地内容；AI 对话框截图使用本地模拟服务，演示「先审阅、再应用」的流程，不包含真实密钥。

<img src="docs/screenshots/dashboard.png" alt="概览" width="100%" />

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/editor-split.png" alt="Markdown 编辑与分栏预览" /></td>
    <td width="50%"><img src="docs/screenshots/sync.png" alt="同步中心" /></td>
  </tr>
  <tr>
    <td align="center">Markdown 编辑 · 实时预览 · 文章设置</td>
    <td align="center">同步中心 · 待提交 · 冲突处理 · 同步记录</td>
  </tr>
</table>

<table>
  <tr>
    <td width="25%"><img src="docs/screenshots/mobile-dashboard.png" alt="Android 概览" /></td>
    <td width="25%"><img src="docs/screenshots/mobile-editor.png" alt="Android 编辑器" /></td>
    <td width="25%"><img src="docs/screenshots/mobile-posts.png" alt="Android 文章列表" /></td>
    <td width="25%"><img src="docs/screenshots/dashboard-dark.png" alt="深夜墨色主题" /></td>
  </tr>
  <tr>
    <td align="center">移动端概览</td>
    <td align="center">移动端编辑</td>
    <td align="center">移动端文章</td>
    <td align="center">深夜墨色主题</td>
  </tr>
</table>

个人站工作区：

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/site-pages.png" alt="个人站页面列表" /></td>
    <td width="50%"><img src="docs/screenshots/site-editor.png" alt="个人站 HTML 编辑器" /></td>
  </tr>
  <tr>
    <td align="center">个人站页面列表 · 页面 / 手记 / 待同步</td>
    <td align="center">HTML 源码编辑 · 本地保存 · 同步</td>
  </tr>
</table>

<table>
  <tr>
    <td width="25%"><img src="docs/screenshots/site-mobile-pages.png" alt="Android 个人站页面列表" /></td>
    <td width="25%"><img src="docs/screenshots/site-mobile-editor.png" alt="Android 个人站编辑器" /></td>
  </tr>
  <tr>
    <td align="center">移动端个人站页面</td>
    <td align="center">移动端 HTML 编辑</td>
  </tr>
</table>

AI 辅助：

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/ai-dialog.png" alt="AI 优化对话框" /></td>
    <td width="50%"><img src="docs/screenshots/ai-settings.png" alt="AI 设置" /></td>
  </tr>
  <tr>
    <td align="center">AI 优化 · 选中片段 · 对比后应用</td>
    <td align="center">AI 服务设置 · 密钥保存在本机</td>
  </tr>
</table>

网页预览与位置选择：

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/preview-blog.png" alt="博客文章网页预览" /></td>
    <td width="50%"><img src="docs/screenshots/preview-site.png" alt="个人站网页预览" /></td>
  </tr>
  <tr>
    <td align="center">博客文章 · 线上文章外壳预览</td>
    <td align="center">个人站页面 · 线上主题预览</td>
  </tr>
</table>

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/add-content-dialog.png" alt="添加文件到博客草稿或已发布文章" /></td>
    <td width="50%"><img src="docs/screenshots/add-content-site.png" alt="添加文件到个人站页面、手记或自定义目录" /></td>
  </tr>
  <tr>
    <td align="center">添加文件 · 博客位置</td>
    <td align="center">添加文件 · 个人站位置</td>
  </tr>
</table>

更多截图在 [`docs/screenshots`](docs/screenshots)。

## 本地开发

### 环境

- Node.js **20.19+**（推荐 22；本项目使用 Node 26 验证）
- npm
- 仅构建 Windows 安装包时：Linux、`unzip`、`zip`、NSIS（构建脚本会在 Debian 上自动下载 NSIS）
- 仅构建 Android APK 时：JDK 17+、Android SDK（`platforms;android-34`、`build-tools;34.0.0`）

```bash
npm install
npm run dev          # Vite 开发服务器
npm run build        # 生成 Web 静态文件到 dist/
npm run test:unit    # Vitest 单元测试
```

### 构建安装包

```bash
# Windows：Electron 45 + NSIS，输出到 release/
# 脚本会下载并校验 Electron，嵌入图标与版本信息，打包安装程序与免安装版
npm run build:windows

# Android：原生 WebView 壳 + 共享 Web 资源
# 需要已安装 Android SDK；脚本会下载 R8/D8，生成已签名 APK
ANDROID_HOME=/path/to/android-sdk npm run build:android

# 一次构建两端（需要上述环境齐备）
npm run build:all
```

Windows 构建也可以在 macOS/Linux 或 Windows 上手工运行，但仓库中的脚本主要针对 Linux 验证。Android 构建在 arm64 主机上会自动回退到发行版提供的 `aapt2` / `zipalign`；如果你的 SDK 工具无法在当前架构上执行，请设置 `AAPT2`、`ZIPALIGN` 环境变量。

Android 首次构建会在 `.signing/` 下生成一把本地 release 密钥和 `android-signing.properties`。**请妥善保管这两个文件**：后续覆盖安装必须使用同一把密钥。也可以通过环境变量提供密钥：

```bash
ANDROID_KEYSTORE=/path/to/release.jks \
ANDROID_KEYSTORE_PASSWORD=... \
ANDROID_KEY_ALIAS=yunmo \
ANDROID_KEY_PASSWORD=... \
npm run build:android
```

官方 v1.3.0 Android APK 与 Windows 安装包使用维护者保存在本地的发布密钥签名；源码仓库不包含这些私钥。社区自行构建的 APK 需要使用自己的签名密钥，不能直接覆盖官方安装。

### 测试与验证

```bash
npm run test:unit       # 40 个单元测试
npm run preview -- --host 127.0.0.1 --port 4173
npm run test:ui         # 本地 UI 流程（读取公开博客、编辑、预览、备份等）
npm run test:github     # 博客真实 GitHub 读写集成测试
npm run test:site       # 个人站真实 GitHub 读写集成测试
npm run test:ai         # AI 设置、保存与编辑器优化流程（模拟 AI 服务）
npm run test:preview    # 博客/个人站网页预览与选择位置添加文件
npm run screenshots     # 用演示数据重新生成博客工作区截图
npm run screenshots:site # 读取真实个人站并重新生成个人站截图（需要 GITHUB_TOKEN）
```

`test:ui`、`test:github`、`test:site`、`test:ai`、`test:preview`、`screenshots`、`screenshots:site` 需要先启动 `npm run preview`。`test:ui`、`test:ai` 与 `test:preview` 可选设置 `GITHUB_TOKEN` 以避免匿名 API 限额；`test:github`、`test:site`、`screenshots:site` 需要设置 `GITHUB_TOKEN`，其中 `test:github` 与 `test:site` 会分别创建和删除一个临时私有仓库；`test:ai` 用模拟服务代替真实 AI 请求；`test:preview` 会读取两个真实站点并在当前浏览器上下文中创建本地文章/页面，但不会同步到 GitHub。不要在不信任的环境中运行它们。

Windows 构建脚本会：

1. 下载并校验 Electron 45.7.0；
2. 生成包含 Web 资源、主进程和 preload 的 `app.asar`；
3. 用 `resedit` 写入应用图标、产品名和版本资源；
4. 用 NSIS 3 编译带中文安装向导的安装程序；
5. 输出校验和。

Android 构建脚本会：

1. 把 `dist/` 作为 `assets/www/` 嵌入原生 WebView 壳；
2. 使用 `aapt2` 编译并链接资源；
3. 编译 Java 源码，使用 R8/D8 生成 DEX；
4. 使用 `apksigner` 签名并校验；
5. 输出 SHA-256。

## 项目结构

```text
yunmo-blog-studio/
├─ src/                     # React + TypeScript Web 核心
│  ├─ lib/                  # front matter、Markdown、HTML 解析、GitHub API、同步算法
│  ├─ store/                # 博客与个人站状态、两套 IndexedDB、冲突与同步执行
│  ├─ components/           # 设计系统、站点切换与页面部件
│  ├─ pages/                # 概览、文章、编辑器、分类标签、同步、设置、个人站工作区
│  └─ styles/               # 薄荷纸页 / 深夜墨色的设计系统与预览样式
├─ electron/                # Windows 主进程与 preload
├─ android/                 # Android 原生 WebView 壳与资源
├─ installer/windows/       # NSIS 安装脚本与安装向导图片
├─ assets/                  # 应用图标与品牌资源
├─ scripts/                 # 构建、图标生成、双站点 E2E 与截图脚本
├─ tests/                   # 单元测试
├─ docs/                    # 设计文档与截图
└─ .github/workflows/       # CI（单元测试 + Web 构建）
```

## 安全与隐私

- 没有自建后端，也没有遥测；没有令牌时，公开仓库以匿名只读方式访问。
- 令牌只写入当前设备的 Windows 安全存储或 Android Keystore；Web 预览环境才回退到浏览器 localStorage，并会在设置页明确提示。
- AI API Key 与 GitHub 令牌分开存储，使用同样的系统安全存储通道；Backup JSON 不包含两者。AI 草稿只在你点击「开始优化」后发送到你配置的服务地址。
- 备份 JSON 不包含 GitHub 令牌或 AI API Key。
- 渲染 Markdown 预览时使用 DOMPurify 清洗，应用页面设置严格 CSP。AI 需要请求用户配置的 HTTPS 服务，因此 `connect-src` 放开到 HTTPS；预览 iframe 只为两个站点开放 `style-src` / `font-src` / `frame-src` / `base-uri`，预览文档会移除脚本、iframe、object、meta refresh 与内联事件并在沙箱中运行。
- 桌面端使用 `contextIsolation`、沙箱 preload 和自定义安全协议，禁用页面内跳转；外部链接交给系统浏览器打开。
- Android 只申请 `INTERNET` 权限；文件保存使用 MediaStore Downloads，不申请存储权限。
- 网页预览使用 `sandbox` iframe，不执行页面脚本；个人站预加载的 CSS 与本地 HTML 只用于展示，不把本地内容写入线上站点。
- 图片上传前会在本地压缩为 WebP（GIF 保留动画）；HTML 上传仅接受常见图片 MIME。

## 已知边界

- 博客只管理 Markdown 文章与图片，不修改 Hexo 配置、主题、评论系统或生成产物；个人站当前以 HTML 页面为编辑单位，不提供 CSS / JS / 图片资源的可视化编辑。
- 个人站支持修改、删除现有页面，也可以在「添加文件」中选择页面 / 手记 / 自定义目录新建 HTML 文件后同步；新增页面不会自动加入导航，手记不会自动写入 `notes.html` 列表。编辑器提供网页预览，但预览不执行页面脚本，完整交互通过「打开线上页面」查看。
- 分类为扁平列表；如果远端文章使用了嵌套分类，当前管理台会把它们展开为扁平分类。请先保留原始文件作为备份。
- AI 优化需要用户自备 OpenAI Chat Completions 兼容服务与 API Key，应用不内置密钥；输出可能被截断或改坏结构，应用前应检查，失败时长文本可改用「只优化选中片段」。`test:ai` 使用模拟服务，未对真实付费模型做自动化测试。
- 网页预览依赖线上站点样式与资源，博客预览是应用内的文章外壳近似，不是完整的 Hexo 构建；个人站预览停用脚本，音乐等交互不会运行。
- 添加文件当前只创建 Markdown 或 HTML 内容文件，不能上传任意 CSS / JS / 图片资源，也不会自动把新页面加入站点导航或把新笔记加入 `notes.html` 手记列表。
- 不提供实时多人协作；冲突通过同步中心的显式选择解决。
- Windows 安装程序未做商业代码签名，可能触发 SmartScreen。
- 不提供自动更新；升级请下载新的安装包或 APK。
- Android 依赖系统 WebView；极旧的 WebView 可能导致样式或脚本行为不一致。
- 没有安装到真机 / Windows 机器的自动化测试；仓库包含 Web、双站点真实 GitHub API 的端到端验证，以及 APK、安装包的结构与签名校验。

## 设计文档

更完整的产品设计、数据模型、同步算法、交互规则、视觉系统、测试与发布流程见 **[docs/DESIGN.md](docs/DESIGN.md)**。

## License

[MIT](LICENSE) © 2026 YunMo

---

<div align="center">
  <sub>为「云墨宇宙」与「云墨个人站」而作 · 记录技术、学习与思考</sub>
</div>
