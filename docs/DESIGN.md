# 云墨博客工作台 · 设计文档

版本：1.1.0 · 2026-12

## 1. 背景

「云墨宇宙」是一个由 Hexo 8 与 NexT 主题构建的个人博客。写作源文件在 `source` 分支，GitHub Actions 每次收到该分支的提交后重新生成静态站点，并把结果发布到 `main` 分支。

另一个现有站点「云墨 · 个人站」是手写 HTML 的静态个人站，源码在 `YUNMO-universe/yunmo-site` 的 `master` 分支，由 GitHub Pages 直接发布。它没有 Hexo 的 front matter 和构建链，但同样需要在电脑或手机上反复修改文案、手记与页面结构。

这个工作台要解决的不是「再做一个博客」，而是把两个已有站点的**写作、整理、发布**工作流收拢到一个桌面和移动端都能使用的工具里：

- 不改变博客已有的 Hexo + GitHub Actions 构建方式，也不改变个人站已有的静态部署方式；
- 不依赖额外后端，不把内容锁进专有格式；
- 网络断开时也能继续写；
- 在 Windows 与 Android 上提供一致的体验；
- 任何写操作都要由用户明确发起，并且可以被检查、备份和撤销。

## 2. 设计目标与边界

### 目标

1. 直接编辑 `source/_posts` 与 `source/_drafts` 下的 Markdown，保留无法识别的 front matter。
2. 支持创建、编辑、移动、删除文章，并把这些动作安全地同步到 GitHub。
3. 在不填写令牌时仍能读取公开站点，降低第一次打开的门槛。
4. 把每个同步动作做成一个原子提交，避免「多篇文章只同步了一半」。
5. 对并发修改做冲突检测，不静默覆盖另一端的改动。
6. 所有内容数据、设置与访问令牌都尽可能安全地保存在设备本地。
7. 用一套 Web 核心支撑 Windows 与 Android 两端，降低双端维护成本。
8. 在同一个应用中管理博客与个人站，切换站点时保持各自的内容、日志和连接信息隔离。
9. 让个人站的 HTML 页面也走本地优先编辑、原子提交和冲突保护，而不是绕过版本控制直接修改线上。

### 非目标

- 不替代 Hexo 的构建流程，也不在管理台里运行 Hexo。
- 不提供评论、访问统计、主题编辑或媒体库管理；个人站的 CSS / JS / 图片资源也不在本版的图形化编辑范围内。
- 不提供多人实时协作、自动合并，也不在编辑器里内嵌个人站的实时渲染预览。
- 不做云托管存储；数据在设备与 GitHub 仓库之间流转。
- v1.x 不做自动更新。

## 3. 用户与关键场景

目标用户是两个站点的作者本人，而不是访客或多作者团队。典型场景：

| 场景 | 入口 | 关键动作 |
| --- | --- | --- |
| 打开博客，读一篇旧文章找灵感 | 概览 / 文章 | 本地列表 → 编辑器 |
| 在通勤路上写一段草稿 | Android | 新建文章 → 自动本地保存 → 切换草稿/发布 |
| 给文章加图并发布 | 编辑器 | 图片上传 → 压缩 → 提交 → 同步 |
| 两端的同一篇文章都改了 | 同步中心 | 查看冲突 → 保留本地 / 采用远端 |
| 换了电脑继续管博客 | 设置 → 备份 | 导出 JSON → 导入 → 重新同步 |
| 只想看看线上有没有更新 | 侧栏同步 | 不填令牌，匿名拉取 |
| 更新个人站的「关于」或项目介绍 | 站点切换 → 个人站 → 页面 | 打开 HTML 页面 → 改文案 → 同步 |
| 修改一篇个人站手记 | 个人站页面列表 | 筛选手记 → HTML 编辑器 → 提交 |

## 4. 信息架构

