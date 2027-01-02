package vn.edu.ued.calculate;

import android.content.Intent;
import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeBridge.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Nút quay lại: đóng hộp thoại hoặc menu trước, rồi về trang trước, hết trang thì thu app xuống.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView web = getBridge().getWebView();
                web.evaluateJavascript("Boolean(window.UedBack && window.UedBack())", (closed) -> {
                    if ("true".equals(closed)) return;
                    if (web.canGoBack()) web.goBack();
                    else moveTaskToBack(true);
                });
            }
        });
    }

    /** App đang chạy mà bấm vào tin báo hoặc chia sẻ chữ vào app: trang tự lấy nơi cần mở. */
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (!intent.hasExtra(InboxJob.EXTRA_URL) && !Intent.ACTION_SEND.equals(intent.getAction())) return;
        setIntent(intent);
        getBridge().getWebView().evaluateJavascript("window.UedOpen && window.UedOpen()", null);
    }
}
