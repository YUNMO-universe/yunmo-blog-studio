# 云墨博客工作台 v1.1.0

**两个站点，一个工作台。**

v1.1.0 新增「个人站」工作区：现在可以在同一个应用里切换管理「云墨宇宙」Hexo 博客与「云墨 · 个人站」静态站点。

## 新增

- **站点切换与独立工作区**：左侧切换「博客 / 个人站」；两个站点分别保存在独立的 IndexedDB 中，互不覆盖文章、页面、日志或连接配置。
- **个人站 HTML 页面管理**：读取 `YUNMO-universe/yunmo-site` 的 `master` 分支中的 HTML 页面，按「页面 / 手记 / 待同步」筛选，显示从 `<title>` 与 meta 中提取的标题、摘要和同步状态。
- **HTML 编辑器**：直接编辑完整 HTML 源码，自动保存在本机；支持 `Ctrl/⌘ + S`、Tab 缩进、删除页面、撤销删除和「打开线上页面」。
- **个人站同步**：使用与博客相同的 Git Tree → Commit → Ref 原子提交；支持仅拉取、仅推送、双向同步、冲突中心和最近 40 条日志。
- **冲突处理**：修改、远端删除、路径已存在和删除冲突会保留双方内容，等待用户选择保留本地或采用远端。
- **共用令牌与外观**：两个工作区共用本机 GitHub 访问令牌，Token 存储遵循 Windows DPAPI / Android Keystore；外观偏好也跨站点共享。
- **Android 访问令牌修复**：包含 v1.0.1 的 Android Keystore 随机 IV 修复；Android `versionCode` 为 3，签名密钥不变，可直接覆盖安装。

## 下载

| 平台 | 文件 |
| --- | --- |
| Windows 10+ x64 | `YunmoBlogStudio-Setup-1.1.0-win-x64.exe` |
| Windows 10+ x64 便携版 | `YunmoBlogStudio-1.1.0-win-x64-portable.zip` |
| Android 10+ | `YunmoBlogStudio-1.1.0-android.apk` |

## 升级说明

- 已有博客文章、设置和令牌会保留。个人站工作区首次打开时会以只读方式自动读取公开仓库；填写令牌后可以提交修改。
- 两个仓库都已存在，应用默认连接 `YUNMO-universe/yunmo-universe.github.io` 的 `source` 分支与 `YUNMO-universe/yunmo-site` 的 `master` 分支。
- 推荐 Fine-grained personal access token 同时选择两个仓库，并授予 `Contents: Read and write`。

## 验证

- 30 项单元测试通过（新增 HTML 元数据解析与个人站 `planStaticPush` 测试）
- 博客真实 GitHub 集成测试通过（11 步）
- 个人站真实 GitHub 集成测试通过（8 步）：拉取、HTML 编辑、推送、并发冲突、保留本地、删除页面
- 博客与个人站站点切换、HTML 本地保存、移动端页面与编辑器 smoke test 通过
- Android 资源编译、Java 编译、D8、zipalign、`apksigner` 校验通过
- Windows NSIS 安装包、应用图标与版本资源检查通过
- CI 的单元测试与 Web 构建通过

当前构建环境不能启动 Windows 或 Android 真机/模拟器，因此未执行真机安装启动。个人站不会修改 CSS / JS / 图片资源，也不在应用内新增页面或重排导航链接。

## 校验和

```text
3fd53fbb74d4fb78f471703a96f988da65f5666ec669a2e46c217adafff63c9d  YunmoBlogStudio-Setup-1.1.0-win-x64.exe
737fc7d2c9f0d3a525874e9318e775e4881944efa2df2df23935905a46ecfbd8  YunmoBlogStudio-1.1.0-win-x64-portable.zip
f82406282f0f786ed42f68741e918e036b13b3c8f4f20a7b4c8a4f112fdd992a  YunmoBlogStudio-1.1.0-android.apk
```

Android APK 签名证书 SHA-256：`793d384f6cc693ecaf5dff9af92ecaeca203046c4476da382619e914f213abd1`。

Windows 安装包未做商业代码签名，首次运行可能触发 SmartScreen；请核对 SHA-256，或使用免安装版。
