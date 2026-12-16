# 云墨博客工作台 v1.0.0

**把写作留在本机，把发布交给一次同步。**

> **注意**：v1.0.0 的 Android APK 存在无法保存访问令牌的问题，请 Android 用户使用 [v1.0.1](https://github.com/YUNMO-universe/yunmo-blog-studio/releases/tag/v1.0.1)。Windows 安装包不受影响。

这是云墨博客工作台的第一个正式版本：Windows 与 Android 共用一套本地优先的写作界面和 GitHub 同步引擎。

## 下载

| 平台 | 文件 |
| --- | --- |
| Windows 10+ x64 安装程序 | `YunmoBlogStudio-Setup-1.0.0-win-x64.exe` |
| Windows 10+ x64 便携版 | `YunmoBlogStudio-1.0.0-win-x64-portable.zip` |
| Android 10+ | `YunmoBlogStudio-1.0.0-android.apk` |

## 这个版本包含

- 本地优先的文章库（IndexedDB），支持新建、编辑、删除、搜索、筛选与排序
- Markdown 编辑器：编辑 / 预览 / 分栏、实时预览、格式工具栏、字数与阅读时间
- front matter 识别与保留，拼音文件名，分类与标签批量重命名 / 删除
- 图片上传：自动压缩为 WebP 并上传到写作分支
- 一次同步 = 一个原子 Git 提交；带远端 SHA 检查、冲突检测与冲突解决界面
- 只读模式、访问令牌管理、Windows DPAPI / Android Keystore 安全存储
- 纸张浅色与深夜墨色主题、完整响应式移动界面
- JSON 完整备份、Markdown ZIP 导出与备份恢复
- Windows NSIS 中文安装程序与免安装版；Android 原生 WebView 壳

## 验证

- 20 项单元测试通过
- Playwright 本地 UI 流程通过
- 真实 GitHub 集成测试通过（拉取、创建草稿、一键发布、更新、并发冲突、保留本地并覆盖、图片上传、推送）
- Windows 安装包编译、应用图标、版本资源、安装包结构检查通过
- Android 资源编译 / 链接、Java 编译、D8、zipalign、`apksigner` 签名校验通过

当前构建环境无法启动 Windows 或 Android 真机/模拟器，因此未执行真机安装测试。

## 校验和

```text
53089be47f592c2497c3a881a58e4829cefd89bc6408cd96c5bb5400fa323497  YunmoBlogStudio-Setup-1.0.0-win-x64.exe
3d026e645629b155292946da74dc7721c66ce3cfba3c0fb4e5031525b725d344  YunmoBlogStudio-1.0.0-win-x64-portable.zip
779015266de7784b0370db151ee9812dc5378b4416fbf5e52995b2ad4f5c1ca0  YunmoBlogStudio-1.0.0-android.apk
```

Android APK 签名证书 SHA-256：`793d384f6cc693ecaf5dff9af92ecaeca203046c4476da382619e914f213abd1`。

Windows 安装程序没有商业代码签名证书；首次运行时可能看到 SmartScreen 提示。请核对上面的 SHA-256，或使用免安装版。

## 已知边界

- 只管理 Hexo 写作分支中的 Markdown 与图片，不修改 Hexo 配置和主题。
- 不提供多人实时协作、自动更新、评论、统计或图片库。
- 不执行 Windows / Android 真机自动化测试；建议安装后先在没有重要修改的博客副本上试用。

完整设计见 [docs/DESIGN.md](DESIGN.md)。
