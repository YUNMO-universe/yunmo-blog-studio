# 云墨博客工作台 v1.0.1

这是一个 Android 修复版本，建议所有 Android 用户升级。

## 修复

- **无法保存访问令牌**：修复 Android Keystore 加密时调用方自行提供 IV、与密钥的随机 IV 要求冲突，导致 `writeSecret` 失败的问题。现在由 Android Keystore 生成随机 IV，再用于 AES-GCM 加密（`versionCode: 2`）。
- 版本号、关于页面与 APK 元数据同步为 `1.0.1`。

v1.0.0 保存失败的令牌不会被写入，直接在新版本中重新输入即可；如果此前已在个别设备上保存成功，密钥别名与存储格式保持不变，新版本仍可读取。覆盖安装不会清除本机文章、设置或 GitHub 仓库连接信息。

## 下载

| 平台 | 文件 |
| --- | --- |
| Android 10+ | `YunmoBlogStudio-1.0.1-android.apk` |

Windows 安装包本次没有改动，继续使用 [v1.0.0](https://github.com/YUNMO-universe/yunmo-blog-studio/releases/tag/v1.0.0)；Windows 端的功能与当前源码一致。

## 验证

- 20 项单元测试通过
- Android 资源编译、Java 编译、D8、zipalign、`apksigner` 校验通过
- APK 使用与 v1.0.0 相同的签名密钥，可直接覆盖安装
- 当前构建环境无法运行 Android 真机；令牌保存路径已按 Android Keystore 的随机 IV 流程修正，请安装后重新输入令牌验证

## 校验和

```text
024ea45ca3cc0dbc5867aa850b6cdc14e32bbb24ad0f0db4ce0c2d681576fc81  YunmoBlogStudio-1.0.1-android.apk
```

Android APK 签名证书 SHA-256：`793d384f6cc693ecaf5dff9af92ecaeca203046c4476da382619e914f213abd1`。