```text
应用
├─ 站点切换：博客 / 个人站
├─ 博客工作区
│  ├─ 概览
│  │  ├─ 今日 / 站点概况
│  │  ├─ 数据卡片（已发布 / 草稿 / 标签 / 待同步）
│  │  ├─ 最近文章
│  │  └─ 同步状态、发布节奏、内容构成
│  ├─ 文章
│  │  ├─ 搜索、状态筛选、排序
│  │  ├─ 列表
│  │  └─ 编辑器
│  │     ├─ 正文（编辑 / 预览 / 分栏）
│  │     ├─ 文章设置（状态、日期、文件名、摘要、分类、标签）
│  │     └─ 同步 / 删除 / 冲突处理
│  ├─ 分类与标签
│  │  ├─ 重命名（合并）
│  │  └─ 删除
│  ├─ 同步中心
│  │  ├─ 需要处理的冲突
│  │  ├─ 等待提交的本地改动
│  │  ├─ 只拉取 / 只推送 / 双向同步
│  │  ├─ 当前连接
│  │  └─ 同步记录
│  └─ 设置
│     ├─ 博客信息
│     ├─ GitHub 连接
│     ├─ 访问令牌
│     ├─ 外观
│     ├─ 备份与迁移
│     └─ 本地数据
└─ 个人站工作区
   ├─ 页面
   │  ├─ 搜索、筛选（全部 / 页面 / 手记 / 待同步）
   │  ├─ 页面与手记列表
   │  └─ HTML 编辑器（源码、本地保存、同步、删除）
   ├─ 同步中心
   │  ├─ 冲突、待提交
   │  ├─ 只拉取 / 只推送 / 同步
   │  └─ 同步记录与连接
   └─ 设置
      ├─ 个人站信息
      ├─ GitHub 连接
      ├─ 共用访问令牌
      ├─ 外观
      └─ 本地数据
```

桌面端使用固定左侧栏，左侧顶部提供「博客 / 个人站」站点切换；移动端使用顶部状态条、站点切换按钮与底部导航。进入文章或个人站页面编辑页时两端都切换为专注模式，隐藏主导航，让正文成为唯一焦点。

## 5. 交互设计

### 5.1 概览

概览不堆叠信息，而是回答三个问题：

- **博客现在的状态是什么？** 四张数据卡：已发布、草稿、标签、待同步。
- **我最近写了什么？** 最近文章列表。
- **它和远端一致吗？** 同步状态卡与上次同步时间。

「把今天，写成一页。」是主视觉，右侧以书法「墨」与朱砂印章作为品牌锚点。这里没有图表库或重型组件，所有视觉语言都来自纸张、墨色与朱砂三种材质。

### 5.2 文章库

- 顶部搜索覆盖标题、摘要、正文、分类、标签。
- 状态筛选为「全部 / 已发布 / 草稿 / 待同步」，并把筛选状态写进 URL，便于分享与刷新。
- 日期列采用「日 + 年月」的编辑式排版，列表使用大片留白。
- 每篇文章同时给出**发布状态**与**同步状态**，避免把「已发布」误解为「已上线」。
- 分类与标签页点击后跳转到带 `tag` / `category` 查询参数的文章列表。

### 5.3 编辑器

编辑器的布局优先级是「标题 → 正文 → 属性」：

- 大标题可换行、自动增高，回车直接进入正文。
- 正文采用 Markdown，工具栏提供粗体、斜体、二级标题、引用、列表、链接、图片和行内代码。
- 编辑、预览、分栏三种模式。桌面端默认编辑，移动端不提供分栏。
- 所有输入都会在约 350ms 内写入本机数据库；没有「保存」按钮，但提供 `Ctrl/⌘ + S` 立即落盘。
- 文章设置默认在桌面右侧常驻，移动端通过顶部「文章设置」按钮进入底部抽屉。
- 标题在未手动改过文件名时自动转拼音 slug；手动修改后不再自动变化。
- 文件名、远端路径、最后同步时间等元信息直接展示，避免「黑盒同步」。

### 5.4 同步中心

同步中心是一个工作队列，而不是设置页：

1. **需要处理**：冲突卡片首先出现，提供「保留本地版本」「采用远端版本」「查看远端」。
2. **等待提交**：本地新增、更新、删除、移动。已删除的文章在这里可以撤销。
3. **同步记录**：成功与失败的原因、提交 SHA（成功时）、时间。
4. **连接信息**：仓库、分支、权限模式、令牌是否存在。

操作分为三种：仅拉取、仅推送、双向同步。没有令牌时只允许拉取；有写入令牌时才会出现提交动作。按钮的 loading 状态与侧栏、顶部状态同步。

### 5.5 设置

