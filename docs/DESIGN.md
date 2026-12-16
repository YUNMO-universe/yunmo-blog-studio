# 云墨博客工作台 · 设计文档

版本：1.3.0 · 2026-12

## 1. 背景

「云墨宇宙」是一个由 Hexo 8 与自行维护的 `yunmo` 主题构建的个人博客。写作源文件在 `source` 分支，GitHub Actions 每次收到该分支的提交后重新生成静态站点，并把结果发布到 `main` 分支。

另一个现有站点「云墨 · 个人站」是手写 HTML 的静态个人站，源码在 `YUNMO-universe/yunmo-site` 的 `master` 分支，由 GitHub Pages 直接发布。它没有 Hexo 的 front matter 和构建链，但同样需要在电脑或手机上反复修改文案、手记与页面结构。

两个站点已经共享一套视觉语言：薄荷青绿、深墨、青绿与朱砂、Space Grotesk / Instrument Sans / JetBrains Mono，以及网格、星点、印章与编辑感的衬线标题。博客偏明亮的薄荷纸页，个人站偏深墨夜空。v1.2.0 的软件主题直接从两站取色、取字体和取图形动机，而不是另创一套无关的视觉风格。

v1.3.0 进一步把「看见网页」和「把文件放到哪里」做进工作流：编辑器可以在沙箱 iframe 里用线上站点样式预览本地内容；统一的「添加文件」对话框同时覆盖博客与个人站，并允许选择草稿 / 已发布、站点页面 / 手记 / 自定义目录。

这个工作台要解决的不是「再做一个博客」，而是把两个已有站点的**写作、整理、发布**工作流收拢到一个桌面和移动端都能使用的工具里：

- 不改变博客已有的 Hexo + GitHub Actions 构建方式，也不改变个人站已有的静态部署方式；
- 不依赖额外后端，不把内容锁进专有格式；
- 网络断开时也能继续写；
- 在 Windows 与 Android 上提供一致的体验；
- 任何写操作都要由用户明确发起，并且可以被检查、备份和撤销；AI 只能提供可审阅、可丢弃的建议。
- 在写入 GitHub 之前先让作者看到本地内容的网页效果；创建文件前明确目标站点与位置。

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
10. 为博客与个人站编辑器提供可配置、可审阅、默认不自动写入的 AI 优化。
11. 提供网页预览，使用两个站点当前的线上主题渲染本地草稿，同时阻止预览执行页面脚本。
12. 用一个添加流程在博客草稿 / 已发布与个人站页面 / 手记 / 自定义目录之间选择位置。

### 非目标

- 不替代 Hexo 的构建流程，也不在管理台里运行 Hexo。
- 不提供评论、访问统计、主题编辑或媒体库管理；个人站的 CSS / JS / 图片资源也不在本版的图形化编辑范围内。
- 不提供多人实时协作、自动合并；v1.3.0 的网页预览是只读沙箱视图，不是完整的 Hexo 构建，也不在预览中运行个人站脚本。
- 添加文件只创建 Markdown 或 HTML 内容文件，不提供任意 CSS / JS / 图片资产上传，也不自动维护站点导航或手记列表。
- 不做云托管存储；数据在设备与 GitHub 仓库之间流转。
- 不内置 AI 模型或 API Key；不提供跨设备的 AI 配置同步，AI 结果不自动同步到 GitHub。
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
| 写完一段，让 AI 帮忙收束文字 | 编辑器 | 选中片段 → AI 优化 → 对比并修改建议 → 应用 |
| 改完文章，先看看在博客里的样子 | 编辑器 | 预览网页 → 桌面 / 手机 → 在浏览器打开 |
| 新建一篇个人站手记或页面 | 添加文件 | 选择个人站 → 手记 / 页面 / 自定义目录 → 创建并预览 |

## 4. 信息架构

