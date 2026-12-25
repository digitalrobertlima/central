package app.central.cidade;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;

/** A Central inteira vai dentro do APK. Da internet só vêm e vão os dados, já trancados. */
public class MainActivity extends Activity {
    /** Endereço reservado pelo Android para páginas que moram dentro do aplicativo. */
    private static final String CASA = "appassets.androidplatform.net";
    private static final String CAIXA = "raw.githubusercontent.com";
    private static final int ESCOLHER = 1;
    private static final int SALVAR = 2;

    private WebView web;
    private Digital digital;
    private ValueCallback<Uri[]> escolhendo;
    private int salvandoId = -1;
    private String salvandoTexto;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        FrameLayout raiz = new FrameLayout(this);
        raiz.setBackgroundColor(Color.parseColor("#0c1c40"));
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0c1c40"));
        raiz.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(raiz);
        raiz.setOnApplyWindowInsetsListener((v, i) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets x = i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime() | WindowInsets.Type.displayCutout());
                v.setPadding(x.left, x.top, x.right, x.bottom);
                return WindowInsets.CONSUMED;
            }
            v.setPadding(i.getSystemWindowInsetLeft(), i.getSystemWindowInsetTop(), i.getSystemWindowInsetRight(), i.getSystemWindowInsetBottom());
            return i.consumeSystemWindowInsets();
        });

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportMultipleWindows(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptCookie(false);
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);

        digital = new Digital(this);
        web.addJavascriptInterface(new Ponte(), "CentralApp");
        web.setWebViewClient(new Cliente());
        web.setWebChromeClient(new Janela());
        web.loadUrl("https://" + CASA + "/index.html");
    }

    private void responder(int id, JSONObject r) {
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript("window.__central(" + id + "," + r + ")", null); });
    }

    private static JSONObject resposta(String erro) {
        JSONObject o = new JSONObject();
        try { if (erro != null) o.put("erro", erro); } catch (Exception ignored) { }
        return o;
    }

    /** O que a página pode pedir ao celular. */
    private final class Ponte {
        @JavascriptInterface public boolean temDigital() { return digital.tem(); }
        @JavascriptInterface public boolean temChave() { return digital.temChave(); }
        @JavascriptInterface public void trancar(int id, String texto) { digital.trancar(texto, r -> responder(id, r)); }
        @JavascriptInterface public void abrir(int id, String ct, String iv) { digital.abrir(ct, iv, r -> responder(id, r)); }
        @JavascriptInterface public void esquecer() { digital.esquecer(); }
        @JavascriptInterface public void copiar(String t) {
            runOnUiThread(() -> getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("Central", t)));
        }
        @JavascriptInterface public void secreta(boolean sim) {
            runOnUiThread(() -> getWindow().setFlags(sim ? WindowManager.LayoutParams.FLAG_SECURE : 0, WindowManager.LayoutParams.FLAG_SECURE));
        }
        @JavascriptInterface public void salvar(int id, String nome, String texto) {
            runOnUiThread(() -> {
                if (salvandoId >= 0) responder(salvandoId, resposta("Cancelado."));
                salvandoId = id;
                salvandoTexto = texto;
                try {
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("text/plain").putExtra(Intent.EXTRA_TITLE, nome), SALVAR);
                } catch (Exception e) { terminarSalvar("Este celular não tem onde salvar arquivos."); }
            });
        }
    }

    private void terminarSalvar(String erro) {
        if (salvandoId >= 0) responder(salvandoId, resposta(erro));
        salvandoId = -1;
        salvandoTexto = null;
    }

    private static WebResourceResponse barrado() {
        return new WebResourceResponse("text/plain", "utf-8", 403, "Barrado", Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    private static String tipo(String c) {
        if (c.endsWith(".html")) return "text/html";
        if (c.endsWith(".js")) return "text/javascript";
        if (c.endsWith(".css")) return "text/css";
        if (c.endsWith(".woff2")) return "font/woff2";
        if (c.endsWith(".png")) return "image/png";
        return c.endsWith(".webmanifest") ? "application/manifest+json" : "text/plain";
    }

    private final class Cliente extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest q) {
            Uri u = q.getUrl();
            if (!"https".equals(u.getScheme())) return barrado();
            if (CAIXA.equals(u.getHost())) return null; // itens trancados
            String c = u.getPath();
            if (!CASA.equals(u.getHost()) || c == null || c.contains("..")) return barrado();
            try {
                InputStream i = getAssets().open("www" + c);
                String t = tipo(c);
                return new WebResourceResponse(t, t.startsWith("text/") ? "utf-8" : null, 200, "OK", Collections.singletonMap("Cache-Control", "no-store"), i);
            } catch (IOException e) { return barrado(); }
        }

        /** Links abrem fora: no navegador ou no aplicativo certo. Só https. */
        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest q) {
            Uri u = q.getUrl();
            if ("https".equals(u.getScheme()) && CASA.equals(u.getHost())) return false;
            if ("https".equals(u.getScheme())) try { startActivity(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE)); } catch (Exception ignored) { }
            return true;
        }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { recreate(); return true; }
    }

    private final class Janela extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> volta, FileChooserParams p) {
            if (escolhendo != null) escolhendo.onReceiveValue(null);
            escolhendo = volta;
            try {
                startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), ESCOLHER);
                return true;
            } catch (Exception e) { escolhendo = null; return false; }
        }
    }

    @Override
    protected void onActivityResult(int qual, int deu, Intent d) {
        super.onActivityResult(qual, deu, d);
        Uri u = deu == RESULT_OK && d != null ? d.getData() : null;
        if (qual == ESCOLHER && escolhendo != null) {
            escolhendo.onReceiveValue(u == null ? null : new Uri[]{u});
            escolhendo = null;
        } else if (qual == SALVAR && salvandoId >= 0) {
            if (u == null || salvandoTexto == null) { terminarSalvar("A cópia não foi salva."); return; }
            try (OutputStream o = getContentResolver().openOutputStream(u)) {
                o.write(salvandoTexto.getBytes(StandardCharsets.UTF_8));
                terminarSalvar(null);
            } catch (Exception e) { terminarSalvar("Não deu para salvar a cópia."); }
        }
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        web.evaluateJavascript("!!(window.__voltar&&window.__voltar())", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
    }

    @Override protected void onPause() { super.onPause(); web.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }

    @Override
    protected void onDestroy() {
        WebView w = web;
        web = null;
        ((ViewGroup) w.getParent()).removeView(w);
        w.destroy();
        super.onDestroy();
    }
}