设置按「站点信息 → GitHub 连接 → 访问令牌 → 外观 → 备份迁移 → 本地数据」分区。每一区只解释与当前操作相关的后果：

- 修改连接、分支或文章目录会重置文章的远端关联，但不删除本地内容；保存前弹出确认。
- 访问令牌只显示「已保存 / 未填写」，不回显明文；提供替换与移除。
- 主题切换立即生效，不要求再次保存。
- 清空本机文章、恢复备份等破坏性动作必须二次确认。
- 所有平台都会明确说明令牌的存储位置。

### 5.6 个人站工作区

个人站工作区是博客之外的第二个一级工作区，而不是把 HTML 塞进 Markdown 编辑器：

- 左侧顶部的站点切换器在「博客」与「个人站」之间切换。两个工作区各自加载自己的 IndexedDB 数据、连接设置、同步日志和「首次同步」状态。
- 进入个人站后默认看到**页面**列表。它来自仓库中所有 `.html` 文件；根目录页面标记为「页面」，`notes/` 下的页面标记为「手记」。搜索覆盖标题、路径、描述与源码。
- 页面卡片展示 `<title>` 提取的标题、meta description 或可见正文摘要、仓库路径、最近修改时间和同步状态。
- HTML 编辑器以完整源码为单位：标题、结构、内联样式和脚本都在同一个文本区域内。编辑时从 `<title>` 与 meta 重新推导列表标题和摘要，不会擅自改写正文。
- 页面级同步沿用博客的本地优先与冲突模型；删除页面是一个可撤销的墓碑操作。页面路径本身就是远端路径，所以没有「移动」动作。
- 当前不内嵌实时渲染预览，因为个人站的 CSS、字体、Canvas 与相对路径资源都绑定在真实站点上下文里；编辑器提供「打开线上页面」查看 GitHub Pages 上的当前发布版本。
- 个人站设置包含站点信息、仓库/分支/手记目录、共用的访问令牌、外观与本机缓存清理。由于个人站的第一份副本同时是 GitHub 上的 HTML，主题和资源文件仍按仓库中的手写方式维护。

## 6. 视觉系统

### 6.1 颜色

| 角色 | 浅色纸张 | 深夜墨色 |
| --- | --- | --- |
| 页面背景 | `#F3EFE6` | `#111410` |
| 卡片表面 | `#FFFDF9` | `#191E17` |
| 主文字 | `#1F231E` | `#EBE5D9` |
| 次要文字 | `#77796F` | `#929486` |
| 朱砂强调 | `#B4442E` | `#E27A5E` |
| 成功 / 草稿 / 警告 | 绿色 / 中性灰 / 琥珀 | 同色系深色变体 |
| 侧栏 | `#1E231E` | `#0C0F0C` |

侧栏永远保持墨色，形成「工作台」与「纸张」的层次。朱砂只用于主按钮、当前导航标记、标签与印章，避免过度强调。

### 6.2 字体

- 标题：Noto Serif CJK SC / Songti SC / Source Han Serif，强调编辑与书写感。
- 正文与界面：Noto Sans CJK SC / Microsoft YaHei UI / PingFang SC。
- 代码与元数据：JetBrains Mono / Cascadia Code / Consolas。
- 字体不随包分发，优先使用系统字体，减少安装包体积并保持中文渲染质量。

### 6.3 品牌

图标是一枚圆角墨色印章，中间是米白色的「墨」，右下角是朱砂小圆点。界面中的 Logo 使用同样的字形与圆点，但用 CSS 渲染，保持轻量。安装向导、Android 启动图和 Windows 程序图标都从同一份 SVG 派生。

### 6.4 动效与响应式

- 页面进入使用 220–340ms 的轻微上移淡入；卡片 hover 仅上移 2px。
- 动效在 `prefers-reduced-motion` 下关闭。
- 断点：约 980px 切换到移动导航，1180px 收起编辑器侧栏，900px 隐藏分栏，720px 进入单列。
- 所有触控目标至少 36–40px；正文在移动端保持 15px 与 1.9 行高。

## 7. 技术架构

