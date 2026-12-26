package br.vozdalive;
import android.app.*;
import android.content.Intent;
import android.graphics.PixelFormat;
import android.os.*;
import android.view.WindowManager;
import android.webkit.*;

public class OverlayService extends Service {
    private WebView web;

    @Override public void onCreate() {
        super.onCreate();
        NotificationManager nm = getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel("ov", "Overlay", NotificationManager.IMPORTANCE_LOW));
        startForeground(1, new Notification.Builder(this, "ov").setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setContentTitle("Voz da Live: overlay ligado").build());
        web = new WebView(this);
        web.setBackgroundColor(0);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setMediaPlaybackRequiresUserGesture(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) v.postDelayed(() -> { if (web != null) web.loadUrl(MainActivity.URL + "/overlay"); }, 3000);
            }
        });
        WindowManager.LayoutParams p = new WindowManager.LayoutParams(-1, -1,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.TRANSLUCENT);
        p.alpha = 0.8f; // acima disso o Android 12+ bloqueia o toque nos outros apps
        getSystemService(WindowManager.class).addView(web, p);
        web.loadUrl(MainActivity.URL + "/overlay");
    }
    @Override public void onDestroy() {
        if (web != null) { getSystemService(WindowManager.class).removeView(web); web.destroy(); web = null; }
        super.onDestroy();
    }
    @Override public IBinder onBind(Intent i) { return null; }
}
