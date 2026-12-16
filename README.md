<div align="center">

<img src="assets/icon.png" width="104" alt="云墨博客工作台图标" />

# 云墨博客工作台

**把写作留在本机，把发布交给一次同步。**

一个为个人 Hexo 博客设计的跨端管理台：Windows 桌面端与 Android 移动端共用同一套界面、数据模型和同步引擎。

[![Release](https://img.shields.io/github/v/release/YUNMO-universe/yunmo-blog-studio?style=flat-square&color=b4442e)](https://github.com/YUNMO-universe/yunmo-blog-studio/releases)
[![License](https://img.shields.io/github/license/YUNMO-universe/yunmo-blog-studio?style=flat-square)](LICENSE)
![Platforms](https://img.shields.io/badge/platforms-Windows%20%7C%20Android-1f231e?style=flat-square)

[下载安装](#下载安装) · [功能](#它在做什么) · [工作方式](#工作方式) · [界面预览](#界面预览) · [本地开发](#本地开发) · [设计文档](docs/DESIGN.md)

</div>

---

## 下载安装

最新版本：**[v1.0.1（Android 访问令牌修复）](https://github.com/YUNMO-universe/yunmo-blog-studio/releases/tag/v1.0.1)**

| 平台 | 文件 | 说明 |
| --- | --- | --- |
| Windows 10+ x64 | [YunmoBlogStudio-Setup-1.0.0-win-x64.exe](https://github.com/YUNMO-universe/yunmo-blog-studio/releases/download/v1.0.0/YunmoBlogStudio-Setup-1.0.0-win-x64.exe) | NSIS 安装程序，约 108 MB；Windows 端本次未改动 |
| Windows 10+ x64 | [YunmoBlogStudio-1.0.0-win-x64-portable.zip](https://github.com/YUNMO-universe/yunmo-blog-studio/releases/download/v1.0.0/YunmoBlogStudio-1.0.0-win-x64-portable.zip) | 免安装版，解压后运行 `YunmoBlogStudio.exe` |
| Android 10+ | [YunmoBlogStudio-1.0.1-android.apk](https://github.com/YUNMO-universe/yunmo-blog-studio/releases/download/v1.0.1/YunmoBlogStudio-1.0.1-android.apk) | 已签名的 release APK，约 0.5 MB |

`v1.0.1` 是 Android 修复版；Windows 安装包本次没有改动，继续使用 `v1.0.0`。Android 产物校验和在 [v1.0.1 Release](https://github.com/YUNMO-universe/yunmo-blog-studio/releases/tag/v1.0.1)，Windows 产物校验和在 [v1.0.0 Release](https://github.com/YUNMO-universe/yunmo-blog-studio/releases/tag/v1.0.0)。验证方式：

```bash
# Android 1.0.1
sha256sum -c SHA256SUMS-v1.0.1.txt
# Windows 1.0.0
sha256sum -c SHA256SUMS-v1.0.0.txt
```

> **v1.0.1 修复**：Android 端保存访问令牌失败的问题已修复，Android 用户请升级到本版本。[发布说明](docs/RELEASE_NOTES_v1.0.1.md)
>
> **Windows 提示**：当前没有购买商业代码签名证书，Windows SmartScreen 可能会提示「未知发布者」。请核对 SHA-256，或使用免安装版。源码、构建脚本和产物生成过程全部公开。
>
> **Android 提示**：安装 APK 时需要在系统中允许「安装未知应用」。官方 release 使用固定的维护者签名密钥，后续版本可直接覆盖安装。

## 它在做什么

云墨博客工作台直接管理写作分支里的 Markdown 文件。你的博客仍然由 Hexo 和 GitHub Actions 构建，管理台只负责**把「写文章」这件事变得顺手**。

- **本地优先的写作**：文章、草稿、分类、标签和同步记录保存在本机 IndexedDB；断网也可以继续写。
- **文章管理**：新建、编辑、删除、草稿 / 发布切换、搜索、筛选、排序、按标题生成拼音 slug。
- **Markdown 编辑器**：编辑 / 预览 / 分栏、实时渲染、工具栏、字数与预计阅读时间、`Ctrl/⌘ + S`。
- **分类与标签**：从文章自动汇总，支持重命名、合并、删除，并批量应用到本地文章。
- **图片上传**：从相册选择或拖入图片，自动转 WebP 并上传到写作分支，插入 Markdown；也可插入图片链接。
- **一键同步**：把本地的创建、修改、移动、删除合并成**一个原子 Git 提交**，再读取远端变化。
- **冲突保护**：两边同时修改同一篇文章时不会静默覆盖，冲突会留在同步中心等你选择。
- **只读模式**：不填写令牌也能读取公开仓库的文章；本地修改会保留，但不会上传。
- **备份与迁移**：导出完整 JSON 备份或 Markdown 压缩包，导入备份恢复本机数据；备份不包含访问令牌。
- **双端体验**：Windows 桌面与 Android 手机共用响应式界面；桌面支持原生菜单、快捷键、系统安全存储，Android 支持硬件返回键、Keystore 和下载目录导出。
- **外观**：纸张浅色、深夜墨色，或跟随系统。

## 工作方式

默认连接的博客是 [`YUNMO-universe/yunmo-universe.github.io`](https://github.com/YUNMO-universe/yunmo-universe.github.io) 的 `source` 分支，文章目录为 `source/_posts`，草稿目录为 `source/_drafts`，图片上传目录为 `source/images/studio`。

```text
写作（本地 IndexedDB）
        │
        ▼
一次同步
  ├─ 读取 source 分支的最新目录树
  ├─ 按 blob SHA 检测远端是否变化
  ├─ 通过 Git Data API 创建 blobs / tree / commit
  ├─ 更新 source 分支引用（一次原子提交）
  └─ 再拉取远端，更新本地副本与冲突
        │
        ▼
GitHub Actions（原博客已有）
  └─ Hexo build → main 分支 → GitHub Pages
```

管理台不会直接改动生成后的 `main` 分支，也不会修改 `_config.yml` 或主题配置。它只读写写作分支里的 Markdown 与图片。

### 首次使用

1. 打开应用。未填写令牌时，它会以只读方式拉取公开仓库的文章。
2. 要提交本地修改，请到 **设置 → 访问令牌** 填写一个能访问博客仓库的 GitHub 令牌。
3. 推荐使用 **Fine-grained personal access token**：
   - 仅选择 `YUNMO-universe/yunmo-universe.github.io` 这一个仓库
   - Repository permissions → **Contents: Read and write**
4. 保存后，在文章编辑页点击「同步到博客」，或在同步中心点击「立即同步」。

如果使用经典令牌，需要 `repo` 权限。公开仓库的匿名读取有每小时 60 次 API 限额，填写令牌后是 5,000 次。

令牌在 Windows 上保存在系统安全存储（DPAPI）中，在 Android 上使用 Android Keystore 加密保存；它只会发送给 `api.github.com`，不会写入备份文件。

## 界面预览

> 以下截图使用演示数据，仅用于展示界面与交互。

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

官方 Android v1.0.1 APK 使用维护者保存在本地的发布密钥签名；Windows 1.0.0 安装包同样使用固定维护者密钥；源码仓库不包含这些私钥。社区自行构建的 APK 需要使用自己的签名密钥，不能直接覆盖官方安装。

### 测试与验证

```bash
npm run test:unit       # 20 个单元测试
npm run preview -- --host 127.0.0.1 --port 4173
npm run test:ui         # 本地 UI 流程（读取公开博客、编辑、预览、备份等）
npm run test:github     # 真实 GitHub 读写集成测试；会创建并删除一个临时私有仓库
npm run screenshots     # 用演示数据重新生成 docs/screenshots
```

`test:ui`、`test:github`、`screenshots` 需要先启动 `npm run preview`。`test:github` 需要设置 `GITHUB_TOKEN`，并会使用该令牌创建一个临时私有仓库，测试完成后删除。不要在不信任的环境中运行它。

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
│  ├─ lib/                  # front matter、Markdown、GitHub API、同步算法
│  ├─ store/                # Zustand 状态、IndexedDB、冲突与同步执行
│  ├─ components/           # 设计系统与页面部件
│  ├─ pages/                # 概览、文章、编辑器、分类标签、同步、设置
│  └─ styles/               # 纸张与墨色的设计系统
├─ electron/                # Windows 主进程与 preload
├─ android/                 # Android 原生 WebView 壳与资源
├─ installer/windows/       # NSIS 安装脚本与安装向导图片
├─ assets/                  # 应用图标与品牌资源
├─ scripts/                 # 构建、图标生成、E2E 与截图脚本
├─ tests/                   # 单元测试
├─ docs/                    # 设计文档与截图
└─ .github/workflows/       # CI（单元测试 + Web 构建）
```

## 安全与隐私

- 没有自建后端，也没有遥测；没有令牌时，公开仓库以匿名只读方式访问。
- 令牌只写入当前设备的 Windows 安全存储或 Android Keystore；Web 预览环境才回退到浏览器 localStorage，并会在设置页明确提示。
- 备份 JSON 不包含令牌。
- 渲染 Markdown 预览时使用 DOMPurify 清洗，应用页面设置严格 CSP。
- 桌面端使用 `contextIsolation`、沙箱 preload 和自定义安全协议，禁用页面内跳转；外部链接交给系统浏览器打开。
- Android 只申请 `INTERNET` 权限；文件保存使用 MediaStore Downloads，不申请存储权限。
- 图片上传前会在本地压缩为 WebP（GIF 保留动画）；HTML 上传仅接受常见图片 MIME。

## 已知边界

- 只管理 Markdown 文章与图片，不修改 Hexo 配置、主题、评论系统或生成产物。
- 分类为扁平列表；如果远端文章使用了嵌套分类，当前管理台会把它们展开为扁平分类。请先保留原始文件作为备份。
- 不提供实时多人协作；冲突通过同步中心的显式选择解决。
- Windows 安装程序未做商业代码签名，可能触发 SmartScreen。
- 不提供自动更新；升级请下载新的安装包或 APK。
- Android 依赖系统 WebView；极旧的 WebView 可能导致样式或脚本行为不一致。
- 没有安装到真机 / Windows 机器的自动化测试；仓库包含 Web 与真实 GitHub API 的端到端验证，以及 APK、安装包的结构与签名校验。

## 设计文档

更完整的产品设计、数据模型、同步算法、交互规则、视觉系统、测试与发布流程见 **[docs/DESIGN.md](docs/DESIGN.md)**。

## License

[MIT](LICENSE) © 2026 YunMo

---

<div align="center">
  <sub>为「云墨宇宙」而作 · 记录技术、学习与思考</sub>
</div>
