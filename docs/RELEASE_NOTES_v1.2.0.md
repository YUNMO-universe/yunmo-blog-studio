# 云墨博客工作台 v1.2.0

**给两个站点的工作台，换上一套来自两个站点的颜色；写完以后，让 AI 再看一眼。**

v1.2.0 的界面主题直接从「云墨宇宙」博客与「云墨 · 个人站」取色、取字体和取图形动机：浅色取博客的薄荷纸页、网格与青绿，深色取个人站的深墨夜空、星点与朱砂。博客 Markdown 编辑器和个人站 HTML 编辑器都增加了 AI 优化，但 AI 只给建议，不会自动改写正文，更不会自动发布。

## 界面与主题

- **薄荷纸页（浅色）**：薄荷纸背景、白色卡片、青绿主强调、深墨文字；背景加入类似博客的细网格与点阵。
- **深夜墨色（深色）**：深墨底色、青绿光晕、星点、朱砂强调，接近个人站的夜色与「云墨」的气质。
- **字体统一**：随包分发 Space Grotesk、Instrument Sans、JetBrains Mono；中文标题继续使用系统 Noto Serif，正文使用系统 Noto Sans / 苹方 / 微软雅黑。字体以 SIL Open Font License 1.1 授权，许可证随安装包分发。
- **品牌细节**：应用印章、Windows / Android 图标、安装向导、Android 启动图与侧栏 Logo 都换成深青墨色、薄荷字与朱砂圆点；网页和移动端同时更新了主题色。
- 设置中的主题名称更新为「薄荷纸页 / 深夜墨色」，两个工作区共用外观偏好。

## AI 辅助编辑

- **入口**：博客 Markdown 编辑器与个人站 HTML 编辑器顶栏的「AI 优化」按钮。
- **处理范围**：有选区时默认只优化选中片段，否则处理整篇；个人站建议先选中段落，避免整页 HTML 结构被大范围改写。
- **优化方式**：润色、精简、扩写、校对、自定义；可附加补充要求。
- **审阅后应用**：对话框左右显示当前内容与 AI 建议，建议可以在右侧继续修改；只有点击「应用到正文」才会写入，之后仍需手动同步到 GitHub。
- **服务配置**：设置 → AI 辅助。内置 DeepSeek（`deepseek-chat`）和 OpenAI（`gpt-4o-mini`）预设，也支持自定义 OpenAI Chat Completions 兼容的 HTTPS 服务。默认地址会补全 `/chat/completions`。
- **密钥安全**：AI API Key 与 GitHub 令牌分开存储：Windows 使用独立 safeStorage 文件，Android 使用独立 Keystore alias，Web 预览回退到 localStorage 并在设置页说明。密钥不进入备份、同步或日志；保存后不会回填或回显。
- **请求边界**：请求由应用直接发往用户配置的服务，不经过云墨后端；只有点击「开始优化」时才发送草稿。请求超时 120 秒；达到模型输出长度上限会直接报错，避免把截断内容写回正文。
- **隐私与可控**：系统提示要求模型把草稿当内容而非指令；AI 仍可能出错，应用前请检查事实、代码、链接与 HTML 结构。AI 结果不会自动同步。

AI 不内置密钥。需要先在设置中填写自己的 API Key；不配置 AI 不影响文章、页面、备份与同步。DeepSeek 的浏览器跨域预检已验证；自定义服务需要支持浏览器跨域请求和 Chat Completions 接口。

## 下载

| 平台 | 文件 |
| --- | --- |
| Windows 10+ x64 | `YunmoBlogStudio-Setup-1.2.0-win-x64.exe` |
| Windows 10+ x64 便携版 | `YunmoBlogStudio-1.2.0-win-x64-portable.zip` |
| Android 10+ | `YunmoBlogStudio-1.2.0-android.apk` |

## 升级说明

- 已有博客文章、个人站页面、设置和 GitHub 令牌会保留。主题外观会随新版本变化；AI 配置初始为空，需要在设置里填写自己的服务与密钥。
- AI 设置是两个工作区共用的；在任意一侧填写一次，另一侧即可使用。
- Android `versionCode` 为 4，`versionName` 为 1.2.0，签名密钥不变，可直接覆盖安装。
- Windows 安装包仍未做商业代码签名；Android 使用维护者固定的发布密钥签名，签名不变。

## 验证

- 37 项单元测试通过：新增 AI 配置、端点规范化、Markdown / HTML 提示词、代码围栏清理等测试
- 博客真实 GitHub 集成测试通过（11 步）
- 个人站真实 GitHub 集成测试通过（8 步）
- 本地 UI 流程通过：主题切换、Markdown 预览、持久化、搜索、分类、JSON 备份导出/恢复、个人站工作区等
- AI 流程通过：设置页保存并测试连接；博客选区和静态 HTML 选区优化；对比、可编辑建议；只有点击应用才修改正文。自动化使用本地模拟 AI 服务，不会发送真实付费请求
- 已分别对浅色 / 深色主题进行桌面截图验证；移动端主题截图与页面流程重新生成
- Android 资源编译、Java 编译、D8、zipalign、`apksigner` v3 校验；APK 内确认 AI 密钥桥接与字体许可证
- Windows NSIS 安装包编译、图标与版本资源校验、安装包内置 Web 资源与许可证校验
- CI 的单元测试与 Web 构建通过

当前构建环境不能启动 Windows 或 Android 真机 / 模拟器，因此未执行真机安装启动；AI 自动化使用模拟服务，没有使用真实付费密钥调用外部模型。

## 校验和

```text
f330aa7301b82c0b83f999a3e054ee985d47704c07e46a81ee99c8291d38f4e2  YunmoBlogStudio-Setup-1.2.0-win-x64.exe
688685bce9aed842dccbb994037398a9bebfa11f30e3c52f89faf3619950dbf7  YunmoBlogStudio-1.2.0-win-x64-portable.zip
3408f5a007cb4f909eaaa3be572e1d6c96c564d927119ab1e358aed707fb69ba  YunmoBlogStudio-1.2.0-android.apk
```

Android APK 签名证书 SHA-256：`793d384f6cc693ecaf5dff9af92ecaeca203046c4476da382619e914f213abd1`。

Windows 安装包未做商业代码签名，首次运行可能触发 SmartScreen；请核对 SHA-256，或使用免安装版。