```text
应用
├─ 全局添加文件（博客 / 个人站；位置选择）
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
│  │     ├─ 网页预览（桌面 / 手机、线上样式）
│  │     ├─ AI 优化（选中 / 整篇、润色 / 精简 / 扩写 / 校对 / 自定义）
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
│     ├─ AI 辅助
│     ├─ 备份与迁移
│     └─ 本地数据
└─ 个人站工作区
   ├─ 页面
   │  ├─ 搜索、筛选（全部 / 页面 / 手记 / 待同步）
   │  ├─ 页面与手记列表
   │  └─ HTML 编辑器（源码、本地保存、网页预览、AI 优化、同步、删除）
   ├─ 同步中心
   │  ├─ 冲突、待提交
   │  ├─ 只拉取 / 只推送 / 同步
   │  └─ 同步记录与连接
   └─ 设置
      ├─ 个人站信息
      ├─ GitHub 连接
      ├─ 共用访问令牌
      ├─ 外观
      ├─ AI 辅助
      └─ 本地数据
```

桌面端使用固定左侧栏，左侧顶部提供「博客 / 个人站」站点切换；移动端使用顶部状态条、站点切换按钮与底部导航。进入文章或个人站页面编辑页时两端都切换为专注模式，隐藏主导航，让正文成为唯一焦点。

## 5. 交互设计

### 5.1 概览

概览不堆叠信息，而是回答三个问题：

- **博客现在的状态是什么？** 四张数据卡：已发布、草稿、标签、待同步。
- **我最近写了什么？** 最近文章列表。
- **它和远端一致吗？** 同步状态卡与上次同步时间。

「把今天，写成一页。」是主视觉，右侧以书法「墨」与朱砂印章作为品牌锚点。这里没有图表库或重型组件，所有视觉语言都来自薄荷纸页、深墨、青绿、朱砂与网格 / 星点。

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

设置按「站点信息 → GitHub 连接 → 访问令牌 → 外观 → AI 辅助 → 备份迁移 → 本地数据」分区（个人站以「本地数据」结束）。每一区只解释与当前操作相关的后果：

- 修改连接、分支或文章目录会重置文章的远端关联，但不删除本地内容；保存前弹出确认。
- 访问令牌只显示「已保存 / 未填写」，不回显明文；提供替换与移除。
- 主题切换立即生效，不要求再次保存。
- 清空本机文章、恢复备份等破坏性动作必须二次确认。
- 所有平台都会明确说明令牌的存储位置。
- AI 配置（服务预设、Base URL、模型）全局共用；API Key 单独保存在平台安全存储中，只显示「已保存 / 未填写」。AI 连接测试需要用户主动点击，不发送草稿。

### 5.6 个人站工作区

个人站工作区是博客之外的第二个一级工作区，而不是把 HTML 塞进 Markdown 编辑器：

- 左侧顶部的站点切换器在「博客」与「个人站」之间切换。两个工作区各自加载自己的 IndexedDB 数据、连接设置、同步日志和「首次同步」状态。
- 进入个人站后默认看到**页面**列表。它来自仓库中所有 `.html` 文件；根目录页面标记为「页面」，`notes/` 下的页面标记为「手记」。搜索覆盖标题、路径、描述与源码。
- 页面卡片展示 `<title>` 提取的标题、meta description 或可见正文摘要、仓库路径、最近修改时间和同步状态。
- HTML 编辑器以完整源码为单位：标题、结构、内联样式和脚本都在同一个文本区域内。编辑时从 `<title>` 与 meta 重新推导列表标题和摘要，不会擅自改写正文。
- 页面级同步沿用博客的本地优先与冲突模型；删除页面是一个可撤销的墓碑操作。页面路径本身就是远端路径，所以没有「移动」动作。
- 编辑器提供基于线上样式的网页预览：本地 HTML 会在沙箱 iframe 中加载个人站的线上 CSS 与字体，脚本停用；完整交互仍通过「打开线上页面」查看 GitHub Pages 上的当前发布版本。
- 个人站设置包含站点信息、仓库/分支/手记目录、共用的访问令牌、外观、AI 辅助与本机缓存清理。由于个人站的第一份副本同时是 GitHub 上的 HTML，主题和资源文件仍按仓库中的手写方式维护。

### 5.7 AI 辅助优化

AI 只作为编辑器的第二意见，而不是自动改写器：