```mermaid
flowchart TB
  subgraph Web["共享 Web 核心 · React 19 + TypeScript + Vite"]
    UI["页面、布局与站点切换"]
    Blog["博客状态层\nMarkdown / front matter"]
    Site["个人站状态层\nHTML pages"]
    DB[("IndexedDB\nposts / pages 与各自 meta")]
    Sync["两套同步引擎\npush + pull + 冲突"]
    MD["Markdown 渲染\nmarkdown-it + DOMPurify"]
    UI --> Blog
    UI --> Site
    Blog <--> DB
    Site <--> DB
    Blog --> Sync
    Site --> Sync
    UI --> MD
    MD --> UI
  end

  subgraph Win["Windows · Electron 45"]
    Proto["app:// 安全静态协议"]
    Preload["沙箱 preload\ncontextBridge"]
    Main["主进程\n窗口 / 菜单 / IPC"]
    Safe["safeStorage\nDPAPI"]
    Proto --> UI
    Preload --> UI
    Main --> Preload
    Main --> Safe
  end

  subgraph And["Android · 原生 Activity"]
    WV["WebView\nasset 拦截 https://appassets..."]
    Bridge["JavascriptInterface\nYunmoNative"]
    KS["Android Keystore"]
    FS["MediaStore Downloads"]
    WV --> UI
    Bridge --> UI
    Bridge --> KS
    Bridge --> FS
  end

  Sync <-->|"GitHub REST API\nJSON / Base64"| GH["github.com\n博客 writing 分支"]
  GH --> Actions["GitHub Actions\nHexo build"]
  Actions --> Pages["main 分支\nGitHub Pages"]
  Sync <-->|"GitHub REST API"| SiteGit["github.com\n个人站 master 分支"]
  SiteGit --> SitePages["GitHub Pages\n静态个人站"]
```

### 7.1 为什么是 Web 核心 + 原生壳

- 两端业务逻辑只有一份，避免文章解析、Markdown 和同步算法各写两遍。
- Windows 端用 Electron 45，换来成熟的 Chromium 渲染、系统安全存储、原生文件对话框和 NSIS 打包。
- Android 端没有使用 Capacitor 等额外运行时，而是一个约 500 行的原生 Activity：拦截 `https://appassets.androidplatform.net` 的请求，直接从 APK 的 `assets/www` 返回文件，因此 WebView 拥有稳定的 HTTPS origin，IndexedDB 与 localStorage 不会受 `file://` 限制。
- 两端使用同一份 `dist/`，通过 `app://bundle`（桌面）或自定义 HTTPS origin（Android）加载。

### 7.2 数据模型

```ts
type PostStatus = 'draft' | 'published';

interface Post {
  id: string;
  slug: string;
  title: string;
  description: string;
  content: string;
  date: string;       // 本地时间，YYYY-MM-DDTHH:mm
  updated: string;
  categories: string[];
  tags: string[];
  status: PostStatus;
  extra: Record<string, unknown>;  // 不认识的 front matter，原样保留
  slugManual: boolean;
  deleted: boolean;    // 删除墓碑，等待同步
  dirty: boolean;      // 本地有未提交修改
  remotePath?: string;
  remoteSha?: string;  // 上一次同步时远端的 blob SHA
  lastSyncedAt?: string;
  conflict?: PostConflict;
  localRev: number;    // 每次用户编辑递增，保护同步期间的并发编辑
  source: 'local' | 'github' | 'backup';
}

interface StaticPage {
  id: string;
  path: string;        // 仓库内路径，例如 notes/hello-yunmo.html
  title: string;       // 从 <title> 推导
  description: string; // 从 meta description 推导
  content: string;     // 完整 HTML 源码
  updated: string;
  dirty: boolean;
  deleted: boolean;
  remoteSha?: string;
  lastSyncedAt?: string;
  conflict?: PostConflict;
  createdAt: string;
  localRev: number;
  source: 'local' | 'github' | 'backup';
}
```

- Markdown 文件里的 YAML front matter 使用 `js-yaml` 的 `JSON_SCHEMA` 解析，日期保持字符串形态，避免时区漂移。
- 无法识别的字段保留在 `extra` 中，写出时放在已知识别字段之后。
- 草稿位于 `_drafts`，已发布位于 `_posts`；文件的移动就是状态的移动。
- 博客与个人站使用两个独立的 IndexedDB：博客数据库保留 `posts` / `meta`，个人站数据库使用 `pages` / `meta`。设置、日志、同步时间与首次启动标记存在各自的 `meta` 中；访问令牌不进入任何一个数据库。
- 个人站页面没有 front matter、分类或状态；`path` 就是远端文件路径。标题与摘要只用于列表和旧版本查看，用户编辑时不会自动重写页面结构。

