package br.vozdalive;
import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.*;
import android.widget.*;

public class MainActivity extends Activity {
    static final String URL = "http://localhost:3000";
    private WebView web;
    private ValueCallback<Uri[]> arquivo;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 2);
        LinearLayout tela = new LinearLayout(this), barra = new LinearLayout(this);
        tela.setOrientation(LinearLayout.VERTICAL);
        botao(barra, "Ligar overlay", () -> {
            if (!Settings.canDrawOverlays(this))
                startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName())));
            else startForegroundService(new Intent(this, OverlayService.class));
        });
        botao(barra, "Desligar", () -> stopService(new Intent(this, OverlayService.class)));
        botao(barra, "Reconectar", () -> web.loadUrl(URL));
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) Toast.makeText(MainActivity.this,
                    "Ligue o servidor no Termux (node server.js) e toque em Reconectar", Toast.LENGTH_LONG).show();
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (arquivo != null) arquivo.onReceiveValue(null);
                arquivo = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"audio/mpeg", "video/mp4", "text/html"});
                startActivityForResult(i, 1);
                return true;
            }
        });
        tela.addView(barra);
        tela.addView(web, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(tela);
        web.loadUrl(URL);
    }
    private void botao(LinearLayout barra, String texto, Runnable acao) {
        Button b = new Button(this);
        b.setText(texto);
        b.setOnClickListener(v -> acao.run());
        barra.addView(b, new LinearLayout.LayoutParams(0, -2, 1));
    }
    @Override protected void onActivityResult(int req, int res, Intent data) {
        if (req == 1 && arquivo != null) {
            arquivo.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data));
            arquivo = null;
        }
    }
    // Voltar apenas minimiza, para o painel continuar recebendo a live
    @Override public void onBackPressed() { moveTaskToBack(true); }
}