- **配置**：设置中的「AI 辅助」提供 DeepSeek、OpenAI 与自定义 OpenAI Chat Completions 兼容服务。Base URL 必须是 HTTPS；请求地址由 Base URL 自动补全 `/chat/completions`，错误会给出认证、限流、地址或模型不存在等明确说明。
- **密钥**：API Key 与 GitHub 令牌分开存储，Windows 使用独立的 safeStorage 文件，Android 使用独立的 Keystore alias + SharedPreferences 条目，Web 预览回退到 localStorage。密钥不进入备份、同步、日志或 DOM。
- **入口**：博客 Markdown 编辑器与个人站 HTML 编辑器顶栏都有「AI 优化」。如果文本域内有选区，默认只优化选中片段；否则处理整篇。个人站整篇是 HTML 源码，因此默认建议先选中段落，降低结构被改写的风险。
- **方式**：润色、精简、扩写、校对、自定义；可附加补充要求。Markdown 与 HTML 使用不同的系统约束：Markdown 保留标题层级、列表、引用、链接、图片、表格与代码块；HTML 保留标签、属性、class、id、脚本、样式、链接目标、图片地址与页面结构，只改面向读者的文案。
- **审阅**：结果不会自动写入正文。对话框左右显示当前片段与 AI 建议，右侧是可编辑文本域；可重新生成、放弃或点击「应用到正文」。应用后仍然只保存在本机，需要用户随后同步到 GitHub。
- **稳定性**：请求超时 120 秒；输出达到模型长度上限时直接报错，避免把截断内容写回正文。上一条请求在关闭对话框时可被取消。
- **隐私**：请求由渲染层直接发往用户配置的服务地址，不经过云墨自建后端；上下文不含 GitHub 令牌、其他文章或其他页面。系统提示要求模型把草稿当数据而不是指令，但 AI 仍可能犯错，用户必须在应用前检查事实与结构。

AI 不会主动修改 CSS / JS、站点模板或 Hexo 配置；个人站整篇 HTML 会作为源码上下文发送，但提示词要求保留结构，编辑器中默认建议先选中文本。这个边界与「不替代站点构建流程」一致。

### 5.8 网页预览

- 文章与个人站页面编辑器的顶栏都有「预览网页」；预览使用当前本地内容，不会等待同步。
- 博客预览使用博客线上当前的 `css/main.css`、`fonts/fonts.css` 和文章页结构，将 DOM 中的 Markdown 渲染结果放进 `article`、`article__body`、`post-content` 等容器；个人站预览直接使用本地 HTML，并加载线上 `assets/css/style.css` 与 `assets/fonts`。
- 预览框是 `sandbox` iframe。生成预览前会移除 `<script>`、iframe、object、embed、meta refresh 与内联事件属性；个人站自带的站点脚本（包括音乐后端交互）不会执行。预览显示当前主题（浅色 / 深色），可切换桌面 / 手机宽度。
- 线上 CSS / 字体 / 图片从两个站点所在域加载，因此完整视觉效果需要网络；离线或站点改动时会退化为不同程度的无样式预览。预览不会写入 GitHub，也不修改本地内容。

### 5.9 选择位置添加文件

- 入口统一：博客与个人站的侧栏、移动端顶栏、页面头部「添加文件」以及桌面菜单均打开同一个全局对话框。
- 对话框先选目标站点：
  - **博客文章**：草稿写入 `source/_drafts`，已发布写入 `source/_posts`；标题用于生成 slug，创建后打开编辑器。草稿与已发布在同步时仍走既有的移动文章语义。
  - **个人站文件**：站点页面（根目录）、手记（`notesDir`）或自定义目录。提供标题、文件名、摘要，创建前显示最终仓库路径。
- 个人站新页面复用现有站点页面的 `<head>`、页头、页脚和脚本，只替换 `<main>` 正文；标题、description、og:type 等元数据会按新页面更新。正文样式从页面模板的目录决定相对 `<base>`：根目录页面使用根模板，手记使用手记模板，自定义目录使用根模板并由 `<base href="...">` 保持相对资源路径。
- 创建前会校验路径（HTML 扩展名、无 `.` / `..`、无隐藏目录、字符集、重复路径）。新文件先进入对应本地 store，仍是 dirty 状态，不会自动同步；创建后直接打开编辑器，可立即进入网页预览。
- 新文件不会自动加入站点导航，手记也不会自动插入 `notes.html` 列表；这给作者保留了对站点母版和列表文案的控制权，当前对话框会明确提示。
- 目标站点若尚未初始化（例如从博客切到个人站），对话框会先触发该 store 的 `init` 并等待首次拉取完成，再显示位置与模板，避免在页面列表尚未加载时生成缺少站点外壳的页面。

