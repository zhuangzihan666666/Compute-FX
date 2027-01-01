package app.compute.fx;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.net.Uri;
import android.os.Bundle;
import android.view.HapticFeedbackConstants;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.IOException;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private WebView web;

    @Override
    @SuppressLint("SetJavaScriptEnabled")
    public void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.background));
        WebSettings settings = web.getSettings();
        // 禁用 WebView 自带的缩放手势，保留页面滚动和浮窗拖动。
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.addJavascriptInterface(new HomeBridge(), "ComputeAndroid");

        // 在固定的 HTTPS 来源下加载包内资源，既能离线启动，也能跨重启保留本地设置。
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                // 行情只允许通过 fetch 读取，禁止将整个应用导航到第三方页面。
                return true;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                Uri uri = req.getUrl();
                if (!HOST.equals(uri.getHost())) return null;
                String path = uri.getPath();
                if (path == null || !path.matches("/[A-Za-z0-9_./-]+") || path.contains("..")) return missing();
                if (path.equals("/")) path = "/index.html";
                String type = mime(path);
                try {
                    return new WebResourceResponse(type, null, getAssets().open(path.substring(1)));
                } catch (IOException ex) {
                    return missing();
                }
            }
        });
        setContentView(web);
        web.loadUrl("https://" + HOST + "/index.html");
    }

    private final class HomeBridge {
        @JavascriptInterface
        public void updateWidget(String data) {
            RateWidget.save(getApplicationContext(), data);
        }

        @JavascriptInterface
        public boolean requestPinWidget(int columns) {
            return RateWidget.requestPin(MainActivity.this, columns);
        }

        @JavascriptInterface
        public void tick() {
            // 使用视图的轻触反馈，遵守用户系统设置，不需要振动权限。
            web.post(() -> web.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK));
        }
    }

    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, null);
    }

    private static String mime(String path) {
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".js")) return "text/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".woff2")) return "font/woff2";
        if (path.endsWith(".webmanifest")) return "application/manifest+json";
        return "application/octet-stream";
    }

    @Override
    public void onBackPressed() {
        // 系统返回键优先关闭弹层，首页才交给系统退出。
        web.evaluateJavascript("window.dismissPanel?.() === true", handled -> {
            if (!"true".equals(handled)) super.onBackPressed();
        });
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }
}
