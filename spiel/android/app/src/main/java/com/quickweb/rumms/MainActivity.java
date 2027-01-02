package com.quickweb.rumms;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.DisplayCutout;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedDispatcher;

/**
 * Hülle für das Browser-Spiel aus spiel/web: zeigt es im Vollbild in einer WebView.
 * Zurück-Taste und Verlassen der App pausieren die laufende Runde.
 */
public class MainActivity extends Activity {
    private WebView web;
    /** Zeitpunkt des letzten Renderer-Absturzes (überlebt recreate(), da im selben Prozess). */
    private static long lastRendererGone;
    private int insetLeft;
    private int insetRight;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }

        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(27, 21, 48));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        // Systemweite Schriftgröße nicht auf die Spieloberfläche anwenden: Sonst laufen bei großer
        // Schrift Knöpfe und Dialoge über den Rand (die Oberfläche skaliert selbst mit der Fläche).
        s.setTextZoom(100);
        // Kein Leuchten/Nachfedern am Rand und keine Bildlaufleisten über dem Spiel
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        // Wichtig: Die Seite bleibt bei file:///android_asset/ – dort liegen die Spielstände (localStorage).
        // Dazu eine zweite Ablage in den App-Daten (js/core.js, Store): Sie ist sofort sicher, localStorage erst nach einer Weile.
        web.addJavascriptInterface(new Speicher(getApplicationContext()), "ArschheroSpeicher");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("file".equals(uri.getScheme())) return false;
                // Externe Links im normalen Browser öffnen
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception ignored) {
                    // kein Browser installiert
                }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                pushInsets();
            }

            /**
             * Android hat den Renderer der WebView beendet (z. B. Speichermangel im Hintergrund).
             * Ohne diese Behandlung stürzt die ganze App ab: WebView entfernen, zerstören und die
             * Activity neu aufbauen (die Runde lässt sich dann vom letzten Sichern an weiterspielen).
             */
            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                if (view == web) web = null;
                ViewGroup parent = (ViewGroup) view.getParent();
                if (parent != null) parent.removeView(view);
                view.destroy();
                long now = SystemClock.elapsedRealtime();
                boolean again = lastRendererGone != 0 && now - lastRendererGone < 10000;
                lastRendererGone = now;
                // stürzt er gleich wieder ab, lieber beenden als endlos neu starten
                if (again) finish(); else recreate();
                return true;
            }
        });
        web.setOnApplyWindowInsetsListener((v, insets) -> {
            if (Build.VERSION.SDK_INT >= 28) {
                DisplayCutout cutout = insets.getDisplayCutout();
                insetLeft = cutout != null ? cutout.getSafeInsetLeft() : 0;
                insetRight = cutout != null ? cutout.getSafeInsetRight() : 0;
            }
            pushInsets();
            return v.onApplyWindowInsets(insets);
        });
        setContentView(web);
        hideSystemBars();

        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        }

        // Nach einem Renderer-Absturz enthält der Zustand keine WebView-Daten: dann neu laden
        if (savedInstanceState == null || web.restoreState(savedInstanceState) == null) {
            web.loadUrl("file:///android_asset/index.html");
        }
    }

    /**
     * Zweite Ablage für Spielstände, Sterne und Diamanten. Android schreibt sie spätestens beim Verlassen der App
     * auf die Platte; der Speicher der WebView folgt erst mit Verzug und ginge verloren, wenn die App vorher endet.
     */
    public static final class Speicher {
        private final SharedPreferences ablage;

        Speicher(Context c) { ablage = c.getSharedPreferences("spielstand", Context.MODE_PRIVATE); }

        @JavascriptInterface
        public String lies(String schluessel) { return ablage.getString(schluessel, null); }

        @JavascriptInterface
        public void sichere(String schluessel, String wert) { ablage.edit().putString(schluessel, wert).apply(); }

        @JavascriptInterface
        public void loesche(String schluessel) { ablage.edit().remove(schluessel).apply(); }
    }

    /** Gibt die Aussparung für die Kamera an das Spiel weiter, damit nichts darunter liegt. */
    private void pushInsets() {
        if (web == null) return;
        float density = getResources().getDisplayMetrics().density;
        String js = "document.documentElement.style.setProperty('--safe-l','" + Math.round(insetLeft / density) + "px');"
                + "document.documentElement.style.setProperty('--safe-r','" + Math.round(insetRight / density) + "px');"
                + "window.dispatchEvent(new Event('resize'));";
        web.evaluateJavascript(js, null);
    }

    @SuppressWarnings("deprecation")
    private void hideSystemBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.systemBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                            | View.SYSTEM_UI_FLAG_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
        }
    }

    /** Zurück: im Spiel pausieren, in Menüs eine Ebene zurück, im Hauptmenü beenden. */
    private void handleBack() {
        if (web == null) { finish(); return; }
        web.evaluateJavascript("(window.rummsBack ? window.rummsBack() : false)", value -> {
            if (!"true".equals(value)) finish();
        });
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        handleBack();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    @Override
    protected void onPause() {
        if (web != null) {
            web.evaluateJavascript("window.rummsPause && window.rummsPause()", null);
            web.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (web != null) web.saveState(outState);
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