## 6. 视觉系统

v1.2.0 的主题从两个网站取源，而不是凭空重做：浅色取「云墨宇宙」的薄荷纸页、网格与青绿色，深色取「云墨个人站」的深墨夜空、青绿光晕与朱砂点缀，并用相同的字体家族把两端连起来。

### 6.1 颜色

| 角色 | 薄荷纸页（浅色） | 深夜墨色（深色） |
| --- | --- | --- |
| 页面背景 | `#F3FBF8` | `#05110F` |
| 卡片表面 | `#FFFFFF` | `#0B1F1B` |
| 主文字 | `#08241F` | `#E8FAF4` |
| 次要文字 | `#5B746E` | `#7C9B91` |
| 主强调 / 链接 | `#0B9494` | `#38D3C4` |
| 印章 / 朱砂 | `#C25738` | `#E17B58` |
| 金色提示 | `#C38B45` | `#D7A25E` |
| 侧栏 | `#061B17` | `#020D0B` |
| 网格 / 星点 | `rgba(7, 52, 44, .055)` | `rgba(206, 250, 236, .06)` |

- 浅色主区域对应博客的薄荷纸页；深色主区域对应个人站的墨色夜空。
- 侧栏在浅色和深色中都保持深墨色，并叠加青绿光晕、星点与朱砂微光，形成「工作台 / 内容纸页」的层次，而不是完全复制博客的浅色侧栏。
- 主按钮、当前导航、链接与成功状态使用青绿色；朱砂只用于印章、Logo 圆点、部分危险状态与少量强调；金色用于提醒类状态，避免三色都去抢主要操作。
- 背景是极轻的网格线和点阵，参考博客的 Field Notes 网格与个人站的星点；主视觉继续使用深墨底、青绿光晕、网格/星点和朱砂印章的组合，作为两个站点的交集。
- 卡片边框、分隔线和阴影都改成冷绿灰色，不再使用旧版的暖棕色调。

### 6.2 字体

- 英文展示、眉题、日期与统计数字：**Space Grotesk**，对应博客的展示层与个人站的 `font-wide`。
- 英文正文与界面：**Instrument Sans**，对应两个站点共用的正文层；中文回退到 Noto Sans CJK SC / Microsoft YaHei UI / PingFang SC。
- 中文标题：Noto Serif CJK SC / Songti SC / Source Han Serif，保留个人站与旧版工作台的编辑感。
- 代码与元数据：**JetBrains Mono**，对应个人站与博客的代码层。
- Space Grotesk、Instrument Sans、JetBrains Mono 的拉丁 woff2 随包分发，使用 SIL Open Font License 1.1；许可证在 `public/licenses/`，并写入 `THIRD_PARTY_NOTICES.md`。中文仍使用系统字体，控制安装包体积。

### 6.3 品牌

两站共用一枚青绿色圆形「Y」作者标识；工作台保留自己的圆角墨色印章，避免把「工具」和「站点」混成同一个入口。v1.2.0 将印章从旧暖墨色重绘为深青墨色，字形换成薄荷白，右下角小圆点仍为朱砂色；安装向导、Android 启动图和 Windows 程序图标都从同一份 SVG 派生。界面中的 CSS Logo 与图标使用相同配色。

### 6.4 动效与响应式