### 7.3 同步算法

所有网络写入走 GitHub REST API，没有自建服务器。写入分两步：先构建一棵指向当前分支树的 Git Tree，再创建一个提交并更新分支引用。

```mermaid
sequenceDiagram
  participant App as 管理台
  participant API as GitHub API
  App->>API: GET /branches/{branch}
  API-->>App: head SHA + tree SHA
  App->>API: GET /git/trees/{tree}?recursive=1
  API-->>App: 所有 blobs 的路径与 SHA
  Note over App: planPush：对比 local.remoteSha 与远端树
  alt 无冲突
    App->>API: POST /git/trees（base_tree + 新内容/删除）
    API-->>App: 新 tree SHA
    App->>API: POST /git/commits
    API-->>App: 新 commit SHA
    App->>API: PATCH /git/refs/heads/{branch}
    API-->>App: 更新成功
  else 有冲突
    Note over App: 不提交任何文件，把冲突留在本地
  end
  App->>API: GET 最新目录树与文章
  API-->>App: 拉取更新
```

#### 推送（planPush）

1. 读取当前分支 head 与递归 tree。
2. 对每个待提交文章：
   - 新文章：目标路径必须不存在；
   - 修改：远端目标 blob 的 SHA 必须等于 `remoteSha`；
   - 移动/改文件名/切换草稿状态：旧路径的 SHA 必须匹配，新路径必须不存在。旧路径的删除与新路径的写入放进同一个 tree。
   - 删除：旧路径存在且 SHA 匹配；如果远端文件已自行消失，则视为删除成功。
3. 所有可提交动作合并成一个 tree；冲突动作完全不参与这次写入。
4. 一次 `POST /git/trees` + 一次 `POST /git/commits` + 一次 `PATCH /git/refs`。更新引用使用 `force: false`，分支被其他人移动时不会强推。
5. 提交成功后，只有本地 `localRev` 没有在同步期间发生变化的文章才会被清掉 `dirty`；同步期间继续写的字仍然是待同步状态。

#### 拉取（planPull）

1. 递归读取类目路径下的 `.md` 直接子文件，跳过 `README.md` 脚手架文件。
2. 对每个远端文件：
   - blob SHA 未变：不动本地；
   - 变了但本地干净：拉取最新内容并更新；
   - 变了且本地脏：标记冲突。
3. 本地文章在远端消失：
   - 本地干净：从本地移除；
   - 本地有修改：标记为「远端已删除」冲突；
   - 本地是等待删除的墓碑：清理。
4. 远端出现同名文章但本地已有同名新文章：标记 `path-exists` 冲突。
5. 所有冲突都会带上远端内容（如果存在）供「查看远端」使用。

#### 冲突状态

| 类型 | 本地状态 | 远端状态 | 可选操作 |
| --- | --- | --- | --- |
| `modified` | 有修改 | 同路径被修改 | 保留本地 / 采用远端 / 查看远端 |
| `deleted` | 有修改 | 文件已删除 | 重新发布本地 / 接受远端删除 |
| `path-exists` | 本地新文章 | 远端已有同名文件 | 用本地覆盖 / 采用远端 |
| `delete-modified` | 本地等待删除 | 远端被修改 | 仍然删除 / 恢复远端版本 |

解决冲突只是把选择写回本地状态，不会立刻提交到 GitHub；下一次同步才会产生提交。这样每次网络写入都是用户可见、可取消的。

#### 个人站同步（planStaticPush）

个人站复用同一棵 Git Tree 提交链路，但文件模型更直接：

1. 读取 `master`（或用户配置的分支）的递归 tree，只挑选 `.html` / `.htm` 文件，排除 `node_modules/` 与仓储中不会推送的文件。
2. 对每个本地页面：
   - 修改：远端路径的 blob SHA 必须等于 `remoteSha`，否则留下 `modified` 冲突；
   - 删除：远端文件必须仍与 `remoteSha` 匹配，否则留下 `delete-modified` 冲突；
   - 新建（接口支持，当前 UI 不提供）：路径必须不存在，否则留下 `path-exists` 冲突。
