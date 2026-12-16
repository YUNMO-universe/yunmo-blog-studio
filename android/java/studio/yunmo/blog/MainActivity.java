package studio.yunmo.blog;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.text.TextUtils;
import android.util.Base64;
import android.util.Log;
import android.view.View;
import android.view.Window;
import android.view.WindowInsetsController;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

public class MainActivity extends Activity {
    private static final String TAG = "YunmoBlog";
    private static final String APP_HOST = "appassets.androidplatform.net";
    private static final String APP_URL = "https://appassets.androidplatform.net/index.html";
    private static final String ASSET_ROOT = "www";
    private static final int FILE_CHOOSER_REQUEST = 7101;

    private static final String SECURE_PREFS = "yunmo_secure";
    private static final String TOKEN_PREF = "github_token";
    private static final String TOKEN_KEY_ALIAS = "yunmo_blog_token_v1";
    private static final String AI_KEY_PREF = "ai_api_key";
    private static final String AI_KEY_ALIAS = "yunmo_ai_api_key_v1";
    private static final String TOKEN_CIPHER = "AES/GCM/NoPadding";

    private WebView webView;
    private ValueCallback<Uri[]> fileCallback;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);

        webView = findViewById(R.id.webview);
        webView.setBackgroundColor(getColor(R.color.splash_bg));

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setTextZoom(100);

        webView.addJavascriptInterface(new NativeBridge(), "YunmoNative");
        webView.setWebViewClient(new LocalAssetClient());
        webView.setWebChromeClient(new FileChooserClient());
        webView.loadUrl(APP_URL);
    }

    private boolean isAppUri(Uri uri) {
        return uri != null
                && "https".equalsIgnoreCase(uri.getScheme())
                && APP_HOST.equalsIgnoreCase(uri.getHost());
    }

    private WebResourceResponse serveAsset(Uri uri) {
        String path = uri.getPath();
        if (path == null || path.isEmpty() || "/".equals(path)) {
            path = "/index.html";
        }
        while (path.startsWith("/")) {
            path = path.substring(1);
        }
        if (path.endsWith("/")) {
            path = path + "index.html";
        }
        if (path.isEmpty() || path.contains("..") || path.contains("\\")) {
            return notFound();
        }

        String mime = mimeType(path);
        Map<String, String> headers = new HashMap<>();
        headers.put("X-Content-Type-Options", "nosniff");
        headers.put("Cache-Control", path.endsWith("index.html") ? "no-cache" : "max-age=86400");
        try {
            InputStream stream = getAssets().open(ASSET_ROOT + "/" + path);
            boolean text = mime.startsWith("text/")
                    || mime.equals("application/javascript")
                    || mime.equals("application/json")
                    || mime.equals("image/svg+xml");
            return new WebResourceResponse(mime, text ? "utf-8" : null, 200, "OK", headers, stream);
        } catch (IOException error) {
            return notFound();
        }
    }

    private WebResourceResponse notFound() {
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        return new WebResourceResponse(
                "text/plain",
                "utf-8",
                404,
                "Not Found",
                headers,
                new ByteArrayInputStream(new byte[0])
        );
    }

    private static String mimeType(String path) {
        String lower = path.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".html") || lower.endsWith(".htm")) return "text/html";
        if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "application/javascript";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".json")) return "application/json";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".gif")) return "image/gif";
        if (lower.endsWith(".ico")) return "image/x-icon";
        if (lower.endsWith(".woff2")) return "font/woff2";
        if (lower.endsWith(".woff")) return "font/woff";
        if (lower.endsWith(".ttf")) return "font/ttf";
        if (lower.endsWith(".txt")) return "text/plain";
        if (lower.endsWith(".map")) return "application/json";
        return "application/octet-stream";
    }

    private class LocalAssetClient extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (isAppUri(uri)) {
                return serveAsset(uri);
            }
            return null;
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (isAppUri(uri)) {
                return false;
            }
            openExternal(uri);
            return true;
        }
    }

    private class FileChooserClient extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (fileCallback != null) {
                fileCallback.onReceiveValue(null);
            }
            fileCallback = callback;

            Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType(acceptType(params));
            if (params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) {
                intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            }
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

            try {
                startActivityForResult(intent, FILE_CHOOSER_REQUEST);
                return true;
            } catch (ActivityNotFoundException error) {
                fileCallback = null;
                callback.onReceiveValue(null);
                return false;
            }
        }

        @Override
        public boolean onConsoleMessage(ConsoleMessage message) {
            if (message != null) {
                Log.d(TAG, message.message() + " @" + message.lineNumber());
            }
            return true;
        }
    }

    private static String acceptType(WebChromeClient.FileChooserParams params) {
        String[] types = params.getAcceptTypes();
        if (types == null || types.length == 0 || types[0] == null) {
            return "*/*";
        }
        String first = types[0].trim().toLowerCase(Locale.ROOT);
        if (first.startsWith("image/")) {
            return "image/*";
        }
        return "*/*";
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == FILE_CHOOSER_REQUEST) {
            ValueCallback<Uri[]> callback = fileCallback;
            fileCallback = null;
            if (callback != null) {
                Uri[] results = null;
                if (resultCode == RESULT_OK && data != null) {
                    ClipData clip = data.getClipData();
                    if (clip != null && clip.getItemCount() > 0) {
                        results = new Uri[clip.getItemCount()];
                        for (int i = 0; i < clip.getItemCount(); i++) {
                            results[i] = clip.getItemAt(i).getUri();
                        }
                    } else if (data.getData() != null) {
                        results = new Uri[]{data.getData()};
                    }
                }
                callback.onReceiveValue(results);
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public void onBackPressed() {
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        webView.evaluateJavascript(
                "(function(){try{return !!(window.__yunmoHandleBack && window.__yunmoHandleBack());}catch(e){return false;}})()",
                value -> {
                    boolean handled = "true".equals(value);
                    if (handled) {
                        return;
                    }
                    if (webView.canGoBack()) {
                        webView.goBack();
                    } else {
                        finish();
                    }
                }
        );
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            webView.evaluateJavascript(
                    "(function(){try{if(window.__yunmoFlushSave){window.__yunmoFlushSave();}}catch(e){}})()",
                    null
            );
        }
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (fileCallback != null) {
            fileCallback.onReceiveValue(null);
            fileCallback = null;
        }
        if (webView != null) {
            webView.removeJavascriptInterface("YunmoNative");
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    private void openExternal(Uri uri) {
        if (uri == null) {
            return;
        }
        String scheme = uri.getScheme();
        if (scheme == null) {
            return;
        }
        if (!"http".equalsIgnoreCase(scheme) && !"https".equalsIgnoreCase(scheme) && !"mailto".equalsIgnoreCase(scheme)) {
            return;
        }
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (ActivityNotFoundException error) {
            Toast.makeText(this, "没有可以打开这个链接的应用", Toast.LENGTH_SHORT).show();
        }
    }

    private void applySystemBars(boolean dark) {
        Window window = getWindow();
        int color = dark ? 0xFF111410 : 0xFFF3EFE6;
        window.setStatusBarColor(color);
        window.setNavigationBarColor(color);
        window.setNavigationBarDividerColor(color);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.setNavigationBarContrastEnforced(false);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController controller = window.getInsetsController();
            if (controller != null) {
                int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                controller.setSystemBarsAppearance(dark ? 0 : mask, mask);
            }
            return;
        }
        int flags = window.getDecorView().getSystemUiVisibility();
        int lightStatus = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        int lightNav = View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        if (dark) {
            flags &= ~lightStatus;
            flags &= ~lightNav;
        } else {
            flags |= lightStatus;
            flags |= lightNav;
        }
        window.getDecorView().setSystemUiVisibility(flags);
    }

    private class NativeBridge {
        @JavascriptInterface
        public String getPlatform() {
            return "android";
        }

        @JavascriptInterface
        public String getVersionName() {
            try {
                PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
                return info.versionName == null ? "1.3.0" : info.versionName;
            } catch (Exception error) {
                return "1.3.0";
            }
        }

        @JavascriptInterface
        public String readSecret() {
            return readToken();
        }

        @JavascriptInterface
        public boolean writeSecret(String value) {
            return writeToken(value);
        }

        @JavascriptInterface
        public boolean deleteSecret() {
            return deleteToken();
        }

        @JavascriptInterface
        public String readAiKey() {
            return readSecureValue(AI_KEY_PREF, AI_KEY_ALIAS);
        }

        @JavascriptInterface
        public boolean writeAiKey(String value) {
            return writeSecureValue(AI_KEY_PREF, AI_KEY_ALIAS, value);
        }

        @JavascriptInterface
        public boolean deleteAiKey() {
            return deleteSecureValue(AI_KEY_PREF, AI_KEY_ALIAS);
        }

        @JavascriptInterface
        public String saveFile(String name, String mime, String base64) {
            return saveToDownloads(name, mime, base64);
        }

        @JavascriptInterface
        public void openExternal(String url) {
            runOnUiThread(() -> MainActivity.this.openExternal(Uri.parse(url)));
        }

        @JavascriptInterface
        public void setSystemBars(final boolean dark) {
            runOnUiThread(() -> applySystemBars(dark));
        }

        @JavascriptInterface
        public void shareText(final String text) {
            runOnUiThread(() -> {
                try {
                    Intent share = new Intent(Intent.ACTION_SEND);
                    share.setType("text/plain");
                    share.putExtra(Intent.EXTRA_TEXT, text);
                    startActivity(Intent.createChooser(share, "分享"));
                } catch (ActivityNotFoundException error) {
                    Toast.makeText(MainActivity.this, "没有可以分享的应用", Toast.LENGTH_SHORT).show();
                }
            });
        }
    }

    private SharedPreferences securePrefs() {
        return getSharedPreferences(SECURE_PREFS, MODE_PRIVATE);
    }

    private SecretKey loadSecureKey(String alias, boolean create) throws Exception {
        KeyStore keyStore = KeyStore.getInstance("AndroidKeyStore");
        keyStore.load(null);
        if (keyStore.containsAlias(alias)) {
            return (SecretKey) keyStore.getKey(alias, null);
        }
        if (!create) {
            return null;
        }
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(
                alias,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
        )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .setRandomizedEncryptionRequired(true)
                .build());
        return generator.generateKey();
    }

    private String readSecureValue(String pref, String alias) {
        String stored = securePrefs().getString(pref, null);
        if (TextUtils.isEmpty(stored)) {
            return null;
        }
        String[] parts = stored.split("\\.");
        if (parts.length != 2) {
            return null;
        }
        try {
            byte[] iv = Base64.decode(parts[0], Base64.NO_WRAP);
            byte[] cipherText = Base64.decode(parts[1], Base64.NO_WRAP);
            SecretKey key = loadSecureKey(alias, false);
            if (key == null) {
                return null;
            }
            Cipher cipher = Cipher.getInstance(TOKEN_CIPHER);
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, iv));
            return new String(cipher.doFinal(cipherText), StandardCharsets.UTF_8);
        } catch (Exception error) {
            Log.e(TAG, "Unable to read encrypted secret", error);
            return null;
        }
    }

    private boolean writeSecureValue(String pref, String alias, String value) {
        if (TextUtils.isEmpty(value)) {
            return deleteSecureValue(pref, alias);
        }
        try {
            SecretKey key = loadSecureKey(alias, true);
            Cipher cipher = Cipher.getInstance(TOKEN_CIPHER);
            // The key is generated with setRandomizedEncryptionRequired(true), so the
            // Keystore must generate the IV. Supplying one ourselves makes init fail.
            cipher.init(Cipher.ENCRYPT_MODE, key);
            byte[] iv = cipher.getIV();
            if (iv == null) {
                throw new IllegalStateException("Keystore did not provide an IV");
            }
            byte[] cipherText = cipher.doFinal(value.getBytes(StandardCharsets.UTF_8));
            String stored = Base64.encodeToString(iv, Base64.NO_WRAP)
                    + "."
                    + Base64.encodeToString(cipherText, Base64.NO_WRAP);
            return securePrefs().edit().putString(pref, stored).commit();
        } catch (Exception error) {
            Log.e(TAG, "Unable to store encrypted secret", error);
            return false;
        }
    }

    private boolean deleteSecureValue(String pref, String alias) {
        boolean saved = securePrefs().edit().remove(pref).commit();
        try {
            KeyStore keyStore = KeyStore.getInstance("AndroidKeyStore");
            keyStore.load(null);
            if (keyStore.containsAlias(alias)) {
                keyStore.deleteEntry(alias);
            }
        } catch (Exception error) {
            Log.e(TAG, "Unable to delete secret key", error);
        }
        return saved;
    }

    private String readToken() {
        return readSecureValue(TOKEN_PREF, TOKEN_KEY_ALIAS);
    }

    private boolean writeToken(String value) {
        return writeSecureValue(TOKEN_PREF, TOKEN_KEY_ALIAS, value);
    }

    private boolean deleteToken() {
        return deleteSecureValue(TOKEN_PREF, TOKEN_KEY_ALIAS);
    }

    private String saveToDownloads(String name, String mime, String base64) {
        String safeName = name == null ? "file" : name.trim();
        safeName = safeName.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_");
        if (safeName.isEmpty() || ".".equals(safeName) || "..".equals(safeName)) {
            safeName = "file";
        }
        if (safeName.length() > 160) {
            safeName = safeName.substring(0, 160);
        }
        byte[] bytes;
        try {
            bytes = Base64.decode(base64 == null ? "" : base64, Base64.DEFAULT);
        } catch (IllegalArgumentException error) {
            return "ERR:文件内容不是有效的 Base64 数据。";
        }
        if (bytes.length == 0) {
            return "ERR:文件内容为空。";
        }

        ContentResolver resolver = getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
        values.put(MediaStore.Downloads.MIME_TYPE, TextUtils.isEmpty(mime) ? "application/octet-stream" : mime);
        values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/YunmoBlogStudio");
        values.put(MediaStore.Downloads.IS_PENDING, 1);

        Uri uri = null;
        try {
            uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (uri == null) {
                return "ERR:无法在下载目录创建文件。";
            }
            try (OutputStream output = resolver.openOutputStream(uri, "w")) {
                if (output == null) {
                    return "ERR:无法写入下载文件。";
                }
                output.write(bytes);
            }
            ContentValues done = new ContentValues();
            done.put(MediaStore.Downloads.IS_PENDING, 0);
            resolver.update(uri, done, null, null);

            String actualName = safeName;
            try (Cursor cursor = resolver.query(
                    uri,
                    new String[]{MediaStore.Downloads.DISPLAY_NAME},
                    null,
                    null,
                    null
            )) {
                if (cursor != null && cursor.moveToFirst()) {
                    String queried = cursor.getString(0);
                    if (!TextUtils.isEmpty(queried)) {
                        actualName = queried;
                    }
                }
            }
            return "OK:" + Environment.DIRECTORY_DOWNLOADS + "/YunmoBlogStudio/" + actualName;
        } catch (Exception error) {
            Log.e(TAG, "Unable to save file", error);
            if (uri != null) {
                try {
                    resolver.delete(uri, null, null);
                } catch (Exception ignored) {
                    // best effort cleanup
                }
            }
            return "ERR:保存文件失败：" + error.getMessage();
        }
    }
}