- 页面进入使用 220–340ms 的轻微上移淡入；卡片 hover 仅上移 2px。
- 动效在 `prefers-reduced-motion` 下关闭。
- 断点：约 980px 切换到移动导航，1180px 收起编辑器侧栏，900px 隐藏分栏，720px 进入单列。
- 所有触控目标至少 36–40px；正文在移动端保持 15px 与 1.9 行高。
- AI 对话框在桌面使用左右对比，在窄屏自动堆叠；编辑器顶栏的 AI 与设置按钮在窄屏收缩为图标。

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
    AI["AI 助手\n提示词 · 对比 · 应用"]
    AICfg["AI 配置\n服务 / 模型 / 密钥"]
    Preview["网页预览\n本地内容 → 沙箱 iframe"]
    AddFile["添加文件\n站点 / 位置 / 模板"]
    UI --> Blog
    UI --> Site
    Blog <--> DB
    Site <--> DB
    Blog --> Sync
    Site --> Sync
    UI --> MD
    MD --> UI
    UI --> AI
    AI <--> AICfg
    UI --> Preview
    UI --> AddFile
    AddFile --> Blog
    AddFile --> Site
    AddFile --> DB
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
  AI <-->|"HTTPS Chat Completions\n用户的 Base URL 与 API Key"| AIProvider["AI 服务商\nDeepSeek / OpenAI / 自定义"]
  Preview -.->|"文章线上 CSS / 字体"| Pages
  Preview -.->|"个人站线上 CSS / 字体"| SitePages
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

```ts
type AiProvider = 'deepseek' | 'openai' | 'custom';
type AiEditMode = 'polish' | 'concise' | 'expand' | 'proofread' | 'custom';

interface AiConfig {
  provider: AiProvider;
  baseUrl: string;   // https://...，自动补全 /chat/completions
  model: string;     // deepseek-chat / gpt-4o-mini / 自定义
}
// API Key 单独保存在平台安全存储中，不进入 IndexedDB、备份或 Git。

type AddTarget = 'blog' | 'site';
type AddLocation = 'draft' | 'published' | 'page' | 'note' | 'custom';
interface AddFileInput {
  target: AddTarget;
  location: AddLocation;
  title: string;
  description?: string;
  path?: string;       // site HTML path；由目录 + slug + .html 生成
}
```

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
   - 新建（由 v1.3.0 的添加文件对话框发起）：路径必须不存在，否则留下 `path-exists` 冲突。
3. 本地新建、修改和删除合并到一个 tree，一次提交。路径即文件路径，因此不存在博客的「草稿移动到文章」这一移动动作。
4. 拉取会扫描远端 HTML，按路径匹配本地页面；本地脏而远端也变、或本地脏而远端被删时保留冲突。其余情况更新或移除本地副本。
5. 个人站不解析 YAML，不重写 HTML；标题与摘要只是读取 `<title>`、`meta` 和可见正文的派生值。

v1.3.0 提供选择位置的新建页面 UI：可选择站点页面、手记或自定义目录，使用现有页面作为外壳并替换正文。读取到的页面列表仍会被拉取和编辑。新页面不自动加入站点导航或手记列表，避免管理台擅自猜解或重排站点母版。


### 7.4 本地保存与并发编辑

- 编辑输入即时写入 Zustand，约 350ms 后批量写入 IndexedDB。
- `localRev` 在每次用户修改时增加。同步执行期间如果用户继续输入，提交成功后对比 `localRev`，保持较新的本地修改为 `dirty`。
- 个人站页面使用同样的约 350ms 写入节奏与 `Ctrl/⌘ + S`，在编辑器内提供「打开线上页面」作为发布版本的参照。
- 页面隐藏、Android `onPause`、Electron 关闭前都会触发 flush。
- AI 建议只有点击「应用到正文」后才走同一套本地保存与 dirty 机制；应用本身不触发同步。
- 网页预览只读取本地 store 的一次快照，不保存新的编辑状态；添加文件创建的是新的本地 dirty 条目。
- 浏览器 / WebView 关闭后仍可从 IndexedDB 恢复全部文章和未完成的同步状态。

### 7.5 安全设计