3. 本地新建、修改和删除合并到一个 tree，一次提交。路径即文件路径，因此不存在博客的「草稿移动到文章」这一移动动作。
4. 拉取会扫描远端 HTML，按路径匹配本地页面；本地脏而远端也变、或本地脏而远端被删时保留冲突。其余情况更新或移除本地副本。
5. 个人站不解析 YAML，不重写 HTML；标题与摘要只是读取 `<title>`、`meta` 和可见正文的派生值。

当前个人站工作区不提供新建页面的 UI：新增 HTML 文件仍在仓库中完成，同时需要维护手记列表和导航链接。这样避免管理台擅自猜解或重排站点母版。


### 7.4 本地保存与并发编辑

- 编辑输入即时写入 Zustand，约 350ms 后批量写入 IndexedDB。
- `localRev` 在每次用户修改时增加。同步执行期间如果用户继续输入，提交成功后对比 `localRev`，保持较新的本地修改为 `dirty`。
- 个人站页面使用同样的约 350ms 写入节奏与 `Ctrl/⌘ + S`，在编辑器内提供「打开线上页面」作为发布版本的参照。
- 页面隐藏、Android `onPause`、Electron 关闭前都会触发 flush。
- 浏览器 / WebView 关闭后仍可从 IndexedDB 恢复全部文章和未完成的同步状态。

### 7.5 安全设计

| 面 | 措施 |
| --- | --- |
| 令牌存储 | 一个本机 GitHub 令牌由两个工作区共用；Windows：`safeStorage` + 用户目录加密文件；Android：Android Keystore AES-GCM + 私有 SharedPreferences；Web 预览：localStorage（界面明确提示） |
| 令牌传输 | 只发送到 `api.github.com`，不经过任何自建服务；备份不包含令牌 |
| Markdown 渲染 | DOMPurify 清洗，移除危险标签和事件属性；图片仅允许 http(s)、data、blob 等安全协议 |
| 页面 CSP | 构建时注入并同步设置响应头；只允许自身脚本、GitHub API 与 GitHub raw 图片 |
| Electron | `contextIsolation`、`nodeIntegration: false`、沙箱 preload、自定义安全协议、拒绝新窗口、阻止站外导航、默认拒绝所有权限请求 |
| Android | 只申请 `INTERNET`；不使用文件访问权限；资产从 APK 内部提供，不加载任意本地文件；返回键由原生活动和前端模态栈共同处理 |
| 破坏性操作 | 删除、切换仓库/分支、清空本机文章/页面、恢复备份都要求确认；删除远端文章/页面有墓碑和撤销 |

### 7.6 平台外壳

**Windows**

- 主进程通过 `app://bundle` 提供 Web 资源，按扩展名设置 MIME 和 CSP，防止 `file://` 带来的不安全上下文问题。
- 菜单提供新建文章、同步、设置、刷新、缩放、全屏等入口，通过 preload 事件转发到前端。
- `safeStorage` 不可用时会明确报错，不静默降级为明文。
- 窗口位置与大小保存在 `%APPDATA%\YunmoBlogStudio\window-state.json`。
- 关闭窗口只关窗口，应用退出；关闭前保存笔记数据由前端处理。

**Android**

- 一个 `android.app.Activity` 承载 WebView，使用系统主题（无 ActionBar）。
- `shouldInterceptRequest` 对 `https://appassets.androidplatform.net` 提供 APK 内资源；其他请求放行给网络。
- JS bridge 提供：平台信息、加密令牌读写、保存到 Downloads、打开外部链接、系统栏颜色、分享文本。
- 文件选择通过 `ACTION_OPEN_DOCUMENT`，返回多选 URI；不申请存储权限。
- 返回键先交给前端 `window.__yunmoHandleBack()` 关闭模态框，再交给 WebView 历史，最后退出。
- `onPause` 会调用前端 flush。
- 启动屏与自适应图标由同一套 SVG 资源生成。

### 7.7 构建与发布