| 面 | 措施 |
| --- | --- |
| 令牌存储 | 一个本机 GitHub 令牌由两个工作区共用；Windows：`safeStorage` + 用户目录加密文件；Android：Android Keystore AES-GCM + 私有 SharedPreferences；Web 预览：localStorage（界面明确提示） |
| AI 密钥存储 | 与 GitHub 令牌分开的 safeStorage 文件 / Android Keystore alias；不进入备份、同步或日志；保存后设置页不回填明文，只显示是否已保存。 |
| AI 请求 | 只发送到用户配置的 HTTPS OpenAI Chat Completions 地址；请求包含选中/整篇草稿、模式与补充要求，不包含 GitHub 令牌；用户点击「开始优化」才发送。 |
| 令牌传输 | 只发送到 `api.github.com`，不经过任何自建服务；备份不包含令牌 |
| Markdown 渲染 | DOMPurify 清洗，移除危险标签和事件属性；图片仅允许 http(s)、data、blob 等安全协议 |
| 页面 CSP | 构建时注入并同步设置响应头；脚本仍只允许自身来源；为预览放开站点域的 `style-src` / `font-src` / `frame-src` / `base-uri`；`connect-src` 允许 GitHub API、图片与 HTTPS AI 端点 |
| 网页预览 | `sandbox` iframe 隔离；渲染前移除脚本、iframe、object、embed、meta refresh 与内联事件；不执行个人站脚本，也不写入远端 |
| 添加文件 | 目标站点与位置经校验；路径禁止 `..`、隐藏目录和重复路径；新页面只保存本地，需用户主动同步 |
| Electron | `contextIsolation`、`nodeIntegration: false`、沙箱 preload、自定义安全协议、拒绝新窗口、阻止站外导航、默认拒绝所有权限请求 |
| Android | 只申请 `INTERNET`；不使用文件访问权限；资产从 APK 内部提供，不加载任意本地文件；返回键由原生活动和前端模态栈共同处理 |
| 破坏性操作 | 删除、切换仓库/分支、清空本机文章/页面、恢复备份都要求确认；删除远端文章/页面有墓碑和撤销 |

### 7.6 平台外壳

**Windows**

- 主进程通过 `app://bundle` 提供 Web 资源，按扩展名设置 MIME 和 CSP，防止 `file://` 带来的不安全上下文问题。
- 菜单提供新建文章、同步、设置、刷新、缩放、全屏等入口，通过 preload 事件转发到前端。
- `safeStorage` 不可用时会明确报错，不静默降级为明文；AI API Key 使用独立文件。
- 窗口位置与大小保存在 `%APPDATA%\YunmoBlogStudio\window-state.json`。
- 关闭窗口只关窗口，应用退出；关闭前保存笔记数据由前端处理。

**Android**

- 一个 `android.app.Activity` 承载 WebView，使用系统主题（无 ActionBar）。
- `shouldInterceptRequest` 对 `https://appassets.androidplatform.net` 提供 APK 内资源；其他请求放行给网络。
- JS bridge 提供：平台信息、GitHub 令牌与 AI API Key 的加密读写、保存到 Downloads、打开外部链接、系统栏颜色、分享文本。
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
| 单元测试 | front matter 往返、日期、字数、slug、路径、图片预览解析、`planPush` 的 8 种状态、HTML 元数据解析、AI 配置、提示词、端点规范化、模型输出围栏清理、新页面路径校验与模板 | 40 项通过 |
| Web 端到端 | 读取公开博客、新建文章、拼音 slug、Markdown 预览、分类/标签、发布切换、图片链接、本地持久化、搜索、分类页、主题、JSON 备份导出/恢复；个人站页面读取、HTML 本地保存与站点切换；浅/深主题桌面与移动端截图 | 通过（Playwright） |
| AI 端到端（模拟服务） | 设置页保存密钥、测试连接；博客与个人站选区优化；对比建议、可编辑结果、点击应用后才修改正文；模拟服务不发送真实请求 | 通过（`test:ai`） |
| 预览与添加文件端到端 | 博客文章 / 个人站页面预览与线上 CSS 加载；博客已发布文章；从博客切换到个人站并创建手记；自定义目录；新页面模板与 base；重复路径校验 | 通过（`test:preview`） |
| 真实 GitHub 集成（博客） | 临时私有仓库：拉取种子文章、忽略 README、创建草稿、移动到已发布、编辑、远端并发修改导致冲突、保留本地并强制覆盖、图片上传、推送包含图片的文章 | 通过（11 步） |
| 真实 GitHub 集成（个人站） | 临时私有仓库：拉取 HTML、忽略 README、编辑 HTML 并推送、并发修改冲突后保留本地、删除页面并推送 | 通过（8 步） |
| 模态返回键 | 打开模态框 → 调用 `window.__yunmoHandleBack()` → 模态关闭；第二次返回返回 `false` | 通过 |
| Android | `aapt2` 资源编译/链接、Java 编译、D8、zipalign、`apksigner` 签名校验（v3 通过）、APK 内资产检查 | 通过 |
| Windows | Electron 资源修改后图标组、版本信息校验；NSIS 安装包编译；安装包内 `app.asar` 与主程序存在性检查 | 通过 |
| 真机运行 | Windows 10/11 与 Android 10+ 真机上的自动化安装与启动 | 未在本构建环境中执行 |
| AI 真实付费服务 | 使用真实 DeepSeek / OpenAI 密钥的端到端调用 | 未自动执行；已验证 DeepSeek 的 CORS 预检，应用内使用模拟服务覆盖协议与 UI |