- **Web**：`tsc -b && vite build`，输出到 `dist/`。
- **Windows**：脚本下载 Electron 45.7.0（npmmirror，校验 SHA-256），组合 `app.asar`，用 `resedit` 写图标与版本信息，NSIS 3 编译安装程序，同时生成 portable zip。
- **Android**：`aapt2` 编译资源，`javac` 编译，R8/D8 生成 DEX，`zipalign` 对齐，`apksigner` 签名并校验。R8 版本独立于 Android SDK，避免旧版 D8 对高版本 JDK 的兼容问题。
- **CI**：每次推送 main / PR 时在 Ubuntu 上运行单元测试和 Web 构建。
- **Release**：安装包上传到 GitHub Releases；README 只链接带版本号的固定资产 URL。

## 8. 测试

| 类型 | 内容 | 结果 |
| --- | --- | --- |
| 单元测试 | front matter 往返、日期、字数、slug、路径、图片预览解析、`planPush` 的 8 种状态、HTML 元数据解析与 `planStaticPush` 的 7 种状态 | 30 项通过 |
| Web 端到端 | 读取公开博客、新建文章、拼音 slug、Markdown 预览、分类/标签、发布切换、图片链接、本地持久化、搜索、分类页、主题、JSON 备份导出/恢复；个人站页面读取、HTML 本地保存与站点切换 | 通过（Playwright） |
| 真实 GitHub 集成（博客） | 临时私有仓库：拉取种子文章、忽略 README、创建草稿、移动到已发布、编辑、远端并发修改导致冲突、保留本地并强制覆盖、图片上传、推送包含图片的文章 | 通过（11 步） |
| 真实 GitHub 集成（个人站） | 临时私有仓库：拉取 HTML、忽略 README、编辑 HTML 并推送、并发修改冲突后保留本地、删除页面并推送 | 通过（8 步） |
| 模态返回键 | 打开模态框 → 调用 `window.__yunmoHandleBack()` → 模态关闭；第二次返回返回 `false` | 通过 |
| Android | `aapt2` 资源编译/链接、Java 编译、D8、zipalign、`apksigner` 签名校验（v3 通过）、APK 内资产检查 | 通过 |
| Windows | Electron 资源修改后图标组、版本信息校验；NSIS 安装包编译；安装包内 `app.asar` 与主程序存在性检查 | 通过 |
| 真机运行 | Windows 10/11 与 Android 10+ 真机上的自动化安装与启动 | 未在本构建环境中执行 |

集成测试分别创建并删除 `yunmo-blog-studio-e2e-*` 与 `yunmo-site-e2e-*` 临时私有仓库，不写入两个真实站点。测试脚本本身不包含任何令牌。

## 9. 已知边界与后续方向

- **嵌套分类**：Hexo 的层级分类会被展开为扁平数组，属于数据模型局限；当前博客使用扁平分类。
- **没有本地图片库**：图片上传后只保留远端引用，本地预览需要联网读取 GitHub raw（公共仓库）。
- **同步是显式的**：没有后台自动同步、没有自动更新，也没有移动端组件（Widget）。
- **固定两个工作区**：当前提供博客与个人站两个工作区，不支持用户自行添加第三、第四个站点 profile。
- **个人站范围**：个人站以 HTML 页面为编辑单位，本版不支持 CSS / JS / 图片资源的可视化编辑，也不提供新建页面及其导航入口的自动维护；页面渲染预览只在 GitHub Pages 上线后可见。
- **未做代码签名**：Windows 安装包和无商业证书的 APK 都可能触发系统安全提示。
- **真机测试缺口**：当前环境无法启动 Windows / Android 模拟器，因此原生壳的运行验证以静态编译、签名和接口检查为主；Web 核心与真实 GitHub API 已有自动化覆盖。
- **后续优先级**：Windows 代码签名 → 真机 smoke test → 个人站新页面模板与导航链接维护 → 静态资源编辑 → 发布前检查（链接、图片、摘要）。

## 10. 发布说明

- Windows 安装包与便携版使用 Electron 45.7.0、NSIS 3.11；v1.1.0 同时包含博客与个人站工作区。
- Android APK 的 `minSdkVersion` 为 29（Android 10），`targetSdkVersion` 为 34；v1.1.0 的 `versionCode` 为 3。
- 官方 APK 证书 SHA-256：`793d384f6cc693ecaf5dff9af92ecaeca203046c4476da382619e914f213abd1`。
- 安装包由本仓库脚本构建，构建脚本与源代码均在 MIT 许可下公开。