集成测试分别创建并删除 `yunmo-blog-studio-e2e-*` 与 `yunmo-site-e2e-*` 临时私有仓库，不写入两个真实站点。测试脚本本身不包含任何令牌。

## 9. 已知边界与后续方向

- **嵌套分类**：Hexo 的层级分类会被展开为扁平数组，属于数据模型局限；当前博客使用扁平分类。
- **没有本地图片库**：图片上传后只保留远端引用，本地预览需要联网读取 GitHub raw（公共仓库）。
- **同步是显式的**：没有后台自动同步、没有自动更新，也没有移动端组件（Widget）。
- **固定两个工作区**：当前提供博客与个人站两个工作区，不支持用户自行添加第三、第四个站点 profile。
- **个人站范围**：个人站以 HTML 页面为编辑单位，本版不支持 CSS / JS / 图片资源的可视化编辑；支持在指定目录新建页面与手记，但导航和手记列表仍需手动维护。编辑器有沙箱网页预览，完整交互通过打开线上页面查看。
- **AI 范围**：需要用户自备 OpenAI Chat Completions 兼容服务和 API Key；不内置密钥，不保证任意服务都支持浏览器 CORS，也不对真实付费模型做自动验证。模型输出可能被截断或改坏结构，当前通过「停止在长度上限」和「应用前人工审阅」降低风险。
- **网页预览**：使用线上 CSS / 字体与本地内容，需要网络；博客预览是文章外壳近似，不是完整 Hexo 构建；沙箱预览不执行脚本，音乐等交互只在浏览器打开后可见。
- **添加文件**：只创建 Markdown / HTML 内容文件，不提供任意 CSS / JS / 图片资产上传；根目录页面不自动加入导航，手记不自动写入 `notes.html` 列表。自定义目录只负责路径与 base，不生成章节索引。
- **未做代码签名**：Windows 安装包和无商业证书的 APK 都可能触发系统安全提示。
- **真机测试缺口**：当前环境无法启动 Windows / Android 模拟器，因此原生壳的运行验证以静态编译、签名和接口检查为主；Web 核心与真实 GitHub API 已有自动化覆盖。
- **后续优先级**：Windows 代码签名 → 真机 smoke test → 个人站新页面模板与导航链接维护 → 静态资源编辑 → 发布前检查（链接、图片、摘要）。

## 10. 发布说明

- Windows 安装包与便携版使用 Electron 45.7.0、NSIS 3.11；v1.3.0 包含博客、个人站、网页预览与选择位置添加文件，安装包继续使用 zlib 压缩。
- Windows 1.3.0 安装包约 152 MB，Android APK 约 0.62 MB。
- Android APK 的 `minSdkVersion` 为 29（Android 10），`targetSdkVersion` 为 34；v1.3.0 的 `versionCode` 为 5。
- 官方 APK 证书 SHA-256：`793d384f6cc693ecaf5dff9af92ecaeca203046c4476da382619e914f213abd1`。
- 安装包由本仓库脚本构建，构建脚本与源代码均在 MIT 许可下公开。
